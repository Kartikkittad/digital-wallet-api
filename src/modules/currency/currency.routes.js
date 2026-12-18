const { Router } = require('express');
const validate = require('../../middlewares/validate');
const schemas = require('./currency.validation');
const controller = require('./currency.controller');

// Public: reference data, no login needed
const router = Router();

router.get('/', controller.list);
router.get('/rates', validate(schemas.ratesQuery, 'query'), controller.rates);
router.get('/convert', validate(schemas.convertQuery, 'query'), controller.convert);

module.exports = router;
