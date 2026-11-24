const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { parseCsv, toRecords, cleanHtml, buildProducts, mmToCm } = require('../services/wooImport');

const csvPath = path.join(__dirname, '..', '..', 'materials', 'catalog', 'woocommerce-export-all.csv');
const overrides = require('../data/description-overrides.json');

test('parseCsv: лапки, коми й переноси всередині полів', () => {
  const rows = parseCsv('a,b,c\n1,"x, ""y""",3\n4,"рядок1\nрядок2",6\n');
  assert.deepEqual(rows, [['a', 'b', 'c'], ['1', 'x, "y"', '3'], ['4', 'рядок1\nрядок2', '6']]);
  assert.deepEqual(parseCsv('﻿a,b\r\n1,2\r\n'), [['a', 'b'], ['1', '2']]);
});

test('cleanHtml: прибирає розмітку, зберігає абзаци й списки', () => {
  const out = cleanHtml('<p data-x="1">Вступ&nbsp;тут</p>\n<ul>\n <li>\n<p><b>Один:</b>Текст</p>\n</li>\n <li><p>Два &amp; три</p></li></ul>');
  assert.equal(out, 'Вступ тут\n\n• Один: Текст\n\n• Два & три');
  assert.ok(!/<|data-path/.test(cleanHtml('<span data-path-to-node="1">ок</span>')));
});

test('mmToCm: мм у см, дюйми з експорту виправляються', () => {
  const warnings = [];
  assert.equal(mmToCm('300', 'x', warnings), 30);
  assert.equal(warnings.length, 0);
  assert.equal(mmToCm('21.65350', 'x', warnings), 55);
  assert.equal(warnings.length, 1);
  assert.equal(mmToCm('', 'x', warnings), null);
});

const load = () => buildProducts(toRecords(parseCsv(fs.readFileSync(csvPath, 'utf8'))), { overrides });

test('реальний експорт: 14 моделей і 48 варіантів розміру', () => {
  const { products, warnings } = load();
  assert.equal(products.length, 14);
  assert.equal(products.reduce((n, p) => n + p.variants.length, 0), 48);
  assert.equal(products.filter(p => p.variants.length === 6).length, 8);
  assert.equal(new Set(products.map(p => p.slug)).size, 14, 'slug унікальні');
  assert.ok(products.every(p => p.priceUah > 0 && p.imageUrls.length > 0));
  assert.ok(products.every(p => !/[<>]|data-path/.test(p.description ?? '')));
  const skus = products.flatMap(p => (p.variants.length ? p.variants.map(v => v.sku) : [p.sku]));
  assert.equal(new Set(skus).size, skus.length, 'артикули унікальні');
  assert.equal(warnings.filter(w => /немає|невідома категорія|російськ/.test(w)).length, 0);
});

test('хрест: варіанти впорядковано, ціна моделі — найнижча, розміри в см', () => {
  const cross = load().products.find(p => p.slug === 'khrest-rizblianyi-vosmyhrannyi');
  assert.equal(cross.title, 'Хрест різбляний "Восьмигранний"');
  assert.equal(cross.sku, null);
  assert.equal(cross.priceUah, 600);
  assert.deepEqual(cross.variants.map(v => v.label), ['300мм', '400мм', '500мм', '300мм на підставці', '400мм на підставці', '500мм на підставці']);
  assert.deepEqual(cross.variants.map(v => v.priceUah), [600, 1140, 1400, 630, 1180, 1440]);
  assert.deepEqual(cross.variants.map(v => v.position), [0, 1, 2, 3, 4, 5]);
  assert.equal(cross.variants[3].heightCm, 32);
  assert.equal(cross.categorySlug, 'tserkovni-vyroby');
  assert.equal(cross.material, 'wood');
  assert.deepEqual(cross.specs, [['Форма', 'Восьмигранна']]);
  assert.match(cross.description, /^Величний настінний хрест/);
});

test('прості товари (панно, голгофи) без варіантів; дюймове значення виправлено', () => {
  const { products } = load();
  const simple = products.filter(p => !p.variants.length);
  assert.equal(simple.length, 6);
  assert.equal(products.filter(p => p.categorySlug === 'panno').length, 2);
  assert.equal(products.find(p => p.sku === 'TV0002').priceUah, 5500);
  assert.equal(products.find(p => p.sku === 'H9003').heightCm, 55);
});

test('дублі фото прибрано, російський опис замінено українським', () => {
  const { products } = load();
  for (const p of products) assert.equal(new Set(p.imageUrls).size, p.imageUrls.length, p.slug);
  const ru = products.find(p => p.slug === 'khrest-rizblianyi-z-kruhom-d-rumunskyi');
  assert.match(ru.description, /^Різьблений дерев’яний хрест/);
  assert.ok(!/[ыэъё]/i.test(ru.description));
});

test('без переозначення російський опис дає попередження, невідома категорія пропускається', () => {
  const records = toRecords(parseCsv(fs.readFileSync(csvPath, 'utf8')));
  assert.ok(buildProducts(records).warnings.some(w => /російськ/.test(w)));
  const { products, warnings } = buildProducts(records, { overrides, categoryMap: { 'Хрести': 'tserkovni-vyroby' } });
  assert.ok(products.length < 14);
  assert.ok(warnings.some(w => /невідома категорія/.test(w)));
});
