// LiqPay: підпис, форма оплати, розбір відповіді й запит статусу. Без залежностей від БД.
const crypto = require('crypto');

const CHECKOUT_URL = 'https://www.liqpay.ua/api/3/checkout';
const REQUEST_URL = 'https://www.liqpay.ua/api/request';

const encode = object => Buffer.from(JSON.stringify(object)).toString('base64');
const decode = data => JSON.parse(Buffer.from(data, 'base64').toString('utf8'));

// signature = base64(sha1(private_key + data + private_key))
const sign = (privateKey, data) => crypto.createHash('sha1').update(privateKey + data + privateKey).digest('base64');

// Статуси LiqPay -> наш paymentStatus. «sandbox» — успішний тестовий платіж.
function paymentStatusOf(liqpayStatus) {
  if (liqpayStatus === 'success' || liqpayStatus === 'sandbox') return 'paid';
  if (['failure', 'error', 'reversed'].includes(liqpayStatus)) return 'failed';
  return 'pending';
}

function createLiqPay({ publicKey, privateKey, baseUrl = 'http://localhost:3000', fetchImpl = globalThis.fetch } = {}) {
  const enabled = Boolean(publicKey && privateKey);
  const origin = baseUrl.replace(/\/+$/, '');

  // Параметри форми, яку браузер відправляє на сторінку оплати LiqPay
  function checkout(order) {
    const data = encode({
      version: 3, public_key: publicKey, action: 'pay', amount: order.totalUah, currency: 'UAH',
      description: 'Замовлення ' + order.number + ' — MillingHouse', order_id: order.number, language: 'uk',
      result_url: `${origin}/order/${encodeURIComponent(order.number)}`,
      server_url: `${origin}/api/payments/liqpay/callback`,
    });
    return { action: CHECKOUT_URL, data, signature: sign(privateKey, data) };
  }

  // Перевіряє підпис callback і повертає розібрані дані або null
  function parseCallback(data, signature) {
    if (!enabled || typeof data !== 'string' || typeof signature !== 'string') return null;
    const expected = Buffer.from(sign(privateKey, data));
    const given = Buffer.from(signature);
    if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) return null;
    try { return decode(data); } catch { return null; }
  }

  // Запитує у LiqPay статус платежу (щоб працювало й на localhost, куди callback не дійде)
  async function requestStatus(orderNumber) {
    const data = encode({ version: 3, public_key: publicKey, action: 'status', order_id: orderNumber });
    const body = new URLSearchParams({ data, signature: sign(privateKey, data) });
    const response = await fetchImpl(REQUEST_URL, { method: 'POST', body });
    if (!response.ok) throw new Error('LiqPay ' + response.status);
    return response.json();
  }

  return { enabled, checkout, parseCallback, requestStatus };
}

module.exports = { createLiqPay, sign, encode, decode, paymentStatusOf };
