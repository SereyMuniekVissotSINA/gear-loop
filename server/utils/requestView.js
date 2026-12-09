// How borrow requests are sent to the client: who they involve, what contact details each
// side may see, and how many chat messages are unread.
const Message = require('../models/Message');

const POPULATE = [
  { path: 'itemId', select: 'name category photoIds pickupSpot' },
  { path: 'ownerId', select: 'name residence email' },
  { path: 'borrowerId', select: 'name residence email' }
];

// Once the owner has approved a request, both sides can see each other's campus email
// (to arrange pickup, or to chase an overdue item). Before that, and after a decline,
// emails stay private; the in-app chat works in every status but declined.
const CONTACT_STATUSES = ['approved', 'picked_up', 'returned'];
const CHAT_CLOSED_STATUSES = ['declined'];

const idOf = (ref) => (ref && ref._id ? ref._id : ref);

function roleOf(request, userId) {
  if (idOf(request.ownerId)?.equals(userId)) return 'owner';
  if (idOf(request.borrowerId)?.equals(userId)) return 'borrower';
  return null;
}

/** Map of requestId -> number of messages from the other side that I have not read yet. */
async function unreadCounts(requests, me) {
  const counts = new Map();
  if (!requests.length) return counts;
  const clauses = requests.map((r) => {
    const readAt = roleOf(r, me) === 'owner' ? r.ownerReadAt : r.borrowerReadAt;
    return { requestId: r._id, ...(readAt ? { createdAt: { $gt: readAt } } : {}) };
  });
  const rows = await Message.aggregate([
    { $match: { senderId: { $ne: me }, $or: clauses } },
    { $group: { _id: '$requestId', count: { $sum: 1 } } }
  ]);
  for (const row of rows) counts.set(String(row._id), row.count);
  return counts;
}

function present(request, me, unread = 0) {
  const json = request.toJSON();
  if (!CONTACT_STATUSES.includes(request.status)) {
    if (json.ownerId && typeof json.ownerId === 'object') delete json.ownerId.email;
    if (json.borrowerId && typeof json.borrowerId === 'object') delete json.borrowerId.email;
  }
  json.unreadMessages = unread;
  json.chatOpen = !CHAT_CLOSED_STATUSES.includes(request.status);
  return json;
}

/** Populated request documents -> JSON for `me`, with contact rules and unread counts applied. */
async function presentAll(requests, me) {
  const counts = await unreadCounts(requests, me);
  return requests.map((r) => present(r, me, counts.get(String(r._id)) ?? 0));
}

module.exports = { POPULATE, CONTACT_STATUSES, CHAT_CLOSED_STATUSES, roleOf, unreadCounts, present, presentAll };
