const mongoose = require('mongoose');

const EDU_EMAIL = /^[^\s@]+@[^\s@]+\.edu$/i;

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Name is required'], trim: true, minlength: 2, maxlength: 60 },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [EDU_EMAIL, 'Use your campus (.edu) email address']
    },
    // Never returned by queries unless explicitly selected with +passwordHash.
    passwordHash: { type: String, required: true, select: false },
    residence: { type: String, trim: true, maxlength: 80, default: '' }
  },
  { timestamps: true }
);

userSchema.set('toJSON', {
  versionKey: false,
  transform: (_doc, ret) => {
    delete ret.passwordHash;
    return ret;
  }
});

module.exports = mongoose.model('User', userSchema);
module.exports.EDU_EMAIL = EDU_EMAIL;
