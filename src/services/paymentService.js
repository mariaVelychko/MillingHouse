const { paymentStatusOf } = require('../lib/liqpay');

const SYNC_INTERVAL_MS = 30 * 1000;

function createPaymentService({ liqpay, orders, now = () => Date.now() }) {
  const lastSync = new Map(); // номер замовлення -> час останнього запиту
  async function apply(order, liqpayResult) {
    if (Number(liqpayResult.amount) !== order.totalUah) return order;
    const next = paymentStatusOf(liqpayResult.status);
    if (next === order.paymentStatus || order.paymentStatus === 'paid') return order;
    return orders.setPaymentStatus(order.number, next);
  }

  return {
    enabled: liqpay.enabled,

    async startPayment(number) {
      if (!liqpay.enabled) return { unavailable: true };
      const order = await orders.getOrder(number);
      if (!order) return { notFound: true };
      if (order.paymentMethod !== 'card') return { error: 'Для цього замовлення не передбачена оплата карткою.' };
      if (order.paymentStatus === 'paid') return { error: 'Замовлення вже оплачено.' };
      return { form: liqpay.checkout(order) };
    },

    async handleCallback(data, signature) {
      const result = liqpay.parseCallback(data, signature);
      if (!result?.order_id) return { invalid: true };
      const order = await orders.getOrder(String(result.order_id));
      if (!order || order.paymentMethod !== 'card') return { invalid: true };
      await apply(order, result);
      return { ok: true };
    },

    async sync(order) {
      if (!liqpay.enabled || !order || order.paymentMethod !== 'card' || order.paymentStatus !== 'pending') return order;
      const last = lastSync.get(order.number);
      if (last !== undefined && now() - last < SYNC_INTERVAL_MS) return order;
      lastSync.set(order.number, now());
      try {
        const result = await liqpay.requestStatus(order.number);
        if (result?.result === 'ok' || result?.status) return await apply(order, result);
      } catch (error) { console.warn('LiqPay status:', error.message); }
      return order;
    },
  };
}

module.exports = { createPaymentService };
