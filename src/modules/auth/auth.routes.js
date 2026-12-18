const { Router } = require('express');
const validate = require('../../middlewares/validate');
const authenticate = require('../../middlewares/auth');
const schemas = require('./auth.validation');
const controller = require('./auth.controller');

const router = Router();

router.post('/register', validate(schemas.register), controller.register);
router.post('/login', validate(schemas.login), controller.login);
router.get('/me', authenticate, controller.me);

module.exports = router;
