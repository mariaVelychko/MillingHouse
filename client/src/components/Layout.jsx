import { useEffect, useRef } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Icon, LineIcon } from './Icon.jsx';
import Sprite from './Sprite.jsx';
import HeaderCart from './HeaderCart.jsx';
import { useSiteData } from '../context/SiteData.jsx';
import { gmailCompose, newTab, SHOP_EMAIL } from '../lib/mail.js';

const nav = [
  ['/', 'Головна', 'home'],
  ['/catalog', 'Каталог', 'catalog'],
  ['/gallery', 'Галерея', 'gallery'],
  ['/about', 'Про нас', 'about'],
  ['/contacts', 'Контакти', 'contacts'],
];

function currentSection(pathname) {
  const first = pathname.split('/')[1] ?? '';
  return ({ '': 'home', catalog: 'catalog', product: 'catalog', portfolio: 'gallery', gallery: 'gallery', about: 'about', contacts: 'contacts', search: 'search', cart: 'cart', checkout: 'cart', order: 'cart' })[first];
}

function NavLinks({ section, pathname }) {
  return nav.map(([to, label, id]) => (
    <Link key={to} to={to}
      aria-current={id === section ? (pathname === to ? 'page' : 'true') : undefined}>{label}</Link>
  ));
}

function Header() {
  const { pathname } = useLocation();
  const menu = useRef(null);
  const section = currentSection(pathname);

  const close = () => { if (menu.current?.open) menu.current.close(); };
  useEffect(close, [pathname]);
  useEffect(() => {
    const desktop = window.matchMedia?.('(min-width: 901px)');
    if (!desktop) return undefined;
    const onChange = event => { if (event.matches) close(); };
    desktop.addEventListener('change', onChange);
    return () => desktop.removeEventListener('change', onChange);
  }, []);

  return (
    <header className="site-header">
      <div className="container site-header__inner">
        <Link className="brand" to="/"><img src="/assets/img/brand/millinghouse.png" width="2077" height="356" alt="MILLINGHOUSE" /></Link>
        <nav className="site-nav" aria-label="Головна навігація"><NavLinks section={section} pathname={pathname} /></nav>
        <div className="header-actions">
          <Link className="button header-search" to="/search" aria-current={section === 'search' ? 'page' : undefined}>
            <Icon name="search" /><span className="header-search__label">Пошук</span>
          </Link>
          <HeaderCart section={section} />
          <button className="icon-button menu-toggle" type="button" aria-label="Відкрити меню" aria-haspopup="dialog"
            aria-controls="menu-dialog" onClick={() => menu.current?.showModal?.()}><Icon name="menu" /></button>
        </div>
      </div>
      <dialog className="drawer" id="menu-dialog" aria-labelledby="menu-title" ref={menu}
        onClick={event => { if (event.target === menu.current) close(); }}>
        <div className="drawer__header">
          <h2 id="menu-title">Меню</h2>
          <button className="icon-button" type="button" autoFocus aria-label="Закрити меню" onClick={close}><Icon name="close" /></button>
        </div>
        <div className="drawer__body">
          <nav className="mobile-nav" aria-label="Головна навігація"><NavLinks section={section} pathname={pathname} /></nav>
          <Link className="button button--outline mobile-nav__inquiry" to="/contacts?type=custom#inquiry">
            Індивідуальний запит <Icon name="arrow" />
          </Link>
        </div>
      </dialog>
    </header>
  );
}

function Footer() {
  const { status, data } = useSiteData();
  const categories = status === 'ready' ? data.taxonomy.categories : [];
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="site-footer__main">
          <div className="site-footer__brand">
            <Link className="brand" to="/"><img src="/assets/img/brand/millinghouse-light.png" width="2077" height="356" alt="MILLINGHOUSE" /></Link>
            <p>Різьблення по дереву на ЧПК і 3D-друк: панно, церковні вироби, лампи та іграшки.</p>
          </div>
          <nav className="site-footer__col" aria-label="Категорії каталогу">
            <p className="site-footer__title">Каталог</p>
            <ul className="footer-links">
              {categories.map(category => (
                <li key={category.id}><Link to={'/catalog?category=' + encodeURIComponent(category.id)}>{category.title}</Link></li>
              ))}
              <li><Link to="/catalog">Усі вироби</Link></li>
            </ul>
          </nav>
          <nav className="site-footer__col" aria-label="Інформація для покупців">
            <p className="site-footer__title">Покупцям</p>
            <ul className="footer-links">
              <li><Link to="/gallery">Галерея</Link></li>
              <li><Link to="/about">Про нас</Link></li>
              <li><Link to="/about#service">Доставка й оплата</Link></li>
              <li><Link to="/contacts?type=custom#inquiry">Замовлення за задумом</Link></li>
            </ul>
          </nav>
          <div className="site-footer__col site-footer__contact">
            <p className="site-footer__title">Зв’язок</p>
            <a href="tel:+380509108262"><LineIcon name="phone" />+380 50 910 82 62</a>
            <a href={gmailCompose()} {...newTab}><LineIcon name="mail" />{SHOP_EMAIL}</a>
            <Link className="site-footer__cta" to="/contacts">Написати нам <Icon name="arrow" /></Link>
          </div>
        </div>
        <div className="site-footer__bottom">
          <p>© MILLINGHOUSE</p>
          <a className="text-link" href="#top">На початок <Icon name="up" /></a>
        </div>
      </div>
    </footer>
  );
}

export default function Layout() {
  const { pathname } = useLocation();
  const { hash } = useLocation();
  useEffect(() => {
    if (!hash) { window.scrollTo?.(0, 0); return undefined; }
    // Сторінка може ще вантажити дані, тому чекаємо, поки з’явиться потрібний блок (до 3 с).
    const id = decodeURIComponent(hash.slice(1));
    let tries = 0;
    let frame = 0;
    const find = () => {
      const target = document.getElementById(id);
      if (target) target.scrollIntoView?.({ block: 'start' });
      else if (tries++ < 180) frame = requestAnimationFrame(find);
    };
    frame = requestAnimationFrame(find);
    return () => cancelAnimationFrame(frame);
  }, [pathname, hash]);
  return (
    <>
      <Sprite />
      <Header />
      <Outlet />
      <Footer />
    </>
  );
}
