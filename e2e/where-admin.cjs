// «Де це?» в адмінці: новий набір, фото з міткою на мапі, редагування.
// Сервер: ADMIN_PASSWORD=test-pass, чиста DATA_DIR. Плитки вулиць підмінено.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const IMG = path.join(__dirname, '../apps/server/assets/where/img');

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.route('https://tile.openstreetmap.org/**', (r) => r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#f2efe9"/><path d="M0 90H256M120 0V256" stroke="#fff" stroke-width="14"/></svg>' }));
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE}/admin`);
  await page.fill('input[type=password]', process.env.ADMIN_PASSWORD ?? 'test-pass');
  await page.click('button:has-text("Увійти")');
  await page.click('nav button:has-text("Де це?")');
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${S}/whereadmin-0.png` });
  await page.click('button:has-text("＋ Новий")');
  await page.fill('input[placeholder^="Назва"]', 'Наш район');
  await page.click('[role=dialog] button:has-text("Створити")');
  await page.waitForSelector('text=Для режиму «Своє місто» треба');
  if (await page.locator('text=Імпорт CSV').count()) errors.push('імпорт CSV для фото не має сенсу');
  const pics = fs.readdirSync(IMG).filter((f) => f.endsWith('.webp'));
  for (let i = 0; i < 3; i++) {
    await page.click('button:has-text("Додати фото")');
    if (i === 0) {
      await page.click('[data-testid=where-save]');
      await page.waitForSelector('[role=dialog] >> text=Додайте фото');
    }
    await page.setInputFiles('[data-testid=where-file]', path.join(IMG, pics[i * 9 + 3]));
    await page.fill('[data-testid=where-name]', `Знайоме місце ${i + 1}`);
    await page.selectOption('select[aria-label=Місто]', 'Полтава');
    const b = await page.locator('[data-testid=where-pin-map] canvas').boundingBox();
    await page.mouse.click(b.x + 180 + i * 90, b.y + 120 + i * 40);
    await page.waitForTimeout(250);
    if (i === 0) await page.screenshot({ path: `${S}/whereadmin-1.png` });
    await page.click('[data-testid=where-save]');
    await page.waitForSelector('[role=dialog]', { state: 'detached' });
  }
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${S}/whereadmin-2.png` });
  const broken = await page.evaluate(() => [...document.images].filter((im) => im.complete && !im.naturalWidth).length);
  if (broken) errors.push(`не показуються фото: ${broken}`);
  await page.locator('button[title=Редагувати]').first().click();
  await page.fill('[data-testid=where-name]', 'Перейменоване місце');
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${S}/whereadmin-3.png` });
  await page.click('[data-testid=where-save]');
  await page.waitForSelector('text=Перейменоване місце');
  // Без входу фото не віддаються
  const src = await page.locator('img[src*="/where/photo/"]').first().getAttribute('src');
  const anon = await (await browser.newContext()).request.get(BASE + src);
  if (anon.ok()) errors.push('фото з адмінки видно без пароля');
  console.log(errors.length ? 'ПОМИЛКИ:\n' + errors.join('\n') : 'без помилок');
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
