const { matchedData } = require('express-validator');
const Item = require('../models/Item');
const BorrowRequest = require('../models/BorrowRequest');
const Message = require('../models/Message');
const ApiError = require('../utils/ApiError');
const { checkTransition } = require('../utils/requestStatus');
const { blockingLoansFilter } = require('../utils/availability');
const { startOfTodayUTC, loanLengthDays, DAY_MS } = require('../utils/dates');
const { POPULATE, CHAT_CLOSED_STATUSES, roleOf: roleById, unreadCounts, present, presentAll } = require('../utils/requestView');

// Two inclusive date ranges overlap when each starts on or before the other ends.
// (Used to find pending requests that clash; loans that block dates use blockingLoansFilter.)
function overlapQuery(startDate, endDate) {
  return { startDate: { $lte: endDate }, endDate: { $gte: startDate } };
}

function unavailableMessage(loan) {
  if (loan.status === 'picked_up' && loan.endDate < startOfTodayUTC()) {
    return "This item is overdue from its current borrower. It can be booked again once it's returned.";
  }
  return 'Those dates overlap an approved loan for this item. Please pick different dates.';
}

function roleOf(request, user) {
  return roleById(request, user._id);
}

// Finds a request the current user takes part in. Other people's requests are hidden (404).
async function findMine(req) {
  const request = await BorrowRequest.findById(req.params.id);
  const role = request && roleOf(request, req.user);
  if (!role) throw ApiError.notFound('Request not found.');
  return { request, role };
}

// GET /api/requests?role=sent|received&status=
async function listRequests(req, res) {
  const { role, status } = matchedData(req, { locations: ['query'] });
  const me = req.user._id;
  const filter = role === 'sent' ? { borrowerId: me }
    : role === 'received' ? { ownerId: me }
      : { $or: [{ borrowerId: me }, { ownerId: me }] };
  if (status) filter.status = status;

  const requests = await BorrowRequest.find(filter).sort({ createdAt: -1 }).populate(POPULATE);
  res.json({ requests: await presentAll(requests, me) });
}

// GET /api/requests/unread-count: unread chat messages across all my requests (for the menu badge).
async function unreadTotal(req, res) {
  const me = req.user._id;
  const requests = await BorrowRequest.find({ $or: [{ ownerId: me }, { borrowerId: me }] })
    .select('ownerId borrowerId ownerReadAt borrowerReadAt');
  const counts = await unreadCounts(requests, me);
  let count = 0;
  for (const n of counts.values()) count += n;
  res.json({ count });
}

// GET /api/requests/:id
async function getRequest(req, res) {
  const { request, role } = await findMine(req);
  await request.populate(POPULATE);
  const counts = await unreadCounts([request], req.user._id);
  res.json({ request: present(request, req.user._id, counts.get(String(request._id)) ?? 0), role });
}

// GET /api/requests/:id/messages?after=<ISO date>
// The whole conversation, or only newer messages when polling. Reading marks it as read.
async function listMessages(req, res) {
  const { request, role } = await findMine(req);
  const { after } = matchedData(req, { locations: ['query'] });
  const filter = { requestId: request._id };
  if (after) filter.createdAt = { $gt: after };
  const messages = await Message.find(filter).sort({ createdAt: 1 }).limit(500);

  const readField = role === 'owner' ? 'ownerReadAt' : 'borrowerReadAt';
  await BorrowRequest.updateOne({ _id: request._id }, { $max: { [readField]: new Date() } });
  res.json({ messages });
}

// POST /api/requests/:id/messages { body }
async function sendMessage(req, res) {
  const { request, role } = await findMine(req);
  if (CHAT_CLOSED_STATUSES.includes(request.status)) {
    throw ApiError.conflict('This request was declined, so its conversation is closed.');
  }
  const { body } = matchedData(req, { locations: ['body'] });
  const message = await Message.create({ requestId: request._id, senderId: req.user._id, body });

  // My own message means I've seen the conversation up to now.
  const readField = role === 'owner' ? 'ownerReadAt' : 'borrowerReadAt';
  await BorrowRequest.updateOne({ _id: request._id }, { $max: { [readField]: message.createdAt } });
  res.status(201).json(message);
}

// POST /api/requests
async function createRequest(req, res) {
  const { itemId, startDate, endDate, message } = matchedData(req, { locations: ['body'] });
  const item = await Item.findById(itemId);
  if (!item) throw ApiError.notFound('Item not found.');

  if (item.ownerId.equals(req.user._id)) throw ApiError.badRequest("You can't borrow your own item.");
  if (!item.isAvailable) throw ApiError.conflict("This item isn't available for lending right now.");

  // One day of tolerance so users in time zones ahead of UTC can still pick "today".
  if (startDate < new Date(startOfTodayUTC().getTime() - DAY_MS)) {
    throw ApiError.badRequest('Please fix the highlighted fields.', [{ field: 'startDate', message: 'Start date cannot be in the past' }]);
  }
  if (loanLengthDays(startDate, endDate) > item.maxLoanDays) {
    throw ApiError.badRequest('Please fix the highlighted fields.', [
      { field: 'endDate', message: `The owner lends this item for at most ${item.maxLoanDays} day${item.maxLoanDays === 1 ? '' : 's'}` }
    ]);
  }

  const blocking = await BorrowRequest.findOne({ itemId, ...blockingLoansFilter(startDate, endDate) }).select('status endDate');
  if (blocking) throw ApiError.conflict(unavailableMessage(blocking));

  const duplicate = await BorrowRequest.exists({
    itemId, borrowerId: req.user._id, status: 'pending', ...overlapQuery(startDate, endDate)
  });
  if (duplicate) throw ApiError.conflict('You already have a pending request for this item on those dates.');

  const request = await BorrowRequest.create({
    itemId, ownerId: item.ownerId, borrowerId: req.user._id, startDate, endDate, message
  });
  await request.populate(POPULATE);
  res.status(201).location(`/api/requests/${request._id}`).json(present(request, req.user._id));
}

// PATCH /api/requests/:id  { status }
async function updateRequestStatus(req, res) {
  const { status: next } = matchedData(req, { locations: ['body'] });
  const request = await BorrowRequest.findById(req.params.id);
  const role = request && roleOf(request, req.user);
  // Hide requests that belong to other people.
  if (!role) throw ApiError.notFound('Request not found.');

  const check = checkTransition(request.status, next, role);
  if (!check.ok) throw new ApiError(check.status, check.message);

  if (next === 'approved') {
    const blocking = await BorrowRequest.findOne({
      _id: { $ne: request._id },
      itemId: request.itemId,
      ...blockingLoansFilter(request.startDate, request.endDate)
    }).select('status endDate');
    if (blocking) throw ApiError.conflict(unavailableMessage(blocking));
  }

  const update = { status: next };
  if (next === 'picked_up') update.pickedUpAt = new Date();
  if (next === 'returned') update.returnedAt = new Date();

  // Only applies if nobody changed the status since we read it.
  const updated = await BorrowRequest.findOneAndUpdate(
    { _id: request._id, status: request.status },
    { $set: update },
    { returnDocument: 'after', runValidators: true }
  ).populate(POPULATE);
  if (!updated) throw ApiError.conflict('This request was just changed. Refresh and try again.');

  let autoDeclined = 0;
  if (next === 'approved') {
    const result = await BorrowRequest.updateMany(
      { _id: { $ne: request._id }, itemId: request.itemId, status: 'pending', ...overlapQuery(request.startDate, request.endDate) },
      { $set: { status: 'declined' } }
    );
    autoDeclined = result.modifiedCount;
  }

  const [view] = await presentAll([updated], req.user._id);
  res.json({ request: view, autoDeclined });
}

// DELETE /api/requests/:id  (borrower cancels a pending request)
async function cancelRequest(req, res) {
  const request = await BorrowRequest.findById(req.params.id);
  const role = request && roleOf(request, req.user);
  if (!role) throw ApiError.notFound('Request not found.');
  if (role !== 'borrower') throw ApiError.forbidden('Only the borrower can cancel a request. Owners can decline it instead.');
  if (request.status !== 'pending') throw ApiError.conflict('Only pending requests can be cancelled.');
  await request.deleteOne();
  await Message.deleteMany({ requestId: request._id });
  res.status(204).end();
}

module.exports = {
  listRequests, unreadTotal, getRequest, listMessages, sendMessage, createRequest, updateRequestStatus, cancelRequest
};
