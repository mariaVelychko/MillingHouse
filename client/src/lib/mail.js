// Посилання на новий лист у Gmail (відкривається в браузері в новій вкладці)
export const SHOP_EMAIL = 'mlhouse.shop@gmail.com';

export function gmailCompose({ to = SHOP_EMAIL, subject = '', body = '' } = {}) {
  const params = new URLSearchParams({ view: 'cm', fs: '1', to });
  if (subject) params.set('su', subject);
  if (body) params.set('body', body);
  return 'https://mail.google.com/mail/?' + params.toString();
}

// атрибути для посилання: нова вкладка без доступу до нашої сторінки
export const newTab = { target: '_blank', rel: 'noreferrer' };
