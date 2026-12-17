const ORDER_STATUSES = ['new', 'confirmed', 'shipped', 'done', 'cancelled'];

const CYR = {
  а: 'a', б: 'b', в: 'v', г: 'h', ґ: 'g', д: 'd', е: 'e', є: 'ie', ж: 'zh', з: 'z', и: 'y', і: 'i', ї: 'i', й: 'i',
  к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch',
  ш: 'sh', щ: 'shch', ь: '', ю: 'iu', я: 'ia', ы: 'y', э: 'e', ъ: '',
};

function slugify(title) {
  const slug = String(title ?? '').toLowerCase().replace(/['’ʼ]/g, '')
    .replace(/[а-яґєіїыэъь]/g, ch => CYR[ch] ?? '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
  return slug;
}

const text = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const optNumber = value => (value === '' || value === null || value === undefined ? null : Number(value));

function validateProductInput(body = {}) {
  const errors = {};
  const title = text(body.title, 200);
  if (title.length < 2) errors.title = 'Вкажіть назву.';

  // Адреса сторінки (slug) створюється автоматично з назви й артикула; при редагуванні лишається стара
  const sku = text(body.sku, 60);
  const slug = text(body.slug, 100).toLowerCase() || [slugify(title), slugify(sku)].filter(Boolean).join('-').slice(0, 90);
  if (!slug || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) errors.title ??= 'Назва має містити літери або цифри.';

  const categorySlug = text(body.categorySlug, 60);
  if (!categorySlug) errors.categorySlug = 'Оберіть категорію.';

  const priceUah = optNumber(body.priceUah);
  if (priceUah !== null && (!Number.isInteger(priceUah) || priceUah < 0)) errors.priceUah = 'Ціна — ціле число від 0.';
  const oldPriceUah = optNumber(body.oldPriceUah);
  if (oldPriceUah !== null && (!Number.isInteger(oldPriceUah) || oldPriceUah < 0)) errors.oldPriceUah = 'Стара ціна — ціле число від 0.';

  const dims = {};
  for (const key of ['heightCm', 'widthCm']) {
    const value = optNumber(body[key]);
    if (value !== null && (!Number.isFinite(value) || value <= 0 || value > 1000)) errors[key] = 'Розмір у см, більше 0.';
    dims[key] = value;
  }

  const rawUrls = Array.isArray(body.imageUrls) ? body.imageUrls : [];
  const imageUrls = rawUrls.map(url => text(url, 1000)).filter(Boolean);
  // фото: завантажені на сайт (/uploads/...) або посилання http(s)
  if (imageUrls.length > 10) errors.imageUrls = 'Не більше 10 фото.';
  else if (imageUrls.some(url => !/^(https?:\/\/\S+|\/uploads\/[\w./-]+)$/i.test(url) || url.includes('..'))) errors.imageUrls = 'Невірне посилання на фото.';

  const variants = [];
  const rawVariants = Array.isArray(body.variants) ? body.variants : [];
  if (rawVariants.length > 20) errors.variants = 'Не більше 20 розмірів.';
  const seen = new Set();
  rawVariants.forEach((raw, position) => {
    const sku = text(raw?.sku, 60), label = text(raw?.label, 60);
    const price = optNumber(raw?.priceUah), old = optNumber(raw?.oldPriceUah);
    const height = optNumber(raw?.heightCm), width = optNumber(raw?.widthCm);
    const row = `Розмір ${position + 1}: `;
    if (!sku || !label) errors.variants = row + 'вкажіть артикул і назву.';
    else if (seen.has(sku)) errors.variants = row + 'артикул повторюється.';
    else if (price === null || !Number.isInteger(price) || price <= 0) errors.variants = row + 'ціна — ціле число більше 0.';
    else if (old !== null && (!Number.isInteger(old) || old < 0)) errors.variants = row + 'стара ціна — ціле число.';
    else if ([height, width].some(v => v !== null && (!Number.isFinite(v) || v <= 0 || v > 1000))) errors.variants = row + 'розміри в см, більше 0.';
    seen.add(sku);
    variants.push({ sku, label, priceUah: price, oldPriceUah: old, heightCm: height, widthCm: width, inStock: raw?.inStock !== false, position });
  });

  const colors = (Array.isArray(body.colors) ? body.colors : []).map(color => text(color, 40)).filter(Boolean).slice(0, 12);

  return {
    errors,
    value: {
      title, slug, sku: sku || null, categorySlug,
      description: text(body.description, 5000) || null, material: text(body.material, 40) || null,
      priceUah: variants.length ? Math.min(...variants.map(v => v.priceUah)) : priceUah,
      oldPriceUah: variants.length ? null : oldPriceUah, ...dims, inStock: body.inStock !== false, colors, imageUrls, variants,
    },
  };
}

const validateStatus = status => ORDER_STATUSES.includes(status);

module.exports = { ORDER_STATUSES, slugify, validateProductInput, validateStatus };
