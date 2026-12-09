const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const BorrowRequest = require('../models/BorrowRequest');
const Message = require('../models/Message');
const { app, request, startDB, stopDB, clearDB, registerUser, createItem, dateFromToday } = require('./helpers');

describe('Contacting the other person: chat and contact details', () => {
  let owner;
  let borrower;
  let outsider;
  let req; // a pending borrow request from borrower for owner's item

  const say = (user, body) => request(app).post(`/api/requests/${req._id}/messages`).set(user.auth).send({ body });
  const read = (user, after) => request(app).get(`/api/requests/${req._id}/messages`)
    .query(after ? { after } : {}).set(user.auth);
  const unread = async (user) => (await request(app).get('/api/requests/unread-count').set(user.auth)).body.count;

  before(startDB);
  after(stopDB);
  beforeEach(async () => {
    await clearDB();
    owner = await registerUser({ residence: 'Wiest Hall' });
    borrower = await registerUser({ residence: 'Agnew Hall' });
    outsider = await registerUser();
    const item = await createItem(owner);
    req = (await request(app).post('/api/requests').set(borrower.auth).send({
      itemId: item._id, startDate: dateFromToday(1), endDate: dateFromToday(3)
    })).body;
  });

  it('owner and borrower can chat; unread counts update; outsiders cannot see it', async () => {
    const first = await say(borrower, '  Hi! Can I pick it up after 5pm?  ');
    assert.equal(first.status, 201);
    assert.equal(first.body.body, 'Hi! Can I pick it up after 5pm?', 'message is trimmed');
    assert.equal(first.body.senderId, borrower.user._id);

    // The owner has one unread message, both in the menu total and on the request itself.
    assert.equal(await unread(owner), 1);
    assert.equal(await unread(borrower), 0, 'your own messages are never unread');
    const list = await request(app).get('/api/requests?role=received').set(owner.auth);
    assert.equal(list.body.requests[0].unreadMessages, 1);

    // Reading the conversation marks it as read.
    const thread = await read(owner);
    assert.equal(thread.status, 200);
    assert.deepEqual(thread.body.messages.map((m) => m.body), ['Hi! Can I pick it up after 5pm?']);
    assert.equal(await unread(owner), 0);

    // Polling with ?after= only returns newer messages.
    await say(owner, 'Sure, see you at 5:30.');
    const newer = await read(borrower, first.body.createdAt);
    assert.deepEqual(newer.body.messages.map((m) => m.body), ['Sure, see you at 5:30.']);

    // Validation.
    const empty = await say(borrower, '   ');
    assert.equal(empty.status, 400);
    assert.equal(empty.body.error.details[0].field, 'body');
    const tooLong = await say(borrower, 'x'.repeat(1001));
    assert.equal(tooLong.status, 400);
    const badAfter = await read(owner, 'yesterday');
    assert.equal(badAfter.status, 400);

    // Someone who is not part of the request gets 404 (it is hidden), and no login gets 401.
    assert.equal((await say(outsider, 'hello')).status, 404);
    assert.equal((await read(outsider)).status, 404);
    assert.equal((await request(app).get(`/api/requests/${req._id}`).set(outsider.auth)).status, 404);
    assert.equal((await request(app).get(`/api/requests/${req._id}/messages`)).status, 401);
    assert.equal(await Message.countDocuments(), 2);
  });

  it('shares email addresses only once the loan is approved, and closes the chat if declined', async () => {
    // Pending: names and residences only.
    const pending = await request(app).get(`/api/requests/${req._id}`).set(owner.auth);
    assert.equal(pending.status, 200);
    assert.equal(pending.body.role, 'owner');
    assert.equal(pending.body.request.borrowerId.residence, 'Agnew Hall');
    assert.equal(pending.body.request.borrowerId.email, undefined);
    assert.equal(pending.body.request.chatOpen, true);

    // Approved: the lender can see how to reach the borrower (e.g. for an overdue item), and vice versa.
    const approved = await request(app).patch(`/api/requests/${req._id}`).set(owner.auth).send({ status: 'approved' });
    assert.equal(approved.body.request.borrowerId.email, borrower.user.email);
    const asBorrower = await request(app).get(`/api/requests/${req._id}`).set(borrower.auth);
    assert.equal(asBorrower.body.request.ownerId.email, owner.user.email);
    const dashboard = await request(app).get('/api/dashboard').set(owner.auth);
    assert.equal(dashboard.body.activeLoans[0].borrowerId.email, borrower.user.email);

    // Declined: no emails, and no new messages.
    await BorrowRequest.updateOne({ _id: req._id }, { status: 'declined' });
    const declined = await request(app).get(`/api/requests/${req._id}`).set(borrower.auth);
    assert.equal(declined.body.request.ownerId.email, undefined);
    assert.equal(declined.body.request.chatOpen, false);
    const closed = await say(borrower, 'Why?');
    assert.equal(closed.status, 409);
  });
});
