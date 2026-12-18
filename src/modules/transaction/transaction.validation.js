const { z } = require('zod');
const { amount, currencyCode, MAX_AMOUNT } = require('../../utils/validators');

const description = z.string().trim().max(255).optional();

// "currency" is the currency the amount is given in; it defaults to the wallet's
// own currency and is converted when different.
const deposit = z.object({ amount, currency: currencyCode.optional(), description });
const withdraw = z.object({ amount, currency: currencyCode.optional(), description });
const transfer = z.object({
  recipientEmail: z.string().trim().toLowerCase().pipe(z.email('Invalid email')),
  amount,
  currency: currencyCode.optional(),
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
    category: z
      .enum(['DEPOSIT', 'WITHDRAWAL', 'TRANSFER_IN', 'TRANSFER_OUT', 'CURRENCY_CONVERSION'])
      .optional(),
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
