// «Міні-гольф»: ТВ + телефони. Боти на телефонах одночасно тягнуть рогатку в бік лунки.
// Кількість гравців: PLAYERS (типово 3). Сервер краще запускати з GAME_SPEED=2,
// а щоб побачити всі фішечки — з GOLF_TWISTS=ice,mirror,bigHole,wind,weak,magnet,swap,tinyHole.
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const N = Number(process.env.PLAYERS ?? 3);

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const hostCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await mockVoice(hostCtx);
  const host = await hostCtx.newPage();
  host.on('pageerror', (e) => errors.push('host: ' + e.message));
  await host.goto(`${BASE}/host`);
  await host.waitForSelector('text=Заходьте з телефонів');
  const code = (await host.locator('section .h-24').allInnerTexts()).join('').trim();

  const names = ['Оля', 'Петро', 'Марта', 'Іван', 'Соня', 'Тарас', 'Ліна', 'Богдан'].slice(0, N);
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
  await phones[0].click('text=Міні-гольф');
  await phones[0].click('text=Всі в зборі');
  await host.waitForSelector('text=Міні-гольф');
  await host.waitForTimeout(1200);
  await host.screenshot({ path: `${S}/golf-01-intro.png` });
  await host.waitForSelector('text=Лунка 1', { timeout: 15000 });
  await host.waitForTimeout(800);
  await host.screenshot({ path: `${S}/golf-02-hole.png` });

  const center = (b) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
  const shots = new Map();
  let total = 0;
  let aimShot = false;
  let rollShot = false;
  let resultShot = false;
  let holeEnds = 0;
  const twists = new Set();

  async function shoot(phone, idx) {
    const svg = phone.locator('[data-testid=golf-phone]');
    if ((await svg.getAttribute('data-interactive')) !== '1') return false;
    const ppu = Number(await svg.getAttribute('data-ppu'));
    const box = await svg.boundingBox();
    const ball = center(await phone.locator('[data-mine="1"] circle').last().boundingBox());
    const hole = center(await phone.locator('[data-hole]').boundingBox());
    let dx = hole.x - ball.x;
    let dy = hole.y - ball.y;
    const d = Math.hypot(dx, dy);
    dx /= d;
    dy /= d;
    const n = (shots.get(idx) ?? 0) + 1;
    shots.set(idx, n);
    // Після кількох невдач — пробуємо щось інше
    const jitter = (Math.random() - 0.5) * (n % 3 === 0 ? 2.5 : 0.15);
    let ax = dx * Math.cos(jitter) - dy * Math.sin(jitter);
    let ay = dx * Math.sin(jitter) + dy * Math.cos(jitter);
    if ((await svg.getAttribute('data-twist')) === 'mirror') {
      ax = -ax;
      ay = -ay;
    }
    const dist = d / ppu;
    const power = Math.min(1, (Math.sqrt(2 * 420 * dist) / 1500) * (1 + Math.random() * 0.15));
    const pull = (25 + power * 520) * ppu;
    const sx = box.x + box.width / 2;
    const sy = box.y + box.height * 0.45;
    await phone.mouse.move(sx, sy);
    await phone.mouse.down();
    for (let k = 1; k <= 5; k++) {
      await phone.mouse.move(sx - ax * pull * (k / 5), sy - ay * pull * (k / 5));
      await phone.waitForTimeout(40);
    }
    if (!aimShot && idx === 0) {
      aimShot = true;
      await host.waitForTimeout(250);
      await host.screenshot({ path: `${S}/golf-03-aim.png` });
      await phone.screenshot({ path: `${S}/golf-03-phone-aim.png` });
    }
    await phone.mouse.up();
    total++;
    return true;
  }

  const deadline = Date.now() + 600_000;
  while (Date.now() < deadline) {
    if (await host.locator('text=Ще раз!').count()) break;
    const card = host.locator('h2.text-sun');
    if ((await host.locator('text=/Підлянка!|Фішечка!/').count()) && (await card.count())) {
      const title = (await card.first().innerText({ timeout: 150 }).catch(() => '')).trim();
      if (title && !twists.has(title)) {
        twists.add(title);
        await host.waitForTimeout(900);
        await host.screenshot({ path: `${S}/golf-tw-${twists.size}.png` });
        if (twists.size === 1) await phones[0].screenshot({ path: `${S}/golf-tw-phone.png` });
      }
    }
    if (await host.locator('text=/пройдено!/').count()) {
      if (holeEnds === 0 || (await host.locator('text=Лунку «Острів» пройдено!').count())) {
        await host.waitForTimeout(1200);
        await host.screenshot({ path: `${S}/golf-06-hole-end-${holeEnds}.png` });
      }
      holeEnds++;
      await host.waitForSelector('text=/пройдено!/', { state: 'detached', timeout: 15000 }).catch(() => {});
      continue;
    }
    if (!resultShot && (await host.locator('text=/У лунці|З першого удару/').count())) {
      resultShot = true;
      await host.screenshot({ path: `${S}/golf-05-result.png` });
    }
    let any = false;
    await Promise.all(phones.map(async (p, i) => (any = (await shoot(p, i).catch(() => false)) || any)));
    if (any && !rollShot) {
      await host.waitForSelector('text=Полетіли', { timeout: 40000 }).catch(() => {});
      await host.waitForTimeout(700);
      rollShot = true;
      await host.screenshot({ path: `${S}/golf-04-rolling.png` });
      await phones[1].screenshot({ path: `${S}/golf-04-phone-watch.png` });
    }
    await host.waitForTimeout(any ? 600 : 200);
  }
  await host.waitForTimeout(3500);
  await host.screenshot({ path: `${S}/golf-07-final.png` });
  await phones[0].screenshot({ path: `${S}/golf-07-phone-final.png` });
  const finished = (await host.locator('text=Ще раз!').count()) > 0;
  console.log(`гравців: ${N} | ударів: ${total} | лунок пройдено: ${holeEnds} | фінал: ${finished ? 'так' : 'НІ'} | фішечки: ${[...twists].join(', ') || '—'}`);
  console.log('errors:', errors.length ? errors.join('\n') : 'none');
  const spoken = await host.evaluate(() => window.__spoken);
  const cut = await host.evaluate(() => window.__cut);
  console.log(`обірвано фраз: ${cut.length}`);
  console.log(`озвучено реплік: ${spoken.length}`);
  for (const line of spoken.slice(0, 40)) console.log('  🗣️ ' + line);
  await browser.close();
  process.exit(errors.length || !finished ? 1 : 0);
})();
