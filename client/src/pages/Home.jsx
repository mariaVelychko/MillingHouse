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

const benefits = [
  ['wood', 'Натуральне дерево', 'Вироби з масиву, оздоблені вручну'],
  ['cnc', 'Власне виробництво', 'Верстати з ЧПК і власні моделі'],
  ['cart', 'Зручна оплата', 'Карткою онлайн або при отриманні'],
  ['mail', 'Доставка Новою поштою', 'По всій Україні'],
];

const steps = [
  ['Оберіть виріб', 'Перегляньте каталог, виберіть розмір і додайте до кошика.'],
  ['Оформіть замовлення', 'Вкажіть контакти та відділення Нової пошти. Реєстрація не потрібна.'],
  ['Оплатіть', 'Карткою онлайн або готівкою при отриманні.'],
  ['Отримайте', 'Надсилаємо Новою поштою. Номер замовлення можна перевірити на сайті.'],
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

      <ul className="home-benefits container" aria-label="Переваги">
        {benefits.map(([icon, title, text]) => (
          <li key={title}><LineIcon name={icon} /><span><strong>{title}</strong><small>{text}</small></span></li>
        ))}
      </ul>

      <section className="section container home-categories" aria-labelledby="categories-title">
        <div className="home-categories__intro">
          <p className="eyebrow">Наші категорії</p>
          <h2 id="categories-title"><span>Вироби</span> <span>для дому</span> <span>і приватних</span> <span>інтер’єрів</span></h2>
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
              <h2 id="featured-title">Вибрані роботи</h2>
              <Link className="text-link" to="/portfolio">Переглянути портфоліо <Icon name="arrow" /></Link>
            </div>
            <div className="work-mosaic">
              {works.map((work, index) => <MosaicCard key={work.slug} record={work} taxonomy={taxonomy} images={images} lead={index === 0} />)}
            </div>
          </div>
        </section>
      )}

      <section className="section production-section" aria-labelledby="production-title">
        <div className="production-panel__figure">{ready && <Media image={resolveImage(images, site.productionImage)} sizes="(max-width: 700px) 100vw, 70vw" />}</div>
        <div className="container production-panel">
          <div className="production-panel__body">
            <p className="eyebrow">Від ідеї до готового виробу</p>
            <h2 id="production-title"><Link to="/about">Власне виробництво</Link></h2>
            <p>Розробляємо цифрові моделі, переносимо форму в дерево на верстатах із ЧПК і доводимо деталі під час оздоблення.</p>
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
            <h2 id="custom-title">Маєте задум для свого виробу?</h2>
            <p>Розкажіть про бажані розміри, форму або сюжет різьблення. Обговоримо модель і виготовлення.</p>
            <Link className="button button--primary" to="/contacts?type=custom#inquiry">Обговорити задум <Icon name="arrow" /></Link>
          </div>
        </div>
      </section>
    </main>
  );
}
