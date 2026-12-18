const { Prisma } = require('@prisma/client');
const currencyService = require('./currency.service');
const { formatAmount } = require('../../utils/money');

const list = (req, res) => {
  res.json({ success: true, data: { currencies: currencyService.listCurrencies() } });
};

const rates = async (req, res) => {
  const data = await currencyService.getRates(req.validated.query.base);
  res.json({ success: true, data });
};

const convert = async (req, res) => {
  const { amount, from, to } = req.validated.query;
  const result = await currencyService.convert(amount, from, to);
  res.json({
    success: true,
    data: {
      from: { currency: from, amount: formatAmount(new Prisma.Decimal(amount)) },
      to: { currency: to, amount: formatAmount(result.amount) },
      rate: result.rate ? result.rate.toString() : '1',
      source: result.source,
      ratesUpdatedAt: result.ratesUpdatedAt,
    },
  });
};

module.exports = { list, rates, convert };
