// Довідник Нової пошти через наш сервер. Будь-яка помилка -> порожній результат,
// а форма оформлення тоді просто лишається з ручним введенням.
const get = async path => {
  const response = await fetch('/api/delivery' + path);
  if (!response.ok) throw new Error('API ' + response.status);
  return response.json();
};

export async function deliveryEnabled() {
  try { return Boolean((await get('/status')).enabled); } catch { return false; }
}

export const searchCities = query => get('/cities?q=' + encodeURIComponent(query));

export const searchWarehouses = (cityRef, query = '') =>
  get('/warehouses?cityRef=' + encodeURIComponent(cityRef) + '&q=' + encodeURIComponent(query));
