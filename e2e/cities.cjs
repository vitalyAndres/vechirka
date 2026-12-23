// «Міста»: ТВ + телефони + боти до фіналу. Друкує справжні назви з бази, помиляється, бере квитки; знімає фази й перевіряє краї екрана.
// MODE=main|chain|ukraine, PHONES=2, BOTS=2, THEME=paper, W=1280 H=720, LIMIT=110 (с), LONG=1 — довгі імена, CALM=1
// Сервер: GAME_SPEED=2..4 INTRO_HOLD=off, CITIES_TWISTS=fog,wild,flag
const { chromium, devices } = require('playwright');
const os = require('os');
const fs = require('fs');
const path = require('path');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? os.tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const MODE = process.env.MODE ?? 'main';
const NAMES = (process.env.LONG ? ['Максиміліан Великий', 'Олександра-Марія К', 'Зоряна Непосидюча', 'Тарас Бульба Молод'] : ['Оля', 'Петро', 'Марта', 'Іван']).slice(0, Number(process.env.PHONES ?? 2));
const LIMIT = Number(process.env.LIMIT ?? 110) * 1000;
const CITIES = JSON.parse(fs.readFileSync(path.join(__dirname, '../apps/server/assets/cities/cities.json'), 'utf8')).cities;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const watch = (p, who) => p.on('pageerror', (e) => errors.push(`${who}: ${e.message}`));
  const hostCtx = await browser.newContext({ viewport: { width: Number(process.env.W ?? 1280), height: Number(process.env.H ?? 720) }, deviceScaleFactor: Number(process.env.DPR ?? 1), reducedMotion: process.env.CALM ? 'reduce' : 'no-preference' });
  await mockVoice(hostCtx);
  if (process.env.THEME) await hostCtx.addInitScript((t) => localStorage.setItem('vk.theme', t), process.env.THEME);
  const host = await hostCtx.newPage();
  watch(host, 'ТВ');
  await host.goto(`${BASE}/host`);
  await host.waitForSelector('text=Заходьте з телефонів');
  await host.mouse.click(5, 5);
  const code = await host.locator('[data-testid=room-code]').getAttribute('data-code');
  const phones = [];
  for (const [i, n] of NAMES.entries()) {
    const ctx = await browser.newContext(i === 0 ? { ...devices['iPhone 13'], viewport: { width: 360, height: 640 } } : devices['Pixel 7']);
    if (process.env.THEME) await ctx.addInitScript((t) => localStorage.setItem('vk.theme', t), process.env.THEME);
    const p = await ctx.newPage();
    p.setDefaultTimeout(2500);
    watch(p, n);
    await p.goto(`${BASE}/?code=${code}`);
    await p.fill('input[autocomplete=nickname]', n);
    await p.click('text=Погнали!');
    await p.waitForSelector('text=Ти в грі!', { timeout: 10000 });
    phones.push(p);
  }
  for (let i = 0; i < Number(process.env.BOTS ?? 2); i++) await host.click('[data-testid=add-bot]').then(() => sleep(250));
  let vip = phones[0];
  for (const p of phones) if (await p.locator('text=Ти VIP').count()) vip = p;
  await vip.locator('text=Міста').first().click();
  await vip.locator(`[data-testid=mode-${MODE}]`).first().click();
  await vip.click('text=Всі в зборі');
  const t0 = Date.now();
  const pub = () => host.evaluate(() => window.__gamePublic);
  const shots = new Map();
  /** Що вилазить за край: ТВ — вміст панелі, телефон — вміст нижче краю */
  const edges = async (key) => {
    const tv = await host.evaluate(() => {
      const panel = document.querySelector('.ct-panel');
      if (!panel) return [];
      const box = panel.getBoundingClientRect();
      const bad = [...panel.querySelectorAll('p, b, span, .ct-line, .ct-sign, .ct-note')].filter((e) => {
        const r = e.getBoundingClientRect();
        return r.width && (r.right > box.right + 1 || r.bottom > box.bottom + 1 || r.left < box.left - 1 || r.top < box.top - 1);
      });
      if (document.documentElement.scrollHeight > innerHeight + 2) bad.push(document.querySelector('.ct-road'));
      return bad.map((e) => (e?.textContent ?? 'сторінка').slice(0, 40));
    });
    if (tv.length) console.log(`  ТВ ${key}: за краєм «${tv.join('», «')}»`);
    const tall = await phones[0].evaluate(() => Math.max(document.documentElement.scrollHeight - innerHeight, (document.querySelector('.ct-ph')?.scrollHeight ?? 0) - (document.querySelector('.ct-ph')?.clientHeight ?? 0))).catch(() => 0);
    if (tall > 4) console.log(`  телефон ${key}: вміст вищий за екран на ${tall}`);
  };
  const snap = async (key, wait = 0) => {
    const n = shots.get(key) ?? 0;
    if (n >= Number(process.env.SHOTS ?? 1)) return;
    shots.set(key, n + 1);
    if (wait) await sleep(wait);
    await Promise.all([host.screenshot({ path: `${S}/ct-${key}-${n}.png` }), ...phones.slice(0, 2).map((p, i) => p.screenshot({ path: `${S}/ct-${key}-${n}-p${i}.png` }).catch(() => {}))]);
    await edges(key);
  };
  const tap = (p, sel, n = 0) => p.locator(sel).nth(n).click({ timeout: 900 }).then(() => true, () => false);
  const type = async (p, text) => {
    await p.fill('[data-testid=cit-input]', text, { timeout: 900 }).catch(() => {});
    await tap(p, '[data-testid=cit-send]');
    await sleep(250);
  };
  const fold = (c) => c[0].toLowerCase().replace('ґ', 'г');
  const count = { typed: 0, wrong: 0, maybe: 0, ticket: 0, missed: 0 };
  const act = async (p, i, g) => {
    if (!['answer', 'turn', 'steal'].includes(g.phase)) return;
    await p.waitForSelector('[data-testid=cit-input]', { timeout: 700 }).catch(() => {});
    if (!(await p.locator('[data-testid=cit-input]').count())) return;
    const was = new Set(g.trail.map((s) => s.name));
    const list = CITIES.filter((c) => fold(c[0]) === g.letter && !was.has(c[0]) && (g.area === 'world' || c[3] === 'UA'));
    const city = list[(g.round * 37 + i * 11) % list.length][0];
    if (i === 0 && g.round === 1) {
      await type(p, 'Франція');
      await snap('note');
      await type(p, 'Щось неймовірне');
      count.wrong += 2;
    }
    if (i === 0 && g.round === 2) {
      const long = list.find((c) => c[0].length > 7)[0];
      await type(p, `${long.slice(0, -2)}${long.slice(-1)}`);
      await snap('maybe');
      if (await tap(p, '[data-testid=cit-maybe]')) return void count.maybe++;
    }
    if (i === 0 && g.phase !== 'steal' && g.round % 4 === 3) {
      await p.waitForSelector('[data-testid=cit-help]:enabled', { timeout: 9000 }).catch(() => {});
      await tap(p, '[data-testid=cit-help]');
      await sleep(250);
      await snap('help');
      if (await tap(p, '[data-testid=cit-ticket]', 1)) return void count.ticket++;
    }
    if (g.mode === 'chain' && g.phase === 'turn' && g.round % 3 === 0) return void count.missed++;
    await type(p, city.toLowerCase());
    count.typed++;
  };
  const speed = Number(process.env.SPEED ?? 2);
  const WAIT = { intro: 5000, letter: 4000, answer: 9000, board: 6000, turn: 2500, steal: 1800, landed: 5000, trip: 8000 };
  const busy = new Set();
  const seen = new Set();
  let key = '';
  let g = null;
  while (Date.now() - t0 < LIMIT) {
    g = await pub().catch(() => null);
    const k = g?.phase && `${g.phase}|${g.round}`;
    if (!k || k === key) {
      await sleep(100);
      continue;
    }
    key = k;
    seen.add(g.phase);
    if (g.phase === 'final') break;
    phones.forEach((p, i) => {
      if (busy.has(i)) return;
      busy.add(i);
      act(p, i, g).finally(() => busy.delete(i));
    });
    const tag = `${g.phase}${g.twist ? `-${g.twist}` : ''}${g.double ? '-x2' : ''}`;
    void snap(tag, WAIT[g.phase] / speed);
    if (g.phase === 'board') void snap(`${tag}-fly`, g.timer.duration - 2600 / speed);
    if (g.phase === 'trip') void snap('trip-end', g.timer.duration * 0.86);
  }
  if (g?.phase !== 'final') errors.push(`не дійшли до фіналу: ${g?.phase}, раунд ${g?.round}`);
  await sleep(2500);
  await snap('final');
  console.log(`фази: ${[...seen].join(', ')}; дії: ${JSON.stringify(count)}; ${Math.round((Date.now() - t0) / 1000)} с`);
  console.log(errors.length ? `ПОМИЛКИ:\n${errors.join('\n')}` : 'без помилок');
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})();
