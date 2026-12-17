const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../server');
const { createLiqPay, sign, encode, decode, paymentStatusOf } = require('../lib/liqpay');
const { createPaymentService } = require('../services/paymentService');

const keys = { publicKey: 'sandbox_i1', privateKey: 'secret' };
const liqpay = createLiqPay({ ...keys, baseUrl: 'https://shop.example/' });

test('підпис = base64(sha1(private + data + private))', () => {
  assert.equal(sign('k', 'abc'), require('crypto').createHash('sha1').update('kabck').digest('base64'));
});

test('форма оплати: сума, order_id, адреси повернення й підпис', () => {
  const form = liqpay.checkout({ number: 'MH-261124-0007', totalUah: 2280 });
  assert.equal(form.action, 'https://www.liqpay.ua/api/3/checkout');
  const payload = decode(form.data);
  assert.deepEqual([payload.amount, payload.currency, payload.order_id, payload.public_key, payload.action], [2280, 'UAH', 'MH-261124-0007', 'sandbox_i1', 'pay']);
  assert.equal(payload.paytypes, 'card', 'на комп’ютері одразу форма картки');
  assert.equal(payload.result_url, 'https://shop.example/order/MH-261124-0007');
  assert.equal(payload.server_url, 'https://shop.example/api/payments/liqpay/callback');
  assert.equal(form.signature, sign('secret', form.data));
  assert.ok(!form.data.includes('secret') && !form.signature.includes('secret'), 'приватного ключа немає у формі');
});

test('callback: чужий або підроблений підпис відхиляється', () => {
  const data = encode({ order_id: 'MH-1', status: 'success', amount: 100 });
  assert.equal(liqpay.parseCallback(data, sign('secret', data)).status, 'success');
  assert.equal(liqpay.parseCallback(data, sign('wrong', data)), null);
  assert.equal(liqpay.parseCallback(data, 'x'), null);
  assert.equal(liqpay.parseCallback(undefined, undefined), null);
  assert.equal(createLiqPay({}).parseCallback(data, sign('', data)), null, 'без ключів оплата вимкнена');
});

test('статуси LiqPay -> paymentStatus', () => {
  assert.equal(paymentStatusOf('sandbox'), 'paid');
  assert.equal(paymentStatusOf('success'), 'paid');
  assert.equal(paymentStatusOf('failure'), 'failed');
  assert.equal(paymentStatusOf('processing'), 'pending');
  assert.equal(paymentStatusOf('wait_accept'), 'pending');
});

function fakeOrders(list) {
  const db = new Map(list.map(o => [o.number, { ...o }]));
  return {
    getOrder: async n => db.get(n) ?? null,
    setPaymentStatus: async (n, s) => { db.get(n).paymentStatus = s; return db.get(n); },
    db,
  };
}
const card = { number: 'MH-1', totalUah: 500, paymentMethod: 'card', paymentStatus: 'pending', items: [] };
const cod = { number: 'MH-2', totalUah: 500, paymentMethod: 'cod', paymentStatus: 'pending', items: [] };
const paid = { number: 'MH-3', totalUah: 500, paymentMethod: 'card', paymentStatus: 'paid', items: [] };

test('сервіс: форма лише для неоплаченого замовлення карткою', async () => {
  const service = createPaymentService({ liqpay, orders: fakeOrders([card, cod, paid]) });
  assert.ok((await service.startPayment('MH-1')).form);
  assert.ok((await service.startPayment('MH-2')).error);
  assert.ok((await service.startPayment('MH-3')).error);
  assert.ok((await service.startPayment('MH-9')).notFound);
  assert.ok((await createPaymentService({ liqpay: createLiqPay({}), orders: fakeOrders([card]) }).startPayment('MH-1')).unavailable);
});

test('сервіс: callback ставить paid лише при вірних підписі й сумі', async () => {
  const orders = fakeOrders([card]);
  const service = createPaymentService({ liqpay, orders });
  const send = (payload, key = 'secret') => { const data = encode(payload); return service.handleCallback(data, sign(key, data)); };

  assert.ok((await send({ order_id: 'MH-1', status: 'success', amount: 500 }, 'wrong')).invalid);
  assert.equal(orders.db.get('MH-1').paymentStatus, 'pending');
  await send({ order_id: 'MH-1', status: 'success', amount: 1 });
  assert.equal(orders.db.get('MH-1').paymentStatus, 'pending', 'інша сума ігнорується');
  assert.ok((await send({ order_id: 'MH-404', status: 'success', amount: 500 })).invalid);
  await send({ order_id: 'MH-1', status: 'sandbox', amount: 500 });
  assert.equal(orders.db.get('MH-1').paymentStatus, 'paid');
  await send({ order_id: 'MH-1', status: 'failure', amount: 500 });
  assert.equal(orders.db.get('MH-1').paymentStatus, 'paid', 'оплачене не скасовується пізнішим failure');
});

test('сервіс: sync питає LiqPay для очікуваних платежів і не падає при помилці', async () => {
  const orders = fakeOrders([card, paid]);
  const calls = [];
  const asking = { ...liqpay, enabled: true, requestStatus: async n => { calls.push(n); return { result: 'ok', status: 'success', amount: 500 }; } };
  const service = createPaymentService({ liqpay: asking, orders });
  assert.equal((await service.sync(await orders.getOrder('MH-1'))).paymentStatus, 'paid');
  await service.sync(await orders.getOrder('MH-3'));
  assert.deepEqual(calls, ['MH-1'], 'оплачені не перевіряються');

  const broken = createPaymentService({ liqpay: { ...asking, requestStatus: async () => { throw new Error('offline'); } }, orders: fakeOrders([card]) });
  assert.equal((await broken.sync(card)).paymentStatus, 'pending');
});

test('сервіс: sync питає LiqPay про те саме замовлення не частіше ніж раз на 30 с', async () => {
  let time = 0;
  const calls = [];
  const asking = { ...liqpay, enabled: true, requestStatus: async n => { calls.push(n); return { result: 'ok', status: 'wait_accept', amount: 500 }; } };
  const service = createPaymentService({ liqpay: asking, orders: fakeOrders([card]), now: () => time });
  await service.sync(card);
  await service.sync(card);
  assert.equal(calls.length, 1, 'повторне відкриття сторінки не смикає LiqPay');
  time = 31 * 1000;
  await service.sync(card);
  assert.equal(calls.length, 2, 'через 30 с перевіряємо знову');
});

let server, base;
before(async () => {
  const orders = fakeOrders([card, cod]);
  const payments = createPaymentService({ liqpay, orders });
  server = createApp({ buildSiteFixtures: async () => ({}) }, { orders: { createOrder: async () => ({}), getOrder: orders.getOrder }, payments, clientDist: '/nonexistent' }).listen(0);
  await new Promise(resolve => server.once('listening', resolve));
  base = 'http://localhost:' + server.address().port;
});
after(() => server.close());

test('HTTP: /pay повертає форму, callback приймає form-urlencoded', async () => {
  const ok = await fetch(base + '/api/orders/MH-1/pay', { method: 'POST' });
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).action, 'https://www.liqpay.ua/api/3/checkout');
  assert.equal((await fetch(base + '/api/orders/MH-2/pay', { method: 'POST' })).status, 400);
  assert.equal((await fetch(base + '/api/orders/NOPE/pay', { method: 'POST' })).status, 404);

  const data = encode({ order_id: 'MH-1', status: 'success', amount: 500 });
  const good = await fetch(base + '/api/payments/liqpay/callback', { method: 'POST', body: new URLSearchParams({ data, signature: sign('secret', data) }) });
  assert.equal(good.status, 200);
  const bad = await fetch(base + '/api/payments/liqpay/callback', { method: 'POST', body: new URLSearchParams({ data, signature: 'bad' }) });
  assert.equal(bad.status, 400);
  const view = await (await fetch(base + '/api/orders/MH-1')).json();
  assert.equal(view.paymentStatus, 'paid');
});
