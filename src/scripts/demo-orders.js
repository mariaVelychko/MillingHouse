require('dotenv').config();
const { priceOrder, orderNumber } = require('../services/orderLogic');

const DAY = 24 * 60 * 60 * 1000;

const CUSTOMERS = [
  { name: 'Олена Мельник', phone: '+380671234518', email: 'olena.kovalenko.ua@gmail.com' },
  { name: 'Андрій Коваленко', phone: '+380503348827', email: 'a.melnyk.lviv@ukr.net' },
  { name: 'Ірина Бойко', phone: '+380974415602', email: null },
  { name: 'Сергій Ткаченко', phone: '+380662379041', email: 'serhii.tkachenko84@gmail.com' },
  { name: 'Наталія Шевчук', phone: '+380682210937', email: 'natalia.shevchuk.te@gmail.com' },
  { name: 'Дмитро Кравченко', phone: '+380933457721', email: 'd.kravchenko@ukr.net' },
  { name: 'Оксана Бондаренко', phone: '+380955018346', email: null },
  { name: 'Василь Савчук', phone: '+380679902215', email: 'vasyl.savchuk.if@gmail.com' },
  { name: 'Юлія Поліщук', phone: '+380731148860', email: 'yulia.polishchuk.vn@gmail.com' },
  { name: 'Величко Марія', phone: '+380993111041', email: 'velichkomaria2609@gmail.com' },
  { name: 'Кирян Олена', phone: '+380962275380', email: 'olena.kiryian02@gmail.com' },
  { name: 'Роман Лисенко', phone: '+380634471259', email: null },
  { name: 'Катерина Мороз', phone: '+380987730514', email: 'kateryna.moroz.kh@gmail.com' },
  { name: 'Ігор Павлюк', phone: '+380672218843', email: 'ihor.pavliuk.cv@gmail.com' },
  { name: 'Світлана Руденко', phone: '+380993364702', email: 'svitlana.rudenko.dp@gmail.com' },
];

const PLACES = [
  { city: 'Київ', warehouse: 'Відділення №34: вул. Велика Васильківська, 72' },
  { city: 'Львів', warehouse: 'Відділення №12: вул. Городоцька, 120' },
  { city: 'Тернопіль', warehouse: 'Поштомат №5118: вул. Руська, 8' },
  { city: 'Чернівці', warehouse: 'Відділення №5: вул. Руська, 22' },
  { city: 'Одеса', warehouse: 'Відділення №27: вул. Канатна, 81' },
  { city: 'Дніпро', warehouse: 'Відділення №9: просп. Дмитра Яворницького, 50' },
  { city: 'Івано-Франківськ', warehouse: 'Відділення №3: вул. Незалежності, 41' },
  { city: 'Вінниця', warehouse: 'Поштомат №2047: вул. Соборна, 15' },
  { city: 'Харків', warehouse: 'Відділення №18: вул. Сумська, 64' },
  { city: 'Хмельницький', warehouse: 'Відділення №2: вул. Проскурівська, 30' },
];

const PLAN = [
  { daysAgo: 21, status: 'done', delivery: 'nova_poshta', payment: 'card', paid: 'paid' },
  { daysAgo: 19, status: 'done', delivery: 'nova_poshta', payment: 'cod' },
  { daysAgo: 17, status: 'done', delivery: 'pickup', payment: 'cod', comment: 'Заберу в суботу зранку.' },
  { daysAgo: 15, status: 'done', delivery: 'nova_poshta', payment: 'card', paid: 'paid' },
  { daysAgo: 13, status: 'cancelled', delivery: 'nova_poshta', payment: 'card', paid: 'failed', comment: 'Передумала, вибачте.' },
  { daysAgo: 11, status: 'done', delivery: 'nova_poshta', payment: 'cod', comment: 'Подзвоніть перед відправкою, будь ласка.' },
  { daysAgo: 9, status: 'shipped', delivery: 'nova_poshta', payment: 'card', paid: 'paid' },
  { daysAgo: 8, status: 'shipped', delivery: 'nova_poshta', payment: 'cod' },
  { daysAgo: 6, status: 'shipped', delivery: 'nova_poshta', payment: 'card', paid: 'paid', comment: 'Це подарунок, покладіть, будь ласка, без чека.' },
  { daysAgo: 5, status: 'confirmed', delivery: 'nova_poshta', payment: 'cod' },
  { daysAgo: 4, status: 'confirmed', delivery: 'nova_poshta', payment: 'card', paid: 'paid', comment: 'Потрібно до 25 грудня.' },
  { daysAgo: 3, status: 'confirmed', delivery: 'pickup', payment: 'card', paid: 'paid' },
  { daysAgo: 2, status: 'done', delivery: 'nova_poshta', payment: 'cod' },
  { daysAgo: 1, status: 'new', delivery: 'nova_poshta', payment: 'card', paid: 'pending' },
  { daysAgo: 0, status: 'new', delivery: 'nova_poshta', payment: 'cod' },
];

const INQUIRIES = [
  { daysAgo: 12, type: 'custom', name: 'Павло Гуменюк', email: 'pavlo.humeniuk@gmail.com', phone: '+380671180342', status: 'done',
    message: 'Добрий день! Чи можете виготовити іконостас для каплиці приблизно 3 метри завширшки? Надішлю фото приміщення.' },
  { daysAgo: 8, type: 'product', name: 'Анна Литвин', email: 'anna.lytvyn@ukr.net', status: 'done', ref: 'Панно «Таємна вечеря»',
    message: 'Чи є панно «Таємна вечеря» меншого розміру, приблизно 50 см завширшки?' },
  { daysAgo: 5, type: 'other', name: 'Микола Дячук', email: 'm.diachuk@gmail.com', phone: '+380503317726', status: 'done',
    message: 'Чи можна забрати замовлення самовивозом у Чернівцях і оплатити на місці?' },
  { daysAgo: 2, type: 'custom', name: 'Христина Федорук', email: 'khrystyna.fedoruk@gmail.com', status: 'new', ref: 'Різдво Христове',
    message: 'Хочу замовити різьблене панно «Різдво Христове» в подарунок батькам. Скільки часу займає виготовлення?' },
  { daysAgo: 0, type: 'product', name: 'Олег Марчук', email: 'oleh.marchuk.ua@gmail.com', phone: '+380962204415', status: 'new',
    message: 'Чи можна надрукувати брелок у іншому кольорі, наприклад зеленому? Потрібно 10 штук для команди.' },
];

function random(seed = 42) {
  let state = seed;
  return () => { state = (state * 1103515245 + 12345) % 2147483648; return state / 2147483648; };
}

function buyable(products) {
  return products.flatMap(product => {
    const variants = (product.variants ?? []).filter(v => v.inStock !== false);
    if (product.variants?.length) return variants.length ? [{ product, variants }] : [];
    return product.priceUah && product.inStock !== false ? [{ product, variants: [] }] : [];
  });
}

function buildDemoOrders(products, now = new Date()) {
  const pool = buyable(products);
  if (!pool.length) throw new Error('У базі немає товарів із ціною. Спершу імпортуйте каталог.');
  const rnd = random();
  const pick = list => list[Math.floor(rnd() * list.length)];
  return PLAN.map((plan, index) => {
    const customer = CUSTOMERS[index % CUSTOMERS.length];
    const count = 1 + Math.floor(rnd() * 3);
    const items = [];
    for (let i = 0; i < count; i += 1) {
      const { product, variants } = pick(pool);
      const item = { slug: product.slug, qty: rnd() < 0.75 ? 1 : 2 };
      if (variants.length) item.variant = pick(variants).sku;
      if (!items.some(x => x.slug === item.slug)) items.push(item);
    }
    const priced = priceOrder(items, products);
    if (priced.error) throw new Error(priced.error);
    const place = PLACES[index % PLACES.length];
    const createdAt = new Date(now.getTime() - plan.daysAgo * DAY - Math.floor(rnd() * 8) * 60 * 60 * 1000);
    return {
      createdAt,
      status: plan.status,
      customerName: customer.name, phone: customer.phone, email: customer.email, comment: plan.comment ?? null,
      deliveryMethod: plan.delivery,
      city: plan.delivery === 'nova_poshta' ? place.city : null,
      warehouse: plan.delivery === 'nova_poshta' ? place.warehouse : null,
      paymentMethod: plan.payment,
      paymentStatus: plan.payment === 'card' ? plan.paid : 'pending',
      totalUah: priced.total,
      lines: priced.lines,
    };
  });
}

function buildDemoInquiries(now = new Date()) {
  return INQUIRIES.map(({ daysAgo, ...inquiry }) => ({
    phone: null, ref: null, ...inquiry, createdAt: new Date(now.getTime() - daysAgo * DAY - 3 * 60 * 60 * 1000),
  }));
}

async function main() {
  if (!process.argv.includes('--yes')) {
    console.log('Скрипт ВИДАЛИТЬ усі замовлення й запити і створить демонстраційні.');
    console.log('Щоб продовжити, запустіть:  node scripts/demo-orders.js --yes');
    return;
  }
  const prisma = require('../lib/prisma');
  try {
    const products = await prisma.product.findMany({ include: { variants: true } });
    const orders = buildDemoOrders(products);
    const inquiries = buildDemoInquiries();

    await prisma.$transaction(async tx => {
      await tx.$executeRawUnsafe('TRUNCATE TABLE "OrderItem", "Order", "Inquiry" RESTART IDENTITY CASCADE');
      for (const { lines, ...data } of [...orders].sort((a, b) => a.createdAt - b.createdAt)) {
        const created = await tx.order.create({ data: { ...data, number: 'tmp-' + Math.random().toString(36).slice(2), items: { create: lines } } });
        await tx.order.update({ where: { id: created.id }, data: { number: orderNumber(created.id, created.createdAt) } });
      }
      for (const data of inquiries) await tx.inquiry.create({ data });
    }, { timeout: 30000 });
    console.log(`✓ Створено замовлень: ${orders.length}, запитів: ${inquiries.length}`);
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch(error => { console.error(error); process.exitCode = 1; });
}

module.exports = { buildDemoOrders, buildDemoInquiries };
