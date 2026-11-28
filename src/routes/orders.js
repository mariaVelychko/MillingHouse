const express = require('express');

// Публічний вигляд замовлення: без зайвого (немає id й службових полів)
const toPublic = order => ({
  number: order.number, status: order.status, paymentStatus: order.paymentStatus,
  customerName: order.customerName, deliveryMethod: order.deliveryMethod, city: order.city, warehouse: order.warehouse,
  paymentMethod: order.paymentMethod, totalUah: order.totalUah, createdAt: order.createdAt,
  items: order.items.map(({ slug, title, sku, variantLabel, unitPriceUah, quantity }) => ({ slug, title, sku, variantLabel, unitPriceUah, quantity })),
});

const { buildInvoice, sellerFromEnv } = require('../lib/invoice');

module.exports = function ordersRoutes(orders, payments, { seller = sellerFromEnv() } = {}) {
  const router = express.Router();
  const wrap = handler => (req, res, next) => Promise.resolve(handler(req, res)).catch(next);

  router.post('/', wrap(async (req, res) => {
    const { errors, order } = await orders.createOrder(req.body);
    if (errors) return res.status(400).json({ errors });
    res.status(201).json(toPublic(order));
  }));

  router.get('/:number', wrap(async (req, res) => {
    let order = await orders.getOrder(req.params.number);
    if (!order) return res.status(404).json({ error: 'Замовлення не знайдено' });
    if (payments) order = await payments.sync(order);
    res.json(toPublic(order));
  }));

  // Рахунок у PDF (без телефону й пошти покупця)
  router.get('/:number/invoice', wrap(async (req, res) => {
    const order = await orders.getOrder(req.params.number);
    if (!order) return res.status(404).json({ error: 'Замовлення не знайдено' });
    const pdf = await buildInvoice(order, seller);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="invoice-${order.number}.pdf"`,
      'Cache-Control': 'no-store',
    }).send(pdf);
  }));

  // Форма для переходу на сторінку оплати LiqPay
  router.post('/:number/pay', wrap(async (req, res) => {
    if (!payments) return res.status(503).json({ error: 'Оплата карткою недоступна.' });
    const result = await payments.startPayment(req.params.number);
    if (result.unavailable) return res.status(503).json({ error: 'Оплата карткою тимчасово недоступна.' });
    if (result.notFound) return res.status(404).json({ error: 'Замовлення не знайдено' });
    if (result.error) return res.status(400).json({ error: result.error });
    res.json(result.form);
  }));

  return router;
};
