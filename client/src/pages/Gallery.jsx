import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { usePageTitle } from '../lib/usePageTitle.js';
import { pluralCount } from '../lib/format.js';
import { Icon } from '../components/Icon.jsx';
import { Breadcrumbs, EmptyState, LoadError } from '../components/Ui.jsx';
import Media from '../components/Media.jsx';
import { workPath } from '../components/Cards.jsx';
import { useSiteData } from '../context/SiteData.jsx';
import { categoryInfo, recordImages } from '../lib/data.js';

const PAGE = 36; // скільки фото показуємо за раз
const photoForms = { one: 'фото', few: 'фото', other: 'фото' };

// Завантажуємо галерею з сервера один раз
export function useGallery(loader = () => fetch('/api/gallery').then(res => {
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return res.json();
})) {
  const [state, setState] = useState({ status: 'loading', data: null });
  useEffect(() => {
    let alive = true;
    loader().then(data => alive && setState({ status: 'ready', data }))
      .catch(() => alive && setState({ status: 'error', data: null }));
    return () => { alive = false; };
  }, []);
  return state;
}

function caption(photo, categoryTitle) {
  return photo.title ? `${photo.title} · ${categoryTitle}` : categoryTitle;
}

function Lightbox({ photos, index, titles, onMove, onClose }) {
  const dialog = useRef(null);
  const start = useRef(null);
  const photo = photos[index];

  useEffect(() => {
    const node = dialog.current;
    if (node && !node.open) node.showModal?.();
  }, []);

  // заздалегідь вантажимо сусідні фото, щоб гортання було миттєвим
  useEffect(() => {
    for (const step of [-1, 1]) {
      const next = photos[(index + step + photos.length) % photos.length];
      if (next && typeof Image !== 'undefined') new Image().src = next.src;
    }
  }, [index, photos]);

  const move = step => onMove((index + step + photos.length) % photos.length);
  const title = titles[photo.category] ?? '';

  return (
    <dialog className="photo-viewer" ref={dialog} aria-label="Перегляд фото"
      onClose={onClose}
      onClick={event => { if (event.target === dialog.current) dialog.current.close(); }}
      onKeyDown={event => {
        if (event.key === 'ArrowRight') move(1);
        if (event.key === 'ArrowLeft') move(-1);
      }}
      onPointerDown={event => { start.current = event.clientX; }}
      onPointerUp={event => {
        if (start.current === null) return;
        const dx = event.clientX - start.current;
        start.current = null;
        if (Math.abs(dx) > 60) move(dx < 0 ? 1 : -1);
      }}>
      <div className="photo-viewer__bar">
        <p className="photo-viewer__counter" aria-live="polite">{index + 1} / {photos.length}</p>
        <button className="photo-viewer__close" type="button" aria-label="Закрити перегляд" onClick={() => dialog.current.close()}>
          <Icon name="close" />
        </button>
      </div>
      <figure className="photo-viewer__figure">
        <img key={photo.id} src={photo.src} width={photo.width} height={photo.height} alt={caption(photo, title)} />
        <figcaption>
          <span>{caption(photo, title)}</span>
          <Link className="button button--primary" to="/contacts?type=custom#inquiry">Замовити схожий виріб <Icon name="arrow" /></Link>
        </figcaption>
      </figure>
      {photos.length > 1 && (
        <>
          <button className="photo-viewer__nav photo-viewer__nav--prev" type="button" aria-label="Попереднє фото" onClick={() => move(-1)}><Icon name="arrow" /></button>
          <button className="photo-viewer__nav photo-viewer__nav--next" type="button" aria-label="Наступне фото" onClick={() => move(1)}><Icon name="arrow" /></button>
        </>
      )}
    </dialog>
  );
}

// Вибрані роботи (колишнє портфоліо): картка веде на сторінку з описом і схожими товарами
function FeaturedWorks() {
  const { status, data } = useSiteData();
  // Показуємо лише роботи з фото: картка без зображення виглядає порожньою
  const works = status === 'ready'
    ? (data.works ?? []).map(work => ({ work, image: recordImages(work, data.media)[0] })).filter(item => item.image)
    : [];
  if (!works.length) return null;
  return (
    <section className="featured-works" aria-labelledby="featured-works-title">
      <div className="featured-works__head">
        <h2 id="featured-works-title">Вибрані роботи</h2>
        <p className="meta">Відкрийте роботу, щоб прочитати опис і знайти схожі вироби в каталозі.</p>
      </div>
      <ul className="featured-works__list">
        {works.map(({ work, image }) => {
          return (
            <li key={work.slug}>
              <Link className="featured-work" to={workPath(work.slug)}>
                <span className="featured-work__media"><Media image={image} sizes="260px" /></span>
                <span className="featured-work__body">
                  {categoryInfo(data.taxonomy, work.category) && <span className="meta">{categoryInfo(data.taxonomy, work.category).title}</span>}
                  <strong>{work.title}</strong>
                </span>
                <Icon name="arrow" />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export default function Gallery({ loader }) {
  usePageTitle('Галерея');
  const { status, data } = useGallery(loader);
  const [params, setParams] = useSearchParams();
  const category = params.get('category') ?? '';
  const openId = params.get('photo');
  const [shown, setShown] = useState(PAGE);
  useEffect(() => setShown(PAGE), [category]);

  const titles = useMemo(() => Object.fromEntries((data?.categories ?? []).map(c => [c.id, c.title])), [data]);
  const counts = useMemo(() => {
    const map = {};
    for (const photo of data?.photos ?? []) map[photo.category] = (map[photo.category] ?? 0) + 1;
    return map;
  }, [data]);
  const photos = useMemo(() => (data?.photos ?? []).filter(photo => !category || photo.category === category), [data, category]);
  const openIndex = openId ? photos.findIndex(photo => photo.id === openId) : -1;

  const update = changes => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) value ? next.set(key, value) : next.delete(key);
    setParams(next, { replace: true });
  };

  let body;
  if (status === 'error') body = <LoadError />;
  else if (status !== 'ready') body = <p className="meta gallery-status">Завантажуємо фото…</p>;
  else if (!photos.length) {
    body = (
      <EmptyState title="Тут поки немає фото" message="Оберіть іншу категорію.">
        <button className="button button--outline" type="button" onClick={() => update({ category: '' })}>Показати всі фото</button>
      </EmptyState>
    );
  } else {
    body = (
      <>
        <ul className="gallery-grid">
          {photos.slice(0, shown).map((photo, index) => {
            const label = caption(photo, titles[photo.category]);
            return (
              <li key={photo.id}>
                <button className="gallery-item" type="button" aria-label={`Відкрити фото: ${label}`}
                  onClick={() => update({ photo: photo.id })}>
                  <img src={photo.small} width={photo.width} height={photo.height} alt={label}
                    loading={index < 8 ? 'eager' : 'lazy'} decoding="async" />
                  <span className="gallery-item__caption">
                    <span>{label}</span>
                    <Icon name="zoom" />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        {shown < photos.length && (
          <div className="gallery-more">
            <p className="meta">Показано {Math.min(shown, photos.length)} з {photos.length}</p>
            <button className="button button--outline" type="button" onClick={() => setShown(value => value + PAGE)}>
              Показати ще {Math.min(PAGE, photos.length - shown)} фото <Icon name="down" />
            </button>
          </div>
        )}
      </>
    );
  }

  const total = data?.photos.length ?? 0;
  return (
    <main id="main" className="gallery-page" tabIndex={-1}>
      <div className="container">
        <Breadcrumbs trail={[['Галерея']]} />
        <div className="gallery-intro">
          <div>
            <h1>Галерея</h1>
            <p className="lead">Роботи, які ми вже виготовили: вибрані з описом і повний фотоархів майстерні — церковне різьблення, 3D-панелі, рами, карнизи та інше.</p>
          </div>
        </div>

        <FeaturedWorks />

        {status === 'ready' && <h2 className="gallery-all-title">Усі фото</h2>}
        {status === 'ready' && (
          <div className="gallery-filter" role="group" aria-label="Категорії галереї">
            <button type="button" aria-pressed={!category} onClick={() => update({ category: '', photo: '' })}>
              Усі фото <span>{total}</span>
            </button>
            {data.categories.filter(c => counts[c.id]).map(c => (
              <button key={c.id} type="button" aria-pressed={category === c.id} onClick={() => update({ category: c.id, photo: '' })}>
                {c.title} <span>{counts[c.id]}</span>
              </button>
            ))}
          </div>
        )}
        {status === 'ready' && (
          <p className="sr-only" role="status">{category ? titles[category] + ': ' : ''}{pluralCount(photos.length, photoForms)}</p>
        )}

        {body}
      </div>

      <section className="custom-band custom-band--editorial gallery-cta" aria-labelledby="gallery-cta-title">
        <div className="container custom-band__inner">
          <div className="custom-band__body">
            <h2 id="gallery-cta-title">Сподобався якийсь виріб?</h2>
            <p>Виготовимо схожий за вашими розмірами та побажаннями.</p>
            <Link className="button button--primary" to="/contacts?type=custom#inquiry">Обговорити замовлення <Icon name="arrow" /></Link>
          </div>
        </div>
      </section>

      {openIndex >= 0 && (
        <Lightbox photos={photos} index={openIndex} titles={titles}
          onMove={index => update({ photo: photos[index].id })}
          onClose={() => update({ photo: '' })} />
      )}
    </main>
  );
}
