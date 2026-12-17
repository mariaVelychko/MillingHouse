import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useCart } from '../context/Cart.jsx';
import { useSiteData } from '../context/SiteData.jsx';
import { recordImages, resolveCartLine } from '../lib/data.js';
import { formatMoney } from '../lib/format.js';
import { LineIcon } from './Icon.jsx';
import Media from './Media.jsx';
import { productPath } from './Cards.jsx';

const SHOWN = 3;

export default function HeaderCart({ section }) {
  const { count, items, remove } = useCart();
  const { status, data } = useSiteData();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [bump, setBump] = useState(false);
  const timer = useRef(0);
  const previous = useRef(count);

  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => {
    if (count > previous.current) {
      setBump(true);
      const t = setTimeout(() => setBump(false), 600);
      previous.current = count;
      return () => clearTimeout(t);
    }
    previous.current = count;
    return undefined;
  }, [count]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const show = () => { clearTimeout(timer.current); setOpen(true); };
  const hide = () => { clearTimeout(timer.current); timer.current = setTimeout(() => setOpen(false), 160); };

  const canPreview = section !== 'cart';
  const lines = status === 'ready' ? items.map(item => resolveCartLine(item, data.products)).filter(Boolean) : [];
  const total = lines.reduce((sum, line) => sum + line.unitPrice * line.qty, 0);

  return (
    <div className="header-cart-wrap"
      onMouseEnter={canPreview ? show : undefined} onMouseLeave={hide}
      onFocus={canPreview ? show : undefined}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) hide(); }}
      onKeyDown={event => { if (event.key === 'Escape') setOpen(false); }}>
      <Link className={'button header-cart' + (bump ? ' is-bump' : '')} to="/cart" aria-current={section === 'cart' ? 'page' : undefined}
        aria-label={count ? `Кошик, товарів: ${count}` : 'Кошик'}>
        <LineIcon name="cart" /><span className="header-search__label">Кошик</span>
        {count > 0 && <span className="header-cart__count">{count}</span>}
      </Link>
      {open && canPreview && (
        <div className="mini-cart" role="region" aria-label="Швидкий перегляд кошика">
          {lines.length === 0 ? (
            <div className="mini-cart__empty">
              <span className="mini-cart__empty-icon"><LineIcon name="cart" /></span>
              <p className="mini-cart__empty-title">Кошик порожній</p>
              <p className="mini-cart__empty-text">Додайте вироби з каталогу, і вони з’являться тут.</p>
              <Link className="button button--primary" to="/catalog">Перейти до каталогу</Link>
            </div>
          ) : (
            <>
              <ul className="mini-cart__list">
                {lines.slice(0, SHOWN).map(({ record, qty, variant, label, unitPrice, key }) => (
                  <li key={key}>
                    <Link className="mini-cart__image" to={productPath(record.slug)} tabIndex={-1} aria-hidden="true">
                      <Media image={recordImages(record, data.media)[0]} sizes="56px" />
                    </Link>
                    <div className="mini-cart__text">
                      <Link to={productPath(record.slug)}>{record.title}</Link>
                      <small>{[label, `${qty} × ${formatMoney(unitPrice)}`].filter(Boolean).join(' · ')}</small>
                    </div>
                    <button type="button" className="mini-cart__remove" aria-label={'Прибрати з кошика: ' + record.title}
                      onClick={() => remove(record.slug, variant?.sku)}>×</button>
                  </li>
                ))}
              </ul>
              {lines.length > SHOWN && <p className="mini-cart__more">І ще {lines.length - SHOWN} у кошику</p>}
              <p className="mini-cart__total"><span>Разом</span><strong>{formatMoney(total)}</strong></p>
              <div className="mini-cart__actions">
                <Link className="button button--outline" to="/cart">Усі позиції</Link>
                <Link className="button button--primary" to="/checkout">Оформити</Link>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
