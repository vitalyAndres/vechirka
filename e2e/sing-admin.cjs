// Пісні «Ду ю сінг інгліш?» в адмінці: два набори, пошук, чернетка, своя пісня, а тоді гра лише з вибраним.
// Сервер: ADMIN_PASSWORD=test-pass, GAME_SPEED=6, INTRO_HOLD=off, чиста DATA_DIR.
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const PASS = process.env.ADMIN_PASSWORD ?? 'test-pass';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MINE = 'Пісня нашої дачі';
const KEEP = ['Shape of You', 'Believer', 'Skyfall'];

(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const errors = [];
  const need = (ok, text) => ok || errors.push(text);
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  page.on('pageerror', (e) => errors.push('адмінка: ' + e.message));
  page.on('dialog', (d) => d.accept());
  const shot = (n) => page.screenshot({ path: `${S}/sing-admin-${n}.png` });

  await page.goto(`${BASE}/admin`);
  await page.fill('input[type=password]', PASS);
  await page.click('button:has-text("Увійти")');
  await page.click('nav button:has-text("Ду ю сінг інгліш?")');
  await page.waitForSelector('text=Українські хіти');
  await page.waitForSelector('text=Українська класика й народні');
  await page.waitForSelector('text=Despacito');
  await sleep(400);
  await shot('01-набір');

  // Усе в чернетки, а три пісні повернути
  await page.click('label:has-text("Вибрати всі")');
  await page.click('button:has-text("📝 У чернетки")');
  await page.waitForSelector('text=/^У чернетки: \\d+/');
  for (const t of KEEP) {
    await page.fill('input[placeholder="🔎 Пошук…"]', t);
    await page.locator('button[title="Схвалити"]').first().click();
    await page.locator('button[title="Повернути в чернетки"]').first().waitFor();
  }
  await shot('02-пошук');
  await page.fill('input[placeholder="🔎 Пошук…"]', '');

  // Своя пісня: спершу з помилкою
  await page.click('button:has-text("＋ Додати пісню")');
  const field = (label) => page.locator(`[role=dialog] label:has-text("${label}")`).locator('input, select').first();
  await field('Назва, як в оригіналі').fill(MINE);
  await field('Виконавець').fill('Кум');
  await field('перша фраза').fill('Картопля сама себе не викопає');
  await page.click('[role=dialog] button:has-text("Зберегти")');
  await page.waitForSelector('text=Фраз перекладу має бути три');
  await field('друга фраза').fill('Сусід знову позичив лопату');
  await field('третя фраза').fill('Ой ля-ля, вареники холонуть');
  await shot('03-своя');
  await page.click('[role=dialog] button:has-text("Зберегти")');
  await page.waitForSelector(`text=${MINE}`);

  // Другий набір вимикаємо цілком
  await page.click('aside >> text=Українські хіти');
  await page.waitForSelector('text=Сучасні наші пісні');
  await page.locator('[role=switch]').first().click();
  await page.waitForSelector('text=⏸ вимкнено');
  await sleep(300);
  await shot('04-вимкнено');

  // Гра
  const hostCtx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await mockVoice(hostCtx);
  const host = await hostCtx.newPage();
  host.on('pageerror', (e) => errors.push('ТВ: ' + e.message));
  await host.goto(`${BASE}/host`);
  await host.waitForSelector('text=Заходьте з телефонів');
  await host.mouse.click(5, 5);
  const code = await host.locator('[data-testid=room-code]').getAttribute('data-code');
  const p = await (await browser.newContext({ ...devices['iPhone 13'] })).newPage();
  p.on('pageerror', (e) => errors.push('телефон: ' + e.message));
  await p.goto(`${BASE}/?code=${code}`);
  await p.fill('input[autocomplete=nickname]', 'Оля');
  await p.click('text=Погнали!');
  await p.waitForSelector('text=Ти в грі!');
  await host.click('[data-testid=add-bot]');
  await sleep(400);
  await p.locator('text=Ду ю сінг інгліш?').first().click();
  await p.click('[data-testid=mode-full]');
  await p.click('text=Всі в зборі');
  const pub = () => host.evaluate(() => window.__gamePublic).catch(() => null);
  const titles = new Set();
  let total = 0;
  for (const end = Date.now() + 150e3; Date.now() < end; await sleep(80)) {
    const g = await pub();
    if (!g?.order) continue;
    total = g.songs;
    if (g.answer && !titles.has(g.answer.title)) {
      titles.add(g.answer.title);
      if (g.answer.title === MINE) await host.screenshot({ path: `${S}/sing-admin-05-у-грі.png` });
    }
    if (g.phase === 'final') break;
  }
  need((await pub())?.phase === 'final', 'гра не дійшла до фіналу');
  need([...titles].sort().join() === [...KEEP, MINE].sort().join(), `звучали не ті пісні: ${[...titles].join(', ')}`);
  need(total === KEEP.length + 1, `пісень у програмі: ${total}`);
  console.log('звучали:', [...titles].join(', '));
  console.log('Помилки:', errors.length ? errors.join('\n') : 'немає');
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})();
