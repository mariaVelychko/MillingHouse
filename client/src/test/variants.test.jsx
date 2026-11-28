import { describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderApp } from './render.jsx';
import { cartReducer } from '../context/Cart.jsx';
import { sizeText } from '../lib/format.js';
import { withinSize } from '../lib/archive.js';
import { data, khrest } from './fixtures.js';

const withKhrest = { ...data, products: [khrest] };
const render = path => renderApp(path, () => Promise.resolve(withKhrest));
const json = (status, body) => Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(body) });

describe('варіанти (розміри)', () => {
  it('кошик: той самий товар у різних розмірах — різні позиції', () => {
    let items = cartReducer([], { type: 'add', slug: 'khrest', variant: 'K300' });
    items = cartReducer(items, { type: 'add', slug: 'khrest', variant: 'K400' });
    items = cartReducer(items, { type: 'add', slug: 'khrest', variant: 'K300' });
    expect(items).toEqual([{ slug: 'khrest', variant: 'K300', qty: 2 }, { slug: 'khrest', variant: 'K400', qty: 1 }]);
    items = cartReducer(items, { type: 'remove', slug: 'khrest', variant: 'K300' });
    expect(items).toEqual([{ slug: 'khrest', variant: 'K400', qty: 1 }]);
  });

  it('діапазон розмірів і фільтр за розміром враховують варіанти', () => {
    expect(sizeText(khrest)).toBe('30–50 см');
    expect(withinSize(khrest, { min: 40, max: 49.9 })).toBe(true);
    expect(withinSize(khrest, { min: 60 })).toBe(false);
  });

  it('каталог: ціна «від» і немає кнопки купівлі на картці', async () => {
    render('/catalog');
    const card = (await screen.findByRole('heading', { name: /Восьмигранний/ })).closest('article');
    expect(within(card).getByText(/від/)).toBeTruthy();
    expect(within(card).queryByRole('button', { name: /Додати в кошик/ })).toBeNull();
  });

  it('сторінка товару: вибір розміру змінює ціну, а в кошик іде вибраний розмір', async () => {
    const user = userEvent.setup();
    render('/product/khrest');
    await screen.findByRole('heading', { level: 1, name: /Восьмигранний/ });
    expect(screen.getByRole('radio', { name: '300мм' }).checked).toBe(true);
    expect(screen.getByRole('radio', { name: '500мм' }).disabled).toBe(true);
    await user.click(screen.getByRole('radio', { name: '400мм' }));
    expect(document.querySelector('.detail-price').textContent).toMatch(/1\s?140/);
    expect(screen.getByText('K400')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /Додати в кошик/ }));
    expect(JSON.parse(localStorage.getItem('millinghouse-cart'))).toEqual([{ slug: 'khrest', variant: 'K400', qty: 1 }]);
  });

  it('кошик і замовлення: розмір і ціна варіанта, на сервер іде артикул розміру', async () => {
    localStorage.setItem('millinghouse-cart', JSON.stringify([{ slug: 'khrest', variant: 'K400', qty: 2 }, { slug: 'khrest', variant: 'K300', qty: 1 }]));
    const user = userEvent.setup();
    const order = { number: 'MH-1', status: 'new', totalUah: 2880, items: [], deliveryMethod: 'pickup', paymentMethod: 'cod', customerName: 'A', createdAt: new Date().toISOString() };
    const fetchMock = vi.fn(url => (url === '/api/orders' ? json(201, order) : json(200, order)));
    vi.stubGlobal('fetch', fetchMock);
    render('/cart');
    expect(await screen.findByText('Розмір: 400мм')).toBeTruthy();
    expect(screen.getByText('Розмір: 300мм')).toBeTruthy();
    expect(screen.getByTestId('cart-total').textContent).toMatch(/2\s?880/);
    await user.click(screen.getByRole('link', { name: 'Оформити замовлення' }));
    await user.type(await screen.findByLabelText(/Ім’я/), 'Іван');
    await user.type(screen.getByLabelText(/Телефон/), '0671234567');
    await user.click(screen.getByLabelText(/Самовивіз/));
    await user.click(screen.getByRole('button', { name: 'Підтвердити замовлення' }));
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const body = JSON.parse(fetchMock.mock.calls.find(([url]) => url === '/api/orders')[1].body);
    expect(body.items).toEqual([{ slug: 'khrest', variant: 'K400', qty: 2 }, { slug: 'khrest', variant: 'K300', qty: 1 }]);
    vi.unstubAllGlobals();
  });
});
