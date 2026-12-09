// Аерохокей: ТВ + 3 телефони (палець). «Бот» читає кадр з ТВ і веде пальцем, щоб бити по шайбі.
// Сервер запускати з GAME_SPEED=3.
const { chromium, devices } = require('playwright');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const W = 1600, H = 900;

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const host = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  host.on('pageerror', (e) => errors.push('host: ' + e.message));
  await host.goto(`${BASE}/host`);
  await host.waitForSelector('text=Заходьте з телефонів');
  const code = (await host.locator('section .h-24').allInnerTexts()).join('').trim();

  const names = ['Оля', 'Петро', 'Марта'];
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
  await phones[0].click('text=Аерохокей');
  await host.waitForTimeout(300);
  await host.screenshot({ path: S + '/hockey-00-lobby.png' });
  await phones[0].click('text=Всі в зборі');
  await host.waitForSelector('text=Аерохокей');
  await host.waitForTimeout(1200);
  await host.screenshot({ path: S + '/hockey-01-intro.png' });
  await phones[2].screenshot({ path: S + '/hockey-02-phone-intro.png' });

  await host.waitForSelector('text=VS', { timeout: 15000 });
  await host.waitForTimeout(600);
  await host.screenshot({ path: S + '/hockey-03-versus.png' });

  const pubOf = async () => JSON.parse((await host.evaluate(() => document.title)) && '{}');
  const frame = () => host.evaluate(() => window.__hockey ?? null);

  // Бот: для кожного телефону — де його тачпад і який бік
  async function padOf(p) {
    const pad = p.locator('[data-testid=touchpad]');
    if (!(await pad.count())) return null;
    const box = await pad.boundingBox();
    const side = (await p.locator('text=Ти — червоні').count()) ? 'left' : 'right';
    return { box, side };
  }
  async function moveTo(p, pad, x, y) {
    const half = W / 2;
    const fx = (pad.side === 'left' ? x : x - half) / half;
    const fy = y / H;
    const cx = pad.box.x + Math.max(0, Math.min(1, fx)) * pad.box.width;
    const cy = pad.box.y + Math.max(0, Math.min(1, fy)) * pad.box.height;
    await p.mouse.move(cx, cy);
  }

  let shots = 0;
  let goalShot = false, endShot = false, phoneShot = false;
  const t0 = Date.now();
  for (const p of phones) await p.mouse.down().catch(() => {});
  while (Date.now() - t0 < 150_000) {
    if (await host.locator('text=Подіум, text=Переможець, h1:has-text("Фінал")').count().catch(() => 0)) break;
    const f = await frame();
    const goalNow = await host.locator('text=ГОЛ!').count();
    if (goalNow && !goalShot) {
      await host.screenshot({ path: S + '/hockey-05-goal.png' });
      goalShot = true;
    }
    if (!endShot && (await host.locator('text=перемагає!').count())) {
      await host.screenshot({ path: S + '/hockey-06-match-end.png' });
      endShot = true;
    }
    if (await host.locator('text=Наші переможці, text=🏆 Переможець').count().catch(() => 0)) break;
    if (f) {
      const px = f[1], py = f[2];
      for (const p of phones) {
        const pad = await padOf(p).catch(() => null);
        if (!pad) continue;
        const mine = pad.side === 'left' ? px < W / 2 + 40 : px > W / 2 - 40;
        const dir = pad.side === 'left' ? 1 : -1;
        if (mine) {
          // Заходимо з-за шайби і б'ємо крізь неї в бік воріт суперника
          const behindX = px - dir * 110;
          await moveTo(p, pad, behindX, py + (Math.random() - 0.5) * 40);
          await p.waitForTimeout(60);
          await moveTo(p, pad, px + dir * 160, H / 2 + (py - H / 2) * 0.3);
          shots++;
        } else {
          await moveTo(p, pad, pad.side === 'left' ? 120 : W - 120, py);
        }
        if (!phoneShot && shots > 4) {
          await p.screenshot({ path: S + '/hockey-04-phone-pad.png' });
          await host.screenshot({ path: S + '/hockey-04-play.png' });
          phoneShot = true;
        }
      }
    }
    if (await host.locator('text=Сам собі суперник, text=Снайпер, text=Цар гори').count().catch(() => 0)) break;
    await host.waitForTimeout(40);
  }
  await host.waitForTimeout(2500);
  await host.screenshot({ path: S + '/hockey-07-final.png' });
  await phones[0].screenshot({ path: S + '/hockey-08-phone-final.png' });
  const fps = await host.evaluate(() => new Promise((res) => {
    let n = 0; const start = performance.now();
    const loop = () => { n++; if (performance.now() - start < 1000) requestAnimationFrame(loop); else res(n); };
    requestAnimationFrame(loop);
  }));
  console.log('удари бота:', shots, '| fps ТВ:', fps);
  console.log('errors:', errors.length ? errors : 'none');
  await browser.close();
  void pubOf;
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
