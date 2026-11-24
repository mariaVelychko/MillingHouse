import { createContext, useContext, useEffect, useMemo, useReducer } from 'react';

const STORAGE_KEY = 'millinghouse-cart';
const MAX_QTY = 99;

const same = (item, action) => item.slug === action.slug && (item.variant ?? null) === (action.variant ?? null);
const make = (slug, variant, qty) => ({ slug, ...(variant ? { variant } : {}), qty: Math.min(qty, MAX_QTY) });

function load() {
  try {
    const items = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (Array.isArray(items)) {
      return items.filter(item => typeof item?.slug === 'string' && Number.isInteger(item.qty) && item.qty > 0)
        .map(item => make(item.slug, typeof item.variant === 'string' ? item.variant : null, item.qty));
    }
  } catch { /* порожній або пошкоджений кошик */ }
  return [];
}

// Позиція кошика = товар + розмір (variant — артикул варіанта). Один товар у різних розмірах — різні позиції.
export function cartReducer(items, action) {
  switch (action.type) {
    case 'add': {
      const qty = action.qty ?? 1;
      if (!items.some(item => same(item, action))) return [...items, make(action.slug, action.variant, qty)];
      return items.map(item => same(item, action) ? { ...item, qty: Math.min(item.qty + qty, MAX_QTY) } : item);
    }
    case 'setQty':
      if (action.qty <= 0) return items.filter(item => !same(item, action));
      return items.map(item => same(item, action) ? { ...item, qty: Math.min(action.qty, MAX_QTY) } : item);
    case 'remove': return items.filter(item => !same(item, action));
    case 'clear': return [];
    default: return items;
  }
}

const CartContext = createContext(null);

export function CartProvider({ children }) {
  const [items, dispatch] = useReducer(cartReducer, undefined, load);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(items)); } catch { /* сховище недоступне */ }
  }, [items]);

  const value = useMemo(() => ({
    items,
    count: items.reduce((sum, item) => sum + item.qty, 0),
    add: (slug, qty = 1, variant = null) => dispatch({ type: 'add', slug, qty, variant }),
    setQty: (slug, qty, variant = null) => dispatch({ type: 'setQty', slug, qty, variant }),
    remove: (slug, variant = null) => dispatch({ type: 'remove', slug, variant }),
    clear: () => dispatch({ type: 'clear' }),
  }), [items]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const value = useContext(CartContext);
  if (!value) throw new Error('useCart поза CartProvider');
  return value;
}
