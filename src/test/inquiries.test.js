const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createApp } = require('../server');
const { createAdminAuth } = require('../lib/adminAuth');
const { validateInquiryInput, validateInquiryStatus, createLimiter } = require('../services/inquiryLogic');

const valid = { type: 'custom', name: 'Марія', email: 'm@a.ua', phone: '067 123 45 67', message: 'Хочу різьблену панель на замовлення', ref: 'Лампа Зірка' };

test('коректний запит проходить перевірку, пробіли обрізаються', () => {
  const { errors, value } = validateInquiryInput({ ...valid, name: '  Марія ', phone: '' });
  assert.deepEqual(errors, {});
  assert.equal(value.name, 'Марія');
  assert.equal(value.phone, null);
  assert.equal(value.ref, 'Лампа Зірка');
});

test('помилки по полях', () => {
  const { errors } = validateInquiryInput({ type: 'x', name: '', email: 'bad', message: 'коротко' });
  assert.deepEqual(Object.keys(errors).sort(), ['email', 'message', 'name', 'type']);
});

test('довгі значення відхиляються, не-об’єкт не ламає перевірку', () => {
  const { errors } = validateInquiryInput({ ...valid, name: 'а'.repeat(101), message: 'б'.repeat(2001) });
  assert.deepEqual(Object.keys(errors).sort(), ['message', 'name']);
  assert.ok(Object.keys(validateInquiryInput(null).errors).length > 0);
});

test('статуси запиту', () => {
  assert.equal(validateInquiryStatus('done'), true);
  assert.equal(validateInquiryStatus('xxx'), false);
});

test('обмежувач: після ліміту відмовляє, а після вікна дозволяє знову', () => {
  let t = 0;
  const allow = createLimiter({ limit: 2, windowMs: 1000, now: () => t });
  assert.equal(allow('ip'), true);
  assert.equal(allow('ip'), true);
  assert.equal(allow('ip'), false);
  assert.equal(allow('other'), true);
  t = 1500;
  assert.equal(allow('ip'), true);
});

// ---- HTTP з фейковим сервісом
let server, base, dist, saved;
const inquiries = {
  async createInquiry(body) {
    const { errors, value } = validateInquiryInput(body);
    if (Object.keys(errors).length) return { errors };
    const inquiry = { id: saved.length + 1, status: 'new', ...value }; saved.push(inquiry);
    return { inquiry };
  },
};
const adminService = {
  listInquiries: async () => saved,
  setInquiryStatus: async (id, status) => {
    if (!validateInquiryStatus(status)) return { errors: { status: 'Невідомий статус.' } };
    const inquiry = saved.find(i => i.id === id);
    if (!inquiry) return { notFound: true };
    inquiry.status = status; return { inquiry };
  },
};

before(() => {
  dist = fs.mkdtempSync(path.join(os.tmpdir(), 'mh-dist-'));
  saved = [];
  const auth = createAdminAuth({ login: 'admin', password: 'pass123', secret: 'test-secret' });
  server = createApp({ buildSiteFixtures: async () => ({}) }, { inquiries, admin: { auth, service: adminService }, clientDist: dist }).listen(0);
  base = 'http://localhost:' + server.address().port;
});
after(() => { server.close(); fs.rmSync(dist, { recursive: true, force: true }); });

const call = (url, { method = 'GET', body, cookie } = {}) => fetch(base + url, {
  method, headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined,
});
async function login() {
  const res = await call('/api/admin/login', { method: 'POST', body: { login: 'admin', password: 'pass123' } });
  return res.headers.get('set-cookie').split(';')[0];
}

test('POST /api/inquiries зберігає запит', async () => {
  const res = await call('/api/inquiries', { method: 'POST', body: valid });
  assert.equal(res.status, 201);
  assert.deepEqual(await res.json(), { ok: true });
  assert.equal(saved.length, 1);
});

test('POST /api/inquiries: помилки валідації -> 400', async () => {
  const res = await call('/api/inquiries', { method: 'POST', body: { ...valid, email: 'x' } });
  assert.equal(res.status, 400);
  assert.ok((await res.json()).errors.email);
  assert.equal(saved.length, 1);
});

test('приховане поле-пастка: бот отримує успіх, але нічого не зберігається', async () => {
  const res = await call('/api/inquiries', { method: 'POST', body: { ...valid, website: 'http://spam.example' } });
  assert.equal(res.status, 201);
  assert.equal(saved.length, 1);
});

test('після 5 запитів з однієї адреси -> 429', async () => {
  const app = createApp({ buildSiteFixtures: async () => ({}) }, { inquiries, clientDist: dist }).listen(0);
  const url = 'http://localhost:' + app.address().port + '/api/inquiries';
  const send = () => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(valid) });
  for (let i = 0; i < 5; i++) assert.equal((await send()).status, 201);
  assert.equal((await send()).status, 429);
  app.close();
});

test('адмінка: без входу 401, зі входом список і зміна статусу', async () => {
  assert.equal((await call('/api/admin/inquiries')).status, 401);
  assert.equal((await call('/api/admin/inquiries/1', { method: 'PATCH', body: { status: 'done' } })).status, 401);
  const cookie = await login();
  const list = await (await call('/api/admin/inquiries', { cookie })).json();
  assert.equal(list.length, saved.length);
  const ok = await call('/api/admin/inquiries/1', { method: 'PATCH', body: { status: 'done' }, cookie });
  assert.equal(ok.status, 200); assert.equal((await ok.json()).status, 'done');
  assert.equal((await call('/api/admin/inquiries/1', { method: 'PATCH', body: { status: 'xxx' }, cookie })).status, 400);
  assert.equal((await call('/api/admin/inquiries/99', { method: 'PATCH', body: { status: 'new' }, cookie })).status, 404);
  assert.equal((await call('/api/admin/inquiries/abc', { method: 'PATCH', body: { status: 'new' }, cookie })).status, 404);
});
