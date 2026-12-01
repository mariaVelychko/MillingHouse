// Імпорт панно: фото PAN-01.webp … у папці та (необов’язково) таблиця CSV з Excel.
// Запуск:  npm run import:panno -- ..\materials\panno\photos [..\materials\panno\panno.csv] [--dry]
// Без таблиці всі панно додаються як «Панно №N» без ціни. Скрипт можна запускати повторно (оновлює за артикулом).
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { readTable } = require('../services/toysImport');
const { buildPanels } = require('../services/pannoImport');

const args = process.argv.slice(2);
const dry = args.includes('--dry');
const [photosDir, csvFile] = args.filter(arg => !arg.startsWith('--'));
const UPLOADS = path.join(__dirname, '..', 'public', 'uploads', 'products');

if (!photosDir) { console.error('Вкажіть папку з фото: npm run import:panno -- шлях\\до\\фото [шлях\\до\\panno.csv]'); process.exit(1); }

function findPhotos(dir) {
  const map = new Map();
  if (!fs.existsSync(dir)) return map;
  for (const file of fs.readdirSync(dir)) {
    const match = file.match(/^(PAN-\d+)\.(jpe?g|png|webp)$/i);
    if (match) map.set(match[1].toUpperCase(), path.join(dir, file));
  }
  return map;
}

async function main() {
  const records = csvFile ? readTable(fs.readFileSync(csvFile, 'utf8')) : [];
  const photos = findPhotos(photosDir);
  const { products, warnings } = buildPanels(records, { photos });
  const priced = products.filter(p => p.priceUah).length;
  console.log(`Таблиця: ${csvFile ?? 'немає'}. Фото знайдено: ${photos.size}. До імпорту: ${products.length} (з ціною: ${priced}).`);
  for (const warning of warnings) console.warn('  ⚠ ' + warning);
  if (dry) { console.log('Режим --dry: у базу нічого не записано.'); return; }

  const prisma = require('../lib/prisma');
  try {
    for (const category of require('../data/categories.json')) {
      await prisma.category.upsert({ where: { slug: category.slug }, update: {}, create: category });
    }
    fs.mkdirSync(UPLOADS, { recursive: true });
    let done = 0;
    for (const { imageFile, ...data } of products) {
      let images;
      if (imageFile) {
        const name = 'panno-' + data.sku + path.extname(imageFile).toLowerCase();
        fs.copyFileSync(imageFile, path.join(UPLOADS, name));
        images = { create: [{ url: '/uploads/products/' + name, position: 0 }] };
      }
      const existing = await prisma.product.findFirst({ where: { sku: data.sku } });
      if (existing) {
        await prisma.$transaction(async tx => {
          if (images) await tx.productImage.deleteMany({ where: { productId: existing.id } });
          await tx.product.update({ where: { id: existing.id }, data: { ...data, ...(images ? { images } : {}) } });
        });
      } else {
        await prisma.product.create({ data: { ...data, ...(images ? { images } : {}) } });
      }
      process.stdout.write(`\rІмпортовано: ${++done}/${products.length}`);
    }
    console.log('\nГотово.');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch(error => { console.error(error); process.exit(1); });
