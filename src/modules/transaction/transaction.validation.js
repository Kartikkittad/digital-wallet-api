const { z } = require('zod');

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

const description = z.string().trim().max(255).optional();

const deposit = z.object({ amount, description });
const withdraw = z.object({ amount, description });
const transfer = z.object({
  recipientEmail: z.string().trim().toLowerCase().pipe(z.email('Invalid email')),
  amount,
  description,
});

module.exports = { deposit, withdraw, transfer, MAX_AMOUNT };
