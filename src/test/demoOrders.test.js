const test = require('node:test');
const assert = require('node:assert/strict');
const { buildDemoOrders, buildDemoInquiries } = require('../scripts/demo-orders');

const products = [
  { id: 1, slug: 'brelok-panda', title: 'Брелок «Панда»', sku: '2009', priceUah: 70, inStock: true, variants: [] },
  { id: 2, slug: 'lampa', title: 'Лампа', sku: 'L1', priceUah: null, inStock: true, variants: [
    { sku: 'L1-20', label: '20 см', priceUah: 900, inStock: true },
    { sku: 'L1-30', label: '30 см', priceUah: 1200, inStock: false },
  ] },
  { id: 3, slug: 'nemaie', title: 'Немає в наявності', priceUah: 100, inStock: false, variants: [] },
];

test('демо-замовлення: ціни з бази, різні покупці й статуси', () => {
  const now = new Date('2026-12-18T12:00:00Z');
  const orders = buildDemoOrders(products, now);
  assert.equal(orders.length, 15);
  assert.equal(new Set(orders.map(o => o.customerName)).size, 15);
  for (const order of orders) {
    assert.equal(order.totalUah, order.lines.reduce((sum, l) => sum + l.unitPriceUah * l.quantity, 0));
    assert.ok(order.createdAt <= now);
    assert.ok(order.lines.every(l => l.slug !== 'nemaie' && l.sku !== 'L1-30'));
    if (order.deliveryMethod === 'pickup') assert.equal(order.city, null);
  }
  const statuses = new Set(orders.map(o => o.status));
  for (const s of ['new', 'confirmed', 'shipped', 'done', 'cancelled']) assert.ok(statuses.has(s), s);
  assert.ok(orders.some(o => o.status === 'new' && o.paymentMethod === 'card' && o.paymentStatus === 'pending'));
  assert.deepEqual(buildDemoOrders(products, now), orders, 'щоразу ті самі дані');
});

test('демо-замовлення: без товарів із ціною — зрозуміла помилка', () => {
  assert.throws(() => buildDemoOrders([products[2]]), /немає товарів/);
});

test('демо-запити мають обов’язкові поля', () => {
  const inquiries = buildDemoInquiries(new Date('2026-12-18T12:00:00Z'));
  assert.equal(inquiries.length, 5);
  assert.ok(inquiries.every(i => i.name && i.email && i.message.length >= 10 && ['new', 'done'].includes(i.status)));
});
