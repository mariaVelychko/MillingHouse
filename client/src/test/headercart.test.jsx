import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderApp } from './render.jsx';
import { data } from './fixtures.js';

describe('кошик у шапці', () => {
  it('при наведенні показує швидкий перегляд, де можна прибрати товар', async () => {
    const user = userEvent.setup();
    renderApp('/catalog', () => Promise.resolve(data));
    const add = await screen.findAllByRole('button', { name: /Додати в кошик/ });
    await user.click(add[0]);
    const link = screen.getByRole('link', { name: /Кошик, товарів: 1/ });
    await user.hover(link);
    const panel = await screen.findByRole('region', { name: 'Швидкий перегляд кошика' });
    expect(within(panel).getByRole('link', { name: 'Оформити' })).toBeTruthy();
    await user.click(within(panel).getByRole('button', { name: /Прибрати з кошика/ }));
    expect(screen.getByRole('link', { name: 'Кошик' })).toBeTruthy();
  });

  it('на сторінці кошика швидкий перегляд не відкривається', async () => {
    const user = userEvent.setup();
    renderApp('/cart', () => Promise.resolve(data));
    await user.hover(await screen.findByRole('link', { name: 'Кошик' }));
    expect(screen.queryByRole('region', { name: 'Швидкий перегляд кошика' })).toBeNull();
  });
});
