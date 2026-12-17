const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readTable, buildToys, detectDelimiter } = require('../services/toysImport');

const photos = new Map([['1001', '/p/1001.jpg'], ['1002', '/p/1002.jpg'], ['1003', '/p/1003.jpg']]);

const csvUa = '﻿Артикул;Фото;Назва;"Ціна, грн";"Висота, см";Опис;В наявності\r\n'
  + '1001;;Брелок-черепашка;350;7,5;"Рухома іграшка;\nкольори на фото";так\r\n'
  + '1002;;"Лисеня ""Рудик""";1 200 грн;;;ні\r\n'
  + '1003;;;;;;так\r\n'         
  + '1004;;Дракон;абв;;;так\r\n'  
  + '1005;;Панда;450,6;999999;;так\r\n';

test('роздільник визначається за заголовком', () => {
  assert.equal(detectDelimiter(csvUa), ';');
  assert.equal(detectDelimiter('Артикул,Назва,"Ціна, грн"\n1,2,3'), ',');
});

test('таблиця з Excel: назви, ціни, висота, наявність, фото', () => {
  const { products, warnings, skipped } = buildToys(readTable(csvUa), { photos });
  assert.deepEqual(products.map(p => p.sku), ['1001', '1002', '1005']);
  assert.equal(skipped, 1, 'порожній рядок 1003 не вважається помилкою');

  const [turtle, fox, panda] = products;
  assert.equal(turtle.title, 'Брелок-черепашка');
  assert.equal(turtle.priceUah, 350);
  assert.equal(turtle.heightCm, 7.5);
  assert.equal(turtle.description, 'Рухома іграшка;\nкольори на фото');
  assert.equal(turtle.inStock, true);
  assert.equal(turtle.categorySlug, 'igrashky');
  assert.equal(turtle.imageFile, '/p/1001.jpg');
  assert.match(turtle.slug, /^brelok-cherepashka-1001$/);

  assert.equal(fox.title, 'Лисеня "Рудик"');
  assert.equal(fox.priceUah, 1200, '«1 200 грн» -> 1200');
  assert.equal(fox.inStock, false);
  assert.equal(fox.heightCm, null);

  assert.equal(panda.priceUah, 451, 'копійки округляються');
  assert.equal(panda.heightCm, null, 'висота 999999 відкидається');
  assert.equal(panda.imageFile, null);
  assert.ok(warnings.some(w => /1004.*ціна/.test(w)));
  assert.ok(warnings.some(w => /1005.*округлена/.test(w)));
  assert.ok(warnings.some(w => /1005.*висота/.test(w)));
  assert.ok(warnings.some(w => /1005.*немає фото/.test(w)));
});

test('повторний артикул і однакові назви не ламають slug', () => {
  const csv = 'Артикул,Назва,Ціна\n2001,Кіт,100\n2001,Кіт інший,200\n2002,Кіт,150\n';
  const { products, warnings } = buildToys(readTable(csv), { photos });
  assert.deepEqual(products.map(p => p.sku), ['2001', '2002']);
  assert.equal(new Set(products.map(p => p.slug)).size, 2);
  assert.ok(warnings.some(w => /2001.*повторюється/.test(w)));
});

test('рядок без артикула, але з назвою, попереджає', () => {
  const { products, warnings } = buildToys(readTable('Артикул,Назва,Ціна\n,Дракон,100\n'), { photos });
  assert.equal(products.length, 0);
  assert.ok(warnings.some(w => /без артикула/.test(w)));
});

test('вага з колонки «Вага, г» стає характеристикою товару', () => {
  const csv = 'Артикул;Назва;Ціна;"Вага, г"\n1001;Брелок «Лінивець»;90;60\n1002;Динозаврик;80;\n1003;Білка;80;абв\n';
  const { products, warnings } = buildToys(readTable(csv), { photos });
  assert.deepEqual(products[0].specs, [['Вага', '60 г']]);
  assert.deepEqual(products[1].specs, [], 'без ваги характеристики немає');
  assert.deepEqual(products[2].specs, []);
  assert.ok(warnings.some(w => w.includes('1003') && w.includes('вага')));
});
