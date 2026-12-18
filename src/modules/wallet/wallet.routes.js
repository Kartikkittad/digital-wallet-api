const { Router } = require('express');
const authenticate = require('../../middlewares/auth');
const controller = require('./wallet.controller');

const router = Router();

router.use(authenticate);

router.get('/', controller.getWallet);
router.get('/balance', controller.getBalance);

module.exports = router;
