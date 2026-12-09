const mongoose = require('mongoose');
const multer = require('multer');
const ApiError = require('../utils/ApiError');

function notFound(req, _res, next) {
  next(ApiError.notFound(`No API route for ${req.method} ${req.originalUrl}`));
}

// Turns every error into JSON: { error: { message, details? } }.
// Unexpected errors are logged on the server and never leaked to the client.
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, _next) {
  let error = err;

  if (err instanceof mongoose.Error.ValidationError) {
    const details = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
    error = ApiError.badRequest('Please fix the highlighted fields.', details);
  } else if (err instanceof mongoose.Error.CastError) {
    error = ApiError.badRequest(`Invalid ${err.path === '_id' ? 'id' : err.path}.`);
  } else if (err?.code === 11000) {
    const field = Object.keys(err.keyValue || {})[0] || 'value';
    error = ApiError.conflict(field === 'email' ? 'An account with this email already exists.' : `That ${field} is already taken.`);
  } else if (err instanceof multer.MulterError) {
    const message = err.code === 'LIMIT_FILE_SIZE' ? 'Each photo must be 2 MB or smaller.'
      : ['LIMIT_FILE_COUNT', 'LIMIT_UNEXPECTED_FILE'].includes(err.code) ? 'You can upload up to 5 photos per item.'
        : `Upload error: ${err.message}`;
    error = new ApiError(err.code === 'LIMIT_FILE_SIZE' ? 413 : 400, message, [{ field: 'photos', message }]);
  } else if (err?.type === 'entity.parse.failed') {
    error = ApiError.badRequest('Request body is not valid JSON.');
  } else if (err?.type === 'entity.too.large') {
    error = new ApiError(413, 'Request body is too large.');
  }

  if (!(error instanceof ApiError)) {
    console.error(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl}`, err);
    error = new ApiError(500, 'Something went wrong on our end. Please try again.');
  }

  const body = { error: { message: error.message } };
  if (error.details) body.error.details = error.details;
  res.status(error.status).json(body);
}

module.exports = { notFound, errorHandler };
