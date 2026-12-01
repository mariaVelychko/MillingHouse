import { Fragment, useEffect, useState } from 'react';
import { adminFetch, statusLabels } from '../../lib/adminApi.js';
import { formatMoney } from '../../lib/format.js';
import { deliveryLabels, paymentLabels, paymentStatusLabels } from '../../lib/orders.js';

// Значок оплати: для картки — стан оплати, для оплати при отриманні — нейтральний
function PaymentBadge({ order }) {
  if (order.paymentMethod !== 'card') return <span className="pay-badge pay-badge--cod">При отриманні</span>;
  const state = ['paid', 'failed'].includes(order.paymentStatus) ? order.paymentStatus : 'pending';
  return <span className={'pay-badge pay-badge--' + state}>{paymentStatusLabels[state]}</span>;
}

export default function AdminOrders() {
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(null);
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');

  useEffect(() => {
    adminFetch('/orders').then(({ ok, data }) => (ok ? setOrders(data) : setError('Не вдалося завантажити замовлення.')), () => setError('Сервер недоступний.'));
  }, []);

  const setStatus = async (number, status) => {
    const { ok, data } = await adminFetch('/orders/' + encodeURIComponent(number), { method: 'PATCH', body: { status } });
    if (ok) setOrders(list => list.map(o => (o.number === number ? { ...o, status: data.status } : o)));
    else setError('Не вдалося змінити статус.');
  };

  if (error) return <p className="field-error" role="alert">{error}</p>;
  if (!orders) return <p className="meta" role="status">Завантаження…</p>;
  const active = orders.filter(o => o.status !== 'cancelled');
  const stats = [
    ['Усього замовлень', orders.length],
    ['Нових', orders.filter(o => o.status === 'new').length, 'accent'],
    ['Картка, не сплачено', active.filter(o => o.paymentMethod === 'card' && o.paymentStatus !== 'paid').length, 'warn'],
    ['Сума (без скасованих)', formatMoney(active.reduce((sum, o) => sum + o.totalUah, 0))],
  ];
  const needle = query.trim().toLowerCase();
  const shown = orders.filter(o => (filter === 'all' || o.status === filter)
    && (!needle || [o.number, o.customerName, o.phone].some(v => String(v ?? '').toLowerCase().includes(needle))));
  return (
    <>
      <h1>Замовлення <small className="meta">({orders.length})</small></h1>
      <dl className="admin-stats">
        {stats.map(([label, value, tone]) => (
          <div key={label} className={'admin-stat' + (tone && value ? ' admin-stat--' + tone : '')}><dt>{label}</dt><dd>{value}</dd></div>
        ))}
      </dl>
      <div className="admin-toolbar">
        <div className="home-tabs" role="group" aria-label="Фільтр замовлень">
          {[['all', 'Усі'], ...Object.entries(statusLabels)].map(([value, label]) => {
            const count = value === 'all' ? orders.length : orders.filter(o => o.status === value).length;
            return (
              <button key={value} type="button" className={'home-tab' + (filter === value ? ' is-active' : '')} aria-pressed={filter === value}
                onClick={() => setFilter(value)}>{label} <span className="admin-count">{count}</span></button>
            );
          })}
        </div>
        <input type="search" className="admin-search" placeholder="Пошук: номер, ім’я, телефон" aria-label="Пошук замовлень"
          value={query} onChange={e => setQuery(e.target.value)} />
      </div>
      {!orders.length && <p className="meta">Замовлень ще немає.</p>}
      {orders.length > 0 && !shown.length && <p className="meta">За цими умовами замовлень немає.</p>}
      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead><tr><th>№</th><th>Дата</th><th>Клієнт</th><th>Сума</th><th>Оплата</th><th>Статус</th><th /></tr></thead>
          <tbody>
            {shown.map(order => (
              <Fragment key={order.number}>
                <tr>
                  <td>{order.number}</td>
                  <td>{new Date(order.createdAt).toLocaleString('uk-UA')}</td>
                  <td>{order.customerName}<br /><small className="meta">{order.phone}</small></td>
                  <td>{formatMoney(order.totalUah)}</td>
                  <td><PaymentBadge order={order} /></td>
                  <td>
                    <select className={'status-select status-select--' + order.status} aria-label={'Статус ' + order.number} value={order.status} onChange={e => setStatus(order.number, e.target.value)}>
                      {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                  </td>
                  <td><button type="button" className="text-link" aria-expanded={open === order.number}
                    onClick={() => setOpen(open === order.number ? null : order.number)}>Деталі</button></td>
                </tr>
                {open === order.number && (
                  <tr className="admin-details"><td colSpan={7}>
                    <p>{deliveryLabels[order.deliveryMethod]}{order.city ? `: ${order.city}, ${order.warehouse}` : ''} · {paymentLabels[order.paymentMethod]}{order.paymentMethod === 'card' ? ` (${(paymentStatusLabels[order.paymentStatus] ?? order.paymentStatus).toLowerCase()})` : ''}</p>
                    {order.email && <p>E-mail: {order.email}</p>}
                    {order.comment && <p>Коментар: {order.comment}</p>}
                    <ul>{order.items.map(i => <li key={i.id}>{i.title} × {i.quantity} — {formatMoney(i.unitPriceUah * i.quantity)}</li>)}</ul>
                  </td></tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
