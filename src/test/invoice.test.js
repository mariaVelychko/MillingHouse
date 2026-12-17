const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildInvoice, sellerFromEnv } = require('../lib/invoice');

const order = {
  number: 'MH-261128-0007', createdAt: new Date('2026-11-28T10:00:00Z'), customerName: 'Марія', deliveryMethod: 'nova_poshta',
  city: 'м. Київ', warehouse: 'Відділення №1', paymentMethod: 'card', paymentStatus: 'paid', totalUah: 1600,
  phone: '+380671234567', email: 'secret@a.ua',
  items: [{ title: 'Лампа Зірка', sku: 'L-1', unitPriceUah: 800, quantity: 2 }],
};

test('контакти магазину беруться з env, реквізитів ФОП у PDF немає', () => {
  const seller = sellerFromEnv({ SELLER_NAME: 'ФОП Іваненко', SELLER_PHONE: '+380501112233', SELLER_IBAN: 'UA00' });
  assert.equal(seller.name, 'ФОП Іваненко');
  assert.equal(seller.phone, '+380501112233');
  assert.equal(seller.iban, undefined);
  assert.equal(sellerFromEnv({}).name, 'MillingHouse');
  assert.equal(sellerFromEnv({}).phone, '');
});

test('PDF замовлення: коректний PDF, довге замовлення переходить на другу сторінку', async () => {
  const one = await buildInvoice(order, sellerFromEnv({}));
  assert.equal(one.subarray(0, 5).toString(), '%PDF-');
  assert.equal((one.toString('latin1').match(/\/Type \/Page\b/g) ?? []).length, 1);
  const many = { ...order, items: Array.from({ length: 40 }, (_, i) => ({ title: 'Позиція ' + i, sku: 'S' + i, unitPriceUah: 100, quantity: 1 })) };
  const long = await buildInvoice(many, sellerFromEnv({}));
  assert.ok((long.toString('latin1').match(/\/Type \/Page\b/g) ?? []).length >= 2);
});

test('телефон і пошта покупця не читаються взагалі', async () => {
  const guarded = { ...order };
  for (const key of ['phone', 'email']) Object.defineProperty(guarded, key, { get() { throw new Error(key + ' не має потрапляти в PDF'); }, enumerable: true });
  const pdf = await buildInvoice(guarded, sellerFromEnv({}));
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
});
