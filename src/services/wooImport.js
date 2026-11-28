// Розбір експорту WooCommerce (CSV) у товари для нашої БД. Без доступу до БД чи мережі — легко тестувати.
const { slugify } = require('./adminLogic');

// Категорії WooCommerce -> категорії магазину
const CATEGORY_MAP = {
  'Хрести': 'tserkovni-vyroby',
  'Голгофи': 'tserkovni-vyroby',
  'Різьблені панно': 'panno',
  'Лампи': 'lampy',
  'Іграшки': 'igrashky',
  'Жетони': 'zhetony',
  'Залізні жетони': 'zhetony',
};
const MATERIAL_MAP = { 'Дерево': 'wood', 'Пластик': 'plastic', 'Метал': 'metal', 'Залізо': 'metal' };

// CSV за RFC 4180: лапки, коми й переноси рядків усередині полів, BOM
function parseCsv(text, delimiter = ',') {
  const rows = [];
  let row = [], field = '', quoted = false;
  const src = text.replace(/^﻿/, '');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') { if (src[i + 1] === '"') { field += '"'; i++; } else quoted = false; } else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delimiter) { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some(cell => cell !== '')) rows.push(row);
      row = [];
    } else field += ch;
  }
  if (field !== '' || row.length) { row.push(field); if (row.some(cell => cell !== '')) rows.push(row); }
  return rows;
}

function toRecords(rows) {
  const [header, ...body] = rows;
  return body.map(cells => Object.fromEntries(header.map((name, i) => [name, (cells[i] ?? '').trim()])));
}

const ENTITIES = { nbsp: ' ', amp: '&', quot: '"', lt: '<', gt: '>', apos: "'", laquo: '«', raquo: '»', ndash: '–', mdash: '—' };

// HTML-опис -> простий текст: абзаци розділені порожнім рядком, пункти списку з «•»
function cleanHtml(html) {
  return String(html ?? '')
    .replace(/\r/g, '')
    .replace(/\\n|\\t/g, ' ')
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<li[^>]*>/gi, '\n• ')
    .replace(/<\/(p|h[1-6]|ul|ol|div)>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&([a-z]+);/gi, (match, name) => ENTITIES[name.toLowerCase()] ?? match)
    .replace(/:(?=\p{L})/gu, ': ')
    .replace(/[ \t\u00a0]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/•\s*\n+/g, '• ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// Українська не має літер ы, э, ъ, ё: кілька таких у тексті означають російський опис
const hasRussian = text => (text.match(/[ыэъё]/gi) ?? []).length >= 3;

// мм -> см (одна цифра після коми). Значення < 100 мм у експорті — це дюйми (помилка даних).
function mmToCm(value, label, warnings) {
  if (!value) return null;
  let mm = Number(String(value).replace(',', '.'));
  if (!Number.isFinite(mm) || mm <= 0) return null;
  if (mm < 100) {
    warnings.push(`${label}: розмір ${value} схожий на дюйми, перераховано в ${Math.round(mm * 25.4)} мм`);
    mm *= 25.4;
  }
  return Math.round(mm) / 10;
}

const price = value => {
  const n = Number(String(value).replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
};

const imageList = value => [...new Set(String(value ?? '').split(',').map(url => url.trim()).filter(Boolean))];

function attributes(record) {
  const out = [];
  for (let i = 1; i <= 3; i++) {
    const name = record[`Назва ${i} атрибуту`], value = record[`${i} значення атрибуту`];
    if (name && value) out.push([name, value]);
  }
  return out;
}

// «500 мм» -> «500мм» (єдиний вигляд назв розмірів)
const normalizeLabel = value => value.replace(/(\d)\s+мм/g, '$1мм').trim();

// Простий товар = один рядок; змінний (variable) = модель, а його variation-рядки стають варіантами розміру.
// Повертає { products, warnings }; products[i].variants — масив (порожній для простих товарів).
function buildProducts(records, { overrides = {}, categoryMap = CATEGORY_MAP } = {}) {
  const warnings = [];
  const children = new Map();
  for (const record of records) {
    if (record['Тип'] !== 'variation') continue;
    const parentId = String(record['Предок']).replace(/^id:/, '');
    children.set(parentId, [...(children.get(parentId) ?? []), record]);
  }
  const knownParents = new Set(records.filter(r => r['Тип'] === 'variable').map(r => r['ID']));
  for (const parentId of children.keys()) {
    if (!knownParents.has(parentId)) warnings.push(`Варіанти без батьківського товару (id ${parentId}), пропущено`);
  }

  const products = [];
  const usedSlugs = new Set();
  const uniqueSlug = (base, suffix) => {
    const slug = usedSlugs.has(base) ? `${base}-${suffix}` : base;
    usedSlugs.add(slug);
    return slug;
  };

  for (const record of records) {
    const type = record['Тип'];
    if (type !== 'simple' && type !== 'variable') continue;
    const label = record['Артикул'] || record['Назва'];
    const categoryName = (record['Категорії'] || '').split(',')[0].trim();
    const categorySlug = categoryMap[categoryName];
    if (!categorySlug) { warnings.push(`${label}: невідома категорія «${categoryName}», пропущено`); continue; }

    const description = overrides[record['ID']] ?? cleanHtml(record['Короткий опис'] || record['Опис']);
    if (hasRussian(description)) warnings.push(`${label}: опис схожий на російський, перекладіть (data/description-overrides.json)`);

    const attrs = new Map(attributes(record));
    const specs = [];
    if (attrs.get('Форма')) specs.push(['Форма', attrs.get('Форма')]);
    const base = {
      title: record['Назва'], description: description.slice(0, 5000) || null,
      material: MATERIAL_MAP[attrs.get('Матеріал')] ?? null, colors: [], specs, categorySlug,
      imageUrls: imageList(record['Зображення']),
    };
    const titleSlug = slugify(record['Назва'].replace(/["«»“”]/g, '')).slice(0, 90);

    if (type === 'simple') {
      if (!record['Артикул']) { warnings.push(`${record['Назва']}: немає артикула, пропущено`); continue; }
      const regular = price(record['Звичайна ціна']), sale = price(record['Ціна зі знижкою']);
      if (!regular && !sale) warnings.push(`${label}: немає ціни`);
      products.push({
        ...base, sku: record['Артикул'], slug: uniqueSlug(titleSlug + '-' + record['Артикул'].toLowerCase()),
        heightCm: mmToCm(record['Довжина (мм)'], label, warnings), widthCm: mmToCm(record['Ширина (мм)'], label, warnings),
        priceUah: sale ?? regular, oldPriceUah: sale && regular && regular > sale ? regular : null,
        inStock: record['В наявності?'] !== '0', variants: [],
      });
      continue;
    }

    const variants = (children.get(record['ID']) ?? []).flatMap(child => {
      const vLabel = label + '/' + child['Артикул'];
      const size = attributes(child).find(([name]) => name === 'Розмір')?.[1];
      const regular = price(child['Звичайна ціна']), sale = price(child['Ціна зі знижкою']);
      if (!child['Артикул'] || !size || !(sale ?? regular)) { warnings.push(`${vLabel}: немає артикула, розміру або ціни, пропущено`); return []; }
      return [{
        sku: child['Артикул'], label: normalizeLabel(size), priceUah: sale ?? regular,
        oldPriceUah: sale && regular && regular > sale ? regular : null,
        heightCm: mmToCm(child['Довжина (мм)'], vLabel, warnings), widthCm: mmToCm(child['Ширина (мм)'], vLabel, warnings),
        inStock: child['В наявності?'] !== '0',
      }];
    });
    if (!variants.length) { warnings.push(`${label}: змінний товар без варіантів, пропущено`); continue; }
    // Спочатку розміри без підставки за зростанням, потім «на підставці»
    variants.sort((a, b) => /підставці/.test(a.label) - /підставці/.test(b.label) || (a.heightCm ?? 0) - (b.heightCm ?? 0));
    variants.forEach((variant, position) => { variant.position = position; });
    products.push({
      ...base, sku: null, slug: uniqueSlug(titleSlug, record['ID']), heightCm: null, widthCm: null,
      priceUah: Math.min(...variants.map(v => v.priceUah)), oldPriceUah: null,
      inStock: variants.some(v => v.inStock), variants,
    });
  }
  return { products, warnings };
}

module.exports = { parseCsv, toRecords, cleanHtml, buildProducts, mmToCm, CATEGORY_MAP };
