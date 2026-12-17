import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { findInOrder, resolveImage } from '../lib/data.js';
import { useSiteData } from '../context/SiteData.jsx';
import { usePageTitle } from '../lib/usePageTitle.js';
import { Icon, LineIcon } from '../components/Icon.jsx';
import Media from '../components/Media.jsx';
import { CategoryCard, MosaicCard, ProductCard } from '../components/Cards.jsx';
import { LoadError } from '../components/Ui.jsx';
import HeroSlider from '../components/HeroSlider.jsx';

const steps = [
  ['Оберіть виріб', 'Додайте до кошика потрібний розмір.'],
  ['Оформіть замовлення', 'Контакти й відділення Нової пошти. Реєстрація не потрібна.'],
  ['Оплатіть', 'Карткою на сайті або при отриманні.'],
  ['Отримайте', 'Надішлемо Новою поштою. Статус видно за номером замовлення.'],
];

const SHOWN = 8;

export default function Home() {
  usePageTitle('');
  const { status, data } = useSiteData();
  const ready = status === 'ready';
  const { taxonomy, media: images, site } = data ?? {};
  const works = ready ? findInOrder(data.works, site.featuredWorkSlugs) : [];
  const [tab, setTab] = useState('all');
  const sellable = useMemo(() => {
    if (!ready) return [];
    const picked = findInOrder(data.products, site.selectedProductSlugs);
    const rest = data.products.filter(p => !picked.includes(p) && p.price && p.inStock !== false);
    return [...picked, ...rest];
  }, [ready, data, site]);
  const tabs = ready ? taxonomy.categories.filter(c => sellable.some(p => p.category === c.id)) : [];
  const selection = sellable.filter(p => tab === 'all' || p.category === tab).slice(0, SHOWN);

  return (
    <main id="main" tabIndex={-1}>
      <section className="home-hero" aria-label="Головна пропозиція">
        <HeroSlider />
      </section>

      <section className="section container home-categories" aria-labelledby="categories-title">
        <div className="home-categories__intro">
          <h2 id="categories-title"><span>Категорії</span> <span>виробів</span></h2>
        </div>
        <div className="category-grid" aria-live="polite">
          {ready ? taxonomy.categories.map(category => <CategoryCard key={category.id} category={category} images={images} />)
            : status === 'error' && <LoadError />}
        </div>
      </section>

      {sellable.length > 0 && (
        <section className="section container home-selection" aria-labelledby="selection-title">
          <div className="section-heading">
            <h2 id="selection-title">Вибрані вироби</h2>
            <Link className="text-link" to="/catalog">Весь каталог <Icon name="arrow" /></Link>
          </div>
          {tabs.length > 1 && (
            <div className="home-tabs" role="group" aria-label="Категорії виробів">
              {[{ id: 'all', title: 'Усі' }, ...tabs].map(t => (
                <button key={t.id} type="button" className={'home-tab' + (tab === t.id ? ' is-active' : '')} aria-pressed={tab === t.id} onClick={() => setTab(t.id)}>{t.title}</button>
              ))}
            </div>
          )}
          <div className="card-grid home-product-grid">
            {selection.map(product => <ProductCard key={product.slug} record={product} taxonomy={taxonomy} images={images} />)}
          </div>
        </section>
      )}

      {works.length > 0 && (
        <section className="section home-featured" aria-labelledby="featured-title">
          <div className="container">
            <div className="section-heading">
              <div><h2 id="featured-title">Вибрані роботи</h2><p>Кілька виробів, які ми виготовили на замовлення.</p></div>
              <Link className="text-link" to="/gallery">Переглянути галерею <Icon name="arrow" /></Link>
            </div>
            <div className="work-mosaic">
              <MosaicCard record={works[0]} taxonomy={taxonomy} images={images} lead />
              {works.length > 1 && (
                <div className="work-mosaic__side">
                  {works.slice(1).map(work => <MosaicCard key={work.slug} record={work} taxonomy={taxonomy} images={images} />)}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      <section className="section production-section" aria-labelledby="production-title">
        <div className="production-panel__figure">{ready && <Media image={resolveImage(images, site.productionImage)} sizes="(max-width: 700px) 100vw, 70vw" />}</div>
        <div className="container production-panel">
          <div className="production-panel__body">
            <p className="eyebrow">Виробництво</p>
            <h2 id="production-title"><Link to="/about">Власне виробництво</Link></h2>
            <p>Спершу робимо модель на комп’ютері, потім верстат із ЧПК вирізає її з дерева. Оздоблюємо й перевіряємо виріб уже вручну.</p>
            <ul className="production-steps" aria-label="Етапи роботи">
              <li><LineIcon name="model" />3D-моделювання</li>
              <li><LineIcon name="cnc" />Різьблення на ЧПК</li>
              <li><LineIcon name="layers" />Оздоблення й огляд</li>
            </ul>
          </div>
          <div className="production-panel__inset">{ready && <Media image={resolveImage(images, site.productionInset)} sizes="(max-width: 700px) 50vw, 31vw" />}</div>
        </div>
      </section>

      <section className="section container home-steps" aria-labelledby="steps-title">
        <div className="section-heading"><h2 id="steps-title">Як замовити</h2></div>
        <ol className="steps-grid">
          {steps.map(([title, text], i) => (
            <li key={title}><span className="steps-grid__num">{i + 1}</span><h3>{title}</h3><p>{text}</p></li>
          ))}
        </ol>
      </section>

      <section className="custom-band custom-band--editorial" aria-labelledby="custom-title">
        <div className="container custom-band__inner">
          <div className="custom-band__body">
            <h2 id="custom-title">Потрібен виріб за вашим задумом?</h2>
            <p>Напишіть, який розмір і сюжет потрібні. Відповімо, чи зможемо виготовити, і скажемо орієнтовний термін.</p>
            <Link className="button button--primary" to="/contacts?type=custom#inquiry">Обговорити задум <Icon name="arrow" /></Link>
          </div>
        </div>
      </section>
    </main>
  );
}
