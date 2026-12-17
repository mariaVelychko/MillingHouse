import { useEffect, useState } from 'react';
import { adminFetch, inquiryStatusLabels } from '../../lib/adminApi.js';
import { inquirySubjects } from '../../lib/inquiry.js';
import { gmailCompose, newTab } from '../../lib/mail.js';

export default function AdminInquiries() {
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');

  useEffect(() => {
    adminFetch('/inquiries').then(({ ok, data }) => (ok ? setItems(data) : setError('Не вдалося завантажити запити.')), () => setError('Сервер недоступний.'));
  }, []);

  const setStatus = async (id, status) => {
    const { ok, data } = await adminFetch('/inquiries/' + id, { method: 'PATCH', body: { status } });
    if (ok) setItems(list => list.map(i => (i.id === id ? { ...i, status: data.status } : i)));
    else setError('Не вдалося змінити статус.');
  };

  if (error) return <p className="field-error" role="alert">{error}</p>;
  if (!items) return <p className="meta" role="status">Завантаження…</p>;
  const counts = { all: items.length, new: items.filter(i => i.status === 'new').length, done: items.filter(i => i.status === 'done').length };
  const shown = items.filter(i => filter === 'all' || i.status === filter);
  const empty = { all: 'Запитів ще немає.', new: 'Нових запитів немає — усе оброблено ✓', done: 'Оброблених запитів ще немає.' };
  return (
    <>
      <h1>Запити</h1>
      <p className="meta admin-lead">Питання з форми «Контакти»: про товар, індивідуальні замовлення та інше.</p>
      <div className="admin-toolbar">
        <div className="home-tabs" role="group" aria-label="Фільтр запитів">
          {[['all', 'Усі'], ['new', 'Нові'], ['done', 'Оброблені']].map(([value, label]) => (
            <button key={value} type="button" className={'home-tab' + (filter === value ? ' is-active' : '')} aria-pressed={filter === value}
              onClick={() => setFilter(value)}>{label} <span className="admin-count">{counts[value]}</span></button>
          ))}
        </div>
      </div>
      {!shown.length && (
        <div className="admin-empty">
          <p>{empty[filter]}</p>
          {filter !== 'all' && items.length > 0 && <button type="button" className="text-link" onClick={() => setFilter('all')}>Показати всі запити</button>}
        </div>
      )}
      {shown.length > 0 && <div className="admin-table-wrap">
        <table className="admin-table">
          <thead><tr><th>Дата</th><th>Від кого</th><th>Тема й повідомлення</th><th>Статус</th></tr></thead>
          <tbody>
            {shown.map(item => (
              <tr key={item.id}>
                <td>{new Date(item.createdAt).toLocaleString('uk-UA')}</td>
                <td>
                  {item.name}<br />
                  <a href={gmailCompose({ to: item.email, subject: 'Re: ' + (inquirySubjects[item.type] ?? 'ваш запит') + ' — MillingHouse' })} {...newTab}>{item.email}</a>
                  {item.phone && <><br /><small className="meta">{item.phone}</small></>}
                </td>
                <td className="inquiry-cell">
                  <strong>{inquirySubjects[item.type] ?? item.type}</strong>
                  {item.ref && <small className="meta"> · {item.ref}</small>}
                  <p>{item.message}</p>
                </td>
                <td>
                  <select className={'status-select status-select--' + (item.status === 'done' ? 'done' : 'new')} aria-label={'Статус запиту від ' + item.name} value={item.status} onChange={e => setStatus(item.id, e.target.value)}>
                    {Object.entries(inquiryStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>}
    </>
  );
}
