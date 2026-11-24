const { test } = require('node:test');
const assert = require('node:assert/strict');
const { toPublicProduct } = require('../services/fixtures');

const base = { id: 1, slug: 'khrest', title: 'Хрест', categorySlug: 'tserkovni-vyroby', images: [], inStock: true };
const variants = [
  { id: 1, sku: 'A1', label: '300мм', priceUah: 600, heightCm: 30, widthCm: 16, inStock: true, position: 1 },
  { id: 2, sku: 'A0', label: '200мм', priceUah: 400, heightCm: 20, widthCm: 12, inStock: true, position: 0 },
  { id: 3, sku: 'A2', label: '500мм', priceUah: 1400, heightCm: 50, widthCm: 26, inStock: false, position: 2 },
];

test('товар із варіантами: варіанти впорядковані, ціна «від» — найнижча з наявних', () => {
  const p = toPublicProduct({ ...base, variants, priceUah: null });
  assert.deepEqual(p.variants.map(v => v.sku), ['A0', 'A1', 'A2']);
  assert.equal(p.price.amount, 400);
  assert.equal(p.priceFrom, true);
  assert.equal(p.variants[1].price.currency, 'UAH');
  assert.equal(p.variants[1].sizeInches, 30 / 2.54);
  assert.equal(p.variants[2].inStock, false);
});

test('усі варіанти закінчились -> товар не в наявності; однакові ціни -> без «від»', () => {
  const out = toPublicProduct({ ...base, variants: variants.map(v => ({ ...v, inStock: false })) });
  assert.equal(out.inStock, false);
  const same = toPublicProduct({ ...base, variants: [variants[0], { ...variants[1], priceUah: 600 }] });
  assert.equal(same.priceFrom, false);
});

test('товар без варіантів працює як раніше', () => {
  const p = toPublicProduct({ ...base, priceUah: 800, heightCm: 25, variants: [] });
  assert.equal(p.price.amount, 800);
  assert.equal(p.variants, undefined);
  assert.equal(p.priceFrom, undefined);
});
