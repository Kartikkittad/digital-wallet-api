const jwt = require('jsonwebtoken');
const { jwt: jwtConfig } = require('../config/env');
const prisma = require('../config/db');
const ApiError = require('../utils/ApiError');

// Verifies "Authorization: Bearer <token>" and attaches the user to req.user.
const authenticate = async (req, res, next) => {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return next(ApiError.unauthorized('Missing or malformed Authorization header'));
  }

  let payload;
  try {
    payload = jwt.verify(token, jwtConfig.secret);
  } catch (err) {
    const message = err.name === 'TokenExpiredError' ? 'Token expired' : 'Invalid token';
    return next(ApiError.unauthorized(message));
  }

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: {
      id: true,
      name: true,
      email: true,
      createdAt: true,
      wallet: { select: { id: true, currency: true } },
    },
  });
  if (!user) return next(ApiError.unauthorized('User no longer exists'));

  req.user = user;
  return next();
};

module.exports = authenticate;
