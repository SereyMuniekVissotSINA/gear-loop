const mongoose = require('mongoose');
const { STATUSES, ACTIVE_STATUSES } = require('../utils/requestStatus');
const { startOfTodayUTC } = require('../utils/dates');

const requestSchema = new mongoose.Schema(
  {
    itemId: { type: mongoose.Schema.Types.ObjectId, ref: 'Item', required: true },
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    borrowerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    startDate: { type: Date, required: true },
    endDate: {
      type: Date,
      required: true,
      validate: {
        validator(value) { return !this.startDate || value >= this.startDate; },
        message: 'End date must be on or after the start date'
      }
    },
    message: { type: String, trim: true, maxlength: 500, default: '' },
    status: { type: String, enum: STATUSES, default: 'pending' },
    pickedUpAt: Date,
    returnedAt: Date,
    // When each side last read the chat; newer messages from the other side are "unread".
    ownerReadAt: { type: Date, default: null },
    borrowerReadAt: { type: Date, default: null }
  },
  { timestamps: true }
);

requestSchema.index({ itemId: 1, status: 1, startDate: 1, endDate: 1 });
requestSchema.index({ ownerId: 1, status: 1 });
requestSchema.index({ borrowerId: 1, status: 1 });

// A loan is overdue when its end date has passed and it is still not returned.
requestSchema.virtual('isOverdue').get(function isOverdue() {
  return ACTIVE_STATUSES.includes(this.status) && this.endDate < startOfTodayUTC();
});

requestSchema.set('toJSON', {
  virtuals: true,
  versionKey: false,
  transform: (_doc, ret) => {
    delete ret.id;
    delete ret.ownerReadAt;
    delete ret.borrowerReadAt;
    return ret;
  }
});

// Stored in the "requests" collection, as in the proposal's data model.
module.exports = mongoose.model('BorrowRequest', requestSchema, 'requests');
