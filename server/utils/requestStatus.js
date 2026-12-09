// Every allowed request status change, and who may make it, lives here.
// Any change not listed is rejected by the API with 409 Conflict.
const STATUSES = ['pending', 'approved', 'declined', 'picked_up', 'returned'];

// Loans that hold the item for their dates.
const ACTIVE_STATUSES = ['approved', 'picked_up'];

const TRANSITIONS = {
  pending: { approved: ['owner'], declined: ['owner'] },
  approved: { picked_up: ['owner', 'borrower'], declined: ['owner'] },
  picked_up: { returned: ['owner', 'borrower'] },
  declined: {},
  returned: {}
};

function checkTransition(from, to, role) {
  const allowedRoles = TRANSITIONS[from]?.[to];
  if (!allowedRoles) {
    return { ok: false, status: 409, message: `A ${from.replace('_', ' ')} request cannot be changed to ${to.replace('_', ' ')}.` };
  }
  if (!allowedRoles.includes(role)) {
    return { ok: false, status: 403, message: `Only the item's ${allowedRoles.join(' or ')} can mark this request ${to.replace('_', ' ')}.` };
  }
  return { ok: true };
}

module.exports = { STATUSES, ACTIVE_STATUSES, TRANSITIONS, checkTransition };
