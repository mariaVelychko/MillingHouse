import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  adminFetch, emptyProduct, emptyVariant, formToProduct, materialLabels, productToForm, uploadImage, variantFilled,
} from '../../lib/adminApi.js';

const MAX_PHOTOS = 10;

// Перемикач «Є в наявності / Немає»
export function StockSwitch({ checked, onChange, label, compact = false }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label}
      className={'stock-switch' + (compact ? ' stock-switch--compact' : '')} onClick={() => onChange(!checked)}>
      <span className="stock-switch__track"><span className="stock-switch__thumb" /></span>
      <span className="stock-switch__text">{checked ? 'Є в наявності' : 'Немає'}</span>
    </button>
  );
}

function Field({ id, label, hint, error, children }) {
  return (
    <div className="form-field">
      <label htmlFor={id}>{label}</label>
      {children}
      {hint && !error && <p className="meta form-hint">{hint}</p>}
      {error && <p className="field-error" id={id + '-error'}>{error}</p>}
    </div>
  );
}

function Photos({ urls, onChange, error }) {
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [over, setOver] = useState(false);

  const add = async files => {
    const list = [...files].filter(file => file.type.startsWith('image/')).slice(0, MAX_PHOTOS - urls.length);
    if (!list.length) return;
    setBusy(true); setProblem('');
    const added = [];
    for (const file of list) {
      try { added.push(await uploadImage(file)); } catch (err) { setProblem(err.message); }
    }
    setBusy(false);
    if (added.length) onChange([...urls, ...added]);
  };
  const makeMain = index => onChange([urls[index], ...urls.filter((_, i) => i !== index)]);

  return (
    <div className="photo-editor">
      {urls.length > 0 && (
        <ul className="photo-grid">
          {urls.map((url, index) => (
            <li key={url} className={index === 0 ? 'is-main' : undefined}>
              <img src={url} alt={'Фото ' + (index + 1)} />
              {index === 0 && <span className="photo-grid__badge">Головне</span>}
              <div className="photo-grid__actions">
                {index > 0 && <button type="button" onClick={() => makeMain(index)}>Зробити головним</button>}
                <button type="button" className="photo-grid__remove" aria-label={'Видалити фото ' + (index + 1)}
                  onClick={() => onChange(urls.filter((_, i) => i !== index))}>✕</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {urls.length < MAX_PHOTOS && (
        <div className={'photo-drop' + (over ? ' is-over' : '')}
          onDragOver={event => { event.preventDefault(); setOver(true); }}
          onDragLeave={() => setOver(false)}
          onDrop={event => { event.preventDefault(); setOver(false); add(event.dataTransfer.files); }}>
          <p><strong>{busy ? 'Завантажуємо…' : 'Перетягніть фото сюди'}</strong></p>
          <button type="button" className="button button--outline" disabled={busy} onClick={() => input.current?.click()}>Вибрати з комп’ютера</button>
          <p className="meta">JPG, PNG або WebP, до 8 МБ. Ще можна додати: {MAX_PHOTOS - urls.length}</p>
          <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden
            aria-label="Вибрати фото товару" onChange={event => { add(event.target.files); event.target.value = ''; }} />
        </div>
      )}
      {(problem || error) && <p className="field-error" role="alert">{problem || error}</p>}
    </div>
  );
}

function Variants({ rows, onChange, error }) {
  const [warn, setWarn] = useState('');
  const change = (index, patch) => onChange(rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  const last = rows[rows.length - 1];
  const add = () => {
    // новий рядок — лише коли попередній заповнено
    if (last && !variantFilled(last)) { setWarn('Спершу заповніть розмір, артикул і ціну в попередньому рядку.'); return; }
    setWarn('');
    onChange([...rows, { ...emptyVariant }]);
  };
  return (
    <>
      {rows.length > 0 && (
        <div className="variant-table" role="table" aria-label="Розміри товару">
          <div className="variant-table__head" role="row">
            <span role="columnheader">Розмір *</span><span role="columnheader">Артикул *</span><span role="columnheader">Ціна, грн *</span>
            <span role="columnheader">Висота, см</span><span role="columnheader">Ширина, см</span><span role="columnheader">Наявність</span><span />
          </div>
          {rows.map((row, index) => {
            const n = index + 1;
            return (
              <div className="variant-table__row" role="row" key={index}>
                <input aria-label={'Розмір ' + n} placeholder="напр. 30 см" value={row.label} onChange={e => change(index, { label: e.target.value })} />
                <input aria-label={'Артикул, розмір ' + n} placeholder="L-30" value={row.sku} onChange={e => change(index, { sku: e.target.value })} />
                <input aria-label={'Ціна, розмір ' + n} placeholder="0" inputMode="numeric" value={row.priceUah} onChange={e => change(index, { priceUah: e.target.value })} />
                <input aria-label={'Висота см, розмір ' + n} placeholder="—" inputMode="decimal" value={row.heightCm} onChange={e => change(index, { heightCm: e.target.value })} />
                <input aria-label={'Ширина см, розмір ' + n} placeholder="—" inputMode="decimal" value={row.widthCm} onChange={e => change(index, { widthCm: e.target.value })} />
                <StockSwitch compact checked={row.inStock} label={'Наявність, розмір ' + n} onChange={inStock => change(index, { inStock })} />
                <button type="button" className="variant-table__remove" aria-label={'Видалити розмір ' + n}
                  onClick={() => { setWarn(''); onChange(rows.filter((_, i) => i !== index)); }}>✕</button>
              </div>
            );
          })}
        </div>
      )}
      {(warn || error) && <p className="field-error" role="alert">{warn || error}</p>}
      <button type="button" className="button button--outline variant-add" onClick={add}>+ Додати розмір</button>
    </>
  );
}

export default function AdminProductForm() {
  const { id } = useParams();
  const editing = Boolean(id);
  const navigate = useNavigate();
  const [values, setValues] = useState(emptyProduct);
  const [categories, setCategories] = useState([]);
  const [errors, setErrors] = useState({});
  const [failure, setFailure] = useState('');
  const [saved, setSaved] = useState('');
  const [loaded, setLoaded] = useState(!editing);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    adminFetch('/categories').then(({ data }) => setCategories(Array.isArray(data) ? data : []));
    if (editing) {
      adminFetch('/products/' + id).then(({ ok, data }) => {
        if (ok) { setValues(productToForm(data)); setLoaded(true); } else setFailure('Товар не знайдено.');
      });
    }
  }, [id, editing]);

  // повідомлення про збереження зникає саме
  useEffect(() => {
    if (!saved) return undefined;
    const timer = setTimeout(() => setSaved(''), 4000);
    return () => clearTimeout(timer);
  }, [saved]);

  const set = patch => setValues(v => ({ ...v, ...patch }));
  const change = event => set({ [event.target.name]: event.target.value });
  const hasVariants = values.variants.length > 0;

  const submit = async event => {
    event.preventDefault();
    // порожні рядки розмірів не зберігаємо
    const variants = values.variants.filter(v => v.label.trim() || v.sku.trim() || String(v.priceUah).trim());
    setBusy(true); setErrors({}); setFailure(''); setSaved('');
    const { ok, status, data } = await adminFetch(editing ? '/products/' + id : '/products', {
      method: editing ? 'PUT' : 'POST', body: formToProduct({ ...values, variants }),
    });
    setBusy(false);
    if (ok) {
      setValues(productToForm(data));
      setSaved(editing ? 'Зміни збережено' : 'Товар додано');
      if (!editing) navigate('/admin/products/' + data.id, { replace: true });
    } else if (status === 400 && data?.errors) {
      setErrors(data.errors);
      setFailure('Перевірте поля, позначені червоним.');
    } else setFailure('Не вдалося зберегти товар. Спробуйте ще раз.');
  };

  const field = (name, label, props = {}, hint) => (
    <Field id={'p-' + name} label={label} hint={hint} error={errors[name]}>
      <input id={'p-' + name} name={name} value={values[name]} onChange={change} {...props}
        aria-invalid={errors[name] ? 'true' : undefined} aria-describedby={errors[name] ? `p-${name}-error` : undefined} />
    </Field>
  );

  if (!loaded) return failure ? <p className="field-error" role="alert">{failure}</p> : <p className="meta" role="status">Завантаження…</p>;
  return (
    <div className="product-editor">
      <div className="product-editor__head">
        <Link className="text-link" to="/admin/products">← Усі товари</Link>
        <h1>{editing ? 'Редагування товару' : 'Новий товар'}</h1>
      </div>

      <form onSubmit={submit} noValidate>
        <section className="admin-card form-section">
          <h2>Основне</h2>
          {field('title', 'Назва *', { maxLength: 200, placeholder: 'напр. Брелок «Їжак»' })}
          <div className="form-columns">
            <Field id="p-category" label="Категорія *" error={errors.categorySlug}>
              <select id="p-category" name="categorySlug" value={values.categorySlug} onChange={change} aria-invalid={errors.categorySlug ? 'true' : undefined}>
                <option value="">Оберіть категорію</option>
                {categories.map(c => <option key={c.slug} value={c.slug}>{c.title}</option>)}
              </select>
            </Field>
            <Field id="p-material" label="Матеріал">
              <select id="p-material" name="material" value={values.material} onChange={change}>
                <option value="">Не вказано</option>
                {Object.entries(materialLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </Field>
          </div>
          {field('sku', 'Артикул', { maxLength: 60, placeholder: 'напр. 1009' }, 'Внутрішній номер товару. Необов’язково.')}
        </section>

        <section className="admin-card form-section">
          <h2>Ціна й наявність</h2>
          {hasVariants ? (
            <p className="meta">Ціну й наявність задаєте для кожного розміру нижче. На сайті буде ціна «від» найнижчої.</p>
          ) : (
            <div className="form-columns">
              {field('priceUah', 'Ціна, грн', { inputMode: 'numeric', placeholder: '0' })}
              {field('oldPriceUah', 'Стара ціна, грн', { inputMode: 'numeric', placeholder: '—' }, 'Якщо є знижка: стара ціна буде закреслена.')}
            </div>
          )}
          <div className="form-field">
            <span className="form-label">Наявність</span>
            <StockSwitch checked={values.inStock} label="Товар у наявності" onChange={inStock => set({ inStock })} />
          </div>
        </section>

        <section className="admin-card form-section">
          <h2>Розміри</h2>
          <p className="meta">{hasVariants ? 'Кожен розмір має свою ціну та габарити.' : 'Якщо товар буває кількох розмірів, додайте їх. Інакше вкажіть габарити одного виробу.'}</p>
          {!hasVariants && (
            <div className="form-columns">
              {field('heightCm', 'Висота, см', { inputMode: 'decimal', placeholder: '—' })}
              {field('widthCm', 'Ширина, см', { inputMode: 'decimal', placeholder: '—' })}
            </div>
          )}
          <Variants rows={values.variants} error={errors.variants} onChange={variants => set({ variants })} />
        </section>

        <section className="admin-card form-section">
          <h2>Фото</h2>
          <p className="meta">Перше фото — головне: воно показується в каталозі.</p>
          <Photos urls={values.imageUrls} error={errors.imageUrls} onChange={imageUrls => set({ imageUrls })} />
        </section>

        <section className="admin-card form-section">
          <h2>Опис</h2>
          <Field id="p-desc" label="Опис товару">
            <textarea id="p-desc" name="description" rows={6} value={values.description} onChange={change} />
          </Field>
          {field('colors', 'Кольори', { placeholder: 'напр. коричневий, бежевий' }, 'Через кому. Необов’язково.')}
        </section>

        <div className="form-savebar">
          <div className="form-savebar__status" aria-live="polite">
            {saved && <p className="save-ok" role="status">✓ {saved}</p>}
            {failure && <p className="field-error" role="alert">{failure}</p>}
          </div>
          <Link className="button button--outline" to="/admin/products">Скасувати</Link>
          <button className="button button--primary" type="submit" disabled={busy}>{busy ? 'Зберігаємо…' : 'Зберегти'}</button>
        </div>
      </form>
    </div>
  );
}
