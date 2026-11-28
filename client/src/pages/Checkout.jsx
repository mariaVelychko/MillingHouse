import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useCart } from '../context/Cart.jsx';
import { useSiteData } from '../context/SiteData.jsx';
import { resolveCartLine } from '../lib/data.js';
import { formatMoney } from '../lib/format.js';
import { deliveryLabels, goToPayment, paymentLabels, startPayment, submitOrder, validateCheckout } from '../lib/orders.js';
import { usePageTitle } from '../lib/usePageTitle.js';
import { Icon } from '../components/Icon.jsx';
import Autocomplete from '../components/Autocomplete.jsx';
import { deliveryEnabled, searchCities, searchWarehouses } from '../lib/delivery.js';
import { Breadcrumbs, EmptyState, LoadError } from '../components/Ui.jsx';

const initial = { customerName: '', phone: '', email: '', comment: '', deliveryMethod: 'nova_poshta', city: '', warehouse: '', paymentMethod: 'cod' };

export default function Checkout() {
  usePageTitle('Оформлення замовлення');
  const { items, clear } = useCart();
  const { status, data } = useSiteData();
  const navigate = useNavigate();
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState({});
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState('');
  const [npEnabled, setNpEnabled] = useState(false);
  const [cityRef, setCityRef] = useState(null);
  useEffect(() => { deliveryEnabled().then(setNpEnabled); }, []);

  const lines = status === 'ready'
    ? items.map(item => resolveCartLine(item, data.products)).filter(Boolean) : [];
  const total = lines.reduce((sum, l) => sum + l.unitPrice * l.qty, 0);
  const shipping = values.deliveryMethod === 'nova_poshta';

  const change = event => {
    const { name, value } = event.target;
    const next = { ...values, [name]: value };
    setValues(next);
    if (errors[name] || name === 'deliveryMethod') setErrors(validateCheckout(next));
  };

  const submit = async event => {
    event.preventDefault();
    setFailure('');
    const found = validateCheckout(values);
    if (shipping && npEnabled && !cityRef && !found.city) found.city = 'Оберіть місто зі списку.';
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) { document.getElementById('checkout-' + first)?.focus(); return; }
    setSending(true);
    try {
      const result = await submitOrder({ ...values, items: lines.map(({ slug, variant, qty }) => ({ slug, ...(variant ? { variant: variant.sku } : {}), qty })) });
      if (result.errors) { setErrors(result.errors); if (result.errors.items) setFailure(result.errors.items); return; }
      clear();
      if (values.paymentMethod === 'card') {
        try { goToPayment(await startPayment(result.order.number)); return; }
        catch (paymentError) { console.error(paymentError); /* замовлення збережене: оплатити можна зі сторінки замовлення */ }
      }
      navigate('/order/' + encodeURIComponent(result.order.number));
    } catch (error) {
      console.error(error);
      setFailure('Не вдалося надіслати замовлення. Спробуйте ще раз.');
    } finally {
      setSending(false);
    }
  };

  const field = (name, label, props = {}) => (
    <div className="form-field">
      <label htmlFor={'checkout-' + name}>{label}</label>
      {props.as === 'textarea'
        ? <textarea id={'checkout-' + name} name={name} rows={3} maxLength={1000} value={values[name]} onChange={change} />
        : <input id={'checkout-' + name} name={name} value={values[name]} onChange={change} type={props.type} maxLength={props.maxLength ?? 100}
            autoComplete={props.autoComplete} inputMode={props.inputMode} placeholder={props.placeholder}
            aria-invalid={errors[name] ? 'true' : undefined} aria-describedby={errors[name] ? name + '-error' : undefined} />}
      {errors[name] && <p className="field-error" id={name + '-error'}>{errors[name]}</p>}
    </div>
  );

  let body;
  if (status === 'error') body = <LoadError />;
  else if (status === 'loading') body = <p className="meta" role="status">Завантаження…</p>;
  else if (!lines.length) {
    body = (
      <EmptyState title="Кошик порожній" message="Додайте вироби з каталогу, щоб оформити замовлення.">
        <Link className="button button--primary" to="/catalog">До каталогу <Icon name="arrow" /></Link>
      </EmptyState>
    );
  } else {
    body = (
      <form className="cart-layout checkout-form" noValidate onSubmit={submit}>
        <div className="checkout-fields">
          <fieldset className="checkout-group">
            <legend>Контактні дані</legend>
            <div className="form-columns">
              {field('customerName', 'Ім’я *', { autoComplete: 'name' })}
              {field('phone', 'Телефон *', { type: 'tel', autoComplete: 'tel', inputMode: 'tel', placeholder: '0671234567', maxLength: 40 })}
            </div>
            {field('email', 'Електронна пошта', { type: 'email', autoComplete: 'email', maxLength: 254 })}
          </fieldset>

          <fieldset className="checkout-group">
            <legend>Доставка</legend>
            <div className="choice-list">
              {Object.entries(deliveryLabels).map(([value, label]) => (
                <label key={value} className="choice">
                  <input type="radio" name="deliveryMethod" value={value} checked={values.deliveryMethod === value} onChange={change} />
                  <span>{label}</span>
                </label>
              ))}
            </div>
            {shipping && (
              <div className="form-columns">
                {npEnabled ? (
                  <>
                    <Autocomplete id="checkout-city" label="Місто *" value={values.city} placeholder="Почніть вводити назву"
                      error={errors.city} fetcher={searchCities}
                      onType={text => { setCityRef(null); setValues(v => ({ ...v, city: text, warehouse: '' })); }}
                      onSelect={item => { setCityRef(item.ref); setValues(v => ({ ...v, city: item.name, warehouse: '' })); setErrors(e => ({ ...e, city: undefined })); }} />
                    <Autocomplete id="checkout-warehouse" label="Відділення або поштомат *" value={values.warehouse}
                      placeholder={cityRef ? 'Номер або вулиця' : 'Спочатку оберіть місто'} disabled={!cityRef} openOnFocus minChars={0}
                      error={errors.warehouse} fetcher={query => searchWarehouses(cityRef, query)}
                      onType={text => setValues(v => ({ ...v, warehouse: text }))}
                      onSelect={item => { setValues(v => ({ ...v, warehouse: item.name })); setErrors(e => ({ ...e, warehouse: undefined })); }} />
                  </>
                ) : (
                  <>
                    {field('city', 'Місто *', { autoComplete: 'address-level2' })}
                    {field('warehouse', 'Відділення або поштомат *', { maxLength: 200, placeholder: 'Наприклад, Відділення №12' })}
                  </>
                )}
              </div>
            )}
            {!shipping && <p className="meta">Адресу самовивозу уточнимо після оформлення.</p>}
          </fieldset>

          <fieldset className="checkout-group">
            <legend>Оплата</legend>
            <div className="choice-list">
              <label className="choice">
                <input type="radio" name="paymentMethod" value="cod" checked={values.paymentMethod === 'cod'} onChange={change} />
                <span>{paymentLabels.cod}</span>
              </label>
              <label className="choice">
                <input type="radio" name="paymentMethod" value="card" checked={values.paymentMethod === 'card'} onChange={change} />
                <span>{paymentLabels.card} <small className="meta">(Visa / Mastercard, LiqPay)</small></span>
              </label>
            </div>
          </fieldset>

          {field('comment', 'Коментар до замовлення', { as: 'textarea' })}
        </div>

        <aside className="cart-summary" aria-label="Ваше замовлення">
          <h2 className="cart-item__title">Ваше замовлення</h2>
          <ul className="checkout-lines">
            {lines.map(({ record, qty, label, unitPrice, key }) => (
              <li key={key}><span>{record.title}{label ? ' — ' + label : ''} × {qty}</span><strong>{formatMoney(unitPrice * qty)}</strong></li>
            ))}
          </ul>
          <p className="cart-summary__total"><span>Разом</span><span data-testid="checkout-total">{formatMoney(total)}</span></p>
          {failure && <p className="field-error" role="alert">{failure}</p>}
          <button type="submit" className="button button--primary" disabled={sending}>{sending ? 'Надсилаємо…' : 'Підтвердити замовлення'}</button>
          <Link className="text-link" to="/cart">Повернутися в кошик</Link>
        </aside>
      </form>
    );
  }

  return (
    <main id="main" className="container cart-page" tabIndex={-1}>
      <Breadcrumbs trail={[['Кошик', '/cart'], ['Оформлення']]} />
      <div className="page-intro"><h1>Оформлення замовлення</h1></div>
      {body}
    </main>
  );
}
