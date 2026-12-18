const { z } = require('zod');
const { amount, currencyCode } = require('../../utils/validators');

const ratesQuery = z.object({ base: currencyCode.default('USD') });

const convertQuery = z.object({ amount, from: currencyCode, to: currencyCode });

module.exports = { ratesQuery, convertQuery };
