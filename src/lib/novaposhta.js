// Клієнт API Нової пошти (довідник міст і відділень). Ключ живе лише на сервері.
// fetch передається ззовні, тому модуль тестується без мережі.
const URL = 'https://api.novaposhta.ua/v2.0/json/';
const TTL = 10 * 60 * 1000;

function createNovaPoshta({ apiKey, fetchImpl = fetch, now = Date.now } = {}) {
  const cache = new Map();

  async function call(modelName, calledMethod, methodProperties) {
    const cacheKey = modelName + calledMethod + JSON.stringify(methodProperties);
    const hit = cache.get(cacheKey);
    if (hit && now() - hit.time < TTL) return hit.data;
    const response = await fetchImpl(URL, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ apiKey, modelName, calledMethod, methodProperties }),
    });
    if (!response.ok) throw new Error('Нова пошта: HTTP ' + response.status);
    const body = await response.json();
    if (!body.success) throw new Error('Нова пошта: ' + (body.errors?.[0] ?? 'помилка'));
    cache.set(cacheKey, { time: now(), data: body.data });
    if (cache.size > 500) cache.delete(cache.keys().next().value);
    return body.data;
  }

  return {
    enabled: Boolean(apiKey),

    // Пошук населеного пункту за початком назви
    async searchCities(query) {
      const data = await call('Address', 'searchSettlements', { CityName: query, Limit: '10', Page: '1' });
      return (data?.[0]?.Addresses ?? [])
        .filter(item => item.DeliveryCity)
        .map(item => ({ ref: item.DeliveryCity, name: item.Present }));
    },

    // Відділення й поштомати міста; query фільтрує за номером чи вулицею
    async getWarehouses(cityRef, query = '') {
      const data = await call('Address', 'getWarehouses', { CityRef: cityRef, FindByString: query, Limit: '50', Page: '1', Language: 'UA' });
      return (data ?? []).map(item => ({ ref: item.Ref, name: item.Description }));
    },
  };
}

module.exports = { createNovaPoshta };
