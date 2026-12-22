// «Де це?»: ТВ + кілька телефонів. Відповіді бот бере з файлу мапи не знаючи їх: Оля тицяє випадково, решта — теж,
// а на розкритті перевіряємо, що телефон не видає відповіді раніше за ТВ.
// MODE=world|ukraine|city, PHONES=3, ROUNDS=скільки раундів дивитися, THEME=paper…
// Сервер: GAME_SPEED=2 WHERE_TWISTS=wind,flip,peep,guide,blitz — щоб побачити всі фішки.
// У режимі city плитки вулиць підмінено (TILES=real — справжні з OpenStreetMap), фото телефони беруть з assets/where/img.
const fs = require('fs');
const path = require('path');
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const MODE = process.env.MODE ?? 'world';
const N = Number(process.env.PHONES ?? 3);
const ROUNDS = Number(process.env.ROUNDS ?? 8);
const TITLE = { world: 'Навколо світу', ukraine: 'Україна', city: 'Своє місто' }[MODE];
const NAMES = ['Оля', 'Петро', 'Марта', 'Іван', 'Зоряна', 'Максиміліан', 'Юля', 'Тарас'].slice(0, N);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const IMG = path.join(__dirname, '../apps/server/assets/where/img');

const tile = (x, y) => `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#f2efe9"/><path d="M0 ${60 + ((x * 37) % 90)}L256 ${40 + ((y * 53) % 120)}M${70 + ((y * 41) % 90)} 0L${50 + ((x * 29) % 140)} 256" stroke="#fff" stroke-width="16"/><path d="M0 200H256" stroke="#fcd6a4" stroke-width="12"/><rect x="${20 + ((x * 13) % 90)}" y="${110 + ((y * 17) % 60)}" width="44" height="28" fill="#d9d0c9"/></svg>`;

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const wire = async (ctx) => {
    if (process.env.TILES !== 'real')
      await ctx.route('https://tile.openstreetmap.org/**', (r) => {
        const [, x, y] = r.request().url().match(/\/(\d+)\/(\d+)\.png/);
        return r.fulfill({ contentType: 'image/svg+xml', body: tile(Number(x), Number(y)) });
      });
  };
  const hostCtx = await browser.newContext({ viewport: { width: Number(process.env.W ?? 1440), height: Number(process.env.H ?? 900) } });
  await mockVoice(hostCtx);
  await wire(hostCtx);
  const host = await hostCtx.newPage();
  host.on('pageerror', (e) => errors.push('host: ' + e.message));
  await host.goto(`${BASE}/host`);
  await host.waitForSelector('text=Заходьте з телефонів');
  const code = await host.locator('[data-testid=room-code]').getAttribute('data-code');
  const phones = await Promise.all(
    NAMES.map(async (n, i) => {
      const dev = i === 1 ? { ...devices['iPhone 13'], viewport: { width: 360, height: 640 } } : devices['iPhone 13'];
      const ctx = await browser.newContext({ ...dev });
      if (process.env.THEME) await ctx.addInitScript((t) => localStorage.setItem('vk.theme', t), process.env.THEME);
      await wire(ctx);
      const p = await ctx.newPage();
      p.setDefaultTimeout(4000);
      p.on('pageerror', (e) => errors.push(n + ': ' + e.message));
      await sleep(i * 250);
      await p.goto(`${BASE}/?code=${code}`);
      await p.fill('input[autocomplete=nickname]', n);
      await p.click('text=Погнали!');
      await p.waitForSelector('text=Ти в грі!');
      return p;
    }),
  );
  for (let i = 0; i < Number(process.env.BOTS ?? 0); i++) await host.click('[data-testid=add-bot]').then(() => sleep(250));
  let vip = phones[0];
  for (const p of phones) if (await p.locator('text=Ти VIP').count()) vip = p;
  await vip.click('text=Де це?');
  await vip.locator(`text=${TITLE}`).first().click();
  await vip.click('text=Всі в зборі');
  await host.waitForSelector('[data-testid=where-intro]');
  await sleep(1200);
  await host.screenshot({ path: `${S}/where-intro.png` });

  if (MODE === 'city') {
    await phones[0].waitForSelector('[data-testid=where-add]', { timeout: 30000 });
    const pics = fs.readdirSync(IMG).filter((f) => f.endsWith('.webp'));
    for (const [i, p] of phones.entries()) {
      await p.setInputFiles('[data-testid=where-file]', path.join(IMG, pics[i * 11 + 5]));
      await p.fill('[data-testid=where-caption]', `Місце номер ${i + 1}`);
      await p.selectOption('select[aria-label=Місто]', 'Львів');
      await sleep(400);
      const b = await p.locator('[data-testid=where-pin-map] canvas').boundingBox();
      await p.touchscreen.tap(b.x + b.width * (0.3 + 0.12 * i), b.y + b.height * (0.35 + 0.1 * i));
      await sleep(300);
      await p.screenshot({ path: `${S}/where-collect-p${i}.png` });
      await p.click('[data-testid=where-add]');
      await p.waitForSelector('text=У мене все', { timeout: 8000 });
    }
    await sleep(400);
    await host.screenshot({ path: `${S}/where-collect.png` });
    for (const p of phones) await p.click('[data-testid=where-ready]');
  }

  let round = 0;
  while (round < ROUNDS) {
    const what = await Promise.race([
      host.waitForSelector('[data-testid=where-guess]', { timeout: 60000 }).then(() => 'guess'),
      host.waitForSelector('text=Ще раз', { timeout: 60000 }).then(() => 'final').catch(() => 'final'),
    ]);
    if (what === 'final') break;
    round++;
    await sleep(900);
    await host.screenshot({ path: `${S}/where-${round}-ask.png` });
    for (const [i, p] of phones.entries()) {
      const map = p.locator('[data-testid=where-map] canvas');
      if (!(await map.count())) {
        await p.screenshot({ path: `${S}/where-${round}-p${i}-other.png` });
        continue;
      }
      const b = await map.boundingBox();
      if (i === 0) await p.click('[aria-label=Ближче]');
      await p.touchscreen.tap(b.x + b.width * (0.25 + 0.5 * Math.random()), b.y + b.height * (0.25 + 0.45 * Math.random()));
      if (i === 2 && round === 1) await p.click('[data-testid=where-dare]');
      await sleep(250);
      const box = await p.locator('[data-testid=where-lock]').boundingBox();
      const vh = p.viewportSize().height;
      if (box.y + box.height > vh) errors.push(`раунд ${round}, ${NAMES[i]}: кнопка нижче екрана (${Math.round(box.y + box.height)} > ${vh})`);
      if (i < 2) await p.screenshot({ path: `${S}/where-${round}-p${i}.png` });
      if (await p.locator('[data-testid=where-lock]').isDisabled()) errors.push(`раунд ${round}, ${NAMES[i]}: дотик не поставив мітки`);
      if (i !== N - 1) await p.click('[data-testid=where-lock]');
    }
    if (round === 1) {
      await host.waitForSelector('[data-testid=where-hint]', { timeout: 40000 });
      await host.screenshot({ path: `${S}/where-${round}-hint.png` });
    }
    const last = phones[N - 1].locator('[data-testid=where-lock]');
    if (await last.count()) await last.click().catch(() => {});
    await host.waitForSelector('[data-testid=where-reveal]', { timeout: 60000 });
    // Поки прапорець на ТВ не впав, телефон мовчить
    while ((await host.locator('[data-testid=where-reveal]').getAttribute('data-truth')) === '0') {
      if (await phones[0].locator('[data-testid=where-km]').count()) {
        if ((await host.locator('[data-testid=where-reveal]').getAttribute('data-truth')) === '0') errors.push(`раунд ${round}: телефон видав відповідь раніше за ТВ`);
        break;
      }
      await sleep(60);
    }
    await host.waitForSelector('[data-testid=where-reveal][data-truth="1"]');
    await sleep(1500);
    await host.screenshot({ path: `${S}/where-${round}-end.png` });
    if (round < 3) await phones[0].screenshot({ path: `${S}/where-${round}-p0-end.png` });
    const over = await host.evaluate(() => [document.documentElement.scrollHeight - innerHeight, document.documentElement.scrollWidth - innerWidth]);
    if (over[0] > 1 || over[1] > 1) errors.push(`раунд ${round}: ТВ прокручується на ${over}`);
    console.log(round, (await host.locator('[data-testid=where-answer]').innerText()).replace(/\n/g, ' / ').slice(0, 120));
    await host.waitForSelector('[data-testid=where-reveal]', { state: 'detached', timeout: 60000 });
  }
  if (round >= 8 || MODE === 'city') {
    await sleep(2500);
    await host.screenshot({ path: `${S}/where-final.png` });
  }
  console.log('Сказано:', (await host.evaluate(() => window.__spoken)).join(' | '));
  console.log(errors.length ? 'ПОМИЛКИ:\n' + errors.join('\n') : 'без помилок');
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
