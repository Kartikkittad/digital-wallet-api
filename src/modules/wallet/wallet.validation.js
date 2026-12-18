const { z } = require('zod');
const { currencyCode } = require('../../utils/validators');

const changeCurrency = z.object({ currency: currencyCode });

module.exports = { changeCurrency };
