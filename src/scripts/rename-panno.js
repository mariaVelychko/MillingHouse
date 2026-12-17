require('dotenv').config();
const prisma = require('../lib/prisma');

const titles = {
  TV0002: 'Панно «Таємна вечеря» з різьбленою рамою',
  TV0001: 'Панно «Таємна вечеря» у класичній рамі',  
};

async function main() {
  for (const [sku, title] of Object.entries(titles)) {
    const { count } = await prisma.product.updateMany({ where: { sku }, data: { title } });
    console.log(count ? `✓ ${sku} → ${title}` : `! ${sku}: товар не знайдено`);
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
