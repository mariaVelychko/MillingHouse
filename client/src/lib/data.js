export function findInOrder(records, slugs = []) {
  const bySlug = new Map(records.map(record => [record.slug, record]));
  return slugs.map(slug => bySlug.get(slug)).filter(Boolean);
}

// Категорії товарів і окремі категорії робіт галереї (іконостаси, церковні меблі)
export const categoryInfo = (taxonomy, id) =>
  [...taxonomy.categories, ...(taxonomy.workCategories ?? [])].find(category => category.id === id);

// Опис може складатися з кількох абзаців, розділених переносом рядка
export const paragraphs = text => String(text ?? '').split('\n').map(line => line.trim()).filter(Boolean);

export function resolveImage(images, id) {
  const image = images[id];
  if (!image) return null;
  if (!image.from) return image.src ? image : null;
  const base = images[image.from];
  return base?.src ? { ...base, ...image } : null;
}

export const recordImages = (record, images) =>
  (record.images ?? []).map(id => resolveImage(images, id)).filter(Boolean);

export function resolveCartLine(item, products) {
  const record = products.find(p => p.slug === item.slug);
  if (!record) return null;
  if (record.variants?.length) {
    const variant = record.variants.find(v => v.sku === item.variant);
    if (!variant || variant.inStock === false) return null;
    return { ...item, record, variant, label: variant.label, unitPrice: variant.price.amount, key: item.slug + '|' + variant.sku };
  }
  if (item.variant || !record.price) return null;
  return { ...item, record, variant: null, label: null, unitPrice: record.price.amount, key: item.slug };
}
