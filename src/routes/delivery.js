const express = require('express');

// Довідник Нової пошти для форми оформлення. Без ключа status повертає enabled: false,
// і клієнт показує звичайні поля для ручного введення.
module.exports = function deliveryRoutes(np) {
  const router = express.Router();
  const guard = handler => async (req, res, next) => {
    if (!np.enabled) return res.status(503).json({ error: 'Довідник Нової пошти недоступний.' });
    try { await handler(req, res); } catch (e) {
      console.error(e.message);
      res.status(502).json({ error: 'Нова пошта не відповідає. Спробуйте пізніше.' });
    }
  };
  const text = value => (typeof value === 'string' ? value.trim().slice(0, 100) : '');

  router.get('/status', (req, res) => res.json({ enabled: np.enabled }));

  router.get('/cities', guard(async (req, res) => {
    const q = text(req.query.q);
    if (q.length < 2) return res.json([]);
    res.json(await np.searchCities(q));
  }));

  router.get('/warehouses', guard(async (req, res) => {
    const cityRef = text(req.query.cityRef);
    if (!/^[0-9a-f-]{36}$/i.test(cityRef)) return res.status(400).json({ error: 'Некоректне місто.' });
    res.json(await np.getWarehouses(cityRef, text(req.query.q)));
  }));

  return router;
};
