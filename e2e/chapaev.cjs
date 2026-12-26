// «Чапаєв»: ТВ + телефони (PLAYERS, типово 4). Телефони цілять рогаткою в найближчу чужу шашку, вибулі — з гармати.
// MODE=classic — класика (4+ гравців — команди), MODE=turns — по черзі, MODE=short — коротка партія. THEME, VIEW=1280x720, PHONE=360x640 — тема й розміри екранів.
// Сервер краще запускати з GAME_SPEED=2 INTRO_HOLD=off; дошки — CHAPAEV_ARENAS=well,rink,carousel,cheese.
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const { padShoot, hostState } = require('./padBot.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const N = Number(process.env.PLAYERS ?? 4);
const MODE = process.env.MODE ?? 'all';
const LIMIT = Number(process.env.LIMIT ?? 500) * 1000;
const [VW, VH] = (process.env.VIEW ?? '1440x900').split('x').map(Number);
const PHONE = process.env.PHONE?.split('x').map(Number);
const phoneCtx = PHONE ? { ...devices['iPhone 13'], viewport: { width: PHONE[0], height: PHONE[1] } } : devices['iPhone 13'];
const TITLE = { classic: 'Класика', turns: 'По черзі', short: 'Коротка партія' }[MODE];

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const hostCtx = await browser.newContext({ viewport: { width: VW, height: VH } });
  if (process.env.THEME) await hostCtx.addInitScript((t) => localStorage.setItem('vk.theme', t), process.env.THEME);
  await mockVoice(hostCtx);
  const host = await hostCtx.newPage();
  host.on('pageerror', (e) => errors.push('host: ' + e.message));
  await host.goto(`${BASE}/host`);
  await host.waitForSelector('text=Заходьте з телефонів');
  const code = await host.locator('[data-testid=room-code]').getAttribute('data-code');
  const names = ['Оля', 'Петро', 'Марта', 'Тарас', 'Іра', 'Богдан', 'Леся', 'Назар'].slice(0, N);
  const phones = [];
  for (const n of names) {
    const ctx = await browser.newContext(phoneCtx);
    if (process.env.THEME) await ctx.addInitScript((t) => localStorage.setItem('vk.theme', t), process.env.THEME);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(n + ': ' + e.message));
    p.setDefaultTimeout(2500);
    await p.goto(`${BASE}/?code=${code}`);
    await p.fill('input[autocomplete=nickname]', n);
    await p.click('text=Погнали!');
    await p.waitForSelector('text=Ти в грі!');
    phones.push(p);
  }
  await phones[0].click('text=Чапаєв');
  if (TITLE) await phones[0].click(`text=${TITLE}`);
  await phones[0].click('text=Всі в зборі');

  const tall = new Set();
  const shots = new Set();
  async function shot(name, page = host, delay = 0) {
    if (shots.has(name)) return;
    shots.add(name);
    if (delay) await page.waitForTimeout(delay);
    const over = await page.evaluate(() => [document.documentElement.scrollHeight - innerHeight, document.documentElement.scrollWidth - innerWidth]).catch(() => [0, 0]);
    if (over[0] > 2 || over[1] > 2) tall.add(`${name} +${over[0]}px${over[1] > 2 ? ` вшир +${over[1]}px` : ''}`);
    await page.screenshot({ path: `${S}/ch-${name}.png` });
  }

  const ids = await Promise.all(phones.map((p) => p.evaluate(() => null)));
  const stats = { shots: 0, late: 0, cannon: 0, rings: new Set(), arenas: new Set(), taken: new Set() };
  /** Один телефон цілить у найближчу чужу шашку й б'є */
  async function play(i, g) {
    const p = phones[i];
    ids[i] ??= await p.locator('[data-player]').getAttribute('data-player').catch(() => null);
    const me = ids[i];
    const seat = g.seats.find((s) => s.crew.includes(me));
    if (!seat || g.ready.includes(me) || (g.turn && g.turn !== me)) return;
    const foes = g.discs.filter((d) => d.alive && d.owner !== seat.id);
    let mine = g.discs.filter((d) => d.alive && d.owner === seat.id);
    const cannon = !mine.length;
    if (cannon) {
      if (g.mode !== 'all') return;
      const half = 500 - 125 * g.ring - 28;
      const [cx, cy] = [Math.cos(seat.home), Math.sin(seat.home)];
      const k = half / Math.max(Math.abs(cx), Math.abs(cy));
      mine = [{ id: -1, x: 500 + cx * k, y: 500 + cy * k }];
    }
    let best = null;
    for (const m of mine)
      for (const t of foes) {
        const d = Math.hypot(t.x - m.x, t.y - m.y);
        if (!best || d < best.d) best = { d, m, t };
      }
    if (!best) return;
    if (!cannon) await p.click(`[data-disc-btn="${best.m.id}"]`);
    const j = (Math.random() - 0.5) * 0.2;
    const [dx, dy] = [(best.t.x - best.m.x) / best.d, (best.t.y - best.m.y) / best.d];
    await padShoot(p, { x: dx * Math.cos(j) - dy * Math.sin(j), y: dx * Math.sin(j) + dy * Math.cos(j) }, 0.55 + Math.random() * 0.4, async () => {
      if (cannon) await shot('07-phone-cannon', p);
      else if (i === 1) await shot('03-phone-aim', p);
    });
    stats.shots++;
    if (cannon) stats.cannon++;
  }

  const started = Date.now();
  let busy = null;
  let finished = false;
  while (Date.now() - started < LIMIT) {
    const g = await hostState(host).catch(() => null);
    if (!g) {
      await host.waitForTimeout(100);
      continue;
    }
    if (g.phase === 'final') {
      finished = true;
      break;
    }
    if (g.phase === 'intro') {
      await shot('01-intro', host, Number(process.env.INTRO_AT ?? 3400));
      await shot('01-phone-intro', phones[1]);
    }
    if (g.round) stats.arenas.add(g.round.arena);
    if (g.ring) stats.rings.add(g.ring);
    for (const t of g.last?.taken ?? []) stats.taken.add(t.kind);
    if (g.phase === 'roundIntro') await shot(`02-${g.round.arena}`, host, 1300);
    if (g.phase === 'aim' && !busy) {
      if (g.cracked) await shot('06-cracked');
      if (g.wind) await shot('06-wind');
      // Останній телефон зволікає: прицілився — і час вийшов, постріл має піти сам
      busy = Promise.all(phones.map((_, i) => play(i, g).catch(() => stats.late++))).finally(() => (busy = null));
      if (g.mode === 'all') {
        await host.waitForTimeout(260);
        await shot('03-aim');
        if (g.round.number > 1) await shot(`04-aim-${g.round.arena}`);
      } else {
        await shot('03-turn', host, 250);
        if (g.mode === 'classic' && g.bonus) await shot('04-streak');
        if (g.round.number > 2) await shot('04-advance');
      }
      await busy;
      if (g.seats.some((s) => !s.discs)) await shot('07-cannon');
    }
    if (g.phase === 'rolling') {
      await shot(`05-rolling-${g.round.arena}`, host, 120);
      if (g.shot > 2) await shot('05-rolling-b', host, 60);
    }
    if (g.phase === 'result') {
      await shot('08-result');
      await shot('08-phone-result', phones[0]);
    }
    if (g.phase === 'crumble') await shot('09-crumble', host, 250);
    if (g.phase === 'roundEnd') {
      await shot('10-round-end', host, 500);
      if (g.champion) {
        await shot('10-war-end', host, 400);
        await shot('10-phone-war-end', phones[1]);
      }
      await shot('10-phone-round-end', phones[0]);
    }
    await host.waitForTimeout(60);
  }
  await busy;
  await host.waitForTimeout(3000);
  await shot('11-final');
  console.log(`гравців: ${N} | режим: ${MODE} | пострілів: ${stats.shots}, з гармати: ${stats.cannon}, не встигли: ${stats.late} | дошки: ${[...stats.arenas].join(', ')} | рядів упало: ${Math.max(0, ...stats.rings)} | знахідки: ${[...stats.taken].join(', ') || '—'} | ${Math.round((Date.now() - started) / 1000)} с | фінал: ${finished ? 'так' : 'НІ'}`);
  if (tall.size) console.log('не влазить:', [...tall].join('; '));
  console.log('errors:', errors.length ? errors.join('\n') : 'none');
  const cut = await host.evaluate(() => window.__cut);
  if (cut.length) console.log(`обірвано фраз: ${cut.length} — ${cut.slice(0, 5).join(' | ')}`);
  if (process.env.SPOKEN) for (const l of await host.evaluate(() => window.__spoken)) console.log('  ' + l);
  await browser.close();
  process.exit(errors.length || !finished ? 1 : 0);
})();
