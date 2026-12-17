import { describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderApp } from './render.jsx';
import { validateCheckout } from '../lib/orders.js';

const json = (status, body) => Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(body) });

describe('валідація форми', () => {
  const base = { customerName: 'Марія', phone: '0671234567', email: '', comment: '', deliveryMethod: 'pickup', city: '', warehouse: '', paymentMethod: 'cod' };
  it('самовивіз не вимагає міста', () => expect(validateCheckout(base)).toEqual({}));
  it('Нова Пошта вимагає місто й відділення', () => {
    expect(Object.keys(validateCheckout({ ...base, deliveryMethod: 'nova_poshta' }))).toEqual(['city', 'warehouse']);
  });
  it('перевіряє телефон та e-mail', () => {
    expect(Object.keys(validateCheckout({ ...base, phone: '12', email: 'x' }))).toEqual(['phone', 'email']);
  });
});

describe('оформлення', () => {
  it('порожній кошик не дає оформити', async () => {
    renderApp('/checkout');
    expect(await screen.findByText('Кошик порожній')).toBeInTheDocument();
  });

  it('показує помилки і не надсилає некоректну форму', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    localStorage.setItem('millinghouse-cart', JSON.stringify([{ slug: 'zirka', qty: 1 }]));
    renderApp('/checkout');
    await user.click(await screen.findByRole('button', { name: 'Підтвердити замовлення' }));
    expect(await screen.findByText('Вкажіть ім’я.')).toBeInTheDocument();
    expect(screen.getByText('Вкажіть місто.')).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([url]) => url === '/api/orders')).toBe(false);
    vi.unstubAllGlobals();
  });

  it('надсилає замовлення, очищає кошик і відкриває підтвердження', async () => {
    const user = userEvent.setup();
    const order = { number: 'MH-261123-0001', totalUah: 1600, deliveryMethod: 'pickup', paymentMethod: 'cod', city: null, warehouse: null,
      items: [{ slug: 'zirka', title: 'Лампа Зірка', unitPriceUah: 800, quantity: 2 }] };
    const fetchMock = vi.fn(url => (url === '/api/orders' ? json(201, order) : json(200, order)));
    vi.stubGlobal('fetch', fetchMock);
    localStorage.setItem('millinghouse-cart', JSON.stringify([{ slug: 'zirka', qty: 2 }]));
    renderApp('/checkout');
    await user.type(await screen.findByLabelText('Ім’я *'), 'Марія');
    await user.type(screen.getByLabelText('Телефон *'), '0671234567');
    await user.click(screen.getByRole('radio', { name: 'Самовивіз' }));
    await user.click(screen.getByRole('button', { name: 'Підтвердити замовлення' }));

    expect(await screen.findByRole('heading', { name: 'Дякуємо за замовлення!' })).toBeInTheDocument();
    expect(screen.getByText('MH-261123-0001')).toBeInTheDocument();
    const [, options] = fetchMock.mock.calls.find(([url]) => url === '/api/orders');
    const sent = JSON.parse(options.body);
    expect(sent.items).toEqual([{ slug: 'zirka', qty: 2 }]);
    expect(sent.deliveryMethod).toBe('pickup');
    await waitFor(() => expect(JSON.parse(localStorage.getItem('millinghouse-cart'))).toEqual([]));
    vi.unstubAllGlobals();
  });

  it('оплата карткою: після замовлення форма LiqPay відправляється з data і signature', async () => {
    const user = userEvent.setup();
    const order = { number: 'MH-1', totalUah: 800, deliveryMethod: 'pickup', paymentMethod: 'card', paymentStatus: 'pending', items: [] };
    const form = { action: 'https://www.liqpay.ua/api/3/checkout', data: 'DATA', signature: 'SIG' };
    const fetchMock = vi.fn(url => (url === '/api/orders' ? json(201, order) : json(200, form)));
    vi.stubGlobal('fetch', fetchMock);
    const submit = vi.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(function () { submitted = this; });
    let submitted;
    localStorage.setItem('millinghouse-cart', JSON.stringify([{ slug: 'zirka', qty: 1 }]));
    renderApp('/checkout');
    await user.type(await screen.findByLabelText('Ім’я *'), 'Марія');
    await user.type(screen.getByLabelText('Телефон *'), '0671234567');
    await user.click(screen.getByRole('radio', { name: 'Самовивіз' }));
    await user.click(screen.getByRole('radio', { name: /Оплата карткою/ }));
    await user.click(screen.getByRole('button', { name: 'Підтвердити замовлення' }));
    await waitFor(() => expect(submit).toHaveBeenCalled());
    expect(submitted.action).toBe('https://www.liqpay.ua/api/3/checkout');
    expect(submitted.method.toLowerCase()).toBe('post');
    expect(Object.fromEntries(new FormData(submitted))).toEqual({ data: 'DATA', signature: 'SIG' });
    expect(fetchMock.mock.calls.some(([url]) => url === '/api/orders/MH-1/pay')).toBe(true);
    submit.mockRestore();
    vi.unstubAllGlobals();
  });

  it('якщо оплата недоступна, замовлення все одно відкривається з кнопкою «Сплатити карткою»', async () => {
    const user = userEvent.setup();
    const order = { number: 'MH-2', totalUah: 800, deliveryMethod: 'pickup', paymentMethod: 'card', paymentStatus: 'pending', city: null, warehouse: null, items: [] };
    vi.stubGlobal('fetch', vi.fn(url => (url === '/api/orders' ? json(201, order) : url.endsWith('/pay') ? json(503, { error: 'x' }) : json(200, order))));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    localStorage.setItem('millinghouse-cart', JSON.stringify([{ slug: 'zirka', qty: 1 }]));
    renderApp('/checkout');
    await user.type(await screen.findByLabelText('Ім’я *'), 'Марія');
    await user.type(screen.getByLabelText('Телефон *'), '0671234567');
    await user.click(screen.getByRole('radio', { name: 'Самовивіз' }));
    await user.click(screen.getByRole('radio', { name: /Оплата карткою/ }));
    await user.click(screen.getByRole('button', { name: 'Підтвердити замовлення' }));
    expect(await screen.findByRole('heading', { name: 'Дякуємо за замовлення!' })).toBeInTheDocument();
    expect(screen.getByText('Очікує оплати')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Сплатити карткою' })).toBeInTheDocument();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('помилка сервера залишає кошик і показує повідомлення', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('fetch', vi.fn(() => json(400, { errors: { items: 'Товару немає в наявності: Лампа Зірка' } })));
    localStorage.setItem('millinghouse-cart', JSON.stringify([{ slug: 'zirka', qty: 1 }]));
    renderApp('/checkout');
    await user.type(await screen.findByLabelText('Ім’я *'), 'Марія');
    await user.type(screen.getByLabelText('Телефон *'), '0671234567');
    await user.click(screen.getByRole('radio', { name: 'Самовивіз' }));
    await user.click(screen.getByRole('button', { name: 'Підтвердити замовлення' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('немає в наявності');
    expect(JSON.parse(localStorage.getItem('millinghouse-cart'))).toHaveLength(1);
    vi.unstubAllGlobals();
  });

  it('Нова пошта: місто й відділення обираються зі списку', async () => {
    const user = userEvent.setup();
    const ref = '8d5a980d-391c-11dd-90d9-001a92567626';
    const order = { number: 'MH-3', totalUah: 800, deliveryMethod: 'nova_poshta', paymentMethod: 'cod', city: 'м. Київ', warehouse: 'Відділення №1', items: [] };
    const fetchMock = vi.fn((url, options) => {
      if (url === '/api/delivery/status') return json(200, { enabled: true });
      if (url.startsWith('/api/delivery/cities')) return json(200, [{ ref, name: 'м. Київ, Київська обл.' }]);
      if (url.startsWith('/api/delivery/warehouses')) return json(200, [{ ref: 'w1', name: 'Відділення №1: вул. Тестова, 1' }]);
      return options?.method === 'POST' ? json(201, order) : json(200, order);
    });
    vi.stubGlobal('fetch', fetchMock);
    localStorage.setItem('millinghouse-cart', JSON.stringify([{ slug: 'zirka', qty: 1 }]));
    renderApp('/checkout');
    await user.type(await screen.findByLabelText('Ім’я *'), 'Марія');
    await user.type(screen.getByLabelText('Телефон *'), '0671234567');
    const city = await screen.findByRole('combobox', { name: /Місто/ });
    expect(screen.getByRole('combobox', { name: /Відділення/ })).toBeDisabled();
    await user.type(city, 'Київ');
    await user.click(await screen.findByRole('option', { name: 'м. Київ, Київська обл.' }));
    const warehouse = screen.getByRole('combobox', { name: /Відділення/ });
    await waitFor(() => expect(warehouse).toBeEnabled());
    await user.click(warehouse);
    await user.click(await screen.findByRole('option', { name: /Відділення №1/ }));
    await user.click(screen.getByRole('button', { name: 'Підтвердити замовлення' }));
    await screen.findByRole('heading', { name: 'Дякуємо за замовлення!' });
    const post = fetchMock.mock.calls.find(([url, o]) => url === '/api/orders' && o?.method === 'POST');
    expect(JSON.parse(post[1].body)).toMatchObject({ city: 'м. Київ, Київська обл.', warehouse: 'Відділення №1: вул. Тестова, 1', deliveryMethod: 'nova_poshta' });
    vi.unstubAllGlobals();
  });

  it('Нова пошта: без вибору міста зі списку замовлення не відправляється', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(url => (url === '/api/delivery/status' ? json(200, { enabled: true }) : json(200, [])));
    vi.stubGlobal('fetch', fetchMock);
    localStorage.setItem('millinghouse-cart', JSON.stringify([{ slug: 'zirka', qty: 1 }]));
    renderApp('/checkout');
    await user.type(await screen.findByLabelText('Ім’я *'), 'Марія');
    await user.type(screen.getByLabelText('Телефон *'), '0671234567');
    await user.type(await screen.findByRole('combobox', { name: /Місто/ }), 'Київ');
    await user.click(screen.getByRole('button', { name: 'Підтвердити замовлення' }));
    expect(await screen.findByText('Оберіть місто зі списку.')).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([url]) => url === '/api/orders')).toBe(false);
    vi.unstubAllGlobals();
  });

  it('сторінка замовлення має посилання на PDF замовлення', async () => {
    const order = { number: 'MH-9', totalUah: 800, deliveryMethod: 'pickup', paymentMethod: 'cod', city: null, warehouse: null, items: [] };
    vi.stubGlobal('fetch', vi.fn(() => json(200, order)));
    renderApp('/order/MH-9');
    const link = await screen.findByRole('link', { name: /Завантажити замовлення/ });
    expect(link).toHaveAttribute('href', '/api/orders/MH-9/invoice');
    vi.unstubAllGlobals();
  });
});
