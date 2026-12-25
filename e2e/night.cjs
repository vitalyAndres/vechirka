// «До перших півнів»: ТВ + телефони. Живі носять зілля в котел, затуляють свічку, ховаються й завмирають за підказкою
// телефона, духи полюють за своєю мапою, на загадках усі біжать у кімнати. Перевіряє краї екранів і що кожна роль працює.
// PLAYERS=3..8, BOTS=0..5 — боти з лобі, MODE=short|full|wild, THEME=paper|graphite|…, CALM=1 — без анімацій, SHOTS=1 — знімки,
// SIZE=1920x1080 — розмір ТВ, LIMIT — скільки секунд чекати фіналу.
// Сервер: GAME_SPEED=2, NIGHT_PLAN=wind,mara+blud,riddle,rooster — які години.
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const PLAYERS = Number(process.env.PLAYERS) || 3;
const BOTS = Number(process.env.BOTS ?? 0);
const TAG = process.env.TAG ?? 'night';
const [TW, TH] = (process.env.SIZE ?? '1280x720').split('x').map(Number);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const FLAG = { covered: 1, rooster: 4, ghost: 16 };
const ROOMS = [[300, 230], [1500, 230], [300, 700], [1500, 700]];

const press = (p, id) => p.locator(`[data-testid=${id}]`).dispatchEvent('pointerdown', { pointerId: 7, bubbles: true }, { timeout: 200 }).catch(() => {});
const release = (p, id) => p.locator(`[data-testid=${id}]`).dispatchEvent('pointerup', { pointerId: 7, bubbles: true }, { timeout: 200 }).catch(() => {});
async function tilt(p, x, y, ms) {
  const j = await p.locator('[data-testid=joystick]').boundingBox({ timeout: 300 }).catch(() => null);
  if (!j) return sleep(120);
  const [cx, cy, r] = [j.x + j.width / 2, j.y + j.height / 2, j.width * 0.36];
  await p.mouse.move(cx, cy);
  await p.mouse.down();
  await p.mouse.move(cx + x * r, cy + y * r, { steps: 2 });
  await sleep(ms);
  await p.mouse.up();
}

/** Грубий шлях: через двері кімнати до світлиці, а звідти — до цілі */
function route(from, to) {
  const side = (x) => (x < 545 ? -1 : x > 1255 ? 1 : 0);
  const [a, b] = [side(from.x), side(to.x)];
  const door = (s, y) => ({ x: s < 0 ? 560 : 1240, y: y < 450 ? 240 : 660 });
  if (a === b && (a === 0 || from.y < 450 === to.y < 450)) return to;
  if (a !== 0) {
    const d = door(a, from.y);
    return Math.hypot(d.x - from.x, d.y - from.y) < 40 ? { x: d.x - a * 90, y: d.y } : d;
  }
  const d = door(b, to.y);
  return Math.hypot(d.x - from.x, d.y - from.y) < 40 ? { x: d.x + b * 90, y: d.y } : d;
}

async function drive(p, n, host, log) {
  const g = await p.evaluate(() => window.__gamePublic).catch(() => null);
  if (g?.phase !== 'hour') return sleep(150);
  const f = await host.evaluate(() => window.__night).catch(() => null);
  const me = f?.p.find((q) => q[0] === n);
  if (!me) return sleep(150);
  const at = { x: me[1], y: me[2] };
  const go = (to, ms = 260) => {
    const d = Math.hypot(to.x - at.x, to.y - at.y);
    if (d < 20) return sleep(120);
    log.walks++;
    return tilt(p, (to.x - at.x) / d, (to.y - at.y) / d, Math.min(ms, d * 4));
  };
  const near = (list) => list.map(([x, y]) => ({ x, y })).sort((a, b) => Math.hypot(a.x - at.x, a.y - at.y) - Math.hypot(b.x - at.x, b.y - at.y))[0];
  if (g.riddle) {
    if (g.riddle.correct !== null) return sleep(200);
    const [x, y] = ROOMS[(n + g.riddle.n) % 4];
    return go(route(at, { x, y }));
  }
  if (me[3] & FLAG.ghost) {
    const to = f.c.length ? { x: f.c[0], y: f.c[1] } : near(f.p.filter((q) => !(q[3] & FLAG.ghost)).map((q) => [q[1], q[2]]));
    if (!to) return sleep(150);
    if (Math.hypot(to.x - at.x, to.y - at.y) < 90 && !f.c.length) (await press(p, 'night-blow'), await release(p, 'night-blow'), log.blows++);
    return go(to, 220);
  }
  const note = await p.locator('[data-testid=night-note]').textContent({ timeout: 200 }).catch(() => '');
  if (/Затуляй|Мара йде|Холод/i.test(note) && !(me[3] & FLAG.rooster)) {
    log.covers++;
    await press(p, 'night-cover');
    await sleep(900);
    return release(p, 'night-cover');
  }
  if (/Завмри/.test(note)) return (log.freezes++, sleep(400));
  if (f.r.length) return me[3] & FLAG.rooster ? tilt(p, Math.random() * 2 - 1, Math.random() * 2 - 1, 400) : go(route(at, { x: f.r[0], y: f.r[1] }));
  const to = me[4] >= 2 || !f.i.length ? { x: 900, y: 560 } : near(f.i);
  return go(route(at, to));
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
    // Напис ширший за власну кнопку чи наліпку
    const box = e.closest('button, .sticker-sm');
    const b = box?.getBoundingClientRect();
    if (b && (r.right > b.right + 1 || r.left < b.left - 1)) out.push(`«${e.textContent.trim().slice(0, 30)}» не влазить у наліпку`);
  }
  return [...new Set(out)].slice(0, 4);
}).catch(() => []);

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const init = (t) => localStorage.setItem('vk.theme', t);
  const calm = process.env.CALM ? { reducedMotion: 'reduce' } : {};
  const hostCtx = await browser.newContext({ viewport: { width: TW, height: TH }, deviceScaleFactor: 1, ...calm });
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
  const phones = [await join(names[0], 0)];
  phones.push(...(await Promise.all(names.slice(1).map((n, i) => join(n, i + 1)))));
  for (let i = 0; i < BOTS; i++) await host.click('[data-testid=add-bot]').then(() => sleep(200));
  await phones[0].locator('text=До перших півнів').first().click();
  await phones[0].click(`[data-testid=mode-${process.env.MODE ?? 'short'}]`);
  await phones[0].click('text=Всі в зборі');

  const pub = () => host.evaluate(() => window.__gamePublic).catch(() => null);
  while (!(await pub())?.sets) await sleep(100);
  // Хто котрий у кадрі: порядок гри — за входом, але телефони заходили наввипередки
  const roster = await host.locator('[data-testid=night-roster]').allTextContents();
  let done = false;
  const log = { walks: 0, covers: 0, freezes: 0, blows: 0 };
  const drivers = phones.map(async (p, i) => {
    const n = roster.findIndex((t) => t.startsWith(names[i]));
    while (!done) await drive(p, n, host, log).catch(() => sleep(200));
  });
  const seen = new Set();
  const roles = new Set();
  const hours = new Map();
  const deadline = Date.now() + (Number(process.env.LIMIT) || 300) * 1000;
  let final = false;
  while (Date.now() < deadline) {
    const g = await pub();
    if (!g) { await sleep(200); continue; }
    if (g.phase === 'after' || g.phase === 'crow') hours.set(g.hour, `${g.clock} ${g.kinds.join('+')}: живих ${Object.values(g.alive).filter(Boolean).length}/${g.order.length}, бали ${g.order.map((id) => g.gained[id] ?? 0).join(' ')}`);
    const half = g.phase === 'hour' && !g.riddle && g.timer.endsAt - g.serverNow < g.timer.duration * 0.6 ? 'b' : '';
    const key = `${g.hour}-${g.phase}${g.riddle ? `-${g.riddle.n}${g.riddle.correct === null ? 'a' : 'b'}` : half}`;
    if (!seen.has(key)) {
      seen.add(key);
      await sleep(g.phase === 'intro' ? 3500 : g.phase === 'final' ? 2500 : 900);
      const n = String(seen.size).padStart(2, '0');
      if (process.env.SHOTS) {
        await host.screenshot({ path: `${S}/${TAG}-${n}-${key}.png` });
        await Promise.all(phones.slice(0, 3).map((p, i) => p.screenshot({ path: `${S}/${TAG}-${n}-${key}-p${i}.png` })));
      }
      if (g.phase !== 'final') for (const [i, p] of [host, ...phones].entries()) for (const s of await spill(p)) errors.push(`${key} ${i ? names[i - 1] : 'ТВ'}: ${s}`);
    }
    for (const p of phones) for (const id of ['night-cover', 'night-blow', 'night-options']) if (await p.locator(`[data-testid=${id}]`).count().catch(() => 0)) roles.add(id);
    if (g.phase === 'final') { final = true; break; }
    await sleep(120);
  }
  done = true;
  await Promise.all(drivers);
  for (const h of hours.values()) console.log(h);
  console.log('дії:', JSON.stringify(log), '| ролі:', [...roles].join(', '));
  console.log(final ? 'фінал є' : 'ДО ФІНАЛУ НЕ ДІЙШЛО', '| помилки:', errors.length ? [...new Set(errors)].slice(0, 12) : 'немає');
  await browser.close();
})();
