// Чиста логіка запитів з форми «Контакти»: без доступу до БД, тому легко тестується.
const TYPES = ['product', 'custom', 'other'];
const STATUSES = ['new', 'done'];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const str = value => (typeof value === 'string' ? value.trim() : '');

// Повертає { errors, value }; errors порожній, якщо все гаразд
function validateInquiryInput(body) {
  const input = body && typeof body === 'object' ? body : {};
  const errors = {};
  const value = {
    type: str(input.type) || 'other', name: str(input.name), email: str(input.email),
    phone: str(input.phone) || null, message: str(input.message), ref: str(input.ref).slice(0, 200) || null,
  };
  if (!TYPES.includes(value.type)) errors.type = 'Невідома тема запиту.';
  if (!value.name) errors.name = 'Вкажіть ім’я.';
  else if (value.name.length > 100) errors.name = 'Ім’я надто довге.';
  if (!value.email) errors.email = 'Вкажіть електронну пошту.';
  else if (value.email.length > 254 || !EMAIL.test(value.email)) errors.email = 'Перевірте формат електронної адреси.';
  if (value.phone && value.phone.length > 40) errors.phone = 'Телефон надто довгий.';
  if (value.message.length < 10) errors.message = 'Опишіть запит щонайменше 10 символами.';
  else if (value.message.length > 2000) errors.message = 'Повідомлення надто довге (до 2000 символів).';
  return { errors, value };
}

const validateInquiryStatus = status => STATUSES.includes(status);

// Простий обмежувач: не більше `limit` запитів з однієї адреси за `windowMs`
function createLimiter({ limit = 5, windowMs = 10 * 60 * 1000, now = Date.now } = {}) {
  const hits = new Map();
  return key => {
    const t = now();
    const recent = (hits.get(key) ?? []).filter(time => t - time < windowMs);
    if (recent.length >= limit) { hits.set(key, recent); return false; }
    recent.push(t); hits.set(key, recent);
    return true;
  };
}

module.exports = { validateInquiryInput, validateInquiryStatus, createLimiter, TYPES, STATUSES };
