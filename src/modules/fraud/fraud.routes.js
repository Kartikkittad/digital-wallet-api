const { Router } = require('express');
const { z } = require('zod');
const authenticate = require('../../middlewares/auth');
const validate = require('../../middlewares/validate');
const controller = require('./fraud.controller');

const pageQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const router = Router();

router.use(authenticate);

router.get('/alerts', validate(pageQuery, 'query'), controller.listAlerts);

module.exports = router;
