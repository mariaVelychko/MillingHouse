// Імпорт іграшок із таблиці (CSV з Excel) і папки з фото, названих за артикулом (1001.jpg).
// Без доступу до БД чи диска — легко тестувати.
const { parseCsv, toRecords } = require('./wooImport');
const { slugify } = require('./adminLogic');

// Excel в українській локалі зберігає CSV із «;», в англійській — із «,»
function detectDelimiter(text) {
  const first = text.replace(/^﻿/, '').split(/\r?\n/, 1)[0] ?? '';
  return (first.match(/;/g) ?? []).length > (first.match(/,/g) ?? []).length ? ';' : ',';
}

function readTable(text) {
  return toRecords(parseCsv(text, detectDelimiter(text)));
}

// Назви колонок у таблиці: беремо за початком, щоб «Ціна, грн» і «Ціна» працювали однаково
const COLUMNS = { sku: 'артикул', title: 'назва', price: 'ціна', height: 'висота', description: 'опис', stock: 'в наявності' };
function pick(record, key) {
  const name = Object.keys(record).find(k => k.trim().toLowerCase().startsWith(COLUMNS[key]));
  return name === undefined ? '' : String(record[name]).trim();
}

const toNumber = value => {
  const cleaned = String(value).replace(/[\s ]/g, '').replace(/грн\.?|₴/gi, '').replace(',', '.');
  return cleaned === '' ? null : Number(cleaned);
};

// photos: Map артикул -> шлях до файлу фото (або імʼя файлу). Повертає { products, warnings, skipped }
function buildToys(records, { photos = new Map() } = {}) {
  const warnings = [];
  const products = [];
  const seen = new Set();
  const usedSlugs = new Set();
  let skipped = 0;

  for (const record of records) {
    const sku = pick(record, 'sku');
    const title = pick(record, 'title');
    const priceRaw = pick(record, 'price');
    if (!sku) { if (title || priceRaw) warnings.push(`Рядок «${title}» без артикула, пропущено`); skipped++; continue; }
    if (!title || !priceRaw) { skipped++; continue; } // ще не заповнено — на сайт не йде
    if (seen.has(sku)) { warnings.push(`${sku}: артикул повторюється, другий рядок пропущено`); continue; }
    seen.add(sku);

    let price = toNumber(priceRaw);
    if (!Number.isFinite(price) || price <= 0) { warnings.push(`${sku}: некоректна ціна «${priceRaw}», пропущено`); continue; }
    if (!Number.isInteger(price)) { warnings.push(`${sku}: ціна ${price} округлена до ${Math.round(price)}`); price = Math.round(price); }

    let height = toNumber(pick(record, 'height'));
    if (height !== null && (!Number.isFinite(height) || height <= 0 || height > 1000)) {
      warnings.push(`${sku}: некоректна висота «${pick(record, 'height')}», залишено порожньою`);
      height = null;
    }

    let slug = slugify(title.replace(/["«»“”]/g, '')).slice(0, 80);
    slug = slug ? `${slug}-${sku.toLowerCase()}` : sku.toLowerCase();
    if (usedSlugs.has(slug)) slug += '-2';
    usedSlugs.add(slug);

    const imageFile = photos.get(sku) ?? null;
    if (!imageFile) warnings.push(`${sku}: немає фото (очікується ${sku}.jpg у папці з фото)`);

    products.push({
      sku, slug, title: title.slice(0, 200), description: pick(record, 'description').slice(0, 5000) || null,
      material: 'plastic', heightCm: height, widthCm: null, priceUah: price, oldPriceUah: null,
      inStock: !/^(ні|no|0|false|немає)$/i.test(pick(record, 'stock')), colors: [], specs: [],
      categorySlug: 'igrashky', imageFile,
    });
  }
  return { products, warnings, skipped };
}

module.exports = { readTable, buildToys, detectDelimiter, toNumber };
