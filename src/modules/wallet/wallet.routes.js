const { Router } = require('express');
const authenticate = require('../../middlewares/auth');
const validate = require('../../middlewares/validate');
const schemas = require('./wallet.validation');
const controller = require('./wallet.controller');
const fraudController = require('../fraud/fraud.controller');

const router = Router();

router.use(authenticate);

router.get('/', controller.getWallet);
router.get('/balance', controller.getBalance);
router.get('/limits', fraudController.getLimits);
router.patch('/currency', validate(schemas.changeCurrency), controller.changeCurrency);

module.exports = router;
