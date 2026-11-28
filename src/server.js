require('dotenv').config();
const path = require('path');
const fs = require('fs');
const express = require('express');

const CLIENT_DIST = path.join(__dirname, '..', 'client', 'dist');

// Фабрика застосунку: каталог передається ззовні, тому сервер легко тестувати без БД
function createApp(catalog, { orders, payments, inquiries, delivery, admin, clientDist = CLIENT_DIST } = {}) {
  const app = express();
  app.use(express.json());

  // Усі дані для React-клієнта одним запитом: товари, категорії, зображення, контент
  app.get('/api/site', async (req, res, next) => {
    try { res.json(await catalog.buildSiteFixtures()); } catch (e) { next(e); }
  });
  app.use('/api', require('./routes/api')(catalog));
  if (orders) app.use('/api/orders', require('./routes/orders')(orders, payments));
  if (delivery) app.use('/api/delivery', require('./routes/delivery')(delivery));
  if (inquiries) app.use('/api/inquiries', require('./routes/inquiries')(inquiries));
  if (payments) {
    // Серверний виклик LiqPay (форма application/x-www-form-urlencoded з data і signature)
    app.post('/api/payments/liqpay/callback', express.urlencoded({ extended: false }), async (req, res, next) => {
      try {
        const result = await payments.handleCallback(req.body?.data, req.body?.signature);
        res.status(result.invalid ? 400 : 200).json(result);
      } catch (e) { next(e); }
    });
  }
  if (admin) app.use('/api/admin', require('./routes/admin')(admin.auth, admin.service));
  app.use('/api', (req, res) => res.status(404).json({ error: 'Не знайдено' }));

  // Стилі, шрифти й зображення (спільні для React-клієнта)
  app.use(express.static(path.join(__dirname, 'public')));

  // Зібраний React (npm run build у client/). Будь-який інший GET віддає index.html —
  // далі маршрутизацію виконує React Router.
  if (fs.existsSync(path.join(clientDist, 'index.html'))) {
    app.use(express.static(clientDist));
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/assets/') || path.extname(req.path)) return next();
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  app.use((req, res) => res.status(404).type('text').send('Не знайдено'));
  app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).json({ error: 'Помилка сервера' });
  });
  return app;
}

module.exports = { createApp };

if (require.main === module) {
  const orderService = require('./services/orderService');
  const { createLiqPay } = require('./lib/liqpay');
  const PORT = process.env.PORT || 3000;
  const app = createApp(require('./services/catalogService'), {
    orders: orderService,
    inquiries: require('./services/inquiryService'),
    delivery: require('./lib/novaposhta').createNovaPoshta({ apiKey: process.env.NOVAPOSHTA_API_KEY }),
    payments: require('./services/paymentService').createPaymentService({
      liqpay: createLiqPay({
        publicKey: process.env.LIQPAY_PUBLIC_KEY, privateKey: process.env.LIQPAY_PRIVATE_KEY,
        baseUrl: process.env.PUBLIC_URL || `http://localhost:${PORT}`,
      }),
      orders: orderService,
    }),
    admin: {
      auth: require('./lib/adminAuth').createAdminAuth({
        login: process.env.ADMIN_LOGIN, password: process.env.ADMIN_PASSWORD,
        secret: process.env.SESSION_SECRET || undefined, secure: process.env.NODE_ENV === 'production',
      }),
      service: require('./services/adminService'),
    },
  });
  app.listen(PORT, () => console.log(`MillingHouse: http://localhost:${PORT}`));
}
