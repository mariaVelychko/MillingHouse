const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readTable } = require('../services/toysImport');
const { buildPanels, skuFor } = require('../services/pannoImport');

const photos = new Map([['PAN-01', '/p/PAN-01.webp'], ['PAN-02', '/p/PAN-02.webp'], ['PAN-03', '/p/PAN-03.webp']]);

test('без таблиці: панно беруться з фото, без ціни', () => {
  const { products, warnings } = buildPanels([], { photos });
  assert.deepEqual(products.map(p => p.sku), ['PAN-01', 'PAN-02', 'PAN-03']);
  const [first] = products;
  assert.equal(first.title, 'Панно №1');
  assert.equal(first.priceUah, null);
  assert.equal(first.categorySlug, 'panno');
  assert.equal(first.material, 'wood');
  assert.equal(first.imageFile, '/p/PAN-01.webp');
  assert.equal(first.slug, 'panno-01');
  assert.equal(warnings.length, 0);
});

test('таблиця з Excel: назва, ціна, розмір, візуалізація; порожні поля не заважають', () => {
  const csv = '﻿Номер;Назва;"Ціна, грн";"Висота, см";"Ширина, см";Матеріал;Опис;В наявності;Візуалізація\r\n'
    + '1;Таємна вечеря;4 500 грн;60;90,5;Дерево;Горіх;так;ні\r\n'
    + '2;;;;;;;;так\r\n'
    + '3;Хвиля;абв;999999;;Скло;;ні;\r\n'
    + '2;Дубль;100;;;;;;\r\n'
    + 'x;Без номера;1;;;;;;\r\n';
  const { products, warnings } = buildPanels(readTable(csv), { photos });
  assert.deepEqual(products.map(p => p.sku), ['PAN-01', 'PAN-02', 'PAN-03']);
  const [a, b, c] = products;
  assert.equal(a.title, 'Таємна вечеря');
  assert.equal(a.priceUah, 4500);
  assert.equal(a.heightCm, 60);
  assert.equal(a.widthCm, 90.5);
  assert.deepEqual(a.specs, []);
  assert.equal(b.title, 'Панно №2');
  assert.equal(b.priceUah, null);
  assert.deepEqual(b.specs, [['Зображення', 'Візуалізація']]);
  assert.equal(c.priceUah, null, 'погана ціна не блокує імпорт');
  assert.equal(c.heightCm, null);
  assert.equal(c.inStock, false);
  assert.match(warnings.join('\n'), /PAN-03: некоректна ціна/);
  assert.match(warnings.join('\n'), /PAN-03: некоректний розмір/);
  assert.match(warnings.join('\n'), /PAN-03: невідомий матеріал/);
  assert.match(warnings.join('\n'), /PAN-02: номер повторюється/);
  assert.match(warnings.join('\n'), /Некоректний номер «x»/);
});

test('панно без фото потрапляє в імпорт із попередженням', () => {
  const { products, warnings } = buildPanels(readTable('Номер;Назва\n7;Окреме'), { photos: new Map() });
  assert.equal(products[0].sku, 'PAN-07');
  assert.equal(products[0].imageFile, null);
  assert.match(warnings.join('\n'), /PAN-07: немає фото/);
  assert.equal(skuFor(12), 'PAN-12');
});
