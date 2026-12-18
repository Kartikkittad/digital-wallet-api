const jwt = require('jsonwebtoken');
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');
const { slowDown } = require('express-slow-down');
const { jwt: jwtConfig, rateLimit: config } = require('../config/env');

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

/**
 * Decides who a request counts against: the user id from a valid JWT, otherwise the
 * client IP. Only the signature is checked (no DB lookup), so this stays cheap; the
 * real authentication still happens in the auth middleware.
 */
const identifyClient = (req, res, next) => {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  if (scheme === 'Bearer' && token) {
    try {
      const { sub } = jwt.verify(token, jwtConfig.secret);
      req.rateLimitKey = `user:${sub}`;
      req.rateLimitScope = 'user';
      return next();
    } catch {
      // invalid or expired token: fall through to IP
    }
  }
  // ipKeyGenerator groups IPv6 addresses by subnet so one client can't rotate addresses
  req.rateLimitKey = `ip:${ipKeyGenerator(req.ip)}`;
  req.rateLimitScope = 'ip';
  return next();
};

const keyGenerator = (req) => req.rateLimitKey;

const describeWindow = (ms) => {
  if (ms % HOUR === 0) return ms === HOUR ? '1 hour' : `${ms / HOUR} hours`;
  return ms === MINUTE ? '1 minute' : `${ms / MINUTE} minutes`;
};

const describeWait = (seconds) =>
  seconds < 120 ? `${seconds} seconds` : `${Math.ceil(seconds / 60)} minutes`;

// 429 in the API's usual error format
const limitHandler = (name) => (req, res, next, options) => {
  const retryAfterSeconds = Math.max(
    1,
    Math.ceil((req.rateLimit.resetTime.getTime() - Date.now()) / 1000),
  );
  const window = describeWindow(options.windowMs);
  res.status(options.statusCode).json({
    success: false,
    code: 'RATE_LIMIT_EXCEEDED',
    message: `Too many requests: limit is ${req.rateLimit.limit} per ${window}. Try again in ${describeWait(retryAfterSeconds)}.`,
    meta: {
      limiter: name,
      scope: name === 'auth' ? 'ip' : req.rateLimitScope,
      limit: req.rateLimit.limit,
      window,
      retryAfterSeconds,
      resetsAt: req.rateLimit.resetTime,
    },
  });
};

const limiter = (name, { windowMs, limit, key = keyGenerator }) =>
  rateLimit({
    windowMs,
    limit,
    keyGenerator: key,
    standardHeaders: 'draft-6', // RateLimit-Limit, RateLimit-Remaining, RateLimit-Reset, Retry-After
    legacyHeaders: false,
    handler: limitHandler(name),
  });

// Throttling: gradually delay requests above throttleAfter per minute, before the hard limit
const throttle = slowDown({
  windowMs: MINUTE,
  delayAfter: config.throttleAfter,
  delayMs: (used) => (used - config.throttleAfter) * config.throttleStepMs,
  maxDelayMs: config.throttleMaxDelayMs,
  keyGenerator,
});

// Tells the client it was slowed down (runs after the delay has happened)
const exposeDelay = (req, res, next) => {
  if (req.slowDown?.delay > 0) res.setHeader('X-Throttle-Delay-Ms', String(req.slowDown.delay));
  next();
};

const skip = (req, res, next) => next();

// Applied to every /api route: per user (or per IP when not logged in)
const apiRateLimit = config.enabled
  ? [
      identifyClient,
      limiter('perHour', { windowMs: HOUR, limit: config.perHour }),
      limiter('perMinute', { windowMs: MINUTE, limit: config.perMinute }),
      throttle,
      exposeDelay,
    ]
  : [skip];

// Login and register: stricter, always per IP (there is no user yet), against password guessing
const authRateLimit = config.enabled
  ? limiter('auth', {
      windowMs: config.authWindowMinutes * MINUTE,
      limit: config.authMax,
      key: (req) => `auth:${ipKeyGenerator(req.ip)}`,
    })
  : skip;

module.exports = { apiRateLimit, authRateLimit };
