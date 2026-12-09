const { matchedData } = require('express-validator');
const Item = require('../models/Item');
const Photo = require('../models/Photo');
const { MAX_PHOTOS_PER_ITEM } = require('../models/Photo');
const BorrowRequest = require('../models/BorrowRequest');
const Message = require('../models/Message');
const ApiError = require('../utils/ApiError');
const { ACTIVE_STATUSES } = require('../utils/requestStatus');
const { blockingLoansFilter } = require('../utils/availability');
const { startOfTodayUTC } = require('../utils/dates');

const OWNER_FIELDS = 'name residence';
const EDITABLE = ['name', 'category', 'condition', 'description', 'maxLoanDays', 'pickupSpot', 'isAvailable'];

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Adds onLoanUntil to each item: the end date of the loan holding it today, if any.
async function withLoanStatus(items) {
  if (items.length === 0) return [];
  const today = startOfTodayUTC();
  const loans = await BorrowRequest.find({
    itemId: { $in: items.map((i) => i._id) },
    $or: [
      { status: 'picked_up' },
      { status: 'approved', startDate: { $lte: today }, endDate: { $gte: today } }
    ]
  }).select('itemId endDate status');

  const byItem = new Map(loans.map((l) => [l.itemId.toString(), l]));
  return items.map((item) => {
    const loan = byItem.get(item._id.toString());
    return {
      ...item.toJSON(),
      onLoanUntil: loan ? loan.endDate : null,
      isOverdue: loan ? loan.endDate < today : false
    };
  });
}

async function findItemOr404(id) {
  const item = await Item.findById(id);
  if (!item) throw ApiError.notFound('Item not found.');
  return item;
}

function assertOwner(item, user) {
  if (!item.ownerId.equals(user._id)) throw ApiError.forbidden('Only the owner can change this item.');
}

// GET /api/items?q=&category=&availableOn=&sort=&page=&limit=
async function listItems(req, res) {
  const { q, category, availableOn, sort = 'newest', page = 1, limit = 12 } = matchedData(req, { locations: ['query'] });
  const filter = { isAvailable: true };

  if (q) {
    const pattern = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ name: pattern }, { description: pattern }];
  }
  if (category) filter.category = category;
  if (availableOn) {
    // Same availability rule as borrow requests (utils/availability.js), for a single day.
    const busyIds = await BorrowRequest.distinct('itemId', blockingLoansFilter(availableOn, availableOn));
    filter._id = { $nin: busyIds };
  }

  const sortBy = sort === 'name' ? { name: 1, _id: 1 } : { createdAt: -1, _id: -1 };
  const [total, items] = await Promise.all([
    Item.countDocuments(filter),
    Item.find(filter)
      .collation({ locale: 'en', strength: 2 })
      .sort(sortBy)
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('ownerId', OWNER_FIELDS)
  ]);

  res.json({ items: await withLoanStatus(items), total, page, pages: Math.max(1, Math.ceil(total / limit)) });
}

// GET /api/items/mine
async function listMyItems(req, res) {
  const items = await Item.find({ ownerId: req.user._id }).sort({ createdAt: -1 }).populate('ownerId', OWNER_FIELDS);
  const pending = await BorrowRequest.aggregate([
    { $match: { ownerId: req.user._id, status: 'pending' } },
    { $group: { _id: '$itemId', count: { $sum: 1 } } }
  ]);
  const pendingByItem = new Map(pending.map((p) => [p._id.toString(), p.count]));
  const result = (await withLoanStatus(items)).map((item) => ({
    ...item,
    pendingRequests: pendingByItem.get(item._id.toString()) || 0
  }));
  res.json({ items: result });
}

// GET /api/items/:id
async function getItem(req, res) {
  const item = await Item.findById(req.params.id).populate('ownerId', OWNER_FIELDS);
  if (!item) throw ApiError.notFound('Item not found.');

  // Upcoming booked date ranges, so borrowers can pick free dates.
  const bookings = await BorrowRequest.find({
    itemId: item._id,
    status: { $in: ACTIVE_STATUSES },
    $or: [{ endDate: { $gte: startOfTodayUTC() } }, { status: 'picked_up' }]
  }).sort({ startDate: 1 }).select('startDate endDate status -_id');

  const [withStatus] = await withLoanStatus([item]);
  res.json({ ...withStatus, bookedRanges: bookings });
}

// GET /api/items/:id/photos/:photoId (public so it works in <img src>)
async function getItemPhoto(req, res) {
  const photo = await Photo.findOne({ _id: req.params.photoId, itemId: req.params.id });
  if (!photo) throw ApiError.notFound('Photo not found.');
  res.set('Content-Type', photo.contentType);
  // A photo id always points to the same bytes, so browsers may cache it for good.
  res.set('Cache-Control', 'public, max-age=31536000, immutable');
  res.send(photo.data);
}

function toPhotoDocs(files, itemId) {
  return (files || []).map((f) => new Photo({ itemId, data: f.buffer, contentType: f.mimetype, size: f.size }));
}

function tooManyPhotos() {
  const message = `An item can have at most ${MAX_PHOTOS_PER_ITEM} photos.`;
  return ApiError.badRequest(message, [{ field: 'photos', message }]);
}

// POST /api/items (multipart/form-data, up to 5 files in "photos")
async function createItem(req, res) {
  const data = matchedData(req, { locations: ['body'] });
  const fields = Object.fromEntries(EDITABLE.filter((k) => data[k] !== undefined).map((k) => [k, data[k]]));
  const item = new Item({ ...fields, ownerId: req.user._id });
  const photos = toPhotoDocs(req.files, item._id);
  item.photoIds = photos.map((p) => p._id);

  await item.validate(); // fail before storing any photo bytes
  if (photos.length) await Photo.insertMany(photos);
  try {
    await item.save();
  } catch (error) {
    await Photo.deleteMany({ _id: { $in: item.photoIds } });
    throw error;
  }
  await item.populate('ownerId', OWNER_FIELDS);
  res.status(201).location(`/api/items/${item._id}`).json(item);
}

// PUT /api/items/:id (full edit) and PATCH /api/items/:id (partial, e.g. { isAvailable }).
// Multipart edits may also add "photos", remove "removePhotoIds" and pick a "coverPhotoId".
async function updateItem(req, res) {
  const item = await findItemOr404(req.params.id);
  assertOwner(item, req.user);

  const data = matchedData(req, { locations: ['body'] });
  for (const key of EDITABLE) {
    if (data[key] !== undefined) item[key] = data[key];
  }

  const removeIds = new Set((data.removePhotoIds || []).map(String));
  const kept = item.photoIds.filter((id) => !removeIds.has(id.toString()));
  const added = toPhotoDocs(req.files, item._id);
  if (kept.length + added.length > MAX_PHOTOS_PER_ITEM) throw tooManyPhotos();

  let ordered = [...kept, ...added.map((p) => p._id)];
  const cover = data.coverPhotoId
    ? ordered.find((id) => id.toString() === data.coverPhotoId)
    : added[data.coverNewIndex]?._id;
  if (cover) ordered = [cover, ...ordered.filter((id) => id !== cover)];
  const removed = item.photoIds.filter((id) => removeIds.has(id.toString()));
  item.photoIds = ordered;

  await item.validate();
  if (added.length) await Photo.insertMany(added);
  await item.save();
  if (removed.length) await Photo.deleteMany({ _id: { $in: removed }, itemId: item._id });

  await item.populate('ownerId', OWNER_FIELDS);
  const [withStatus] = await withLoanStatus([item]);
  res.json(withStatus);
}

// DELETE /api/items/:id (blocked while the item is on loan)
async function deleteItem(req, res) {
  const item = await findItemOr404(req.params.id);
  assertOwner(item, req.user);

  const onLoan = await BorrowRequest.exists({ itemId: item._id, status: { $in: ACTIVE_STATUSES } });
  if (onLoan) {
    throw ApiError.conflict('This item has an approved or active loan. Finish the loan before deleting the listing.');
  }
  const requestIds = await BorrowRequest.distinct('_id', { itemId: item._id });
  await Message.deleteMany({ requestId: { $in: requestIds } });
  await BorrowRequest.deleteMany({ itemId: item._id });
  await Photo.deleteMany({ itemId: item._id });
  await item.deleteOne();
  res.status(204).end();
}

module.exports = { listItems, listMyItems, getItem, getItemPhoto, createItem, updateItem, deleteItem };
