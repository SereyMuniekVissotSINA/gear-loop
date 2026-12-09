const multer = require('multer');
const ApiError = require('../utils/ApiError');
const { sniffImageType } = require('../utils/imageType');
const { PHOTO_TYPES, MAX_PHOTOS_PER_ITEM } = require('../models/Photo');

const MAX_BYTES = 2 * 1024 * 1024;

function photoError(message) {
  return ApiError.badRequest(message, [{ field: 'photos', message }]);
}

// Keeps uploads in memory; the controller saves them in the photos collection.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BYTES, files: MAX_PHOTOS_PER_ITEM },
  fileFilter: (_req, file, cb) => {
    if (PHOTO_TYPES.includes(file.mimetype)) return cb(null, true);
    cb(photoError('Photos must be JPEG, PNG or WebP images.'));
  }
});

// Checks each file's real type from its first bytes (see utils/imageType.js).
function verifyImages(req, _res, next) {
  for (const file of req.files || []) {
    const actual = sniffImageType(file.buffer);
    if (!actual) return next(photoError(`"${file.originalname}" is not a valid JPEG, PNG or WebP image.`));
    file.mimetype = actual;
  }
  next();
}

// Accepts up to 5 files in the "photos" field of a multipart form.
const photoUpload = [upload.array('photos', MAX_PHOTOS_PER_ITEM), verifyImages];

module.exports = { photoUpload, sniffImageType, MAX_BYTES };
