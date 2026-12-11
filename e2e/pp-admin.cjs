// «Паверпоінтер» в адмінці: базовий набір картинок, новий набір, ключ і пошук у Pixabay,
// позначення й додавання, видалення.
// Сервер: ADMIN_PASSWORD=test-pass, чиста CONTENT_DB і DATA_DIR; PIXABAY_API — справжній Pixabay або імітація
// (node e2e/fake-pixabay.cjs, тоді PIXABAY_API=http://127.0.0.1:4599/api). Ключ — PIXABAY_KEY (для імітації — за замовчуванням).
const { chromium } = require('playwright');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const PASS = process.env.ADMIN_PASSWORD ?? 'test-pass';
const Q = process.env.QUERY ?? 'goat';
const KEY = process.env.PIXABAY_KEY ?? 'test-key-0000000000';

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: Number(process.env.DSF) || 1 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => d.accept());
  const shot = (n) => page.screenshot({ path: `${S}/ppadmin-${n}.png` });
  const brokenImages = () =>
    page.evaluate(() => [...document.images].filter((im) => im.complete && im.naturalWidth === 0 && im.src.includes('/pp/')).length);

  await page.goto(`${BASE}/admin`);
  await page.fill('input[type=password]', PASS);
  await page.click('button:has-text("Увійти")');
  await page.waitForSelector('text=Базовий набір');

  // базовий набір картинок
  await page.click('nav button:has-text("Паверпоінтер")');
  await page.waitForSelector('text=Пошук картинок');
  await page.waitForTimeout(1200);
  const baseCount = await page.locator('img[src*="/pp/preview/"]').count();
  console.log('BASE IMAGES', baseCount);
  if (baseCount < 30) errors.push(`у базовому наборі лише ${baseCount} картинок`);
  await shot('01-base');

  // новий набір і пошук
  await page.click('button:has-text("＋ Новий")');
  await page.fill('input[placeholder^="Назва"]', 'Кози й опудала');
  await page.click('[role=dialog] button:has-text("Створити")');
  await page.waitForSelector('text=Знайдіть картинки');
  await page.click('[data-testid=pp-open-search]');
  // Ключ Pixabay: спершу хибний (помилка), потім правильний
  await page.waitForSelector('[data-testid=pp-key-form]');
  await shot('02a-key');
  await page.fill('[data-testid=pp-key-input]', 'wrong-key-000000000');
  await page.click('[data-testid=pp-key-save]');
  await page.waitForSelector('text=недійсний');
  await page.fill('[data-testid=pp-key-input]', KEY);
  await page.click('[data-testid=pp-key-save]');
  await page.waitForSelector('[data-testid=pp-search-input]');
  await page.fill('[data-testid=pp-search-input]', Q);
  await page.click('[data-testid=pp-search]');
  await page.waitForSelector('[data-testid=pp-result]', { timeout: 30000 });
  await page.waitForTimeout(2500);
  const found = await page.locator('[data-testid=pp-result]').count();
  console.log('FOUND', found);
  const res = page.locator('[data-testid=pp-result]:not([disabled])');
  for (const i of [0, 2, 3, 5]) await res.nth(i).click();
  await page.waitForTimeout(400);
  await shot('02-search');
  if (await brokenImages()) errors.push(`битих прев'ю в пошуку: ${await brokenImages()}`);

  await page.click('[data-testid=pp-add]');
  await page.waitForSelector('text=Додано: 4', { timeout: 30000 });
  await page.waitForTimeout(1200);
  const added = await page.locator('img[src*="/pp/preview/"]').count();
  console.log('ADDED', added);
  if (added !== 4) errors.push(`у наборі ${added} картинок замість 4`);
  await shot('03-pack');

  // повторний пошук: додані позначені «уже є»
  await page.click('[data-testid=pp-open-search]');
  await page.fill('[data-testid=pp-search-input]', Q);
  await page.click('[data-testid=pp-search]');
  await page.waitForSelector('[data-testid=pp-result]', { timeout: 30000 });
  const already = await page.locator('[data-testid=pp-result]:has-text("уже є")').count();
  console.log('ALREADY', already);
  if (already !== 4) errors.push(`«уже є» позначено ${already} замість 4`);
  await page.keyboard.press('Escape');

  // видалення однієї
  await page.locator('button[title="Видалити"]').first().click();
  await page.waitForTimeout(800);
  const left = await page.locator('img[src*="/pp/preview/"]').count();
  console.log('LEFT', left);
  if (left !== 3) errors.push(`після видалення ${left} замість 3`);
  if (await brokenImages()) errors.push(`битих прев'ю в наборі: ${await brokenImages()}`);

  console.log('ERRORS', errors.length);
  for (const e of errors) console.log(' ', e);
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
