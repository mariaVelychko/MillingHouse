import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderApp } from './render.jsx';
import { formToProduct, productToForm } from '../lib/adminApi.js';

const res = (status, body) => Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(body ?? null) });

function mockApi(routes) {
  const fn = vi.fn((url, options = {}) => {
    const method = options.method ?? 'GET';
    const hit = routes.find(([m, path]) => m === method && url.startsWith(path));
    return hit ? hit[2](options) : res(404, { error: 'x' });
  });
  vi.stubGlobal('fetch', fn);
  return fn;
}

const order = { id: 1, number: 'MH-261124-0001', status: 'new', customerName: 'Марія', phone: '+380671234567', email: null, comment: 'Подарунок',
  deliveryMethod: 'nova_poshta', city: 'Київ', warehouse: 'Відділення 1', paymentMethod: 'cod', totalUah: 1600, createdAt: '2026-11-24T10:00:00Z',
  items: [{ id: 1, title: 'Лампа Зірка', quantity: 2, unitPriceUah: 800 }] };

describe('форма товару: перетворення', () => {
  it('туди й назад', () => {
    const form = productToForm({ title: 'Лампа', colors: ['білий', 'чорний'], imageUrls: ['https://a/1.jpg', 'https://a/2.jpg'], inStock: true });
    expect(form.colors).toBe('білий, чорний');
    const body = formToProduct(form);
    expect(body.colors).toEqual(['білий', 'чорний']);
    expect(body.imageUrls).toEqual(['https://a/1.jpg', 'https://a/2.jpg']);
  });
});

describe('форма товару: розміри', () => {
  it('варіанти туди й назад', () => {
    const form = productToForm({ title: 'Хрест', variants: [{ sku: 'K1', label: '300мм', priceUah: 600, heightCm: 30, inStock: true }] });
    expect(form.variants).toEqual([{ sku: 'K1', label: '300мм', priceUah: 600, oldPriceUah: '', heightCm: 30, widthCm: '', inStock: true }]);
    expect(formToProduct(form).variants).toHaveLength(1);
  });
});

describe('панель адміністратора', () => {
  it('редактор розмірів: додає розмір і відправляє його, поле ціни товару ховається', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi([
      ['GET', '/api/admin/me', () => res(200, { admin: true, configured: true })],
      ['GET', '/api/admin/categories', () => res(200, [{ slug: 'tserkovni-vyroby', title: 'Церковні вироби' }])],
      ['POST', '/api/admin/products', () => res(201, { id: 6 })],
      ['GET', '/api/admin/products', () => res(200, [])],
    ]);
    renderApp('/admin/products/new');
    await user.type(await screen.findByLabelText('Назва *'), 'Хрест');
    await user.selectOptions(screen.getByLabelText('Категорія *'), 'tserkovni-vyroby');
    expect(screen.getByLabelText('Ціна, грн')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '+ Додати розмір' }));
    expect(screen.queryByLabelText('Ціна, грн')).toBeNull();
    // порожній рядок не дає додати ще один
    await user.click(screen.getByRole('button', { name: '+ Додати розмір' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Спершу заповніть');
    expect(screen.queryByLabelText('Розмір 2')).toBeNull();
    await user.type(screen.getByLabelText('Артикул, розмір 1'), 'K300');
    await user.type(screen.getByLabelText('Розмір 1'), '300мм');
    await user.type(screen.getByLabelText('Ціна, розмір 1'), '600');
    await user.click(screen.getByRole('button', { name: 'Зберегти' }));
    expect(await screen.findByText(/Товар додано/)).toBeInTheDocument();
    const post = fetchMock.mock.calls.find(([, o]) => o?.method === 'POST');
    expect(JSON.parse(post[1].body).variants).toEqual([{ sku: 'K300', label: '300мм', priceUah: '600', oldPriceUah: '', heightCm: '', widthCm: '', inStock: true }]);
    vi.unstubAllGlobals();
  });

  it('без входу показує форму входу, помилка при невірному паролі, потім вхід', async () => {
    const user = userEvent.setup();
    let loggedIn = false;
    mockApi([
      ['GET', '/api/admin/me', () => res(200, { admin: loggedIn, configured: true })],
      ['POST', '/api/admin/login', ({ body }) => (JSON.parse(body).password === 'ok' ? (loggedIn = true, res(200, { ok: true })) : res(401, { error: 'Невірний логін або пароль' }))],
      ['GET', '/api/admin/orders', () => res(200, [])],
    ]);
    renderApp('/admin/orders');
    await user.type(await screen.findByLabelText('Логін'), 'admin');
    await user.type(screen.getByLabelText('Пароль'), 'bad');
    await user.click(screen.getByRole('button', { name: 'Увійти' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Невірний логін або пароль');
    await user.clear(screen.getByLabelText('Пароль'));
    await user.type(screen.getByLabelText('Пароль'), 'ok');
    await user.click(screen.getByRole('button', { name: 'Увійти' }));
    expect(await screen.findByRole('heading', { name: /Замовлення/ })).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it('список замовлень: деталі та зміна статусу', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi([
      ['GET', '/api/admin/me', () => res(200, { admin: true, configured: true })],
      ['GET', '/api/admin/orders', () => res(200, [order])],
      ['PATCH', '/api/admin/orders/MH-261124-0001', ({ body }) => res(200, { ...order, status: JSON.parse(body).status })],
    ]);
    renderApp('/admin/orders');
    expect(await screen.findByText('MH-261124-0001')).toBeInTheDocument();
    expect(screen.getByText('При отриманні')).toBeInTheDocument();
    const toggle = screen.getByRole('button', { name: 'Деталі' });
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(/Подарунок/)).toBeInTheDocument();
    expect(screen.queryByText('Сума (без скасованих)')).not.toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Статус MH-261124-0001'), 'shipped');
    await waitFor(() => expect(screen.getByLabelText('Статус MH-261124-0001')).toHaveValue('shipped'));
    const patch = fetchMock.mock.calls.find(([, o]) => o?.method === 'PATCH');
    expect(JSON.parse(patch[1].body)).toEqual({ status: 'shipped' });
    vi.unstubAllGlobals();
  });

  it('список замовлень: значок оплати карткою залежить від стану', async () => {
    const paid = { ...order, number: 'MH-2', paymentMethod: 'card', paymentStatus: 'paid' };
    const waiting = { ...order, number: 'MH-3', paymentMethod: 'card', paymentStatus: 'pending' };
    mockApi([
      ['GET', '/api/admin/me', () => res(200, { admin: true, configured: true })],
      ['GET', '/api/admin/orders', () => res(200, [paid, waiting])],
    ]);
    renderApp('/admin/orders');
    expect(await screen.findByText('Оплачено')).toHaveClass('pay-badge--paid');
    expect(screen.getByText('Очікує оплати')).toHaveClass('pay-badge--pending');
    vi.unstubAllGlobals();
  });

  it('список замовлень: підсумки, фільтр за статусом і пошук', async () => {
    const user = userEvent.setup();
    const shipped = { ...order, number: 'MH-9', customerName: 'Олена', phone: '+380991112233', status: 'shipped' };
    mockApi([
      ['GET', '/api/admin/me', () => res(200, { admin: true, configured: true })],
      ['GET', '/api/admin/orders', () => res(200, [order, shipped])],
    ]);
    renderApp('/admin/orders');
    expect(await screen.findByText('MH-261124-0001')).toBeInTheDocument();
    // «Потребує уваги»: одне нове замовлення, клік показує лише нові
    const task = screen.getByRole('button', { name: /нове замовлення/ });
    await user.click(task);
    expect(task).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByText('MH-9')).toBeNull();
    await user.click(screen.getByRole('button', { name: /Відправлене/ }));
    expect(screen.queryByText('MH-261124-0001')).toBeNull();
    expect(screen.getByText('MH-9')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Усі/ }));
    await user.type(screen.getByLabelText('Пошук замовлень'), 'олен');
    expect(screen.queryByText('MH-261124-0001')).toBeNull();
    expect(screen.getByText('MH-9')).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it('додавання товару: відправляє дані й повертає до списку', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi([
      ['GET', '/api/admin/me', () => res(200, { admin: true, configured: true })],
      ['GET', '/api/admin/categories', () => res(200, [{ slug: 'lampy', title: 'Лампи' }])],
      ['POST', '/api/admin/uploads', () => res(201, { url: '/uploads/products/p-1.jpg' })],
      ['POST', '/api/admin/products', () => res(201, { id: 5, title: 'Лампа Місяць' })],
      ['GET', '/api/admin/products', () => res(200, [])],
    ]);
    renderApp('/admin/products/new');
    await user.type(await screen.findByLabelText('Назва *'), 'Лампа Місяць');
    await user.selectOptions(screen.getByLabelText('Категорія *'), 'lampy');
    await user.type(screen.getByLabelText('Ціна, грн'), '450');
    // фото завантажується з комп’ютера, а не вписується посиланням
    fireEvent.change(screen.getByLabelText('Вибрати фото товару'), { target: { files: [new File(['x'], 'a.jpg', { type: 'image/jpeg' })] } });
    expect(await screen.findByAltText('Фото 1')).toHaveAttribute('src', '/uploads/products/p-1.jpg');
    await user.click(screen.getByRole('switch', { name: 'Товар у наявності' }));
    await user.click(screen.getByRole('button', { name: 'Зберегти' }));
    expect(await screen.findByText(/Товар додано/)).toBeInTheDocument();
    const post = fetchMock.mock.calls.find(([url, o]) => o?.method === 'POST' && url === '/api/admin/products');
    expect(JSON.parse(post[1].body)).toMatchObject({ title: 'Лампа Місяць', categorySlug: 'lampy', priceUah: '450', inStock: false, imageUrls: ['/uploads/products/p-1.jpg'] });
    vi.unstubAllGlobals();
  });

  it('показує помилки валідації від сервера біля полів', async () => {
    const user = userEvent.setup();
    mockApi([
      ['GET', '/api/admin/me', () => res(200, { admin: true, configured: true })],
      ['GET', '/api/admin/categories', () => res(200, [])],
      ['POST', '/api/admin/products', () => res(400, { errors: { title: 'Вкажіть назву.', sku: 'Товар з таким артикулом уже є.' } })],
    ]);
    renderApp('/admin/products/new');
    expect(screen.queryByLabelText(/slug/)).toBeNull();
    await user.click(await screen.findByRole('button', { name: 'Зберегти' }));
    expect(await screen.findByText('Вкажіть назву.')).toBeInTheDocument();
    expect(screen.getByText('Товар з таким артикулом уже є.')).toBeInTheDocument();
    expect(screen.getByText('Перевірте поля, позначені червоним.')).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it('видалення товару питає підтвердження', async () => {
    const user = userEvent.setup();
    const product = { id: 3, title: 'Лампа Сонце', categorySlug: 'lampy', priceUah: 1200, inStock: true };
    const fetchMock = mockApi([
      ['GET', '/api/admin/me', () => res(200, { admin: true, configured: true })],
      ['GET', '/api/admin/products', () => res(200, [product])],
      ['DELETE', '/api/admin/products/3', () => res(204)],
    ]);
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    renderApp('/admin/products');
    const button = await screen.findByRole('button', { name: 'Видалити' });
    await user.click(button);
    expect(fetchMock.mock.calls.some(([, o]) => o?.method === 'DELETE')).toBe(false);
    await user.click(button);
    await waitFor(() => expect(screen.queryByText('Лампа Сонце')).not.toBeInTheDocument());
    confirm.mockRestore(); vi.unstubAllGlobals();
  });

  it('запити: список і зміна статусу', async () => {
    const user = userEvent.setup();
    const inquiry = { id: 7, createdAt: '2026-11-28T10:00:00Z', type: 'custom', name: 'Олена', email: 'o@a.ua', phone: null, message: 'Потрібна панель 40×60', ref: null, status: 'new' };
    const fetchMock = mockApi([
      ['GET', '/api/admin/me', () => res(200, { admin: true, configured: true })],
      ['PATCH', '/api/admin/inquiries/7', () => res(200, { ...inquiry, status: 'done' })],
      ['GET', '/api/admin/inquiries', () => res(200, [inquiry])],
    ]);
    renderApp('/admin/inquiries');
    expect(await screen.findByText('Потрібна панель 40×60')).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Статус запиту від Олена'), 'done');
    await waitFor(() => expect(screen.getByLabelText('Статус запиту від Олена')).toHaveValue('done'));
    expect(fetchMock.mock.calls.some(([url, o]) => url === '/api/admin/inquiries/7' && o.method === 'PATCH')).toBe(true);
  });

  it('наявність перемикається прямо в списку товарів', async () => {
    const user = userEvent.setup();
    const product = { id: 3, title: 'Лампа Сонце', categorySlug: 'lampy', priceUah: 1200, inStock: true };
    const fetchMock = mockApi([
      ['GET', '/api/admin/me', () => res(200, { admin: true, configured: true })],
      ['GET', '/api/admin/categories', () => res(200, [{ slug: 'lampy', title: 'Лампи' }])],
      ['GET', '/api/admin/products', () => res(200, [product])],
      ['PATCH', '/api/admin/products/3/stock', ({ body }) => res(200, { ...product, ...JSON.parse(body) })],
    ]);
    renderApp('/admin/products');
    const toggle = await screen.findByRole('switch', { name: 'Наявність: Лампа Сонце' });
    expect(await screen.findByText('Лампи')).toBeInTheDocument();
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    const patch = fetchMock.mock.calls.find(([, o]) => o?.method === 'PATCH');
    expect(JSON.parse(patch[1].body)).toEqual({ inStock: false });
    vi.unstubAllGlobals();
  });
});
