// The single rule for "is this item free on these dates?", used by the Browse
// "available on" filter, by new borrow requests, and by approvals.
//
// An item is NOT available for the calendar days start..end (inclusive) when:
//   1. the owner has switched it off (item.isAvailable === false; checked by callers), or
//   2. an approved or picked-up loan overlaps those days, or
//   3. a loan is overdue (picked up, end date passed, not returned): the item is
//      still out, so it is blocked for every date until it is marked returned.
// Pending, declined and returned requests never block dates.
const { ACTIVE_STATUSES } = require('./requestStatus');
const { startOfTodayUTC } = require('./dates');

// Mongo filter for loans that block the item for start..end.
function blockingLoansFilter(start, end, today = startOfTodayUTC()) {
  return {
    $or: [
      // Rule 2: two inclusive ranges overlap when each starts on or before the other ends.
      { status: { $in: ACTIVE_STATUSES }, startDate: { $lte: end }, endDate: { $gte: start } },
      // Rule 3: still out past its due date.
      { status: 'picked_up', endDate: { $lt: today } }
    ]
  };
}

module.exports = { blockingLoansFilter };
