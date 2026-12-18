require('dotenv').config({ quiet: true });

const required = ['DATABASE_URL', 'JWT_SECRET'];
const missing = required.filter((key) => !process.env[key]);
if (missing.length) {
  throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
}

const positive = (key, fallback) => {
  const value = Number(process.env[key]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
};

module.exports = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 3000,
  jwt: {
    secret: process.env.JWT_SECRET,
    expiresIn: process.env.JWT_EXPIRES_IN || '1d',
  },
  bcryptSaltRounds: Number(process.env.BCRYPT_SALT_ROUNDS) || 10,
  exchangeRates: {
    // "live" fetches from apiUrl (falls back to built-in rates on failure); "static" never calls out
    provider: process.env.EXCHANGE_RATE_PROVIDER === 'static' ? 'static' : 'live',
    apiUrl: process.env.EXCHANGE_RATE_API_URL || 'https://open.er-api.com/v6/latest/USD',
    cacheTtlMs: (Number(process.env.EXCHANGE_RATE_CACHE_MINUTES) || 60) * 60 * 1000,
    timeoutMs: 5000,
  },
  rateLimit: {
    enabled: process.env.RATE_LIMIT_ENABLED !== 'false',
    perMinute: positive('RATE_LIMIT_PER_MINUTE', 60),
    perHour: positive('RATE_LIMIT_PER_HOUR', 1000),
    // Throttling: after this many requests in a minute, each extra request is delayed
    throttleAfter: positive('THROTTLE_AFTER_PER_MINUTE', 30),
    throttleStepMs: positive('THROTTLE_DELAY_STEP_MS', 250),
    throttleMaxDelayMs: positive('THROTTLE_MAX_DELAY_MS', 3000),
    // Login and register, per IP
    authMax: positive('AUTH_RATE_LIMIT', 20),
    authWindowMinutes: positive('AUTH_RATE_LIMIT_WINDOW_MINUTES', 15),
  },
  // Set to the number of proxies in front of the app (e.g. 1 behind Nginx) so req.ip is the client's
  trustProxy: Number(process.env.TRUST_PROXY) || 0,
};
