import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { adminFetch } from '../../lib/adminApi.js';
import { formatMoney } from '../../lib/format.js';
import { StockSwitch } from './AdminProductForm.jsx';

export default function AdminProducts() {
  const [products, setProducts] = useState(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [categories, setCategories] = useState({});

  useEffect(() => {
    adminFetch('/products').then(({ ok, data }) => (ok ? setProducts(data) : setError('Не вдалося завантажити товари.')), () => setError('Сервер недоступний.'));
    adminFetch('/categories').then(({ data }) => setCategories(Object.fromEntries((Array.isArray(data) ? data : []).map(c => [c.slug, c.title]))));
  }, []);

  // наявність змінюється одразу, без відкриття форми
  const setStock = async (product, inStock) => {
    setProducts(list => list.map(p => (p.id === product.id ? { ...p, inStock } : p)));
    const { ok } = await adminFetch(`/products/${product.id}/stock`, { method: 'PATCH', body: { inStock } });
    if (!ok) {
      setProducts(list => list.map(p => (p.id === product.id ? { ...p, inStock: !inStock } : p)));
      setError('Не вдалося змінити наявність.');
    }
  };

  const remove = async product => {
    if (!window.confirm(`Видалити «${product.title}»?`)) return;
    const { ok } = await adminFetch('/products/' + product.id, { method: 'DELETE' });
    if (ok) setProducts(list => list.filter(p => p.id !== product.id)); else setError('Не вдалося видалити товар.');
  };

  if (error && !products) return <p className="field-error" role="alert">{error}</p>;
  if (!products) return <p className="meta" role="status">Завантаження…</p>;
  const needle = query.trim().toLowerCase();
  const shown = products.filter(p => !needle || [p.title, p.sku, p.categorySlug].some(v => String(v ?? '').toLowerCase().includes(needle)));
  return (
    <>
      <div className="admin-head">
        <h1>Товари</h1>
        <Link className="button button--primary" to="/admin/products/new">Додати товар</Link>
      </div>
      {error && <p className="field-error" role="alert">{error}</p>}
      <div className="admin-toolbar">
        <input type="search" className="admin-search" placeholder="Пошук: назва, артикул, категорія" aria-label="Пошук товарів"
          value={query} onChange={e => setQuery(e.target.value)} />
        <span className="meta">{needle ? `Знайдено: ${shown.length} з ${products.length}` : `Усього: ${products.length}`}</span>
      </div>
      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead><tr><th>Товар</th><th>Категорія</th><th>Ціна</th><th>Наявність</th><th /></tr></thead>
          <tbody>
            {shown.map(p => (
              <tr key={p.id}>
                <td>
                  <div className="product-cell">
                    {p.imageUrls?.[0] ? <img src={p.imageUrls[0]} alt="" /> : <span className="product-cell__empty" aria-hidden="true" />}
                    <span>{p.title}{p.sku && <small className="meta"> · {p.sku}</small>}</span>
                  </div>
                </td>
                <td>{categories[p.categorySlug] ?? p.categorySlug}</td>
                <td>{p.priceUah ? formatMoney(p.priceUah) : '—'}</td>
                <td><StockSwitch compact checked={p.inStock} label={'Наявність: ' + p.title} onChange={inStock => setStock(p, inStock)} /></td>
                <td className="admin-actions">
                  <Link className="row-action" to={'/admin/products/' + p.id}>Редагувати</Link>
                  <button type="button" className="row-action row-action--danger" onClick={() => remove(p)}>Видалити</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
