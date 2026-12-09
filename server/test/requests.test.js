const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const BorrowRequest = require('../models/BorrowRequest');
const { app, request, startDB, stopDB, clearDB, registerUser, createItem, dateFromToday } = require('./helpers');

describe('Borrow requests, loan workflow and dashboard', () => {
  let owner;
  let borrower;
  let third;
  let item;

  const ask = (user, startOffset, endOffset, extra = {}) => request(app).post('/api/requests').set(user.auth).send({
    itemId: item._id, startDate: dateFromToday(startOffset), endDate: dateFromToday(endOffset), ...extra
  });
  const setStatus = (user, id, status) => request(app).patch(`/api/requests/${id}`).set(user.auth).send({ status });

  before(startDB);
  after(stopDB);
  beforeEach(async () => {
    await clearDB();
    owner = await registerUser();
    borrower = await registerUser();
    third = await registerUser();
    item = await createItem(owner, { maxLoanDays: 5 });
  });

  it('creates a pending request (201)', async () => {
    const res = await ask(borrower, 1, 3, { message: 'For a camping trip' });
    assert.equal(res.status, 201);
    assert.equal(res.body.status, 'pending');
    assert.equal(res.body.ownerId._id, owner.user._id);
    assert.equal(res.body.borrowerId._id, borrower.user._id);
  });

  it('validates dates and loan length, and blocks borrowing your own item', async () => {
    const backwards = await ask(borrower, 3, 1);
    assert.equal(backwards.status, 400);
    assert.equal(backwards.body.error.details[0].field, 'endDate');

    const tooLong = await ask(borrower, 1, 10);
    assert.equal(tooLong.status, 400);
    assert.match(tooLong.body.error.details[0].message, /at most 5 days/);

    const own = await ask(owner, 1, 2);
    assert.equal(own.status, 400);

    const missingItem = await request(app).post('/api/requests').set(borrower.auth)
      .send({ itemId: '64b000000000000000000000', startDate: dateFromToday(1), endDate: dateFromToday(2) });
    assert.equal(missingItem.status, 404);
  });

  it('approving one request auto-declines overlapping pending ones', async () => {
    const a = (await ask(borrower, 1, 3)).body;
    const b = (await ask(third, 2, 4)).body;
    const c = (await ask(borrower, 4, 5)).body; // no overlap with a

    const res = await setStatus(owner, a._id, 'approved');
    assert.equal(res.status, 200);
    assert.equal(res.body.request.status, 'approved');
    assert.equal(res.body.autoDeclined, 1);

    assert.equal((await BorrowRequest.findById(b._id)).status, 'declined');
    assert.equal((await BorrowRequest.findById(c._id)).status, 'pending');

    const clash = await ask(third, 3, 3);
    assert.equal(clash.status, 409, 'new requests cannot overlap an approved loan');
  });

  it('enforces who can change a status and which changes are allowed', async () => {
    const r = (await ask(borrower, 1, 2)).body;

    assert.equal((await setStatus(borrower, r._id, 'approved')).status, 403, 'borrower cannot approve');
    assert.equal((await setStatus(third, r._id, 'approved')).status, 404, 'strangers cannot see it');
    assert.equal((await setStatus(owner, r._id, 'returned')).status, 409, 'cannot return a loan never approved');

    assert.equal((await setStatus(owner, r._id, 'approved')).status, 200);
    assert.equal((await setStatus(borrower, r._id, 'picked_up')).status, 200);
    const returned = await setStatus(owner, r._id, 'returned');
    assert.equal(returned.status, 200);
    assert.ok(returned.body.request.returnedAt);
  });

  it('blocks deleting an item while it is on loan (409)', async () => {
    const r = (await ask(borrower, 1, 2)).body;
    await setStatus(owner, r._id, 'approved');
    const res = await request(app).delete(`/api/items/${item._id}`).set(owner.auth);
    assert.equal(res.status, 409);
  });

  it('lets only the borrower cancel a pending request', async () => {
    const r = (await ask(borrower, 1, 2)).body;
    assert.equal((await request(app).delete(`/api/requests/${r._id}`).set(owner.auth)).status, 403);
    assert.equal((await request(app).delete(`/api/requests/${r._id}`).set(borrower.auth)).status, 204);
    assert.equal(await BorrowRequest.countDocuments(), 0);
  });

  it('dashboard counts lending, borrowing and overdue loans', async () => {
    const r = (await ask(borrower, 1, 2)).body;
    await setStatus(owner, r._id, 'approved');
    await ask(third, 4, 5); // pending incoming
    // An overdue loan: picked up, end date already passed.
    await BorrowRequest.create({
      itemId: item._id, ownerId: owner.user._id, borrowerId: third.user._id,
      startDate: new Date(dateFromToday(-5)), endDate: new Date(dateFromToday(-2)), status: 'picked_up'
    });

    const res = await request(app).get('/api/dashboard').set(owner.auth);
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.counts, { lending: 2, borrowing: 0, overdue: 1, pendingIncoming: 1, listings: 1 });
    assert.equal(res.body.incomingRequests.length, 1);
    assert.equal(res.body.activeLoans.length, 2);
    assert.ok(res.body.activeLoans.some((l) => l.isOverdue && l.direction === 'lending'));

    const theirs = await request(app).get('/api/dashboard').set(borrower.auth);
    assert.equal(theirs.body.counts.borrowing, 1);
  });

  it('availability on a date: approved loans block their days, pending requests do not', async () => {
    const r = (await ask(borrower, 3, 5)).body;
    const onDay = (offset) => request(app).get('/api/items').query({ availableOn: dateFromToday(offset) }).set(third.auth);

    // Only a pending request so far: the item is still available.
    assert.equal((await onDay(4)).body.total, 1);

    await setStatus(owner, r._id, 'approved');
    assert.equal((await onDay(2)).body.total, 1, 'day before the loan: available');
    assert.equal((await onDay(3)).body.total, 0, 'first day of the loan: blocked (inclusive)');
    assert.equal((await onDay(5)).body.total, 0, 'last day of the loan: blocked (inclusive)');
    assert.equal((await onDay(6)).body.total, 1, 'day after the loan: available');

    // The owner switching lending off hides it on every date.
    await request(app).patch(`/api/items/${item._id}`).set(owner.auth).send({ isAvailable: false });
    assert.equal((await onDay(10)).body.total, 0);
  });

  it('an overdue loan blocks the item for every date until it is returned', async () => {
    const overdue = await BorrowRequest.create({
      itemId: item._id, ownerId: owner.user._id, borrowerId: borrower.user._id,
      startDate: new Date(dateFromToday(-5)), endDate: new Date(dateFromToday(-2)), status: 'picked_up'
    });

    const browse = await request(app).get('/api/items').query({ availableOn: dateFromToday(10) }).set(third.auth);
    assert.equal(browse.body.total, 0, 'hidden from "available on" for future dates');

    const blocked = await ask(third, 10, 11);
    assert.equal(blocked.status, 409, 'new requests are refused while it is overdue');
    assert.match(blocked.body.error.message, /overdue/);

    await setStatus(owner, overdue._id, 'returned');
    assert.equal((await ask(third, 10, 11)).status, 201, 'bookable again once returned');
  });

  it('returns JSON 404 for unknown API routes', async () => {
    const res = await request(app).get('/api/nope');
    assert.equal(res.status, 404);
    assert.ok(res.body.error.message);
  });
});
