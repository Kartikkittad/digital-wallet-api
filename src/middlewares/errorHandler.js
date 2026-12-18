const ApiError = require('../utils/ApiError');
const { nodeEnv } = require('../config/env');

const notFound = (req, res, next) => {
  next(ApiError.notFound(`Route ${req.method} ${req.originalUrl} not found`));
};

// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  // Malformed JSON body
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ success: false, message: 'Invalid JSON body' });
  }

  const statusCode = err instanceof ApiError ? err.statusCode : 500;
  if (statusCode === 500) console.error(err);

  const body = {
    success: false,
    message: statusCode === 500 ? 'Internal server error' : err.message,
  };
  if (err.code) body.code = err.code;
  if (err.details) body.details = err.details;
  if (err.meta) body.meta = err.meta;
  if (statusCode === 500 && nodeEnv === 'development') body.stack = err.stack;

  return res.status(statusCode).json(body);
};

module.exports = { notFound, errorHandler };
