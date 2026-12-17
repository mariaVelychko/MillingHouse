import { Fragment, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { gmailCompose, newTab } from '../../lib/mail.js';
import { adminFetch, statusLabels } from '../../lib/adminApi.js';
import { formatMoney } from '../../lib/format.js';
import { deliveryLabels, paymentStatusLabels } from '../../lib/orders.js';

function PaymentBadge({ order }) {
  if (order.paymentMethod !== 'card') return <span className="pay-badge pay-badge--cod">При отриманні</span>;
  const state = ['paid', 'failed'].includes(order.paymentStatus) ? order.paymentStatus : 'pending';
  return <span className={'pay-badge pay-badge--' + state}>{paymentStatusLabels[state]}</span>;
}

// Розгорнуті деталі: лише те, чого немає в рядку таблиці
function OrderDetails({ order }) {
  const delivery = [deliveryLabels[order.deliveryMethod], order.city, order.warehouse].filter(Boolean).join(' · ');
  return (
    <div className="order-details" id={'details-' + order.number}>
      <dl className="order-details__info">
        <div><dt>Доставка</dt><dd>{delivery}</dd></div>
        {order.email && <div><dt>E-mail</dt><dd><a href={gmailCompose({ to: order.email, subject: 'Замовлення ' + order.number + ' — MillingHouse' })} {...newTab}>{order.email}</a></dd></div>}
        {order.comment && <div><dt>Коментар</dt><dd className="order-details__comment">{order.comment}</dd></div>}
      </dl>
      <div className="order-details__items">
        <ul>
          {order.items.map(item => (
            <li key={item.id}>
              <span>{item.title}</span>
              <span className="meta">× {item.quantity}</span>
              <strong>{formatMoney(item.unitPriceUah * item.quantity)}</strong>
            </li>
          ))}
        </ul>
        <a className="text-link" href={'/api/orders/' + encodeURIComponent(order.number) + '/invoice'} target="_blank" rel="noreferrer">PDF замовлення ↗</a>
      </div>
    </div>
  );
}

// «1 нове замовлення», «3 нові замовлення», «5 нових замовлень»
function plural(n, one, few, many) {
  const tens = n % 100, ones = n % 10;
  if (tens >= 11 && tens <= 14) return many;
  if (ones === 1) return one;
  return ones >= 2 && ones <= 4 ? few : many;
}

export default function AdminOrders() {
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(null);
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [newInquiries, setNewInquiries] = useState(0);

  useEffect(() => {
    adminFetch('/orders').then(({ ok, data }) => (ok ? setOrders(data) : setError('Не вдалося завантажити замовлення.')), () => setError('Сервер недоступний.'));
    adminFetch('/inquiries').then(({ ok, data }) => ok && setNewInquiries(data.filter(i => i.status === 'new').length), () => {});
  }, []);

  const setStatus = async (number, status) => {
    const { ok, data } = await adminFetch('/orders/' + encodeURIComponent(number), { method: 'PATCH', body: { status } });
    if (ok) setOrders(list => list.map(o => (o.number === number ? { ...o, status: data.status } : o)));
    else setError('Не вдалося змінити статус.');
  };

  if (error) return <p className="field-error" role="alert">{error}</p>;
  if (!orders) return <p className="meta" role="status">Завантаження…</p>;
  const isUnpaid = o => o.status !== 'cancelled' && o.paymentMethod === 'card' && o.paymentStatus !== 'paid';
  const fresh = orders.filter(o => o.status === 'new').length;
  const unpaid = orders.filter(isUnpaid).length;
  // що потребує дії: клік одразу показує потрібні замовлення
  const tasks = [
    fresh && { key: 'new', tone: 'new', count: fresh, title: plural(fresh, 'нове замовлення', 'нові замовлення', 'нових замовлень'), hint: 'Підтвердьте або змініть статус' },
    unpaid && { key: 'unpaid', tone: 'warn', count: unpaid, title: plural(unpaid, 'незавершена оплата', 'незавершені оплати', 'незавершених оплат'), hint: 'Карткою. Варто зв’язатися з клієнтом' },
    newInquiries && { key: 'inquiries', tone: 'info', count: newInquiries, title: plural(newInquiries, 'новий запит', 'нові запити', 'нових запитів'), hint: 'Питання й індивідуальні замовлення', to: '/admin/inquiries' },
  ].filter(Boolean);
  const needle = query.trim().toLowerCase();
  const shown = orders.filter(o => (filter === 'all' || (filter === 'unpaid' ? isUnpaid(o) : o.status === filter))
    && (!needle || [o.number, o.customerName, o.phone].some(v => String(v ?? '').toLowerCase().includes(needle))));
  return (
    <>
      <h1>Замовлення</h1>
      <section className="attention" aria-label="Потребує уваги">
        <h2 className="attention__title">Потребує уваги</h2>
        {tasks.length ? (
          <div className="attention__list">
            {tasks.map(task => {
              const body = (
                <>
                  <strong className="attention__count">{task.count}</strong>
                  <span className="attention__text">{task.title}<small>{task.hint}</small></span>
                  <span className="attention__arrow" aria-hidden="true">→</span>
                </>
              );
              return task.to
                ? <Link key={task.key} className={'attention__item attention__item--' + task.tone} to={task.to}>{body}</Link>
                : (
                  <button key={task.key} type="button" className={'attention__item attention__item--' + task.tone}
                    aria-pressed={filter === task.key} onClick={() => setFilter(filter === task.key ? 'all' : task.key)}>{body}</button>
                );
            })}
          </div>
        ) : <p className="attention__done">✓ Усе оброблено: нових замовлень і запитів немає.</p>}
      </section>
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
      {shown.length > 0 && <div className="admin-table-wrap">
        <table className="admin-table">
          <thead><tr><th>№</th><th>Дата</th><th>Клієнт</th><th>Сума</th><th>Оплата</th><th>Статус</th><th /></tr></thead>
          <tbody>
            {shown.map(order => (
              <Fragment key={order.number}>
                <tr className={open === order.number ? 'is-open' : undefined}>
                  <td><strong>{order.number}</strong></td>
                  <td>{new Date(order.createdAt).toLocaleString('uk-UA')}</td>
                  <td>{order.customerName}<br /><small className="meta">{order.phone}</small></td>
                  <td>{formatMoney(order.totalUah)}</td>
                  <td><PaymentBadge order={order} /></td>
                  <td>
                    <select className={'status-select status-select--' + order.status} aria-label={'Статус ' + order.number} value={order.status} onChange={e => setStatus(order.number, e.target.value)}>
                      {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                  </td>
                  <td>
                    <button type="button" className="details-toggle" aria-expanded={open === order.number}
                      aria-controls={'details-' + order.number}
                      onClick={() => setOpen(open === order.number ? null : order.number)}>
                      Деталі <span className="details-toggle__chevron" aria-hidden="true" />
                    </button>
                  </td>
                </tr>
                {open === order.number && (
                  <tr className="admin-details"><td colSpan={7}>
                    <OrderDetails order={order} />
                  </td></tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>}
    </>
  );
}
