const prisma = require('../lib/prisma');
const { validateProductInput, validateStatus } = require('./adminLogic');

const productInclude = { images: { orderBy: { position: 'asc' } }, variants: { orderBy: { position: 'asc' } } };

function mapPrismaError(error) {
  if (error.code === 'P2002') {
    const target = String(error.meta?.target ?? '');
    if (error.meta?.modelName === 'ProductVariant') return { errors: { variants: 'Такий артикул розміру вже є в іншому товарі.' } };
    if (target.includes('sku')) return { errors: { sku: 'Товар з таким артикулом уже є.' } };
    return { errors: { title: 'Товар з такою назвою вже є. Змініть назву або вкажіть артикул.' } };
  }
  if (error.code === 'P2003') return { errors: { categorySlug: 'Такої категорії немає.' } };
  throw error;
}

const toData = ({ imageUrls, variants, ...rest }) => ({
  ...rest, images: { create: imageUrls.map((url, position) => ({ url, position })) }, variants: { create: variants },
});

module.exports = {
  ...require('./inquiryService'),
  listOrders: () => prisma.order.findMany({ orderBy: { id: 'desc' }, include: { items: true } }),

  async setOrderStatus(number, status) {
    if (!validateStatus(status)) return { errors: { status: 'Невідомий статус.' } };
    try { return { order: await prisma.order.update({ where: { number }, data: { status }, include: { items: true } }) }; }
    catch (error) { if (error.code === 'P2025') return { notFound: true }; throw error; }
  },

  listCategories: () => prisma.category.findMany({ orderBy: { slug: 'asc' } }),
  listProducts: () => prisma.product.findMany({ orderBy: { id: 'desc' }, include: productInclude }),
  getProduct: id => prisma.product.findUnique({ where: { id }, include: productInclude }),

  async createProduct(body) {
    const { errors, value } = validateProductInput(body);
    if (Object.keys(errors).length) return { errors };
    // якщо автоматична адреса вже зайнята, додаємо до неї -2, -3...
    for (let attempt = 1; ; attempt++) {
      const slug = attempt === 1 ? value.slug : `${value.slug}-${attempt}`;
      try { return { product: await prisma.product.create({ data: toData({ ...value, slug }), include: productInclude }) }; }
      catch (error) {
        const slugTaken = error.code === 'P2002' && String(error.meta?.target ?? '').includes('slug');
        if (!slugTaken || body.slug || attempt >= 20) return mapPrismaError(error);
      }
    }
  },

  async setProductStock(id, inStock) {
    try { return { product: await prisma.product.update({ where: { id }, data: { inStock: inStock === true }, include: productInclude }) }; }
    catch (error) { if (error.code === 'P2025') return { notFound: true }; throw error; }
  },

  async updateProduct(id, body) {
    const { errors, value } = validateProductInput(body);
    if (Object.keys(errors).length) return { errors };
    const { images, variants, ...data } = toData(value);
    try {
      const product = await prisma.$transaction(async tx => {
        await tx.productImage.deleteMany({ where: { productId: id } });
        await tx.productVariant.deleteMany({ where: { productId: id } });
        return tx.product.update({ where: { id }, data: { ...data, images, variants }, include: productInclude });
      });
      return { product };
    } catch (error) {
      if (error.code === 'P2025') return { notFound: true };
      return mapPrismaError(error);
    }
  },

  async deleteProduct(id) {
    try { await prisma.product.delete({ where: { id } }); return { ok: true }; }
    catch (error) { if (error.code === 'P2025') return { notFound: true }; throw error; }
  },
};
