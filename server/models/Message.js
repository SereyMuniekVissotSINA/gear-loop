const mongoose = require('mongoose');

// One chat message between the owner and the borrower of a borrow request.
const messageSchema = new mongoose.Schema(
  {
    requestId: { type: mongoose.Schema.Types.ObjectId, ref: 'BorrowRequest', required: true },
    senderId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    body: {
      type: String,
      required: [true, 'Write a message'],
      trim: true,
      maxlength: [1000, 'Messages must be 1000 characters or fewer']
    }
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

// The thread for a request, oldest first; also used for "messages after X" polling.
messageSchema.index({ requestId: 1, createdAt: 1 });

messageSchema.set('toJSON', { versionKey: false });

module.exports = mongoose.model('Message', messageSchema);
