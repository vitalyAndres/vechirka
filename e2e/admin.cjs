// Адмінка: вхід, новий 18+ набір, додавання, імпорт CSV, схвалення, тумблер 18+ у лобі.
// Сервер запускати з ADMIN_PASSWORD=test-pass і чистою CONTENT_DB.
const { chromium } = require('playwright');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const PASS = process.env.ADMIN_PASSWORD ?? 'test-pass';

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => d.accept());
  const shot = (n) => page.screenshot({ path: `${S}/admin-${n}.png` });

  await page.goto(`${BASE}/admin`);
  await page.fill('input[type=password]', 'wrong');
  await page.click('button:has-text("Увійти")');
  await page.waitForSelector('text=Неправильний пароль');
  await shot('01-login');
  await page.fill('input[type=password]', PASS);
  await page.click('button:has-text("Увійти")');
  await page.waitForSelector('text=Базовий набір');
  await page.waitForTimeout(400);
  await shot('02-bluff');

  // дуель: новий 18+ набір
  await page.click('nav button:has-text("Хто смішніше?")');
  await page.waitForSelector('text=Базовий набір');
  await page.click('button:has-text("＋ Новий")');
  await page.fill('input[placeholder^="Назва"]', 'Після півночі');
  await page.click('[role=dialog] [role=switch]');
  await page.click('[role=dialog] button:has-text("Створити")');
  await page.waitForSelector('text=Порожньо');

  // додати вручну
  await page.click('button:has-text("＋ Додати")');
  await page.waitForSelector('[role=dialog]');
  await shot('03-editor-empty');
  await page.locator('[role=dialog] textarea, [role=dialog] input[type=text]').first().fill('Найгірше, що {name} може сказати на першому побаченні');
  await page.waitForTimeout(300);
  await shot('04-editor');
  await page.click('[role=dialog] button:has-text("Зберегти"), [role=dialog] button:has-text("Додати")');
  await page.waitForSelector('text=першому побаченні');

  // імпорт
  await page.click('button:has-text("Імпорт CSV")');
  await page.fill('[role=dialog] textarea', [
    'text,kind',
    'Чому {name} насправді запізнюється,duel',
    'Тост, після якого всі замовкли,duel',  // кома без лапок
    'Найгірша назва для кав\'ярні,duel',  // дублікат базового
    'Девіз цієї ночі,фінал',
    'Що {name} {oops},duel',
  ].join('\n'));
  await page.click('button:has-text("Перевірити")');
  await page.waitForSelector('text=Готово до імпорту');
  await shot('05-import-check');
  await page.click('[role=dialog] button:has-text("Імпортувати")');
  await page.waitForSelector('text=Імпортовано');
  await page.waitForTimeout(400);
  await shot('06-pack');

  // фільтр і масове схвалення
  await page.click('button:has-text("Схвалити всі чернетки")');
  await page.waitForSelector('text=Схвалено:');
  await page.click('label:has-text("Вибрати всі")');
  await page.waitForTimeout(300);
  await shot('07-selected');
  await page.click('button:has-text("Скасувати")');

  // ШІ-діалог (без реального виклику)
  await page.click('button:has-text("Згенерувати ШІ")');
  await page.waitForSelector('text=Тип питань');
  await shot('08-ai');
  await page.keyboard.press('Escape');

  // лобі: тумблер 18+
  const host = await ctx.newPage();
  host.on('pageerror', (e) => errors.push('host: ' + e.message));
  await host.goto(`${BASE}/host`);
  await host.waitForSelector('text=Заходьте з телефонів');
  await host.click('[role=switch]:has-text("18+")');
  await host.waitForSelector('[role=switch][aria-checked=true]');
  await host.screenshot({ path: `${S}/admin-09-lobby.png` });

  // CSV-експорт
  const csv = await page.evaluate(async () => {
    const a = document.querySelector('a[download]');
    return (await fetch(a.href)).text();
  });
  console.log('export lines:', csv.trim().split('\n').length, '|', csv.split('\n')[1]);

  console.log('errors:', errors.length ? errors : 'none');
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
