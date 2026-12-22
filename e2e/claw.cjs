// «Кран-машина»: ТВ + телефони. Іграшки ховаються за мапою, крадуть гвинтики й борсаються, крановий ловить тих,
// хто ходить, спіймані тицяють пальцем. Перевіряє, що нічого не вилазить за екран і роль кожного працює.
// PLAYERS=2..8, BOTS=0..6 — боти з лобі, MODE=short|full, THEME=paper|graphite|…, CALM=1 — без анімацій, SHOTS=1 — знімки.
// Сервер: GAME_SPEED=2, CLAW_TWISTS=dark,fan — які напасті.
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const PLAYERS = Number(process.env.PLAYERS) || 3;
const BOTS = Number(process.env.BOTS ?? 0);
const TAG = process.env.TAG ?? 'claw';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const has = (p, id) => p.locator(`[data-testid=${id}]`).count().catch(() => 0);
async function tilt(p, x, y, ms) {
  const j = await p.locator('[data-testid=joystick]').boundingBox({ timeout: 300 }).catch(() => null);
  if (!j) return sleep(120);
  const [cx, cy, r] = [j.x + j.width / 2, j.y + j.height / 2, j.width * 0.4];
  await p.mouse.move(cx, cy);
  await p.mouse.down();
  await p.mouse.move(cx + x * r, cy + y * r, { steps: 2 });
  await sleep(ms);
  await p.mouse.up();
}
const tap = (p, id) => p.locator(`[data-testid=${id}]`).dispatchEvent('pointerdown', { pointerId: 7, bubbles: true }, { timeout: 200 }).then(() => p.locator(`[data-testid=${id}]`).dispatchEvent('pointerup', { pointerId: 7, bubbles: true }, { timeout: 200 }).catch(() => {}), () => {});

async function drive(p, host, mem, log) {
  const g = await p.evaluate(() => window.__gamePublic).catch(() => null);
  if (g?.phase !== 'round' && g?.phase !== 'hide') return sleep(150);
  if (await has(p, 'claw-wriggle')) {
    log.wriggles++;
    for (let i = 0; i < 6; i++) await tap(p, 'claw-wriggle');
    return;
  }
  if (await has(p, 'claw-point')) {
    await tilt(p, Math.random() * 2 - 1, Math.random() * 2 - 1, 500);
    if (await p.locator('[data-testid=claw-point]').isEnabled().catch(() => false)) (await tap(p, 'claw-point'), log.points++);
    return sleep(200);
  }
  if (await has(p, 'claw-drop')) {
    if (g.phase === 'hide') return sleep(150);
    // Бачить те саме, що й люди: на кого показує ходьба. Стереже одну й ту саму ціль
    const a = await host.evaluate((n) => {
      const f = window.__claw;
      if (!f || f.c[4]) return null;
      const t = f.k.find((q) => q[0] === n) ?? f.k.filter((q) => q[5] & 1).sort((a, b) => Math.hypot(a[1] - f.c[0], a[2] - f.c[1]) - Math.hypot(b[1] - f.c[0], b[2] - f.c[1]))[0];
      return t && { n: t[0], x: t[1] - f.c[0], y: t[2] - f.c[1] };
    }, mem.n).catch(() => null);
    if (!a) return ((mem.n = null), sleep(100));
    mem.n = a.n;
    const d = Math.hypot(a.x, a.y);
    if (d < 34) {
      await tap(p, 'claw-drop');
      log.drops++;
      mem.n = null;
      if (log.drops % 5 === 0) (await tap(p, 'claw-bang'), log.bangs++);
      return sleep(300);
    }
    const k = Math.min(1, d / 170) / d;
    return tilt(p, a.x * k, a.y * k, Math.min(260, 60 + d / 2));
  }
  const map = await p.locator('[data-testid=claw-map]').evaluate((e) => ({ x: +e.dataset.x, y: +e.dataset.y }), null, { timeout: 300 }).catch(() => null);
  if (!map) return sleep(120);
  const f = await host.evaluate(() => window.__claw).catch(() => null);
  let to = null;
  if (g.phase === 'hide') to = g.bears.map(([x, y]) => ({ x, y: Math.max(45, y - 68) })).sort((a, b) => Math.abs(a.x - map.x) - Math.abs(b.x - map.x))[0];
  else if (g.door) to = { x: 1870, y: 315 };
  else if (f?.s.length && Math.random() < 0.75) to = f.s.map(([, x, y]) => ({ x, y })).sort((a, b) => Math.hypot(a.x - map.x, a.y - map.y) - Math.hypot(b.x - map.x, b.y - map.y))[0];
  if (!to || Math.hypot(to.x - map.x, to.y - map.y) < 30) return sleep(400);
  const d = Math.hypot(to.x - map.x, to.y - map.y);
  log.walks++;
  await tilt(p, (to.x - map.x) / d, (to.y - map.y) / d, Math.min(500, d * 4));
  if (g.phase === 'round' && Math.random() < 0.15) (await tap(p, 'claw-dash'), log.dashes++);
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
  const hostCtx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, ...calm });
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
  if (process.env.SHOTS) await host.screenshot({ path: `${S}/${TAG}-00.png` });
  await phones[0].locator('text=Кран-машина').first().click();
  await phones[0].click(`[data-testid=mode-${process.env.MODE ?? 'short'}]`);
  await phones[0].click('text=Всі в зборі');

  const pub = () => host.evaluate(() => window.__gamePublic).catch(() => null);
  while (!(await pub())?.bears) await sleep(100);
  let done = false;
  const log = { walks: 0, dashes: 0, drops: 0, bangs: 0, wriggles: 0, points: 0 };
  const drivers = phones.map(async (p) => {
    const mem = {};
    while (!done) await drive(p, host, mem, log).catch(() => sleep(200));
  });
  const seen = new Set();
  const roles = new Set();
  const results = [];
  const deadline = Date.now() + (Number(process.env.LIMIT) || 300) * 1000;
  while (Date.now() < deadline) {
    const g = await pub();
    if (!g) { await sleep(200); continue; }
    const out = g.toys.filter((t) => t.state !== 'in').length;
    const key = `${g.round}-${g.phase}-${g.phase === 'round' ? `${g.door ? 'двері' : ''}${out}` : ''}`;
    if (!seen.has(key)) {
      seen.add(key);
      await sleep(g.phase === 'intro' ? 3500 : g.phase === 'round' ? 1500 : 900);
      const n = String(seen.size).padStart(2, '0');
      if (process.env.SHOTS) {
        await host.screenshot({ path: `${S}/${TAG}-${n}-${g.phase}.png` });
        await Promise.all(phones.slice(0, 3).map((p, i) => p.screenshot({ path: `${S}/${TAG}-${n}-${g.phase}-p${i}.png` })));
      }
      for (const p of phones) for (const id of ['claw-drop', 'claw-point', 'claw-map', 'claw-wriggle']) if (await has(p, id)) roles.add(id);
      for (const [who, page] of [['ТВ', host], ...(g.phase === 'final' ? [] : phones).slice(0, 4).map((p, i) => [`телефон ${i + 1}`, p])])
        // Фінал спільний для всіх ігор і на телефоні гортається
        for (const s of await spill(page)) if ((await pub())?.phase !== 'final') errors.push(`${who}, ${key}: ${s}`);
      if (g.phase === 'roundEnd') results.push(`${g.twist ?? 'звичайний'}: лоток ${g.result.caught.length}, на волі ${g.result.escaped.length}, лишилось ${g.result.stayed.length}`);
    }
    if (g.phase === 'final') break;
    await sleep(120);
  }
  done = true;
  await Promise.all(drivers);
  const last = await pub();
  console.log(TAG, results.join('; '), '|', JSON.stringify(log), '| нагороди:', last?.awards?.map((a) => a.title).join(', '));
  if (last?.phase !== 'final') errors.push('гра не дійшла до фіналу');
  if (!log.walks || !log.drops || !roles.has('claw-drop') || !roles.has('claw-map')) errors.push('телефони не керували');
  console.log('Помилки:', errors.length ? errors : 'немає');
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
