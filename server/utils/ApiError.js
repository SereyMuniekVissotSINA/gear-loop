// An error the API can safely show to the client, with an HTTP status code.
class ApiError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    if (details) this.details = details;
  }

  static badRequest(message, details) { return new ApiError(400, message, details); }
  static unauthorized(message = 'Please log in to continue.') { return new ApiError(401, message); }
  static forbidden(message = 'You are not allowed to do that.') { return new ApiError(403, message); }
  static notFound(message = 'Not found.') { return new ApiError(404, message); }
  static conflict(message) { return new ApiError(409, message); }
}

module.exports = ApiError;
