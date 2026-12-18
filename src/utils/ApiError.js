class ApiError extends Error {
  // code: machine-readable reason (e.g. DAILY_LIMIT_EXCEEDED); meta: extra data for the client
  constructor(statusCode, message, details, { code, meta } = {}) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
    this.code = code;
    this.meta = meta;
  }

  static badRequest(message, details) {
    return new ApiError(400, message, details);
  }

  static unauthorized(message = 'Unauthorized') {
    return new ApiError(401, message);
  }

  static forbidden(message = 'Forbidden') {
    return new ApiError(403, message);
  }

  static notFound(message = 'Not found') {
    return new ApiError(404, message);
  }

  static conflict(message) {
    return new ApiError(409, message);
  }
}

module.exports = ApiError;
