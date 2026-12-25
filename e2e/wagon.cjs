// «Останній вагон»: ТВ + телефони проходять питання, випробування, ставки, удари в шибку й утечу до фіналу.
// Перевіряє краї екранів, що підписи на місці й що кожен вид пульта справді натискається.
// PLAYERS=2..8, BOTS=0..6 — боти з лобі, MODE=full|short|wild, WRONG=0.6 — як часто телефони помиляються, THEME=paper|graphite|…,
// CALM=1 — без анімацій, SHOTS=1 — знімки, SIZE=1920x1080 — розмір ТВ, NOGL=1 — без WebGL, LIMIT — скільки секунд чекати фіналу.
// Сервер: GAME_SPEED=1..2, WG_PLAN=doors,feet,mirror,oncoming,tunnel,glass,tea,signals,still,candle,case,push,board,faces — порядок вагонів, WG_STATIONS=8 — скільки питань.
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const PLAYERS = Number(process.env.PLAYERS) || 3;
const BOTS = Number(process.env.BOTS ?? 0);
const WRONG = Number(process.env.WRONG ?? 0.6);
const TAG = process.env.TAG ?? 'wagon';
const [TW, TH] = (process.env.SIZE ?? '1280x720').split('x').map(Number);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rnd = (n) => Math.floor(Math.random() * n);

const used = new Map();
const count = (k) => used.set(k, (used.get(k) ?? 0) + 1);
/** Натиснути одну з доступних кнопок усередині блоку */
async function tapIn(p, id, i, what = 'click') {
  const b = p.locator(`[data-testid=${id}] button:enabled`);
  const n = await b.count().catch(() => 0);
  if (!n) return false;
  const el = b.nth((i ?? rnd(n)) % n);
  const ok = await (what === 'click' ? el.click({ timeout: 500 }) : el.dispatchEvent('pointerdown', { pointerId: 5, bubbles: true }, { timeout: 500 })).then(() => true, () => false);
  if (ok) count(id);
  return ok;
}

async function drive(p, id, mem) {
  const g = await p.evaluate(() => window.__gamePublic).catch(() => null);
  if (!g) return sleep(200);
  const key = `${g.phase}-${g.station}-${g.trial?.step ?? g.trial?.round ?? ''}-${g.run?.wave ?? ''}`;
  const once = mem.key !== key;
  mem.key = key;
  if (g.phase === 'ask') {
    if (g.done.includes(id)) return sleep(200);
    // Телефони не знають правди: помиляються, скільки просили
    const right = mem.peek ? await mem.peek(g.question.text) : null;
    const i = right === null || Math.random() < WRONG ? rnd(4) : right;
    await sleep(300 + rnd(900));
    return tapIn(p, 'wg-answers', i);
  }
  const inn = g.who.includes(id);
  if ((g.phase === 'brief' || g.phase === 'trial') && g.trial && !inn) {
    if (once) await tapIn(p, 'wg-bets'), await tapIn(p, 'wg-traps');
    if (g.phase === 'trial' && Math.random() < 0.1) {
      const k = p.locator('[data-testid=wg-knock]:enabled');
      if (await k.count().catch(() => 0)) await k.dispatchEvent('pointerdown', { pointerId: 4, bubbles: true }).then(() => count('wg-knock'), () => {});
    }
    return sleep(250);
  }
  if (g.phase === 'run') {
    await tapIn(p, 'wg-sides', undefined, 'down');
    return sleep(500 + rnd(500));
  }
  if (g.phase !== 'trial') return sleep(200);
  switch (g.trial.kind) {
    case 'doors': await tapIn(p, 'wg-doors'); return sleep(1200);
    case 'feet': {
      const b = p.locator('[data-testid=wg-legs]:enabled');
      if (!(await b.count().catch(() => 0))) return sleep(300);
      await b.dispatchEvent('pointerdown', { pointerId: 6, bubbles: true }).catch(() => {});
      await sleep(500 + rnd(600));
      await b.dispatchEvent('pointerup', { pointerId: 6, bubbles: true }).catch(() => {});
      count('wg-legs');
      return sleep(500 + rnd(1200));
    }
    case 'mirror': case 'oncoming': await sleep(700 + rnd(1500)); await tapIn(p, 'wg-picks'); return sleep(300);
    case 'tunnel': {
      if (!mem.pull || mem.pull < Date.now() - 20000) return (mem.pull = Date.now(), sleep(4000 + rnd(3000)));
      const b = p.locator('[data-testid=wg-pull]:enabled');
      if (await b.count().catch(() => 0)) await b.dispatchEvent('pointerdown', { pointerId: 3, bubbles: true }).then(() => count('wg-pull'), () => {});
      return sleep(500);
    }
    case 'glass': {
      const c = p.locator('[data-testid=wg-pad]');
      if (g.done.includes(id) || !(await c.count().catch(() => 0))) return sleep(300);
      const b = await c.boundingBox().catch(() => null);
      if (!b) return sleep(300);
      await p.mouse.move(b.x + b.width * 0.2, b.y + b.height * 0.2);
      await p.mouse.down();
      for (const [x, y] of [[0.8, 0.25], [0.5, 0.5], [0.75, 0.8], [0.2, 0.75], [0.25, 0.2]]) await p.mouse.move(b.x + b.width * x, b.y + b.height * y, { steps: 4 });
      await p.mouse.up();
      count('wg-pad');
      await sleep(400);
      if (Math.random() < 0.6) await p.locator('[data-testid=wg-send]').click({ timeout: 500 }).then(() => count('wg-send'), () => {});
      return sleep(400);
    }
    case 'tea':
      await sleep(400 + rnd(900));
      if (Math.random() < 0.3 && (await p.locator('[data-testid=wg-stop]:enabled').click({ timeout: 300 }).then(() => (count('wg-stop'), true), () => false))) return sleep(300);
      await tapIn(p, 'wg-cups');
      return sleep(400);
    case 'signals':
      if (g.trial.step !== 'input' || !g.trial.inn.includes(id) || g.done.includes(id)) return sleep(150);
      if (once) mem.n = 0;
      await tapIn(p, 'wg-lamps', Math.random() < 0.9 ? g.trial.seq[mem.n++] : rnd(4), 'down');
      return sleep(280);
    case 'still': case 'candle': {
      const id2 = g.trial.kind === 'still' ? 'wg-go' : 'wg-wick';
      const b = p.locator(`[data-testid=${id2}]:enabled`);
      if (!(await b.count().catch(() => 0))) return sleep(300);
      await b.dispatchEvent('pointerdown', { pointerId: 6, bubbles: true }).catch(() => {});
      if (id2 === 'wg-wick') await sleep(5000 + rnd(7000));
      else for (let i = 0; i < 40 && (await look(p)) === 'back'; i++) await sleep(60);
      await b.dispatchEvent('pointerup', { pointerId: 6, bubbles: true }).catch(() => {});
      count(id2);
      while (id2 === 'wg-go' && (await look(p)) && (await look(p)) !== 'back') await sleep(80);
      return sleep(150);
    }
    case 'case': await sleep(700 + rnd(1500)); await tapIn(p, 'wg-things'); return sleep(300);
    case 'push': mem.side = 1 - (mem.side ?? 0); await tapIn(p, 'wg-palms', mem.side, 'down'); return sleep(60 + rnd(80));
    case 'board':
      if (g.trial.step !== 'spell' || g.done.includes(id)) return sleep(250);
      await tapIn(p, 'wg-letters', undefined, 'down');
      return sleep(200 + rnd(300));
    case 'faces':
      if (!g.trial.open || mem.face === g.trial.open.n || !(mem.face = g.trial.open.n, true)) return sleep(80);
      await sleep(200 + rnd(400));
      await tapIn(p, 'wg-faces', Math.random() < 0.85 ? g.trial.open.i : rnd(6), 'down');
      return sleep(100);
  }
}
/** Коридор: куди зараз дивиться Провідниця */
const look = (p) => p.evaluate(() => window.__gamePublic?.trial?.look ?? null).catch(() => null);

/** Що стирчить за межі екрана чи обрізане */
const spill = (page) => page.evaluate(() => {
  const out = [];
  const { innerWidth: W, innerHeight: H } = window;
  if (document.documentElement.scrollHeight > H + 1) out.push(`сторінка вища на ${document.documentElement.scrollHeight - H}px`);
  for (const e of document.querySelectorAll('.wg *, .wg-ph *')) {
    if (e.closest('svg, .wg-knock, .wg-tag, .wg-num')) continue;
    const r = e.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    if (e.children.length || !e.textContent.trim()) { if (e.tagName !== 'BUTTON') continue; }
    const t = `«${e.textContent.trim().slice(0, 30)}»`;
    if (r.right > W + 2 || r.left < -2 || r.bottom > H + 2 || r.top < -2) out.push(`${t} ${Math.round(r.left)},${Math.round(r.top)}–${Math.round(r.right)},${Math.round(r.bottom)}`);
    const b = e.closest('button, .wg-ticket, .wg-plate, .wg-luggage, .wg-side, .wg-ph')?.getBoundingClientRect();
    if (b && (r.right > b.right + 1 || r.left < b.left - 1 || r.bottom > b.bottom + 1 || r.top < b.top - 1)) out.push(`${t} не влазить`);
  }
  return [...new Set(out)].slice(0, 4);
}).catch(() => []);
/** Імена на сцені: чи всі, хто має бути видно, у кадрі й чи не злиплися */
const tags = (page) => page.evaluate(() => {
  const r = [...document.querySelectorAll('.wg-tag')].filter((e) => e.style.opacity === '1').map((e) => [e.textContent, e.getBoundingClientRect()]);
  const out = [];
  r.forEach(([n, a], i) => {
    if (a.left < -4 || a.right > innerWidth + 4) out.push(`${n} за краєм`);
    for (const [m, b] of r.slice(i + 1)) {
      const [x, y] = [Math.min(a.right, b.right) - Math.max(a.left, b.left), Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)];
      if (x > a.width * 0.35 && y > a.height * 0.5) out.push(`${n} і ${m} злиплися`);
    }
  });
  return out;
}).catch(() => []);

(async () => {
  const gl = process.env.NOGL ? ['--disable-gpu', '--disable-3d-apis'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
  const browser = await chromium.launch({ args: gl });
  const errors = [];
  const init = (t) => localStorage.setItem('vk.theme', t);
  const calm = process.env.CALM ? { reducedMotion: 'reduce' } : {};
  const hostCtx = await browser.newContext({ viewport: { width: TW, height: TH }, deviceScaleFactor: 1, ...calm });
  if (process.env.THEME) await hostCtx.addInitScript(init, process.env.THEME);
  await hostCtx.addInitScript((q) => localStorage.setItem('vk.wagon.gfx', q), process.env.GFX ?? 'low');
  await mockVoice(hostCtx);
  const host = await hostCtx.newPage();
  host.on('pageerror', (e) => errors.push('host: ' + e.message));
  host.on('console', (m) => m.type() === 'error' && !/Failed to load|WebGL|GPU/i.test(m.text()) && errors.push('host: ' + m.text().slice(0, 200)));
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
  const names = ['Оля', 'Петро', 'Марта', 'Ярема', 'Бабуся Галя', 'Зорян', 'Квітка', 'Довгоіменний К'].slice(0, PLAYERS);
  const phones = [await join(names[0], 0)];
  phones.push(...(await Promise.all(names.slice(1).map((n, i) => join(n, i + 1)))));
  for (let i = 0; i < BOTS; i++) await host.click('[data-testid=add-bot]').then(() => sleep(200));
  await phones[0].locator('text=Останній вагон').first().click();
  await phones[0].click(`[data-testid=mode-${process.env.MODE ?? 'full'}]`);
  await phones[0].click('text=Всі в зборі');

  const pub = () => host.evaluate(() => window.__gamePublic).catch(() => null);
  while (!(await pub())?.alive) await sleep(100);
  const ids = await Promise.all(phones.map(async (p, i) => {
    for (;;) {
      const id = await host.evaluate((n) => { const t = [...document.querySelectorAll('.wg-tag')].findIndex((e) => e.textContent.startsWith(n)); return t < 0 ? null : window.__gamePublic.order[t]; }, names[i]);
      if (id) return id;
      await sleep(150);
    }
  }));
  let done = false;
  const drivers = phones.map(async (p, i) => {
    const mem = {};
    while (!done) await drive(p, ids[i], mem).catch(() => sleep(200));
  });
  const seen = new Set();
  const news = [];
  const deadline = Date.now() + (Number(process.env.LIMIT) || 420) * 1000;
  let final = false;
  while (Date.now() < deadline) {
    const g = await pub();
    if (!g) { await sleep(200); continue; }
    const t = g.trial;
    const late = g.timer && ['verdict', 'step', 'trial', 'brief'].includes(g.phase) && g.timer.duration - 0 && (g.timer.endsAt - Date.now()) < g.timer.duration * 0.38 ? 'b' : '';
    const key = g.phase === 'final' ? 'final' : `${g.station}-${g.phase}-${t ? `${t.kind}${t.step ?? t.round ?? ''}` : g.run?.wave ?? ''}${late}`;
    if (!seen.has(key)) {
      seen.add(key);
      if (g.phase === 'verdict' && !late) news.push(`${g.station}. ${t.kind}: ${g.who.length} ішло, загинуло ${g.dead.length}; ${Object.values(g.marks).join(', ')}`);
      if (g.phase === 'step' && !late) news.push(`хвиля ${g.run.wave}: ${g.order.map((id) => `${g.alive[id] ? '' : 'дух '}${g.run.at[id].at}`).join(' ')} | темрява ${g.run.dark}, обмінів ${g.run.swaps.length}, з'їдено ${g.run.eaten.length}`);
      await sleep(g.phase === 'intro' ? 5200 : g.phase === 'final' ? 2500 : late ? 60 : 900);
      const n = String(seen.size).padStart(2, '0');
      if (process.env.SHOTS) {
        await Promise.all([host.screenshot({ path: `${S}/${TAG}-${n}-${key}.png` }), ...phones.slice(0, 3).map((p, i) => p.screenshot({ path: `${S}/${TAG}-${n}-${key}-p${i}.png` }))]);
      }
      if (g.phase !== 'final') {
        for (const [i, p] of [host, ...phones].entries()) for (const s of await spill(p)) errors.push(`${key} ${i ? names[i - 1] : 'ТВ'}: ${s}`);
        for (const s of await tags(host)) errors.push(`${key} підпис: ${s}`);
      }
    }
    if (g.phase === 'final') { final = true; break; }
    await sleep(100);
  }
  done = true;
  await Promise.all(drivers);
  for (const h of news) console.log(h);
  console.log('натиснуто:', [...used].map(([k, n]) => `${k} ${n}`).join(', '));
  console.log(final ? 'фінал є' : 'ДО ФІНАЛУ НЕ ДІЙШЛО', '| помилки:', errors.length ? [...new Set(errors)].slice(0, 24) : 'немає');
  await browser.close();
})();
