const mongoose = require('mongoose');

const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_PHOTOS_PER_ITEM = 5;

// Item photos live in their own collection so an item document stays small
// (MongoDB documents are limited to 16 MB) and photos load only when an <img> asks.
const photoSchema = new mongoose.Schema(
  {
    itemId: { type: mongoose.Schema.Types.ObjectId, ref: 'Item', required: true, index: true },
    data: { type: Buffer, required: true },
    contentType: { type: String, enum: PHOTO_TYPES, required: true },
    size: { type: Number, required: true }
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

module.exports = mongoose.model('Photo', photoSchema);
module.exports.PHOTO_TYPES = PHOTO_TYPES;
module.exports.MAX_PHOTOS_PER_ITEM = MAX_PHOTOS_PER_ITEM;
