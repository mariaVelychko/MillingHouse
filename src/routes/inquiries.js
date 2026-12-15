const express = require('express');
const { createLimiter } = require('../services/inquiryLogic');

module.exports = function inquiriesRoutes(inquiries, { limiter = createLimiter() } = {}) {
  const router = express.Router();
  router.post('/', async (req, res, next) => {
    try {
      if (req.body?.website) return res.status(201).json({ ok: true });
      if (!limiter(req.ip)) return res.status(429).json({ error: 'Забагато запитів. Спробуйте пізніше.' });
      const { errors } = await inquiries.createInquiry(req.body);
      if (errors) return res.status(400).json({ errors });
      res.status(201).json({ ok: true });
    } catch (e) { next(e); }
  });
  return router;
};
