// «Сліпошарий еліас»: ТВ + телефони. Гру ведуть боти, а перший телефон тисне «Знаю!», пише дурницю й напускає туману;
// другий дивиться розкриття й зараховує спірну відповідь. Скриншоти кожного способу ховати кадр.
// MODE=mix|easy|photos|sprint, PHONES=2, BOTS=2, ROUNDS=скільки кадрів дивитися, THEME=paper, W=1280 H=720
// Сервер: GAME_SPEED=2 BLURRY_EFFECTS=pixel,blur,zoom,tiles,peep,shuffle,heat BLURRY_TWISTS=none|double,blink,liar,flip
const path = require('path');
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const MODE = process.env.MODE ?? 'mix';
const TITLE = { mix: 'Усе підряд', easy: 'З варіантами', photos: 'Свої кадри', sprint: 'Коротка партія' }[MODE];
const NAMES = ['Оля', 'Петро', 'Марта', 'Іван', 'Зоряна', 'Максиміліан'].slice(0, Number(process.env.PHONES ?? 2));
const ROUNDS = Number(process.env.ROUNDS ?? 99);
const SPEED = Number(process.env.SPEED ?? 2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const hostCtx = await browser.newContext({ viewport: { width: Number(process.env.W ?? 1280), height: Number(process.env.H ?? 720) }, reducedMotion: process.env.CALM ? 'reduce' : 'no-preference', ...(process.env.VIDEO ? { recordVideo: { dir: S, size: { width: 1280, height: 720 } } } : {}) });
  await mockVoice(hostCtx);
  if (process.env.THEME) await hostCtx.addInitScript((t) => localStorage.setItem('vk.theme', t), process.env.THEME);
  const host = await hostCtx.newPage();
  host.on('pageerror', (e) => errors.push('host: ' + e.message));
  await host.goto(`${BASE}/host`);
  await host.waitForSelector('text=Заходьте з телефонів');
  const code = await host.locator('[data-testid=room-code]').getAttribute('data-code');
  const phones = [];
  for (const [i, n] of NAMES.entries()) {
    const ctx = await browser.newContext(i === 1 ? { ...devices['iPhone 13'], viewport: { width: 360, height: 640 } } : devices['Pixel 7']);
    if (process.env.THEME) await ctx.addInitScript((t) => localStorage.setItem('vk.theme', t), process.env.THEME);
    const p = await ctx.newPage();
    p.setDefaultTimeout(4000);
    p.on('pageerror', (e) => errors.push(n + ': ' + e.message));
    await p.goto(`${BASE}/?code=${code}`);
    await p.fill('input[autocomplete=nickname]', n);
    await p.click('text=Погнали!');
    await p.waitForSelector('text=Ти в грі!');
    phones.push(p);
  }
  for (let i = 0; i < Number(process.env.BOTS ?? 2); i++) await host.click('[data-testid=add-bot]').then(() => sleep(250));
  let vip = phones[0];
  for (const p of phones) if (await p.locator('text=Ти VIP').count()) vip = p;
  await vip.click('text=Сліпошарий еліас');
  await vip.locator(`text=${TITLE}`).first().click();
  await vip.click('text=Всі в зборі');
  await host.waitForSelector('[data-testid=blurry-intro]');
  await sleep(Number(process.env.INTRO ?? 3400));
  await host.screenshot({ path: `${S}/bl-intro.png` });
  await phones[0].screenshot({ path: `${S}/bl-intro-p.png` });

  if (MODE === 'photos') {
    const DIR = path.join(__dirname, '../apps/server/assets/blurry/img');
    const pics = ['toilet-paper', 'frying-pan', 'fork', 'watch', 'sock', 'tie'];
    for (const [i, p] of phones.entries()) {
      await p.waitForSelector('[data-testid=blurry-add]', { timeout: 30000 });
      if (!i) await p.screenshot({ path: `${S}/bl-collect-p-empty.png` });
      await p.setInputFiles('[data-testid=where-file]', path.join(DIR, `${pics[i]}.webp`));
      await p.fill('[data-testid=blurry-caption]', ['папір, рулон', 'сковорідка', 'виделка', 'годинник', 'шкарпетки', 'краватка'][i]);
      await sleep(400);
      await p.screenshot({ path: `${S}/bl-collect-p${i}.png` });
      await p.click('[data-testid=blurry-add]');
      await p.waitForSelector('text=У мене все');
      if (!i) await host.screenshot({ path: `${S}/bl-collect.png` });
      await p.click('text=У мене все');
    }
  }

  for (let r = 1; r <= ROUNDS; r++) {
    const card = host.locator('[data-testid=blurry-card]');
    await card.or(host.locator('text=Ще раз!')).first().waitFor({ timeout: 60000 });
    if (!(await card.count())) break;
    await sleep(500 / SPEED);
    if (r <= 2) await host.screenshot({ path: `${S}/bl-${r}-card.png` });
    await host.waitForSelector('[data-testid=blurry-show]', { timeout: 20000 });
    const ask = await host.locator('[data-testid=blurry-ask]').textContent();
    const shot = (k) => host.screenshot({ path: `${S}/bl-${r}-${k}.png` });
    await sleep(3500 / SPEED);
    await shot('a');
    const [a, b] = phones;
    if (r === 1) await a.screenshot({ path: `${S}/bl-pult.png` });
    if (r <= 2 && (await a.locator('[data-testid=blurry-peek]:enabled').count())) {
      await a.click('[data-testid=blurry-peek]');
      await sleep(500);
      await a.screenshot({ path: `${S}/bl-${r}-peek.png` });
    }
    await sleep(6000 / SPEED);
    await shot('b');
    const mine = async (p) => (await p.locator('[data-testid=blurry-know]').count()) > 0;
    if (r % 2 && (await mine(a))) {
      await a.click('[data-testid=blurry-know]');
      await a.waitForSelector('[data-testid=blurry-answering]');
      await sleep(400);
      if (await a.locator('[data-testid=blurry-text]').count()) {
        const focused = await a.evaluate(() => document.activeElement?.getAttribute('data-testid'));
        if (focused !== 'blurry-text') errors.push('поле не у фокусі: ' + focused);
        await a.fill('[data-testid=blurry-text]', 'моя бабуся');
        await a.screenshot({ path: `${S}/bl-${r}-type.png` });
        await a.click('[data-testid=blurry-send]');
      } else {
        await a.screenshot({ path: `${S}/bl-${r}-pick.png` });
        await a.locator('[data-testid=blurry-option]').first().click();
      }
      await sleep(400);
      await a.screenshot({ path: `${S}/bl-${r}-after.png` });
      if (r === 1 && (await a.locator('[data-testid=blurry-fog]:enabled').count())) {
        await a.click('[data-testid=blurry-fog]');
        await sleep(400);
        await shot('fog');
      }
    }
    await sleep(6000 / SPEED);
    await shot('c').catch(() => {});
    await host.waitForSelector('[data-testid=blurry-reveal]', { timeout: 40000 });
    await sleep(500);
    await shot('end');
    await b?.screenshot({ path: `${S}/bl-${r}-end-p.png` });
    const vote = b?.locator('[data-testid=blurry-count]').first();
    if (vote && (await vote.count())) {
      await vote.click().catch(() => {});
      await sleep(300);
      await shot('count');
    }
    const over = await host.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    const spill = await host.evaluate(() => [...document.querySelectorAll('[data-testid=blurry-rows] > *')].filter((e) => e.getBoundingClientRect().bottom > innerHeight - 4).length);
    if (spill) errors.push(`кадр ${r}: рядків за краєм екрана: ${spill}`);
    if (over > 2) errors.push(`кадр ${r}: ТВ вище екрана на ${over}`);
    console.log(`${r}. ${ask} → ${await host.locator('[data-testid=blurry-answer]').textContent()} | ${(await host.locator('[data-testid=blurry-rows]').innerText()).replace(/\n+/g, ' ')}`);
    await host.waitForSelector('[data-testid=blurry-reveal]', { state: 'detached', timeout: 30000 });
  }
  await sleep(1500);
  await host.screenshot({ path: `${S}/bl-final.png` });
  console.log('помилки:', errors.length ? errors : 'немає');
  await hostCtx.close();
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})();
