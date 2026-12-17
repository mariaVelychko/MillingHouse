export async function adminFetch(path, { method = 'GET', body } = {}) {
  const response = await fetch('/api/admin' + path, {
    method, headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined,
  });
  const data = response.status === 204 ? null : await response.json().catch(() => null);
  return { status: response.status, ok: response.ok, data };
}

export const inquiryStatusLabels = { new: 'Новий', done: 'Оброблений' };

export const statusLabels = { new: 'Нове', confirmed: 'Підтверджене', shipped: 'Відправлене', done: 'Виконане', cancelled: 'Скасоване' };

// Завантажує фото з комп’ютера на сервер і повертає його адресу
export async function uploadImage(file) {
  const response = await fetch('/api/admin/uploads', { method: 'POST', headers: { 'Content-Type': file.type }, body: file });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error ?? 'Не вдалося завантажити фото.');
  return data.url;
}

export const materialLabels = { wood: 'Дерево', plastic: 'Пластик', metal: 'Метал' };

export const emptyProduct = {
  title: '', slug: '', sku: '', categorySlug: '', priceUah: '', oldPriceUah: '', heightCm: '', widthCm: '',
  material: '', inStock: true, colors: '', imageUrls: [], description: '', variants: [],
};

export const emptyVariant = { sku: '', label: '', priceUah: '', oldPriceUah: '', heightCm: '', widthCm: '', inStock: true };

export const productToForm = p => ({
  title: p.title ?? '', slug: p.slug ?? '', sku: p.sku ?? '', categorySlug: p.categorySlug ?? '',
  priceUah: p.priceUah ?? '', oldPriceUah: p.oldPriceUah ?? '', heightCm: p.heightCm ?? '', widthCm: p.widthCm ?? '',
  material: p.material ?? '', inStock: p.inStock !== false, colors: (p.colors ?? []).join(', '),
  imageUrls: [...(p.imageUrls ?? [])], description: p.description ?? '',
  variants: (p.variants ?? []).map(v => ({
    sku: v.sku, label: v.label, priceUah: v.priceUah ?? '', oldPriceUah: v.oldPriceUah ?? '',
    heightCm: v.heightCm ?? '', widthCm: v.widthCm ?? '', inStock: v.inStock !== false,
  })),
});

export const formToProduct = f => ({
  ...f,
  colors: f.colors.split(',').map(s => s.trim()).filter(Boolean),
  imageUrls: f.imageUrls,
});

// розмір заповнено, якщо є назва, артикул і ціна
export const variantFilled = v => Boolean(v.label.trim() && v.sku.trim() && String(v.priceUah).trim());
