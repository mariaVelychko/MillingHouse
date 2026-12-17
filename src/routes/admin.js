const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const DEFAULT_UPLOAD_DIR = path.join(__dirname, '..', 'public', 'uploads', 'products');
const IMAGE_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
// перші байти файлу, щоб під виглядом фото не завантажили щось інше
const looksLikeImage = (buf, type) => ({
  'image/jpeg': () => buf[0] === 0xff && buf[1] === 0xd8,
  'image/png': () => buf.subarray(0, 4).toString('hex') === '89504e47',
  'image/webp': () => buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP',
}[type]?.() ?? false);

const imageList = row => [...(row.images ?? [])].sort((a, b) => a.position - b.position).map(image => image.url);
const productView = row => ({
  id: row.id, slug: row.slug, sku: row.sku, title: row.title, description: row.description, material: row.material,
  heightCm: row.heightCm, widthCm: row.widthCm, priceUah: row.priceUah, oldPriceUah: row.oldPriceUah,
  inStock: row.inStock, colors: row.colors, categorySlug: row.categorySlug, imageUrls: imageList(row),
  variants: (row.variants ?? []).map(({ sku, label, priceUah, oldPriceUah, heightCm, widthCm, inStock }) => ({ sku, label, priceUah, oldPriceUah, heightCm, widthCm, inStock })),
});

module.exports = function adminRoutes(auth, service, { uploadDir = DEFAULT_UPLOAD_DIR } = {}) {
  const router = express.Router();
  const wrap = handler => (req, res, next) => Promise.resolve(handler(req, res)).catch(next);
  const idOf = req => (/^\d+$/.test(req.params.id) ? Number(req.params.id) : null);

  router.post('/login', auth.login);
  router.post('/logout', auth.logout);
  router.get('/me', auth.me);

  router.use(auth.requireAdmin); 

  router.get('/orders', wrap(async (req, res) => res.json(await service.listOrders())));
  router.patch('/orders/:number', wrap(async (req, res) => {
    const result = await service.setOrderStatus(req.params.number, req.body?.status);
    if (result.notFound) return res.status(404).json({ error: 'Замовлення не знайдено' });
    if (result.errors) return res.status(400).json({ errors: result.errors });
    res.json(result.order);
  }));

  router.get('/inquiries', wrap(async (req, res) => res.json(await service.listInquiries())));
  router.patch('/inquiries/:id', wrap(async (req, res) => {
    const id = idOf(req);
    const result = id === null ? { notFound: true } : await service.setInquiryStatus(id, req.body?.status);
    if (result.notFound) return res.status(404).json({ error: 'Запит не знайдено' });
    if (result.errors) return res.status(400).json({ errors: result.errors });
    res.json(result.inquiry);
  }));

  router.get('/categories', wrap(async (req, res) => res.json(await service.listCategories())));
  router.get('/products', wrap(async (req, res) => res.json((await service.listProducts()).map(productView))));
  router.get('/products/:id', wrap(async (req, res) => {
    const id = idOf(req);
    const product = id === null ? null : await service.getProduct(id);
    if (!product) return res.status(404).json({ error: 'Товар не знайдено' });
    res.json(productView(product));
  }));
  router.post('/products', wrap(async (req, res) => {
    const result = await service.createProduct(req.body);
    if (result.errors) return res.status(400).json({ errors: result.errors });
    res.status(201).json(productView(result.product));
  }));
  router.put('/products/:id', wrap(async (req, res) => {
    const id = idOf(req);
    if (id === null) return res.status(404).json({ error: 'Товар не знайдено' });
    const result = await service.updateProduct(id, req.body);
    if (result.notFound) return res.status(404).json({ error: 'Товар не знайдено' });
    if (result.errors) return res.status(400).json({ errors: result.errors });
    res.json(productView(result.product));
  }));
  router.patch('/products/:id/stock', wrap(async (req, res) => {
    const id = idOf(req);
    if (typeof req.body?.inStock !== 'boolean') return res.status(400).json({ error: 'Вкажіть inStock: true або false' });
    const result = id === null ? { notFound: true } : await service.setProductStock(id, req.body.inStock);
    if (result.notFound) return res.status(404).json({ error: 'Товар не знайдено' });
    res.json(productView(result.product));
  }));

  // Завантаження фото товару з комп’ютера: тіло запиту — сам файл (до 8 МБ)
  router.post('/uploads', express.raw({ type: Object.keys(IMAGE_TYPES), limit: '8mb' }), wrap(async (req, res) => {
    const type = String(req.headers['content-type'] ?? '').split(';')[0].trim();
    const ext = IMAGE_TYPES[type];
    if (!ext || !Buffer.isBuffer(req.body) || !req.body.length) return res.status(400).json({ error: 'Підтримуються фото JPG, PNG або WebP.' });
    if (!looksLikeImage(req.body, type)) return res.status(400).json({ error: 'Файл не схожий на фото.' });
    await fs.promises.mkdir(uploadDir, { recursive: true });
    const name = `p-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
    await fs.promises.writeFile(path.join(uploadDir, name), req.body);
    res.status(201).json({ url: '/uploads/products/' + name });
  }));

  router.delete('/products/:id', wrap(async (req, res) => {
    const id = idOf(req);
    const result = id === null ? { notFound: true } : await service.deleteProduct(id);
    if (result.notFound) return res.status(404).json({ error: 'Товар не знайдено' });
    res.status(204).end();
  }));

  return router;
};
