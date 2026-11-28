// Імпорт іграшок: таблиця (CSV з Excel) + папка з фото, названими за артикулом.
// Запуск:  npm run import:toys -- ..\materials\toys\toys.csv [..\materials\toys\photos] [--dry]
// Папка з фото за замовчуванням — «photos» поруч із CSV. Скрипт можна запускати повторно (оновлює за артикулом).
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { readTable, buildToys } = require('../services/toysImport');

const args = process.argv.slice(2);
const dry = args.includes('--dry');
const [csvFile, photosArg] = args.filter(arg => !arg.startsWith('--'));
const UPLOADS = path.join(__dirname, '..', 'public', 'uploads', 'products');

if (!csvFile) { console.error('Вкажіть CSV: npm run import:toys -- шлях\\до\\toys.csv [шлях\\до\\фото]'); process.exit(1); }
const photosDir = photosArg ?? path.join(path.dirname(csvFile), 'photos');

function findPhotos(dir) {
  const map = new Map();
  if (!fs.existsSync(dir)) return map;
  for (const file of fs.readdirSync(dir)) {
    const match = file.match(/^(.+)\.(jpe?g|png|webp)$/i);
    if (match) map.set(match[1], path.join(dir, file));
  }
  return map;
}

async function main() {
  const records = readTable(fs.readFileSync(csvFile, 'utf8'));
  const photos = findPhotos(photosDir);
  const { products, warnings, skipped } = buildToys(records, { photos });
  console.log(`Рядків у таблиці: ${records.length}. До імпорту: ${products.length}. Пропущено (не заповнені): ${skipped}. Фото знайдено: ${photos.size} (${photosDir}).`);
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
        const name = 'toy-' + data.sku + path.extname(imageFile).toLowerCase();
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
