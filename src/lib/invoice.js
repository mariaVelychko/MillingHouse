const path = require('path');
const PDFDocument = require('pdfkit');

const FONT = path.join(__dirname, '..', 'assets', 'fonts', 'DejaVuSans.ttf');
const BOLD = path.join(__dirname, '..', 'assets', 'fonts', 'DejaVuSans-Bold.ttf');

const DELIVERY = { nova_poshta: 'Нова пошта', pickup: 'Самовивіз' };
const PAYMENT = { cod: 'Оплата при отриманні', card: 'Оплата карткою онлайн' };
const PAYMENT_STATUS = { pending: 'очікує оплати', paid: 'сплачено', failed: 'оплата не пройшла' };

const money = amount => `${Number(amount).toLocaleString('uk-UA')} грн`;
const date = value => new Date(value).toLocaleDateString('uk-UA');

// Реквізити продавця беремо із змінних середовища; порожні рядки не виводимо
function sellerFromEnv(env = process.env) {
  return {
    name: env.SELLER_NAME || 'MillingHouse',
    details: env.SELLER_DETAILS || '',   // наприклад, ФОП, ІПН або ЄДРПОУ
    address: env.SELLER_ADDRESS || '',
    iban: env.SELLER_IBAN || '',
    email: env.SELLER_EMAIL || 'mlhouse.shop@gmail.com',
  };
}

// Рахунок у PDF. Персональні дані покупця (телефон, пошта) в нього не потрапляють,
// бо номер замовлення публічний. Повертає Promise<Buffer>.
function buildInvoice(order, seller = sellerFromEnv()) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 50, info: { Title: `Рахунок ${order.number}`, Author: seller.name } });
    const chunks = [];
    doc.on('data', chunk => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    doc.registerFont('regular', FONT).registerFont('bold', BOLD);

    const left = doc.page.margins.left;
    const width = doc.page.width - left - doc.page.margins.right;
    const brown = '#4a2f23';

    doc.font('bold').fontSize(20).fillColor(brown).text(seller.name.toUpperCase(), left, 50);
    doc.font('regular').fontSize(9).fillColor('#666').text('Вироби з натурального дерева', left, 74);

    doc.font('bold').fontSize(16).fillColor('#000').text(`Рахунок на замовлення № ${order.number}`, left, 110);
    doc.font('regular').fontSize(10).fillColor('#444').text(`від ${date(order.createdAt)}`, left, 132);

    // Продавець і покупець двома колонками
    const top = 165;
    const col = width / 2 - 10;
    const seller_lines = [seller.name, seller.details, seller.address, seller.iban && `IBAN: ${seller.iban}`, seller.email].filter(Boolean);
    const delivery = order.deliveryMethod === 'nova_poshta' && order.city
      ? `${DELIVERY.nova_poshta}: ${order.city}, ${order.warehouse}` : DELIVERY[order.deliveryMethod] ?? '';
    doc.font('bold').fontSize(9).fillColor('#888').text('ПРОДАВЕЦЬ', left, top).text('ПОКУПЕЦЬ', left + col + 20, top);
    doc.font('regular').fontSize(10).fillColor('#000').text(seller_lines.join('\n'), left, top + 16, { width: col });
    doc.text([order.customerName, delivery].filter(Boolean).join('\n'), left + col + 20, top + 16, { width: col });

    // Таблиця позицій
    let y = Math.max(doc.y, top + 80) + 24;
    const cols = [
      { x: left, w: 24, label: '№', align: 'left' },
      { x: left + 24, w: 240, label: 'Найменування', align: 'left' },
      { x: left + 264, w: 80, label: 'Артикул', align: 'left' },
      { x: left + 344, w: 40, label: 'К-сть', align: 'right' },
      { x: left + 384, w: 55, label: 'Ціна', align: 'right' },
      { x: left + 439, w: width - 439, label: 'Сума', align: 'right' },
    ];
    const header = () => {
      doc.rect(left, y - 4, width, 20).fill('#f0e8dc');
      doc.font('bold').fontSize(9).fillColor(brown);
      for (const c of cols) doc.text(c.label, c.x + 4, y, { width: c.w - 8, align: c.align });
      y += 22;
    };
    header();
    order.items.forEach((item, index) => {
      doc.font('regular').fontSize(9).fillColor('#000');
      const height = Math.max(doc.heightOfString(item.title, { width: cols[1].w - 8 }), 12) + 8;
      if (y + height > doc.page.height - 120) { doc.addPage(); y = 50; header(); doc.font('regular').fontSize(9).fillColor('#000'); }
      const cells = [String(index + 1), item.title, item.sku ?? '', String(item.quantity), money(item.unitPriceUah), money(item.unitPriceUah * item.quantity)];
      cells.forEach((text, i) => doc.text(text, cols[i].x + 4, y, { width: cols[i].w - 8, align: cols[i].align }));
      y += height;
      doc.moveTo(left, y - 3).lineTo(left + width, y - 3).lineWidth(0.5).strokeColor('#ddd').stroke();
    });

    // Підсумок
    y += 8;
    doc.font('bold').fontSize(13).fillColor('#000').text(`Разом до сплати: ${money(order.totalUah)}`, left, y, { width, align: 'right' });
    y = doc.y + 16;
    const status = PAYMENT_STATUS[order.paymentStatus] ?? order.paymentStatus;
    doc.font('regular').fontSize(10).fillColor('#444')
      .text(`Спосіб оплати: ${PAYMENT[order.paymentMethod] ?? order.paymentMethod}${order.paymentMethod === 'card' ? ` (${status})` : ''}`, left, y, { width });

    doc.font('regular').fontSize(9).fillColor('#888')
      .text('Дякуємо за замовлення! Документ сформовано автоматично й має інформаційний характер.', left, doc.page.height - 70, { width, align: 'center' });
    doc.end();
  });
}

module.exports = { buildInvoice, sellerFromEnv };
