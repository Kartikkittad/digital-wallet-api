const { z } = require('zod');
const { currencyCode } = require('../../utils/validators');
const { DEFAULT_CURRENCY } = require('../../config/currencies');

const register = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  email: z.string().trim().toLowerCase().pipe(z.email('Invalid email')),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(72, 'Password must be at most 72 characters')
    .regex(/[A-Za-z]/, 'Password must contain a letter')
    .regex(/[0-9]/, 'Password must contain a number'),
  // Default currency of the user's wallet
  currency: currencyCode.default(DEFAULT_CURRENCY),
});

const login = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email('Invalid email')),
  password: z.string().min(1, 'Password is required'),
});

module.exports = { register, login };
