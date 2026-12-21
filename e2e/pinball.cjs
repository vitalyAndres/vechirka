// «Пінбол на двох-чотирьох»: ТВ + PLAYERS телефонів (3 за замовчуванням).
// Боти голосують за режим MODE (coop / versus; SKILL=0.4 — незграбніші боти) і тиснуть фліпери, коли кулька поруч (дивляться на кадри ТВ).
// Перший телефон часом тисне «Трусонути стіл» надто часто (щоб побачити TILT), другий — з перезарядкою.
// Сервер: GAME_SPEED=2 (і PINBALL_ARENA=space|castle|portals|circus, щоб задати арену). Файли скріншотів мають префікс SHOT (за замовчуванням pb).
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const MODE = process.env.MODE ?? 'coop';
const N = Number(process.env.PLAYERS) || 3;
const P = process.env.SHOT ?? 'pb';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const hostCtx = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 });
  await mockVoice(hostCtx);
  const host = await hostCtx.newPage();
  host.on('pageerror', (e) => errors.push('host: ' + e.message));
  await host.goto(`${BASE}/host`);
  await host.waitForSelector('text=Заходьте з телефонів');
  const code = await host.locator('[data-testid=room-code]').getAttribute('data-code');

  const names = ['Оля', 'Петро', 'Марта', 'Ярема'].slice(0, N);
  const phones = [];
  for (const n of names) {
    const p = await (await browser.newContext({ ...devices['iPhone 13'] })).newPage();
    p.on('pageerror', (e) => errors.push(n + ': ' + e.message));
    await p.goto(`${BASE}/?code=${code}`);
    await p.fill('input[autocomplete=nickname]', n);
    await p.click('text=Погнали!');
    await p.waitForSelector('text=Ти в грі!');
    phones.push(p);
  }
  await phones[0].click('text=Пінбол на двох-чотирьох');
  await phones[0].click('text=Всі в зборі');
  await host.waitForSelector('text=Пінбол на двох-чотирьох', { timeout: 10000 });
  await host.waitForTimeout(2500);
  await host.screenshot({ path: `${S}/${P}-01-intro.png` });

  const pub = () => host.evaluate(() => window.__gamePublic);
  while ((await pub())?.phase !== 'vote') await sleep(200);
  // Голосуємо: один бот — «не за той» режим, щоб показати голосування
  const title = { coop: 'Разом', versus: 'Кожен за себе' };
  const other = MODE === 'coop' ? 'versus' : 'coop';
  for (let i = 0; i < phones.length - 1; i++) {
    await phones[i].click(`text=${title[i === 1 ? other : MODE]}`);
    await sleep(300);
  }
  await host.screenshot({ path: `${S}/${P}-02-vote.png` });
  await phones[0].screenshot({ path: `${S}/${P}-03-phone-vote.png` });
  await phones[phones.length - 1].click(`text=${title[MODE]}`);

  while ((await pub())?.phase !== 'play') await sleep(100);
  await sleep(300);
  await host.screenshot({ path: `${S}/${P}-04-countdown.png` });

  // Боти: дивляться на кульки й тиснуть фліпери
  let done = false;
  const skill = [0.9, 0.75, 0.6, 0.8].map((s) => s * (Number(process.env.SKILL) || 1));
  const bots = phones.map(async (p, i) => {
    const buttons = {};
    const decided = { l: null, r: null };
    while (!done) {
      const st = await host
        .evaluate((i) => {
          const g = window.__gamePublic;
          const f = window.__pinball;
          if (!g || !f || g.phase !== 'play' || !g.live) return null;
          const mine = g.flippers.filter((x) => x[3] === i);
          const want = { l: false, r: false };
          for (const [bx, by] of f.b)
            for (const [x, y, dir] of mine) {
              const tipX = x + dir * 55;
              if (Math.abs(bx - tipX) < 70 && by > y - 90 && by < y + 25) want[dir === 1 ? 'l' : 'r'] = true;
            }
          return want;
        }, i)
        .catch(() => null);
      if (!st) {
        await sleep(100);
        continue;
      }
      // Як людина: одне рішення на кожен підліт кульки, із затримкою реакції
      for (const side of ['l', 'r']) {
        if (!st[side]) {
          decided[side] = null;
          continue;
        }
        if (decided[side] === null) decided[side] = Math.random() < skill[i];
        if (!decided[side] || buttons[side]) continue;
        decided[side] = false;
        const box = await p.locator(`[data-testid=flip-${side}]`).boundingBox({ timeout: 200 }).catch(() => null);
        if (!box) continue;
        await sleep(40 + Math.random() * 120);
        await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await p.mouse.down();
        buttons[side] = true;
        await sleep(150);
        await p.mouse.up();
        buttons[side] = false;
      }
      await sleep(15);
    }
  });

  // Поштовхи: телефон 0 — кожні 3 с (буде TILT), телефон 1 — кожні 7 с
  const nudger = (i, every) =>
    (async () => {
      while (!done) {
        await sleep(every);
        if (done || !phones[i]) break;
        await phones[i].click('[data-testid=nudge]', { timeout: 300 }).catch(() => {});
      }
    })();
  bots.push(nudger(0, 3000), nudger(1, 7000));
  const kinds = {};
  const seenNotes = new Set();
  const shots = new Set();
  const deadline = Date.now() + 360_000;
  let frames = 0;
  let maxBalls = 0;
  let prev = '';
  while (Date.now() < deadline) {
    const g = await pub();
    const f = await host.evaluate(() => window.__pinball);
    if (f) {
      frames++;
      maxBalls = Math.max(maxBalls, f.b.length);
    }
    if (!g) {
      await sleep(200);
      continue;
    }
    const key = `${g.phase} balls ${g.balls} lives ${JSON.stringify(g.lives)} mult ${g.mult}`;
    if (key !== prev) {
      console.log(key, 'notes', g.notes.map((n) => n.kind).join(','));
      prev = key;
    }
    for (const n of g.notes) if (!seenNotes.has(n.id)) {
      seenNotes.add(n.id);
      kinds[n.kind + (n.power ? ':' + n.power : '')] = (kinds[n.kind + (n.power ? ':' + n.power : '')] ?? 0) + 1;
    }
    if (g.phase === 'play' && g.live) {
      if (!shots.has('power') && g.notes.some((n) => n.kind === 'power')) {
        shots.add('power');
        await sleep(250);
        await host.screenshot({ path: `${S}/${P}-14-power.png` });
        await phones[0].screenshot({ path: `${S}/${P}-15-phone-power.png` });
      }
      if (!shots.has('tilt') && g.notes.some((n) => n.kind === 'tilt')) {
        shots.add('tilt');
        await sleep(150);
        await phones[0].screenshot({ path: `${S}/${P}-16-phone-tilt.png` });
      }
      if (!shots.has('special') && g.notes.some((n) => n.kind === 'hole' || n.kind === 'wall')) {
        shots.add('special');
        await sleep(200);
        await host.screenshot({ path: `${S}/${P}-17-special.png` });
      }
      if (!shots.has('play')) {
        await sleep(4000);
        shots.add('play');
        await host.screenshot({ path: `${S}/${P}-05-play.png` });
        await phones[0].screenshot({ path: `${S}/${P}-06-phone.png` });
      }
      if (!shots.has('drain') && g.notes.some((n) => n.kind === 'drain')) {
        shots.add('drain');
        await host.screenshot({ path: `${S}/${P}-07-drain.png` });
      }
      if (!shots.has('ghost') && (g.ghosts || []).some(Boolean)) {
        shots.add('ghost');
        await sleep(1500);
        await host.screenshot({ path: `${S}/${P}-11-ghost.png` });
        for (const p of phones) if (await p.locator('text=Життя скінчились').count()) await p.screenshot({ path: `${S}/${P}-12-phone-out.png` });
      }
      if (shots.has('ghost') && !shots.has('ghost-eat') && g.notes.some((n) => n.kind === 'ghost')) {
        shots.add('ghost-eat');
        await sleep(300);
        await host.screenshot({ path: `${S}/${P}-13-ghost-eat.png` });
      }
      if (!shots.has('multi') && f && f.b.length > 1) {
        shots.add('multi');
        await host.screenshot({ path: `${S}/${P}-08-multiball.png` });
      }
    }
    if (g.phase === 'over' && !shots.has('over')) {
      shots.add('over');
      await sleep(1200);
      await host.screenshot({ path: `${S}/${P}-09-over.png` });
    }
    if (g.phase === 'final') break;
    await sleep(150);
  }
  done = true;
  await Promise.all(bots);
  const g = await pub();
  await sleep(3000);
  await host.screenshot({ path: `${S}/${P}-10-final.png` });
  console.log('mode', g?.mode, 'phase', g?.phase, 'frames', frames, 'max balls', maxBalls, 'team', g?.team, 'points', JSON.stringify(g?.points));
  console.log('arena', g?.arena, 'notes', JSON.stringify(kinds));
  console.log('awards', (g?.awards ?? []).map((a) => a.title).join(', '));
  console.log('errors', errors.length, errors.slice(0, 5));
  await browser.close();
  process.exit(g?.phase === 'final' && !errors.length ? 0 : 1);
})();
