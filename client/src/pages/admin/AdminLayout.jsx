import { useEffect, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { adminFetch } from '../../lib/adminApi.js';
import { usePageTitle } from '../../lib/usePageTitle.js';

function Login({ configured, onDone }) {
  const [values, setValues] = useState({ login: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async event => {
    event.preventDefault();
    setBusy(true); setError('');
    const { ok, data } = await adminFetch('/login', { method: 'POST', body: values });
    setBusy(false);
    if (ok) onDone(); else setError(data?.error ?? 'Не вдалося увійти');
  };
  return (
    <main className="admin-login">
      <form className="admin-card" onSubmit={submit}>
        <h1>Вхід у панель адміністратора</h1>
        {!configured && <p className="field-error">Панель адміністратора не налаштовано: додайте ADMIN_LOGIN і ADMIN_PASSWORD у .env</p>}
        <div className="form-field"><label htmlFor="a-login">Логін</label>
          <input id="a-login" autoComplete="username" value={values.login} onChange={e => setValues({ ...values, login: e.target.value })} /></div>
        <div className="form-field"><label htmlFor="a-pass">Пароль</label>
          <input id="a-pass" type="password" autoComplete="current-password" value={values.password} onChange={e => setValues({ ...values, password: e.target.value })} /></div>
        {error && <p className="field-error" role="alert">{error}</p>}
        <button className="button button--primary" type="submit" disabled={busy}>{busy ? 'Входимо…' : 'Увійти'}</button>
      </form>
    </main>
  );
}

export default function AdminLayout() {
  usePageTitle('Панель адміністратора');
  const [state, setState] = useState({ status: 'loading', configured: true });
  const check = () => adminFetch('/me').then(
    ({ data }) => setState({ status: data?.admin ? 'in' : 'out', configured: data?.configured ?? false }),
    () => setState({ status: 'error', configured: true }),
  );
  useEffect(() => { check(); }, []);

  if (state.status === 'loading') return <p className="meta admin-shell" role="status">Завантаження…</p>;
  if (state.status === 'error') return <p className="field-error admin-shell" role="alert">Сервер недоступний.</p>;
  if (state.status === 'out') return <Login configured={state.configured} onDone={check} />;

  return (
    <div className="admin-shell">
      <header className="admin-bar">
        <div className="admin-bar__inner">
          <a className="admin-brand" href="/admin/orders">
            <img src="/assets/img/brand/millinghouse.png" width="2077" height="356" alt="MILLINGHOUSE" />
            <span>Панель адміністратора</span>
          </a>
          <nav aria-label="Розділи панелі адміністратора">
            <NavLink to="/admin/orders">Замовлення</NavLink>
            <NavLink to="/admin/inquiries">Запити</NavLink>
            <NavLink to="/admin/products">Товари</NavLink>
          </nav>
          <div className="admin-bar__actions">
            <a className="admin-bar__site" href="/" target="_blank" rel="noreferrer">
              На сайт <span aria-hidden="true">↗</span>
            </a>
            <button type="button" className="admin-logout" onClick={async () => { await adminFetch('/logout', { method: 'POST' }); check(); }}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h3M16 16l4-4-4-4M20 12H10" /></svg>
              Вийти
            </button>
          </div>
        </div>
      </header>
      <main className="admin-main"><Outlet /></main>
    </div>
  );
}
