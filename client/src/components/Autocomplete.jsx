import { useEffect, useRef, useState } from 'react';

// Поле з підказками (ARIA combobox). fetcher(query) повертає [{ ref, name }].
// Користувач обирає пункт зі списку; будь-яке редагування тексту скидає вибір.
export default function Autocomplete({ id, label, value, onType, onSelect, fetcher, disabled, error, placeholder, minChars = 2, openOnFocus = false }) {
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [busy, setBusy] = useState(false);
  const timer = useRef(null);
  const seq = useRef(0);

  useEffect(() => () => clearTimeout(timer.current), []);

  const load = (query, delay = 250) => {
    clearTimeout(timer.current);
    if (query.trim().length < minChars && !openOnFocus) { setItems([]); setOpen(false); return; }
    const mine = ++seq.current;
    timer.current = setTimeout(async () => {
      setBusy(true);
      try {
        const result = await fetcher(query.trim());
        if (mine !== seq.current) return; // прийшла відповідь на застарілий запит
        setItems(result); setActive(-1); setOpen(true);
      } catch { if (mine === seq.current) { setItems([]); setOpen(false); } }
      if (mine === seq.current) setBusy(false);
    }, delay);
  };

  const choose = item => {
    seq.current++; clearTimeout(timer.current);
    setOpen(false); setBusy(false);
    onSelect(item);
  };

  const onKeyDown = event => {
    if (event.key === 'ArrowDown') { event.preventDefault(); if (!open) load(value, 0); else setActive(i => Math.min(i + 1, items.length - 1)); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); setActive(i => Math.max(i - 1, 0)); }
    else if (event.key === 'Enter' && open && active >= 0) { event.preventDefault(); choose(items[active]); }
    else if (event.key === 'Escape') setOpen(false);
  };

  const listId = id + '-list';
  return (
    <div className="form-field autocomplete">
      <label htmlFor={id}>{label}</label>
      <input
        id={id} name={id} value={value} disabled={disabled} placeholder={placeholder} autoComplete="off" maxLength={200}
        role="combobox" aria-expanded={open} aria-controls={listId} aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${id}-opt-${active}` : undefined}
        aria-invalid={error ? 'true' : undefined} aria-describedby={error ? id + '-error' : undefined}
        onChange={event => { onType(event.target.value); load(event.target.value); }}
        onFocus={() => { if (openOnFocus && !disabled) load(value, 0); }}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={onKeyDown}
      />
      {busy && <span className="autocomplete__busy meta" role="status">Шукаємо…</span>}
      {open && (
        <ul className="autocomplete__list" id={listId} role="listbox">
          {items.length === 0 && <li className="autocomplete__empty meta">Нічого не знайдено</li>}
          {items.map((item, index) => (
            <li key={item.ref} id={`${id}-opt-${index}`} role="option" aria-selected={index === active}
              className={index === active ? 'is-active' : undefined}
              onMouseDown={event => { event.preventDefault(); choose(item); }}>{item.name}</li>
          ))}
        </ul>
      )}
      {error && <p className="field-error" id={id + '-error'}>{error}</p>}
    </div>
  );
}
