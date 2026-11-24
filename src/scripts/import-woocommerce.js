// Імпорт каталогу з експорту WooCommerce.
// Запуск:  npm run import:woo -- ..\materials\catalog\woocommerce-export-all.csv
// Прапорці: --dry  (лише показати, що буде зроблено, без запису в БД і завантажень)
//           --no-download  (не копіювати фото, залишити посилання на старий сайт)
// Скрипт можна запускати повторно: товари оновлюються за артикулом.
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { parseCsv, toRecords, buildProducts } = require('../services/wooImport');

const args = process.argv.slice(2);
const file = args.find(arg => !arg.startsWith('--'));
const dry = args.includes('--dry');
const noDownload = args.includes('--no-download');
const UPLOADS = path.join(__dirname, '..', 'public', 'uploads', 'products');

if (!file) { console.error('Вкажіть шлях до CSV: npm run import:woo -- шлях\\до\\файлу.csv'); process.exit(1); }

// Фото завантажуємо в public/uploads/products; одне посилання — одне завантаження
const cache = new Map();
async function localImage(url) {
  if (noDownload || dry) return url;
  if (cache.has(url)) return cache.get(url);
  let result = url;
  try {
    const ext = (path.extname(new URL(url).pathname).toLowerCase().match(/^\.(jpe?g|png|webp|gif)$/) ?? ['.jpg'])[0];
    const name = crypto.createHash('sha1').update(url).digest('hex').slice(0, 12) + ext;
    const target = path.join(UPLOADS, name);
    if (!fs.existsSync(target)) {
      const response = await fetch(url);
      if (!response.ok) throw new Error('HTTP ' + response.status);
      fs.mkdirSync(UPLOADS, { recursive: true });
      fs.writeFileSync(target, Buffer.from(await response.arrayBuffer()));
    }
    result = '/uploads/products/' + name;
  } catch (error) {
    console.warn(`  ! фото не завантажено (${error.message}), лишаю посилання: ${url}`);
  }
  cache.set(url, result);
  return result;
}

async function main() {
  const records = toRecords(parseCsv(fs.readFileSync(file, 'utf8')));
  const overrides = require('../data/description-overrides.json');
  const { products, warnings } = buildProducts(records, { overrides });

  console.log(`Прочитано рядків: ${records.length}. Моделей до імпорту: ${products.length} (варіантів розміру: ${products.reduce((n, p) => n + p.variants.length, 0)}).`);
  const byCategory = {};
  for (const p of products) byCategory[p.categorySlug] = (byCategory[p.categorySlug] ?? 0) + 1;
  console.log('За категоріями:', byCategory);
  for (const warning of warnings) console.warn('  ⚠ ' + warning);
  if (dry) { console.log('Режим --dry: у базу нічого не записано.'); return; }

  const prisma = require('../lib/prisma');
  try {
    // Категорії створюємо, якщо їх ще немає (існуючі не чіпаємо)
    for (const category of require('../data/categories.json')) {
      await prisma.category.upsert({ where: { slug: category.slug }, update: {}, create: category });
    }
    let done = 0;
    for (const { imageUrls, variants, ...data } of products) {
      const urls = [];
      for (const url of imageUrls) urls.push(await localImage(url));
      const images = { create: urls.map((url, position) => ({ url, position })) };
      await prisma.$transaction(async tx => {
        // Модель із варіантами: прибираємо «плоскі» товари, які раніше імпортувались як окремі розміри
        if (variants.length) {
          await tx.product.deleteMany({ where: { sku: { in: variants.map(v => v.sku) }, NOT: { slug: data.slug } } });
        }
        const existing = await tx.product.findFirst({ where: data.sku ? { sku: data.sku } : { slug: data.slug } });
        const variantData = { deleteMany: {}, create: variants };
        if (existing) {
          await tx.productImage.deleteMany({ where: { productId: existing.id } });
          await tx.product.update({ where: { id: existing.id }, data: { ...data, images, variants: variantData } });
        } else {
          await tx.product.create({ data: { ...data, images, variants: { create: variants } } });
        }
      });
      process.stdout.write(`\rІмпортовано: ${++done}/${products.length}`);
    }
    console.log('\nГотово.');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch(error => { console.error(error); process.exit(1); });
