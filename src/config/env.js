require('dotenv').config({ quiet: true });

const required = ['DATABASE_URL', 'JWT_SECRET'];
const missing = required.filter((key) => !process.env[key]);
if (missing.length) {
  throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
}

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
};
