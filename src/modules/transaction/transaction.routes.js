const { Router } = require('express');
const authenticate = require('../../middlewares/auth');
const validate = require('../../middlewares/validate');
const schemas = require('./transaction.validation');
const controller = require('./transaction.controller');

const router = Router();

router.use(authenticate);

router.post('/deposit', validate(schemas.deposit), controller.deposit);
router.post('/withdraw', validate(schemas.withdraw), controller.withdraw);
router.post('/transfer', validate(schemas.transfer), controller.transfer);

module.exports = router;
