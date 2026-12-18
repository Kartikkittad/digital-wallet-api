const { z } = require('zod');
const { CURRENCY_CODES } = require('../config/currencies');

const MAX_AMOUNT = 1000000;

// Accepts 100, 100.5, "100.50". Rejects 0, negatives, more than 2 decimals and
// anything over MAX_AMOUNT. Returns a normalised string for exact Decimal math.
const amount = z
  .union([z.number(), z.string().trim()], { error: 'Amount is required' })
  .transform((v) => String(v))
  .refine((v) => /^\d+(\.\d{1,2})?$/.test(v), {
    message: 'Amount must be a positive number with at most 2 decimals',
    abort: true, // skip the numeric checks below when the format is wrong
  })
  .refine((v) => Number(v) > 0, 'Amount must be greater than 0')
  .refine((v) => Number(v) <= MAX_AMOUNT, `Amount cannot exceed ${MAX_AMOUNT}`);

// Accepts "inr" or "INR"; only supported codes pass.
const currencyCode = z
  .string({ error: 'Currency is required' })
  .trim()
  .toUpperCase()
  .pipe(z.enum(CURRENCY_CODES, { error: `Currency must be one of: ${CURRENCY_CODES.join(', ')}` }));

module.exports = { amount, currencyCode, MAX_AMOUNT };
