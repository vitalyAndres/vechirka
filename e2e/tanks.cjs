// «Танчики з рикошетами»: ТВ + 4 телефони. Боти тягнуть джойстик у випадкові боки
// й стріляють (клацанням і затисканням кнопки), поки не скінчаться всі раунди.
// PLAYERS=2 — двоє людей і двоє ботів.
// Сервер: GAME_SPEED=2.
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function drive(p, seed) {
  let n = seed;
  const rnd = () => ((n = (n * 16807) % 2147483647) / 2147483647);
  const g = await p.evaluate(() => window.__gamePublic).catch(() => null);
  if (!g || g.phase !== 'round' || !g.live) return sleep(150);
  const joy = await p.locator('[data-testid=joystick]').boundingBox({ timeout: 300 }).catch(() => null);
  if (!joy) return sleep(150);
  const cx = joy.x + joy.width / 2;
  const cy = joy.y + joy.height / 2;
  const a = rnd() * Math.PI * 2;
  const r = joy.width * 0.4;
  await p.mouse.move(cx, cy);
  await p.mouse.down();
  await p.mouse.move(cx + Math.cos(a) * r * 0.5, cy + Math.sin(a) * r * 0.5, { steps: 3 });
  await p.mouse.move(cx + Math.cos(a) * r, cy + Math.sin(a) * r, { steps: 3 });
  await sleep(250 + rnd() * 500);
  await p.mouse.up();
  const fire = await p.locator('[data-testid=fire]').boundingBox({ timeout: 300 }).catch(() => null);
  if (!fire) return;
  await p.mouse.move(fire.x + fire.width / 2, fire.y + fire.height / 2);
  await p.mouse.down();
  await sleep(rnd() < 0.3 ? 800 : 60);
  await p.mouse.up();
}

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

  const names = ['Оля', 'Петро', 'Марта', 'Ярема'].slice(0, Number(process.env.PLAYERS) || 4);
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
  await phones[0].click('text=Танчики з рикошетами');
  await phones[0].click('text=Всі в зборі');
  await host.waitForSelector('text=Танчики з рикошетами', { timeout: 10000 });
  await host.waitForTimeout(2500);
  await host.screenshot({ path: `${S}/tanks-01-intro.png` });
  await phones[0].screenshot({ path: `${S}/tanks-02-phone-intro.png` });

  const pub = () => host.evaluate(() => window.__gamePublic);
  // Відлік першого раунду
  while ((await pub())?.phase !== 'round') await sleep(100);
  await sleep(300);
  await host.screenshot({ path: `${S}/tanks-03-countdown.png` });

  let done = false;
  const bots = phones.map(async (p, i) => {
    while (!done) await drive(p, 1000 + i * 7919 + Math.floor(Math.random() * 1e6));
  });

  const shots = new Set();
  let frames = 0;
  let maxBullets = 0;
  let selfKills = 0;
  let kills = 0;
  let deadShot = false;
  const deadline = Date.now() + 300_000;
  let prevKey = '';
  while (Date.now() < deadline) {
    const g = await pub();
    if (!g) {
      await sleep(200);
      continue;
    }
    const f = await host.evaluate(() => window.__tanks);
    if (f) {
      frames++;
      maxBullets = Math.max(maxBullets, f.b.length);
    }
    const key = `${g.phase}-${g.round}-${g.live}`;
    if (key !== prevKey) {
      console.log(key, 'alive', g.alive.length, 'kills', g.kills.length);
      prevKey = key;
    }
    if (g.phase === 'round' && g.live) {
      if (g.round >= 2 && !shots.has('mid')) {
        await sleep(900);
        shots.add('mid');
        for (const p of phones) {
          if (await p.locator('[data-testid=joystick]').count()) {
            await p.screenshot({ path: `${S}/tanks-05-phone.png` });
            break;
          }
        }
        await host.screenshot({ path: `${S}/tanks-04-battle.png` });
      }
      if (g.round === 4 && !shots.has('mid2') && g.kills.length >= 1) {
        shots.add('mid2');
        await host.screenshot({ path: `${S}/tanks-06-battle2.png` });
      }
      if (!deadShot && g.kills.length) {
        for (const p of phones) {
          if (await p.locator('text=/Танк підбито|Власний рикошет/').count()) {
            deadShot = true;
            await p.screenshot({ path: `${S}/tanks-07-phone-dead.png` });
            break;
          }
        }
      }
    }
    if (g.phase === 'round' && g.kills.some((k) => k.quip) && !shots.has('quip')) {
      shots.add('quip');
      await sleep(400);
      await host.screenshot({ path: `${S}/tanks-11-bot-quip.png` });
    }
    if (g.phase === 'roundEnd') {
      if (!shots.has(`end-${g.round}`)) {
        shots.add(`end-${g.round}`);
        kills += g.kills.length;
        selfKills += g.kills.filter((k) => k.self).length;
        if (g.round === 1) {
          await sleep(1200);
          await host.screenshot({ path: `${S}/tanks-08-round-end.png` });
        }
      }
    }
    if (g.phase === 'final') break;
    await sleep(120);
  }
  done = true;
  await Promise.all(bots);
  const g = await pub();
  await sleep(3500);
  await host.screenshot({ path: `${S}/tanks-09-final.png` });
  await phones[0].screenshot({ path: `${S}/tanks-10-phone-final.png` });
  console.log('phase', g?.phase, 'rounds', g?.round, 'frames seen', frames, 'max bullets', maxBullets, 'kills', kills, 'self', selfKills);
  console.log('bots', (g?.bots ?? []).map((b) => b.name).join(', '));
  console.log('wins', JSON.stringify(g?.wins), 'awards', (g?.awards ?? []).map((a) => a.title).join(', '));
  console.log('errors', errors.length, errors.slice(0, 5));
  await browser.close();
  process.exit(g?.phase === 'final' && !errors.length ? 0 : 1);
})();
