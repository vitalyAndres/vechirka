// «Гострий прийом»: ТВ + телефони. Пальці ведуть джойстик від блакитних хвиль, стрибають через жовті й таранять шефа —
// за живими кадрами з ТВ. Перевіряє, що нічого не вилазить за екран.
// PLAYERS=1..8, BOTS=0..7 — боти з лобі, MODE=short|full|wild, THEME=paper|graphite|…, CALM=1 — без анімацій, SHOTS=1 — знімки,
// GFX=low|high|flat — якість (flat — вигляд без WebGL), W, H — розмір ТВ, DULL=1 — телефони не ухиляються.
// Сервер: GAME_SPEED=2, KNIFE_TWISTS=dark,soy — які підлянки.
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const PLAYERS = Number(process.env.PLAYERS) || 2;
const BOTS = Number(process.env.BOTS ?? 0);
const TAG = process.env.TAG ?? 'knife';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function drive(p, host, slot, log) {
  const g = await p.evaluate(() => window.__gamePublic).catch(() => null);
  if (g?.phase !== 'round' || !g.live) return sleep(150);
  const joy = await p.locator('[data-testid=joystick]').boundingBox({ timeout: 400 }).catch(() => null);
  if (!joy) return sleep(150);
  const [cx, cy, r] = [joy.x + joy.width / 2, joy.y + joy.height / 2, joy.width * 0.38];
  const plan = await host.evaluate(([slot, dull]) => {
    const f = window.__knife;
    const me = f?.k[slot];
    if (!me) return null;
    const [x, , z, flags] = me;
    if (flags & 1) {
      const prey = f.k.filter((o) => !(o[3] & 1))[0];
      return prey ? { x: Math.sign(prey[0] - x), y: -Math.sign(prey[2] - z), jump: Math.hypot(prey[0] - x, prey[2] - z) < 120, fly: 1 } : null;
    }
    let dir = 0;
    let jump = !!(flags & 128);
    if (!dull) for (const w of f.w) {
      if (w[6] < z) continue;
      if (w[1] < 2 && Math.abs(w[2] - x) < 110) dir = w[2] > x ? (x < -240 ? 1 : -1) : x > 240 ? -1 : 1;
      if (w[1] === 2 && w[7] >= 100 && w[6] - z < 1300) jump = true;
    }
    return { x: dir, y: 0, jump };
  }, [slot, !!process.env.DULL]).catch(() => null);
  if (!plan) return sleep(100);
  log.moves++;
  await p.mouse.move(cx, cy);
  await p.mouse.down();
  await p.mouse.move(cx + plan.x * r, cy + plan.y * r);
  if (plan.jump) {
    // Другий палець: Playwright має лише одну мишу, тож кнопку тиснемо подіями
    log.jumps++;
    if (plan.fly) log.flies++;
    await p.locator('[data-testid=knife-jump]').dispatchEvent('pointerdown', { pointerId: 7, bubbles: true, isPrimary: false }, { timeout: 300 }).catch(() => {});
    await p.locator('[data-testid=knife-jump]').dispatchEvent('pointerup', { pointerId: 7, bubbles: true, isPrimary: false }, { timeout: 300 }).catch(() => {});
  }
  await sleep(90);
  if (!plan.x) await p.mouse.up();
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
  const hostCtx = await browser.newContext({ viewport: { width: Number(process.env.W) || 1280, height: Number(process.env.H) || 720 }, deviceScaleFactor: 1, ...calm });
  if (process.env.THEME) await hostCtx.addInitScript(init, process.env.THEME);
  await hostCtx.addInitScript((q) => localStorage.setItem('vk.knife.gfx', q), process.env.GFX ?? 'low');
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
  await phones[0].locator('text=Гострий прийом').first().click();
  await phones[0].click(`[data-testid=mode-${process.env.MODE ?? 'short'}]`);
  await phones[0].click('text=Всі в зборі');

  const pub = () => host.evaluate(() => window.__gamePublic).catch(() => null);
  while (!(await pub())?.foods) await sleep(100);
  const order = (await pub()).order;
  let done = false;
  const log = { moves: 0, jumps: 0, flies: 0 };
  // Фігури в кадрі — у порядку, в якому заходили гравці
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
    if (await host.evaluate(() => !!window.__knife)) frames++;
    const wet = g.phase === 'round' && g.live ? (g.ring ? 'двобій' : 'біг') : g.phase === 'round' ? 'готуйсь' : '';
    const key = `${g.round}-${g.phase}-${wet}`;
    if (!seen.has(key)) {
      seen.add(key);
      await sleep(g.phase === 'intro' ? 3900 : g.phase === 'round' && g.live ? 3500 : 900);
      const n = String(seen.size).padStart(2, '0');
      if (process.env.SHOTS) {
        await host.screenshot({ path: `${S}/${TAG}-${n}.png` });
        await phones[0].screenshot({ path: `${S}/${TAG}-${n}-p.png` });
        if (phones[1]) await phones[1].screenshot({ path: `${S}/${TAG}-${n}-q.png` });
      }
      for (const [who, page] of [['ТВ', host], ...(g.phase === 'final' ? [] : phones).slice(0, 2).map((p, i) => [`телефон ${i + 1}`, p])])
        // Фінал спільний для всіх ігор і на телефоні гортається
        for (const s of await spill(page)) if ((await pub())?.phase !== 'final') errors.push(`${who}, ${key}: ${s}`);
      if (g.phase === 'roundEnd') results.push(`${g.twist ?? 'звичайна'}: ${g.result.win ? 'перемога' : 'поразка'}, тіла ${g.order.map((id) => g.result.body[id]).join('/')}`);
    }
    if (g.phase === 'final') break;
    await sleep(120);
  }
  done = true;
  await Promise.all(drivers);
  const last = await pub();
  console.log(TAG, 'фігур:', order.length, '|', results.join('; '), '| кадрів:', frames, '| рухів, стрибків, з них мухою:', log.moves, log.jumps, log.flies, '| нагороди:', last?.awards?.map((a) => a.title).join(', '));
  if (last?.phase !== 'final') errors.push('гра не дійшла до фіналу');
  if (!log.moves || !log.jumps) errors.push('телефони не керували');
  console.log('Помилки:', errors.length ? errors : 'немає');
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
