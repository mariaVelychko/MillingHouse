# MillingHouse: інтернет-магазин виробів з дерева

Дипломний проєкт: онлайн-магазин для сімейного виробництва (різьблені панно, церковні вироби, лампи, іграшки).
Каталог і портфоліо, кошик, оформлення замовлення з Новою поштою, оплата карткою (LiqPay), PDF-накладна, адмінка.

## Можливості

**Для покупця**

- Каталог із пошуком, фільтрами, сортуванням; сторінка товару з галереєю й розмірами (варіантами).
- Портфоліо робіт, «Про нас», контакти з формою запиту.
- Кошик із швидким переглядом у шапці, оформлення замовлення без реєстрації.
- Вибір міста й відділення Нової пошти зі списку (з запасним ручним введенням).
- Оплата карткою через LiqPay або при отриманні; PDF-накладна до замовлення.

**Для адміністратора** (`/admin`)

- Замовлення: підсумки, фільтр за статусом, пошук, зміна статусу, значок оплати.
- Запити з форми контактів: статуси «новий / оброблений».
- Товари: додавання, редагування, видалення, розміри (варіанти), пошук.

## Технології

| Шар              | Що використано                                               |
| ---------------- | ------------------------------------------------------------ |
| Сервер           | Node.js, Express 5, Prisma 6, PostgreSQL 16 (Docker), pdfkit |
| Клієнт           | React, React Router, Vite, Vitest + Testing Library          |
| Зовнішні сервіси | LiqPay (платежі), API Нової пошти (міста, відділення)        |

## Архітектура

- `createApp(catalog, { orders, payments, inquiries, delivery, admin, clientDist })`: застосунок збирається з залежностей, тому тести працюють без бази й мережі.
- Шари: **routes → services → Prisma**. Чиста логіка (валідація, підрахунки) лежить у `*Logic.js`, робота з базою в `*Service.js`.
- Сервер Нової пошти проксіюється через бекенд: ключ API ніколи не потрапляє в браузер.
- У PDF-накладній навмисно немає телефону й пошти покупця (номер замовлення публічний).

## Запуск

Потрібні Node.js (LTS), Docker Desktop, Git.

```bash
# 1. База даних (з папки src)
cd src
docker compose up -d

# 2. Налаштування
cp .env.example .env        # Windows: copy .env.example .env
# відкрий .env і заповни ADMIN_LOGIN, ADMIN_PASSWORD та інші ключі

# 3. Залежності й таблиці
npm install
npx prisma migrate dev
npm run seed                # демо-товари (за потреби)

# 4. Клієнт
cd ../client
npm install
npm run build               # збирає клієнт у client/dist

# 5. Сервер
cd ../src
npm start                   # http://localhost:3000
```

Для розробки клієнта: `npm run dev` у папці `client` (Vite) разом із запущеним сервером.
Якщо порт PostgreSQL зайнятий, змініть його в `docker-compose.yml` і в `DATABASE_URL`.

## Змінні середовища (`src/.env`)

| Змінна                                                                           | Призначення                                            |
| -------------------------------------------------------------------------------- | ------------------------------------------------------ |
| `DATABASE_URL`                                                                   | Підключення до PostgreSQL                              |
| `ADMIN_LOGIN`, `ADMIN_PASSWORD`                                                  | Вхід в адмінку `/admin`                                |
| `SESSION_SECRET`                                                                 | Підпис сесій (довгий випадковий рядок)                 |
| `LIQPAY_PUBLIC_KEY`, `LIQPAY_PRIVATE_KEY`                                        | Оплата карткою (тестові ключі LiqPay)                  |
| `PUBLIC_URL`                                                                     | Публічна адреса сайту для повернення після оплати      |
| `NOVAPOSHTA_API_KEY`                                                             | Довідник міст і відділень (без ключа вводяться вручну) |
| `SELLER_NAME`, `SELLER_DETAILS`, `SELLER_ADDRESS`, `SELLER_IBAN`, `SELLER_EMAIL` | Реквізити продавця в PDF-накладній                     |

Файл `.env` у репозиторій не потрапляє (`.gitignore`). Ключі не публікуйте і не надсилайте в чатах.

## Імпорт товарів

```bash
cd src
npm run import:woo   -- шлях/до/експорту.csv          # експорт WooCommerce, розміри як варіанти
npm run import:toys  -- ../materials/toys/toys.csv     # іграшки: таблиця + фото за артикулом
npm run import:panno -- ../materials/panno/photos [../materials/panno/panno.csv]
```

Імпорти можна запускати повторно: товари оновлюються за артикулом. Опція `--dry` лише перевіряє дані.
Шаблони таблиць: `materials/toys/toys-template.xlsx`, `materials/panno/panno-template.xlsx`.
Панно без ціни показуються як «Ціну уточнюйте» з кнопкою «Запитати».

## Тести

```bash
cd src    && npm test      # сервер: node --test
cd client && npm test      # клієнт: Vitest
```

Тести перевіряють валідацію замовлень, підпис LiqPay, запити Нової пошти (на заглушках), PDF-накладну, форму запитів (чесний ліміт запитів і «пастка» для ботів), адмінку й сторінки клієнта.

## API (скорочено)

- Публічне: `GET /api/products`, `GET /api/products/:slug`, `GET /api/categories`
- Замовлення: `POST /api/orders`, `GET /api/orders/:number`, `POST /api/orders/:number/pay`, `GET /api/orders/:number/invoice`
- Запити: `POST /api/inquiries`
- Нова пошта: `GET /api/delivery/status|cities|warehouses`
- Адмінка (після входу): `/api/admin/orders`, `/api/admin/inquiries`, `/api/admin/products`, `/api/admin/categories`

## Структура репозиторію

```
client/      React-застосунок (Vite): сторінки, компоненти, тести
src/         сервер: routes, services, lib, prisma, public (стилі, зображення), scripts, test
materials/   вихідні матеріали: логотип, таблиці й фото для імпорту
design/      прототип дизайну
```

## Ліцензії

Шрифти DejaVu (PDF-накладна) розповсюджуються на умовах `src/assets/fonts/DejaVu-LICENSE.txt`.
