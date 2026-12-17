import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderApp } from './render.jsx';
import { data } from './fixtures.js';

const gallery = {
  categories: [{ id: 'ramy', title: 'Рами' }, { id: 'monety', title: 'Монети' }, { id: 'porozhnia', title: 'Порожня' }],
  photos: [
    { id: 'g1', category: 'ramy', title: 'Рама з орнаментом', src: '/g1.webp', small: '/g1-640.webp', width: 800, height: 1000 },
    { id: 'g2', category: 'ramy', src: '/g2.webp', small: '/g2-640.webp', width: 800, height: 1000 },
    { id: 'g3', category: 'monety', src: '/g3.webp', small: '/g3-640.webp', width: 800, height: 800 },
  ],
};
const json = body => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) });

describe('галерея', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('фільтрує за категорією й ховає порожні категорії', async () => {
    vi.stubGlobal('fetch', vi.fn(() => json(gallery)));
    const user = userEvent.setup();
    renderApp('/gallery');
    const filter = await screen.findByRole('group', { name: 'Категорії галереї' });
    expect(within(filter).queryByRole('button', { name: /Порожня/ })).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Відкрити фото/ })).toHaveLength(3);
    await user.click(within(filter).getByRole('button', { name: /Рами/ }));
    expect(screen.getAllByRole('button', { name: /Відкрити фото/ })).toHaveLength(2);
    expect(within(filter).getByRole('button', { name: /Рами/ })).toHaveAttribute('aria-pressed', 'true');
  });

  it('відкриває фото на весь екран і гортає стрілками', async () => {
    vi.stubGlobal('fetch', vi.fn(() => json(gallery)));
    const user = userEvent.setup();
    renderApp('/gallery?category=ramy');
    await user.click(await screen.findByRole('button', { name: 'Відкрити фото: Рама з орнаментом · Рами' }));
    const dialog = screen.getByRole('dialog', { name: 'Перегляд фото' });
    expect(within(dialog).getByText('1 / 2')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Наступне фото' }));
    expect(within(dialog).getByText('2 / 2')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Наступне фото' }));
    expect(within(dialog).getByText('1 / 2')).toBeInTheDocument();
    expect(within(dialog).getByRole('link', { name: /Замовити схожий виріб/ })).toHaveAttribute('href', '/contacts?type=custom#inquiry');
  });

  it('показує помилку, якщо галерея не завантажилась', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: false, status: 500 })));
    renderApp('/gallery');
    expect(await screen.findByText('Не вдалося відкрити розділ')).toBeInTheDocument();
  });
});

describe('галерея замість портфоліо', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('у вибраних роботах не показує роботи без фото', async () => {
    vi.stubGlobal('fetch', vi.fn(() => json(gallery)));
    const withWorks = {
      ...data,
      works: [
        { slug: 'z-foto', title: 'Робота з фото', category: 'lampy', images: ['img-1'] },
        { slug: 'bez-foto', title: 'Робота без фото', category: 'lampy' },
      ],
    };
    renderApp('/gallery', () => Promise.resolve(withWorks));
    const section = await screen.findByRole('region', { name: 'Вибрані роботи' });
    expect(within(section).getByText('Робота з фото')).toBeInTheDocument();
    expect(within(section).queryByText('Робота без фото')).not.toBeInTheDocument();
  });

  it('старі адреси портфоліо ведуть у галерею', async () => {
    vi.stubGlobal('fetch', vi.fn(() => json(gallery)));
    renderApp('/portfolio');
    expect(await screen.findByRole('heading', { level: 1, name: 'Галерея' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Портфоліо' })).not.toBeInTheDocument();
  });
});
