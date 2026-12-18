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

const isoDate = (label) =>
  z
    .string()
    .trim()
    .refine((d) => !Number.isNaN(Date.parse(d)), `${label} must be a valid date, e.g. 2026-12-18`);

const listQuery = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    type: z.enum(['CREDIT', 'DEBIT']).optional(),
    category: z.enum(['DEPOSIT', 'WITHDRAWAL', 'TRANSFER_IN', 'TRANSFER_OUT']).optional(),
    from: isoDate('from').optional(),
    to: isoDate('to').optional(),
    sort: z.enum(['asc', 'desc']).default('desc'),
  })
  .transform((q) => ({
    ...q,
    from: q.from ? new Date(q.from) : undefined,
    to: q.to ? new Date(q.to) : undefined,
    rawTo: q.to,
  }))
  .refine((q) => !q.from || !q.to || q.from <= q.to, {
    message: '"from" must be before "to"',
    path: ['from'],
  });

const idParam = z.object({ id: z.uuid('Invalid transaction id') });

module.exports = { deposit, withdraw, transfer, listQuery, idParam, MAX_AMOUNT };
