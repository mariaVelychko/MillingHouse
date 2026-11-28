const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createApp } = require('../server');
const { createNovaPoshta } = require('../lib/novaposhta');

const REF = '8d5a980d-391c-11dd-90d9-001a92567626';

// Фейкова відповідь API Нової пошти
function fakeFetch(calls) {
  return async (url, options) => {
    const body = JSON.parse(options.body);
    calls.push(body);
    if (body.apiKey === 'bad') return { ok: true, json: async () => ({ success: false, errors: ['API key is invalid'] }) };
    if (body.calledMethod === 'searchSettlements') {
      return { ok: true, json: async () => ({ success: true, data: [{ Addresses: [
        { Present: 'м. Київ, Київська обл.', DeliveryCity: REF },
        { Present: 'без відділень', DeliveryCity: '' },
      ] }] }) };
    }
    return { ok: true, json: async () => ({ success: true, data: [{ Ref: 'w1', Description: 'Відділення №1: вул. Тестова, 1' }] }) };
  };
}

test('пошук міст: бере ref і назву, пропускає пункти без доставки', async () => {
  const calls = [];
  const np = createNovaPoshta({ apiKey: 'k', fetchImpl: fakeFetch(calls) });
  assert.deepEqual(await np.searchCities('Київ'), [{ ref: REF, name: 'м. Київ, Київська обл.' }]);
  assert.equal(calls[0].apiKey, 'k');
  assert.equal(calls[0].methodProperties.CityName, 'Київ');
});

test('відділення: ref і назва, запит передається як FindByString', async () => {
  const calls = [];
  const np = createNovaPoshta({ apiKey: 'k', fetchImpl: fakeFetch(calls) });
  assert.deepEqual(await np.getWarehouses(REF, '1'), [{ ref: 'w1', name: 'Відділення №1: вул. Тестова, 1' }]);
  assert.equal(calls[0].methodProperties.CityRef, REF);
  assert.equal(calls[0].methodProperties.FindByString, '1');
});

test('однакові запити беруться з кешу, після терміну — знову з API', async () => {
  const calls = []; let t = 0;
  const np = createNovaPoshta({ apiKey: 'k', fetchImpl: fakeFetch(calls), now: () => t });
  await np.searchCities('Київ'); await np.searchCities('Київ');
  assert.equal(calls.length, 1);
  t = 11 * 60 * 1000;
  await np.searchCities('Київ');
  assert.equal(calls.length, 2);
});

test('помилка API перетворюється на виняток', async () => {
  const np = createNovaPoshta({ apiKey: 'bad', fetchImpl: fakeFetch([]) });
  await assert.rejects(() => np.searchCities('Київ'), /API key is invalid/);
});

// ---- HTTP
let server, base, dist;
before(() => {
  dist = fs.mkdtempSync(path.join(os.tmpdir(), 'mh-dist-'));
  const delivery = createNovaPoshta({ apiKey: 'k', fetchImpl: fakeFetch([]) });
  server = createApp({ buildSiteFixtures: async () => ({}) }, { delivery, clientDist: dist }).listen(0);
  base = 'http://localhost:' + server.address().port;
});
after(() => { server.close(); fs.rmSync(dist, { recursive: true, force: true }); });

test('GET /api/delivery/cities і /warehouses', async () => {
  assert.deepEqual(await (await fetch(base + '/api/delivery/status')).json(), { enabled: true });
  const cities = await (await fetch(base + '/api/delivery/cities?q=' + encodeURIComponent('Київ'))).json();
  assert.equal(cities[0].ref, REF);
  assert.deepEqual(await (await fetch(base + '/api/delivery/cities?q=К')).json(), []); // закороткий запит
  const warehouses = await (await fetch(base + `/api/delivery/warehouses?cityRef=${REF}`)).json();
  assert.equal(warehouses[0].ref, 'w1');
  assert.equal((await fetch(base + '/api/delivery/warehouses?cityRef=abc')).status, 400);
});

test('без ключа: status = false, пошук дає 503', async () => {
  const app = createApp({ buildSiteFixtures: async () => ({}) }, { delivery: createNovaPoshta({}), clientDist: dist }).listen(0);
  const url = 'http://localhost:' + app.address().port + '/api/delivery';
  assert.deepEqual(await (await fetch(url + '/status')).json(), { enabled: false });
  assert.equal((await fetch(url + '/cities?q=Київ')).status, 503);
  app.close();
});

test('збій Нової пошти -> 502 без витоку деталей', async () => {
  const delivery = createNovaPoshta({ apiKey: 'bad', fetchImpl: fakeFetch([]) });
  const app = createApp({ buildSiteFixtures: async () => ({}) }, { delivery, clientDist: dist }).listen(0);
  const res = await fetch('http://localhost:' + app.address().port + '/api/delivery/cities?q=Київ');
  assert.equal(res.status, 502);
  assert.equal(JSON.stringify(await res.json()).includes('invalid'), false);
  app.close();
});
