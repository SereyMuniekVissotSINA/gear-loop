// Loan dates are calendar days. They are stored as UTC midnight so that
// "2026-11-20" means the same day for every user and every server.
const DAY_MS = 24 * 60 * 60 * 1000;

function startOfTodayUTC(now = new Date()) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

function parseDateOnly(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : date;
}

// Inclusive length: Nov 20 to Nov 22 is a 3-day loan.
function loanLengthDays(start, end) {
  return Math.round((end - start) / DAY_MS) + 1;
}

module.exports = { DAY_MS, startOfTodayUTC, parseDateOnly, loanLengthDays };
