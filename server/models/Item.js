const mongoose = require('mongoose');
const { MAX_PHOTOS_PER_ITEM } = require('./Photo');

const CATEGORIES = ['electronics', 'outdoors', 'tools', 'kitchen', 'clothing', 'games', 'sports', 'books', 'other'];
const CONDITIONS = ['new', 'like_new', 'good', 'fair', 'worn'];

const itemSchema = new mongoose.Schema(
  {
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: [true, 'Item name is required'], trim: true, minlength: 2, maxlength: 80 },
    category: { type: String, required: [true, 'Category is required'], enum: CATEGORIES },
    condition: { type: String, enum: CONDITIONS, default: 'good' },
    description: { type: String, trim: true, maxlength: 1000, default: '' },
    // Ordered photo ids (stored in the "photos" collection). The first one is the cover photo.
    photoIds: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Photo' }],
      default: [],
      validate: {
        validator: (ids) => ids.length <= MAX_PHOTOS_PER_ITEM,
        message: `An item can have at most ${MAX_PHOTOS_PER_ITEM} photos`
      }
    },
    maxLoanDays: { type: Number, required: [true, 'Max loan length is required'], min: 1, max: 30 },
    pickupSpot: { type: String, trim: true, maxlength: 100, default: '' },
    isAvailable: { type: Boolean, default: true }
  },
  { timestamps: true }
);

itemSchema.index({ isAvailable: 1, category: 1, createdAt: -1 });

// Public URLs for every photo, plus the cover (first) photo for cards and lists.
itemSchema.virtual('photos').get(function photos() {
  return (this.photoIds || []).map((id) => ({ _id: id, url: `/api/items/${this._id}/photos/${id}` }));
});
itemSchema.virtual('photoUrl').get(function photoUrl() {
  return this.photos[0]?.url ?? null;
});

itemSchema.set('toJSON', {
  virtuals: true,
  versionKey: false,
  transform: (_doc, ret) => {
    delete ret.id;
    return ret;
  }
});

module.exports = mongoose.model('Item', itemSchema);
module.exports.CATEGORIES = CATEGORIES;
module.exports.CONDITIONS = CONDITIONS;
