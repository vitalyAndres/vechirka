// «Цить!»: ТВ + телефони. Миші біжать до сиру, стрибають, кидають здобич і завмирають під поглядом. Перевіряє керування, фази й краї екрана.
// PLAYERS=2..8, BOTS=0..6, MODE=short|full|light, THEME=paper|graphite|…, CALM=1, W=1920 H=1080, SHOTS=1.
// Сервер: GAME_SPEED=1, INTRO_HOLD=off, TSYT_MAPS=0|1|2, TSYT_TWISTS=none|cat,dark,dishes,cold,soap,traps, TSYT_PRANKS=goose,…, TSYT_TROUBLES=fly,alarm,hiccup.
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const PLAYERS = Number(process.env.PLAYERS) || 3;
const BOTS = Number(process.env.BOTS ?? 0);
const TAG = process.env.TAG ?? 'tsyt';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const press = (p, id, type) => p.locator(`[data-testid=${id}]`).dispatchEvent(type, { pointerId: 7, bubbles: true }, { timeout: 300 }).then(() => true, () => false);
/** Джойстик на ms; jump — у цей час ще й тримати стрибок */
async function tilt(p, x, y, ms, jump, log) {
  const j = await p.locator('[data-testid=joystick]').boundingBox({ timeout: 300 }).catch(() => null);
  if (!j) return sleep(120);
  const [cx, cy, r] = [j.x + j.width / 2, j.y + j.height / 2, j.width * 0.4];
  await p.mouse.move(cx, cy);
  await p.mouse.down();
  await p.mouse.move(cx + x * r, cy + y * r, { steps: 2 });
  if (jump && (await press(p, 'tsyt-jump', 'pointerdown'))) log.jumps++;
  await sleep(ms);
  if (jump) await press(p, 'tsyt-jump', 'pointerup');
  await p.mouse.up();
}

async function drive(p, i, host, log) {
  const g = await host.evaluate(() => ({ g: window.__gamePublic, f: window.__tsyt })).catch(() => null);
  if (g?.g?.phase !== 'night' || !g.f || g.g.mood === 'wake' || g.g.mood === 'look' || g.g.mood === 'up') return sleep(120);
  const m = g.f.m.find((q) => q[0] === i);
  if (!m || m[3] & 4) return sleep(150);
  if (m[3] & 32) log.air++;
  log.top = Math.min(log.top, m[2]);
  // Хропе — бігом, слухає — навшпиньки
  const v = g.f.h <= 25 ? 1 : 0.5;
  if (m[4] >= 0) {
    log.carries++;
    if (m[2] < 900) return tilt(p, -0.5, 1, 320, false, log);
    if (Math.random() < 0.06 && (await press(p, 'tsyt-throw', 'pointerdown'))) log.throws++;
    return tilt(p, -v, 0, 450, Math.random() < 0.2, log);
  }
  const free = g.f.c.filter((c) => !c[5] && c[1] !== 2).sort((a, b) => Math.abs(a[2] - m[1]) + Math.abs(a[3] - m[2]) * 1.5 - Math.abs(b[2] - m[1]) - Math.abs(b[3] - m[2]) * 1.5)[i % 2];
  if (!free) return sleep(200);
  const dx = free[2] - m[1];
  log.walks++;
  const side = Math.abs(dx) < 30 && free[3] < m[2] - 40 ? (Math.random() < 0.5 ? -1 : 1) : Math.sign(dx);
  await tilt(p, side * v, free[3] > m[2] + 40 && Math.abs(dx) < 120 ? 1 : 0, Math.min(550, 160 + Math.abs(dx) * 2), free[3] < m[2] - 30 || Math.random() < 0.15, log);
}

const spill = (p) => p.evaluate(() => {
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
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const errors = [];
  const init = (t) => localStorage.setItem('vk.theme', t);
  const calm = process.env.CALM ? { reducedMotion: 'reduce' } : {};
  const hostCtx = await browser.newContext({ viewport: { width: Number(process.env.W ?? 1280), height: Number(process.env.H ?? 720) }, deviceScaleFactor: 1, ...calm });
  if (process.env.THEME) await hostCtx.addInitScript(init, process.env.THEME);
  await mockVoice(hostCtx);
  const host = await hostCtx.newPage();
  host.on('pageerror', (e) => errors.push('host: ' + e.message));
  await host.goto(`${BASE}/host`);
  await host.waitForSelector('text=Заходьте з телефонів');
  await host.mouse.click(5, 5);
  const code = await host.locator('[data-testid=room-code]').getAttribute('data-code');
  const join = async (n, i) => {
    const small = i % 2 ? devices['iPhone 13'] : { viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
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
  // По одному: номер телефона — то й номер його миші
  const phones = [];
  for (const [i, n] of names.entries()) phones.push(await join(n, i));
  for (let i = 0; i < BOTS; i++) await host.click('[data-testid=add-bot]').then(() => sleep(200));
  if (process.env.SHOTS) await host.screenshot({ path: `${S}/${TAG}-00.png` });
  await phones[0].locator('text=Цить!').first().click();
  await phones[0].click(`[data-testid=mode-${process.env.MODE ?? 'short'}]`);
  await phones[0].click('text=Всі в зборі');

  const pub = () => host.evaluate(() => window.__gamePublic).catch(() => null);
  while (!(await pub())?.order) await sleep(100);
  let done = false;
  const log = { walks: 0, jumps: 0, air: 0, top: 940, carries: 0, throws: 0, wakes: 0 };
  const drivers = phones.map(async (p, i) => {
    while (!done) await drive(p, i, host, log).catch(() => sleep(200));
  });

  const seen = new Set();
  const results = [];
  const deadline = Date.now() + (Number(process.env.LIMIT) || 420) * 1000;
  while (Date.now() < deadline) {
    const g = await pub();
    if (!g) { await sleep(200); continue; }
    const key = `${g.night}-${g.phase}-${g.phase === 'night' ? `${g.mood}-${g.prank?.kind ?? ''}-${g.trouble?.kind ?? ''}` : ''}`;
    if (!seen.has(key) && !(g.phase === 'night' && seen.size > 60)) {
      seen.add(key);
      await sleep(g.phase === 'intro' ? 5200 : g.phase === 'night' ? 650 : 900);
      const n = String(seen.size).padStart(2, '0');
      if (process.env.SHOTS) {
        await host.screenshot({ path: `${S}/${TAG}-${n}-${key}.png` });
        await Promise.all(phones.slice(0, 2).map((p, i) => p.screenshot({ path: `${S}/${TAG}-${n}-${key}-p${i}.png` })));
      }
      for (const [who, page] of [['ТВ', host], ...(g.phase === 'final' ? [] : phones).slice(0, 4).map((p, i) => [`телефон ${i + 1}`, p])])
        // Фінал спільний для всіх ігор і на телефоні гортається
        for (const s of await spill(page)) if ((await pub())?.phase !== 'final') errors.push(`${who}, ${key}: ${s}`);
      const r = g.results[g.results.length - 1];
      if (g.phase === 'morning' && r) (results.push(`${g.twist ?? 'тиха'}: сир ${r.cheese}/${r.quota}, ${r.how}, прокидався ${r.wakes}`), (log.wakes += r.wakes));
    }
    if (g.phase === 'final') break;
    await sleep(100);
  }
  done = true;
  await Promise.all(drivers);
  const last = await pub();
  console.log(TAG, results.join('; '), '|', JSON.stringify(log), '| нагороди:', last?.awards?.map((a) => a.title).join(', '));
  if (last?.phase !== 'final') errors.push('гра не дійшла до фіналу');
  if (!log.walks || !log.air) errors.push('телефони не керували');
  console.log('Помилки:', errors.length ? errors : 'немає');
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
