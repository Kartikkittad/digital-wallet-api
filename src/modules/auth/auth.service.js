const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const prisma = require('../../config/db');
const { jwt: jwtConfig, bcryptSaltRounds } = require('../../config/env');
const ApiError = require('../../utils/ApiError');

const publicUser = {
  id: true,
  name: true,
  email: true,
  createdAt: true,
  wallet: { select: { id: true, currency: true } },
};

const signToken = (user) =>
  jwt.sign({ sub: user.id, email: user.email }, jwtConfig.secret, {
    expiresIn: jwtConfig.expiresIn,
  });

const register = async ({ name, email, password, currency }) => {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) throw ApiError.conflict('Email is already registered');

  const hashed = await bcrypt.hash(password, bcryptSaltRounds);
  try {
    // Nested create runs in one transaction: a user is never left without a wallet
    const user = await prisma.user.create({
      data: { name, email, password: hashed, wallet: { create: { currency } } },
      select: publicUser,
    });
    return { user, token: signToken(user) };
  } catch (err) {
    // Unique constraint race: two registrations with the same email at once
    if (err.code === 'P2002') throw ApiError.conflict('Email is already registered');
    throw err;
  }
};

const login = async ({ email, password }) => {
  const user = await prisma.user.findUnique({
    where: { email },
    include: { wallet: { select: { id: true, currency: true } } },
  });
  // Same message for unknown email and wrong password, so emails can't be probed
  const valid = user && (await bcrypt.compare(password, user.password));
  if (!valid) throw ApiError.unauthorized('Invalid email or password');

  const { password: _omit, updatedAt: _u, ...safeUser } = user;
  return { user: safeUser, token: signToken(user) };
};

module.exports = { register, login };
