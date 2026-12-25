// «Руки-гаки»: ТВ + телефони. Боти-гравці з телефонів ведуть джойстик і тримають «Хапай»
// за живими кадрами з ТВ; решту бригади можна добрати ботами гри (BOTS=2).
// MODE=short|shift|brain|double — режим.
// Сервер: GAME_SPEED=2, HOOKS_LEVELS=sofa,piano,… — які замовлення, HOOKS_TWISTS=none|butter,tied,… — які умови.
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const PLAYERS = Number(process.env.PLAYERS) || 2;
const BOTS = Number(process.env.BOTS ?? 2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Палець на джойстику: ведемо руку до найближчої рухомої речі, хапаємо, тягнемо, відпускаємо */
async function drive(p, host, me, log) {
  const g = await p.evaluate(() => window.__gamePublic).catch(() => null);
  if (g?.phase !== 'work') return sleep(150);
  const joy = await p.locator('[data-testid=joystick]').boundingBox({ timeout: 400 }).catch(() => null);
  const grab = await p.locator('[data-testid=grab]').boundingBox({ timeout: 400 }).catch(() => null);
  if (!joy || !grab) return sleep(150);
  const [cx, cy, r] = [joy.x + joy.width / 2, joy.y + joy.height / 2, joy.width * 0.4];
  const slot = g.hands.findIndex((h) => h.id === me);
  const statics = new Set(g.scene.things.filter((t) => ['hamster', 'duck', 'sheep', 'hippo', 'beam', 'dumpling', 'hut', 'roof'].includes(t.look)).map((t) => t.id));
  const near = () =>
    host.evaluate(
      ([slot, skip]) => {
        const f = window.__hooks;
        if (!f?.h[slot]) return null;
        const [x, y, state] = f.h[slot];
        let best = null;
        for (let i = 0; i < f.o.length; i += 4) {
          if (skip.includes(f.o[i])) continue;
          const d = Math.hypot(f.o[i + 1] - x, f.o[i + 2] - y);
          if (!best || d < best.d) best = { d, dx: f.o[i + 1] - x, dy: f.o[i + 2] - y };
        }
        return best && { ...best, state };
      },
      [slot, [...statics]],
    );
  await p.mouse.move(cx, cy);
  await p.mouse.down();
  for (let i = 0; i < 25; i++) {
    const n = await near().catch(() => null);
    if (!n || n.d < 60) break;
    const k = Math.min(1, n.d / 200) / n.d;
    await p.mouse.move(cx + n.dx * k * r, cy - n.dy * k * r);
    await sleep(60);
  }
  await p.mouse.up();
  await p.mouse.move(grab.x + grab.width / 2, grab.y + grab.height / 2);
  await p.mouse.down();
  await sleep(700);
  const hold = await p.locator('[data-testid=hooks-hold]').innerText().catch(() => '');
  if (/Тримаєш|Важко|вистачає/.test(hold)) log.holds++;
  await p.mouse.up();
  if ((await near().catch(() => null))?.state === 2) await sleep(200);
}

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const hostCtx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
  await mockVoice(hostCtx);
  const host = await hostCtx.newPage();
  host.on('pageerror', (e) => errors.push('host: ' + e.message));
  await host.goto(`${BASE}/host`);
  await host.waitForSelector('text=Заходьте з телефонів');
  const code = await host.locator('[data-testid=room-code]').getAttribute('data-code');
  const phones = [];
  for (const n of ['Оля', 'Петро', 'Марта', 'Ярема'].slice(0, PLAYERS)) {
    const p = await (await browser.newContext({ ...devices['iPhone 13'] })).newPage();
    p.on('pageerror', (e) => errors.push(n + ': ' + e.message));
    await p.goto(`${BASE}/?code=${code}`);
    await p.fill('input[autocomplete=nickname]', n);
    await p.click('text=Погнали!');
    await p.waitForSelector('text=Ти в грі!');
    phones.push(p);
  }
  for (let i = 0; i < BOTS; i++) await host.click('[data-testid=add-bot]').then(() => sleep(250));
  await phones[0].locator('text=Руки-гаки').first().click();
  await phones[0].click(`[data-testid=mode-${process.env.MODE ?? 'short'}]`);
  await phones[0].click('text=Всі в зборі');

  const pub = () => host.evaluate(() => window.__gamePublic).catch(() => null);
  while (!(await pub())?.hands) await sleep(100);
  const hands = (await pub()).hands;
  let done = false;
  const log = { holds: 0 };
  // Свої руки шукаємо за кольором: гравці заходили першими, у тому ж порядку
  const drivers = phones.map(async (p, i) => {
    while (!done) await drive(p, host, hands[i].id, log).catch(() => sleep(200));
  });

  const seen = new Set();
  const results = [];
  let frames = 0;
  let round = -1;
  const deadline = Date.now() + 420_000;
  while (Date.now() < deadline) {
    const g = await pub();
    if (!g) {
      await sleep(200);
      continue;
    }
    const f = await host.evaluate(() => window.__hooks);
    if (f?.o?.length) frames++;
    const key = `${g.phase}-${g.order ?? ''}`;
    if (!seen.has(key) && g.phase !== 'intro') {
      seen.add(key);
      await sleep(g.phase === 'work' ? 5000 : 1200);
      await host.screenshot({ path: `${S}/hooks-${key}.png` });
      await phones[0].screenshot({ path: `${S}/hooks-${key}-phone.png` });
    }
    if (g.phase === 'result' && g.round !== round) {
      round = g.round;
      results.push(`${g.result.order}${g.twist ? '/' + g.twist : ''}: ${g.result.ok ? '★'.repeat(g.result.stars) : Math.round(g.result.progress * 100) + '%'}`);
    }
    if (g.phase === 'final') break;
    await sleep(150);
  }
  done = true;
  await Promise.all(drivers);
  await sleep(2500);
  await host.screenshot({ path: `${S}/hooks-final.png` });
  const last = await pub();
  console.log('замовлення:', results.join(', '), '| кадрів:', frames, '| хватів з телефонів:', log.holds, '| нагороди:', last?.awards?.map((a) => a.title).join(', '));
  if (last?.phase !== 'final') errors.push('гра не дійшла до фіналу');
  if (!log.holds) errors.push('телефони нічого не схопили');
  if (results.length !== last?.rounds) errors.push(`результатів ${results.length} з ${last?.rounds}`);
  console.log('Помилки JS:', errors.length ? errors : 'немає');
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
