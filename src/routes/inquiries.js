const express = require('express');
const { createLimiter } = require('../services/inquiryLogic');

// Публічна відправка запиту. Захист від спаму: приховане поле-пастка `website`
// (боти його заповнюють) і ліміт запитів з однієї адреси.
module.exports = function inquiriesRoutes(inquiries, { limiter = createLimiter() } = {}) {
  const router = express.Router();
  router.post('/', async (req, res, next) => {
    try {
      if (req.body?.website) return res.status(201).json({ ok: true }); // бот: вдаємо успіх, нічого не зберігаємо
      if (!limiter(req.ip)) return res.status(429).json({ error: 'Забагато запитів. Спробуйте пізніше.' });
      const { errors } = await inquiries.createInquiry(req.body);
      if (errors) return res.status(400).json({ errors });
      res.status(201).json({ ok: true });
    } catch (e) { next(e); }
  });
  return router;
};
