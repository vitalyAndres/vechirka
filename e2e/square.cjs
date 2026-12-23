// «Квадрат»: ТВ + телефони. Палець веде джойстик до крейдяної позначки, другий тримає вагу й відпускає,
// коли м'яч поруч, — за живими кадрами з ТВ. Перевіряє, що нічого не вилазить за екран.
// PLAYERS=2..8, BOTS=0..7 — боти з лобі, MODE=main|double|secret, THEME=paper|graphite|…, CALM=1 — без анімацій,
// SHOTS=1 — знімки, SIZE=1920x1080 — розмір ТВ. Сервер: SQUARE_TWISTS=none|night,rain — яка погода.
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const PLAYERS = Number(process.env.PLAYERS) || 2;
const BOTS = Number(process.env.BOTS ?? 0);
const TAG = process.env.TAG ?? 'square';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const KINDS = ['feather', 'lead', 'spring'];
/** Друга рука: Playwright має лише одну мишу, тож кнопки тиснемо подіями */
const press = (p, kind, type) => p.evaluate(([k, type]) => {
  const b = document.querySelector(`[data-testid=charge-${k}]`);
  if (!b || (b.disabled && type === 'pointerdown')) return false;
  b.setPointerCapture = () => {};
  b.dispatchEvent(new PointerEvent(type, { pointerId: 7, bubbles: true, isPrimary: false }));
  return true;
}, [kind, type]).catch(() => false);

async function drive(p, host, st, log) {
  const g = await p.evaluate(() => window.__gamePublic).catch(() => null);
  if (g?.phase !== 'rally') { st.held = null; return sleep(120); }
  const seat = await p.evaluate(() => Number(document.querySelector('[data-testid=sq-phone]')?.dataset.seat ?? -1)).catch(() => -1);
  if (seat < 0) {
    const boo = p.locator('[data-testid=sq-boo]:enabled');
    if (Math.random() < 0.05 && await boo.count()) { await boo.click({ timeout: 300 }).catch(() => {}); log.boos++; }
    return sleep(150);
  }
  const f = await host.evaluate(() => window.__square).catch(() => null);
  const me = f?.p[seat];
  if (!me) return sleep(60);
  const ball = f.b.filter((b) => b[7] === seat && b[6] > 0).sort((a, b) => a[6] - b[6])[0];
  const serve = me[3] & 16;
  const joy = await p.locator('[data-testid=joystick]').boundingBox({ timeout: 300 }).catch(() => null);
  if (!joy) return sleep(60);
  const [cx, cy, r] = [joy.x + joy.width / 2, joy.y + joy.height / 2, joy.width * 0.38];
  const to = async (x, y) => {
    const m = Math.hypot(x, y) || 1;
    if (!st.down) { await p.mouse.move(cx, cy); await p.mouse.down(); st.down = true; }
    await p.mouse.move(cx + (x / m) * r * Math.min(1, m / 60), cy + (y / m) * r * Math.min(1, m / 60));
    log.moves++;
  };
  const out = [[1, 0], [-1, 0], [0, -1], [0, 1]][Math.floor(Math.random() * 4)];
  if (serve || ball) {
    if (!st.held) { const k = KINDS[Math.floor(Math.random() * 3)]; if (await press(p, k, 'pointerdown')) { st.held = k; st.from = Date.now(); log.charges++; } }
    const d = ball ? Math.hypot(ball[0] - me[0], ball[1] - me[1]) : 0;
    const near = serve ? Date.now() - st.from > 700 : d < 170 && ball[2] < 220 && ball[6] < 900;
    if (st.held && near) {
      await to(out[0] * 90, out[1] * 90);
      await press(p, st.held, 'pointerup');
      st.held = null;
      return sleep(120);
    }
    if (ball) await to(ball[4] - me[0], ball[5] - me[1]);
    // Пшикнуло — беремось наново
    if (st.held && Date.now() - st.from > 2100) { await press(p, st.held, 'pointerup'); st.held = null; }
  } else await to([-250, 250, 250, -250][seat] - me[0], [250, 250, -250, -250][seat] - me[1]);
  return sleep(25);
}

/** Що стирчить за межі екрана чи обрізане */
const spill = (page) => page.evaluate(() => {
  const out = [];
  const { innerWidth: W, innerHeight: H } = window;
  if (document.documentElement.scrollHeight > H + 1) out.push(`сторінка вища на ${document.documentElement.scrollHeight - H}px`);
  for (const e of document.querySelectorAll('main *, [data-testid]')) {
    const r = e.getBoundingClientRect();
    if (!r.width || !r.height || getComputedStyle(e).position === 'fixed') continue;
    if (e.children.length || !e.textContent.trim()) { if (e.tagName !== 'BUTTON') continue; }
    if (r.right > W + 2 || r.left < -2 || r.bottom > H + 2) out.push(`«${e.textContent.trim().slice(0, 30)}» ${Math.round(r.left)},${Math.round(r.top)}–${Math.round(r.right)},${Math.round(r.bottom)}`);
  }
  return [...new Set(out)].slice(0, 4);
}).catch(() => []);

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const init = (t) => localStorage.setItem('vk.theme', t);
  const calm = process.env.CALM ? { reducedMotion: 'reduce' } : {};
  const hostCtx = await browser.newContext({ viewport: (([width, height]) => ({ width, height }))((process.env.SIZE ?? '1280x720').split('x').map(Number)), deviceScaleFactor: 1, ...calm });
  if (process.env.THEME) await hostCtx.addInitScript(init, process.env.THEME);
  await mockVoice(hostCtx);
  const host = await hostCtx.newPage();
  host.on('pageerror', (e) => errors.push('host: ' + e.message));
  await host.goto(`${BASE}/host`);
  await host.waitForSelector('text=Заходьте з телефонів');
  const code = await host.locator('[data-testid=room-code]').getAttribute('data-code');
  const join = async (n, i) => {
    const small = i % 2 ? { viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : devices['iPhone 13'];
    const ctx = await browser.newContext({ ...small, ...calm });
    if (process.env.THEME) await ctx.addInitScript(init, process.env.THEME);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(n + ': ' + e.message));
    await p.goto(`${BASE}/?code=${code}`);
    await p.fill('input[autocomplete=nickname]', n);
    await p.click('text=Погнали!');
    await p.waitForSelector('text=Ти в грі!');
    return p;
  };
  const names = ['Оля', 'Петро', 'Марта', 'Ярема', 'Бабуся Галя', 'Зорян', 'Квітка', 'Довгоіменний Ко'].slice(0, PLAYERS);
  // Перший — VIP, тож заходить сам; решта гуртом
  const phones = [await join(names[0], 0)];
  phones.push(...(await Promise.all(names.slice(1).map((n, i) => join(n, i + 1)))));
  for (let i = 0; i < BOTS; i++) await host.click('[data-testid=add-bot]').then(() => sleep(200));
  await phones[0].locator('text=Квадрат').first().click();
  await phones[0].click(`[data-testid=mode-${process.env.MODE ?? 'main'}]`);
  await phones[0].click('text=Всі в зборі');

  const pub = () => host.evaluate(() => window.__gamePublic).catch(() => null);
  while (!(await pub())?.seats) await sleep(100);
  let done = false;
  const log = { moves: 0, charges: 0, boos: 0 };
  const drivers = phones.map(async (p) => {
    const st = {};
    while (!done) await drive(p, host, st, log).catch(() => sleep(200));
  });
  const seen = new Set();
  const faults = {};
  let hits = 0, best = 0, rallies = 0;
  let frames = 0;
  let since = { key: '', at: 0, told: false };
  const deadline = Date.now() + (Number(process.env.LIMIT) || 540) * 1000;
  while (Date.now() < deadline) {
    const g = await pub();
    if (!g) { await sleep(200); continue; }
    if (await host.evaluate(() => !!window.__square)) frames++;
    const key = `${g.rally}-${g.phase}`;
    if (!seen.has(key)) {
      seen.add(key);
      await sleep(g.phase === 'intro' ? 3900 : g.phase === 'rally' ? 3200 : 700);
      const n = String(seen.size).padStart(2, '0');
      if (process.env.SHOTS) {
        await host.screenshot({ path: `${S}/${TAG}-${n}.png` });
        await phones[0].screenshot({ path: `${S}/${TAG}-${n}-p.png` });
        if (phones[1]) await phones[1].screenshot({ path: `${S}/${TAG}-${n}-q.png` });
      }
      for (const [who, page] of [['ТВ', host], ...(g.phase === 'final' ? [] : phones).slice(0, 2).map((p, i) => [`телефон ${i + 1}`, p])])
        // Фінал спільний для всіх ігор і на телефоні гортається
        // Картка ставок в'їжджає знизу: дивимось, що лишилось за краєм, коли вона стала
        for (const s of (await spill(page)).length ? (await sleep(700), await spill(page)) : []) if ((await pub())?.phase !== 'final') errors.push(`${who}, ${key}: ${s}`);
      if (g.phase === 'point' && g.point) {
        const k = `${g.point.kind}${g.point.leap ? '+стрибок' : ''}`;
        faults[k] = (faults[k] ?? 0) + 1;
        hits += g.point.hits; best = Math.max(best, g.point.hits); rallies++;
      }
    }
    // Довгий розіграш: чи справді м'яч літає, чи гра стоїть
    if (key !== since.key) since = { key, at: Date.now(), told: false };
    else if (g.phase === 'rally' && !since.told && Date.now() - since.at > 60000) {
      since.told = true;
      console.log(TAG, key, 'триває понад хвилину, кадр:', JSON.stringify(await host.evaluate(() => window.__square)));
    }
    if (g.phase === 'final') break;
    await sleep(120);
  }
  done = true;
  await Promise.all(drivers);
  const last = await pub();
  console.log(TAG, 'розіграшів:', rallies, '| ударів:', hits, 'найдовший', best, '| помилки за вагою:', JSON.stringify(faults), '| кадрів:', frames, '| рухів, зарядів, свистів:', log.moves, log.charges, log.boos, '| нагороди:', last?.awards?.map((a) => a.title).join(', '));
  if (last?.phase !== 'final') errors.push('гра не дійшла до фіналу');
  if (!log.moves || !log.charges) errors.push('телефони не керували');
  console.log('Помилки:', errors.length ? errors : 'немає');
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
