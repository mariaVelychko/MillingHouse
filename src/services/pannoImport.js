// Імпорт панно: таблиця (CSV з Excel, необов’язкова) + фото PAN-01.webp, PAN-02.webp …
// Ціна, розмір і назва можуть бути порожніми: тоді виріб іде на сайт як «Панно №N» з позначкою «Ціну уточнюйте».
// Без доступу до БД чи диска — легко тестувати.
const { toNumber } = require('./toysImport');

const COLUMNS = { number: 'номер', title: 'назва', price: 'ціна', height: 'висота', width: 'ширина', material: 'матеріал',
  description: 'опис', stock: 'в наявності', visual: 'візуалізація' };
const MATERIALS = { дерево: 'wood', метал: 'metal', пластик: 'plastic' };
const YES = /^(так|yes|1|true|\+)$/i;

function pick(record, key) {
  const name = Object.keys(record).find(k => k.trim().toLowerCase().startsWith(COLUMNS[key]));
  return name === undefined ? '' : String(record[name]).trim();
}

const skuFor = number => 'PAN-' + String(number).padStart(2, '0');

// Розмір у таблиці в сантиметрах; повертає число або null (і попередження, якщо значення дивне)
function size(record, key, sku, warnings) {
  const raw = pick(record, key);
  if (!raw) return null;
  const value = toNumber(raw);
  if (!Number.isFinite(value) || value <= 0 || value > 1000) {
    warnings.push(`${sku}: некоректний розмір «${raw}» (${key === 'height' ? 'висота' : 'ширина'}), залишено порожнім`);
    return null;
  }
  return value;
}

// records: рядки таблиці (або порожній масив). photos: Map «PAN-01» -> шлях до фото.
// Якщо таблиці немає, панно беруться з фото. Повертає { products, warnings }
function buildPanels(records, { photos = new Map() } = {}) {
  const warnings = [];
  const rows = new Map();
  for (const record of records) {
    const raw = pick(record, 'number');
    if (!raw) { if (pick(record, 'title')) warnings.push(`Рядок «${pick(record, 'title')}» без номера, пропущено`); continue; }
    const number = Number(raw);
    if (!Number.isInteger(number) || number <= 0) { warnings.push(`Некоректний номер «${raw}», рядок пропущено`); continue; }
    if (rows.has(number)) { warnings.push(`${skuFor(number)}: номер повторюється, другий рядок пропущено`); continue; }
    rows.set(number, record);
  }
  for (const sku of photos.keys()) {
    const match = /^PAN-(\d+)$/.exec(sku);
    if (match && !rows.has(Number(match[1]))) rows.set(Number(match[1]), {});
  }

  const products = [];
  for (const number of [...rows.keys()].sort((a, b) => a - b)) {
    const record = rows.get(number);
    const sku = skuFor(number);
    const title = (pick(record, 'title') || `Панно №${number}`).slice(0, 200);

    let price = null;
    const priceRaw = pick(record, 'price');
    if (priceRaw) {
      price = toNumber(priceRaw);
      if (!Number.isFinite(price) || price <= 0) { warnings.push(`${sku}: некоректна ціна «${priceRaw}», ціну не вказано`); price = null; }
      else if (!Number.isInteger(price)) { warnings.push(`${sku}: ціна ${price} округлена до ${Math.round(price)}`); price = Math.round(price); }
    }

    const materialRaw = pick(record, 'material').toLowerCase();
    if (materialRaw && !MATERIALS[materialRaw]) warnings.push(`${sku}: невідомий матеріал «${pick(record, 'material')}», вказано «дерево»`);

    const imageFile = photos.get(sku) ?? null;
    if (!imageFile) warnings.push(`${sku}: немає фото (очікується ${sku}.webp у папці з фото)`);

    products.push({
      sku, slug: 'panno-' + String(number).padStart(2, '0'), title,
      description: pick(record, 'description').slice(0, 5000) || null,
      material: MATERIALS[materialRaw] ?? 'wood',
      heightCm: size(record, 'height', sku, warnings), widthCm: size(record, 'width', sku, warnings),
      priceUah: price, oldPriceUah: null,
      inStock: !/^(ні|no|0|false|немає)$/i.test(pick(record, 'stock')), colors: [],
      specs: YES.test(pick(record, 'visual')) ? [['Зображення', 'Візуалізація']] : [],
      categorySlug: 'panno', imageFile,
    });
  }
  return { products, warnings };
}

module.exports = { buildPanels, skuFor };
