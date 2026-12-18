const { Router } = require('express');
const validate = require('../../middlewares/validate');
const authenticate = require('../../middlewares/auth');
const { authRateLimit } = require('../../middlewares/rateLimiter');
const schemas = require('./auth.validation');
const controller = require('./auth.controller');

const router = Router();

router.post('/register', authRateLimit, validate(schemas.register), controller.register);
router.post('/login', authRateLimit, validate(schemas.login), controller.login);
router.get('/me', authenticate, controller.me);

module.exports = router;
