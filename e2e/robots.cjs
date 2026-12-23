// «Битва роботів»: ТВ + телефони + боти до фіналу. Пальці обирають машину й запчастину, тягнуть джойстик до найближчого
// суперника, тиснуть зброю та ривок — за живими кадрами з ТВ. Перевіряє, що нічого не вилазить за екран.
// PLAYERS=1..8, BOTS=0..7 — боти з лобі, MODE=short|full|teams, THEME=paper|graphite|…, CALM=1 — без анімацій, SHOTS=1 — знімки,
// W=1280 H=720 — екран ТВ, GFX=high|low — якість графіки (без неї підлаштується сама), FLAT=1 — браузер без WebGL.
// Сервер: GAME_SPEED=2, ROBOT_TWISTS=grill,oil — які умови.
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const PLAYERS = Number(process.env.PLAYERS) || 2;
const BOTS = Number(process.env.BOTS ?? 0);
const TAG = process.env.TAG ?? 'robots';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Натиснути кнопку другим пальцем: у Playwright одна миша, тож шлемо події */
async function press(p, id, ms) {
  const b = p.locator(`[data-testid=${id}]`);
  const ev = { pointerId: 7, bubbles: true, isPrimary: false };
  await p.evaluate((id) => { const b = document.querySelector(`[data-testid=${id}]`); if (b && !b.__cap) { b.__cap = 1; b.setPointerCapture = () => {}; } }, id);
  await b.dispatchEvent('pointerdown', ev, { timeout: 300 }).catch(() => {});
  await sleep(ms);
  await b.dispatchEvent('pointerup', ev, { timeout: 300 }).catch(() => {});
}

async function drive(p, host, slot, log) {
  const g = await p.evaluate(() => window.__gamePublic).catch(() => null);
  if (g?.phase === 'garage') {
    if (g.ready.includes(g.order[slot])) return sleep(200);
    if (g.round === 1 && !log.kinds[slot]) {
      const k = ['flip', 'saw', 'fire', 'hammer'][slot % 4];
      if (await p.locator(`[data-testid=rob-kind-${k}]`).click({ timeout: 500 }).then(() => true, () => false)) log.kinds[slot] = k;
      return sleep(process.env.SHOTS ? 1500 : 300);
    }
    const part = p.locator('[data-testid=rob-part]').first();
    if (await part.count()) {
      await sleep(process.env.SHOTS ? 1200 : 0);
      if (await part.click({ timeout: 500 }).then(() => true, () => false)) log.parts++;
    }
    await p.click('[data-testid=rob-ready]', { timeout: 500 }).catch(() => {});
    return sleep(300);
  }
  if (g?.phase !== 'round' || !g.live) return sleep(120);
  const joy = await p.locator('[data-testid=joystick]').boundingBox({ timeout: 400 }).catch(() => null);
  if (!joy) return sleep(120);
  const [cx, cy, r] = [joy.x + joy.width / 2, joy.y + joy.height / 2, joy.width * 0.38];
  const aim = await host.evaluate((slot) => {
    const f = window.__robots;
    const drone = f?.d.find((d) => d[0] === slot);
    const me = drone ? [drone[1], drone[2]] : f?.k[slot];
    if (!me) return null;
    let best = null;
    f.k.forEach((o, i) => {
      const d = Math.hypot(o[0] - me[0], o[1] - me[1]);
      if (i !== slot && !(o[7] & (4 | 256)) && (!best || d < best.d)) best = { x: o[0], y: o[1], d };
    });
    if (!best) return null;
    const m = best.d || 1;
    return { x: (best.x - me[0]) / m, y: (best.y - me[1]) / m, d: best.d / 100, drone: !!drone, back: !drone && !!(me[7] & 1) };
  }, slot).catch(() => null);
  if (!aim) return sleep(100);
  log.moves++;
  await p.mouse.move(cx, cy);
  await p.mouse.down();
  await p.mouse.move(cx + aim.x * r, cy + aim.y * r, { steps: 2 });
  if (aim.back || aim.drone || aim.d < 4.6) {
    log.shots++;
    const hold = log.kinds[slot] === 'saw' || log.kinds[slot] === 'fire';
    await press(p, 'rob-weapon', hold && !aim.drone && !aim.back ? 700 : 50);
  } else {
    if (Math.random() < 0.3) await press(p, 'rob-dash', 30);
    await sleep(160);
  }
  await p.mouse.up();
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
  const browser = await chromium.launch({ args: process.env.FLAT ? ['--disable-gpu', '--disable-software-rasterizer', '--disable-3d-apis'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [];
  const init = (t) => localStorage.setItem('vk.theme', t);
  const calm = process.env.CALM ? { reducedMotion: 'reduce' } : {};
  const hostCtx = await browser.newContext({ viewport: { width: Number(process.env.W ?? 1280), height: Number(process.env.H ?? 720) }, deviceScaleFactor: 1, ...calm });
  if (process.env.THEME) await hostCtx.addInitScript(init, process.env.THEME);
  if (process.env.GFX) await hostCtx.addInitScript((q) => localStorage.setItem('vk.robots.gfx', q), process.env.GFX);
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
  await phones[0].locator('text=Битва роботів').first().click();
  await phones[0].click(`[data-testid=mode-${process.env.MODE ?? 'short'}]`);
  await phones[0].click('text=Всі в зборі');

  const pub = () => host.evaluate(() => window.__gamePublic).catch(() => null);
  while (!(await pub())?.kinds) await sleep(100);
  const order = (await pub()).order;
  let done = false;
  const log = { moves: 0, shots: 0, parts: 0, kinds: {} };
  // Машини в кадрі — у порядку, в якому заходили гравці
  const drivers = phones.map(async (p, i) => {
    while (!done) await drive(p, host, i, log).catch(() => sleep(200));
  });
  const seen = new Set();
  const results = [];
  let frames = 0;
  const deadline = Date.now() + (Number(process.env.LIMIT) || 300) * 1000;
  while (Date.now() < deadline) {
    const g = await pub();
    if (!g) { await sleep(200); continue; }
    if (await host.evaluate(() => !!window.__robots)) frames++;
    const key = `${g.round}-${g.phase}-${g.live}${g.phase === 'round' && g.live ? `-${Math.min(3, g.kos.length)}` : ''}`;
    if (!seen.has(key)) {
      seen.add(key);
      await sleep(g.phase === 'intro' ? 2500 : g.phase === 'round' && g.live ? (g.kos.length ? 150 : 1800) : 1000);
      const n = String(seen.size).padStart(2, '0');
      if (process.env.SHOTS) {
        await host.screenshot({ path: `${S}/${TAG}-${n}.png` });
        await phones[0].screenshot({ path: `${S}/${TAG}-${n}-p.png` });
        if (phones[1]) await phones[1].screenshot({ path: `${S}/${TAG}-${n}-q.png` });
      }
      for (const [who, page] of [['ТВ', host], ...(g.phase === 'final' ? [] : phones).slice(0, 2).map((p, i) => [`телефон ${i + 1}`, p])])
        // Фінал спільний для всіх ігор і на телефоні гортається
        for (const s of await spill(page)) if ((await pub())?.phase !== 'final') errors.push(`${who}, ${key}: ${s}`);
      if (g.phase === 'roundEnd') results.push(`${g.twist ?? 'звичайний'}: вибито ${g.kos.length}, за борт ${g.kos.filter((k) => k.out).length}, останній на ${g.kos.at(-1)?.at} с`);
    }
    if (g.phase === 'final') break;
    await sleep(120);
  }
  done = true;
  await Promise.all(drivers);
  const last = await pub();
  console.log(TAG, 'машин:', order.length, '|', results.join('; '), '| кадрів:', frames, '| рухів, пострілів, запчастин:', log.moves, log.shots, log.parts, '| нагороди:', last?.awards?.map((a) => a.title).join(', '));
  if (last?.phase !== 'final') errors.push('гра не дійшла до фіналу');
  if (!log.moves || !log.shots) errors.push('телефони не керували');
  console.log('Помилки:', errors.length ? errors : 'немає');
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
