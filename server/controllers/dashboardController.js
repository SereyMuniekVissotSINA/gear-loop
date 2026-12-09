const Item = require('../models/Item');
const BorrowRequest = require('../models/BorrowRequest');
const { ACTIVE_STATUSES } = require('../utils/requestStatus');
const { startOfTodayUTC } = require('../utils/dates');

const POPULATE = [
  { path: 'itemId', select: 'name category photoIds pickupSpot' },
  { path: 'ownerId', select: 'name residence' },
  { path: 'borrowerId', select: 'name residence' }
];

// GET /api/dashboard
async function getDashboard(req, res) {
  const me = req.user._id;
  const today = startOfTodayUTC();

  // Counts come from one aggregation over my active loans in both directions.
  const [countsResult, pendingIncoming, listings, incomingRequests, loans] = await Promise.all([
    BorrowRequest.aggregate([
      { $match: { status: { $in: ACTIVE_STATUSES }, $or: [{ ownerId: me }, { borrowerId: me }] } },
      {
        $group: {
          _id: null,
          lending: { $sum: { $cond: [{ $eq: ['$ownerId', me] }, 1, 0] } },
          borrowing: { $sum: { $cond: [{ $eq: ['$borrowerId', me] }, 1, 0] } },
          overdue: { $sum: { $cond: [{ $lt: ['$endDate', today] }, 1, 0] } }
        }
      }
    ]),
    BorrowRequest.countDocuments({ ownerId: me, status: 'pending' }),
    Item.countDocuments({ ownerId: me }),
    BorrowRequest.find({ ownerId: me, status: 'pending' }).sort({ startDate: 1 }).populate(POPULATE),
    BorrowRequest.find({ status: { $in: ACTIVE_STATUSES }, $or: [{ ownerId: me }, { borrowerId: me }] })
      .sort({ endDate: 1 }).populate(POPULATE)
  ]);

  const { lending = 0, borrowing = 0, overdue = 0 } = countsResult[0] || {};
  const activeLoans = loans.map((loan) => ({
    ...loan.toJSON(),
    direction: loan.ownerId._id.equals(me) ? 'lending' : 'borrowing'
  }));

  res.json({
    counts: { lending, borrowing, overdue, pendingIncoming, listings },
    incomingRequests,
    activeLoans
  });
}

module.exports = { getDashboard };
