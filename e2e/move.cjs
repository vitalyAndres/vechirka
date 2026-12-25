// «Переїзд»: телефони крутять речі датчиком нахилу (CDP) або кнопками, ведуть пальцем, хилять машину в дорозі.
//   PLAYERS=2…8  BOTS=n  VW/VH — розмір ТВ  PW/PH — розмір телефона  THEME=paper  MODE=quick|geese
//   TILT=n — скільки телефонів мають датчик (решта крутить кнопками)  BAD=1 — перший гравець складає все на борт
//   PAUSE=1 — пауза посеред навантаження  ROUNDS=1 — досить однієї ходки  VIDEO=1 — запис ТВ
// Сервер краще запускати з GAME_SPEED=2 INTRO_HOLD=off (фізика йде в реальному часі); MOVE_TWISTS=wind,pair — лише ці сюрпризи.
const { chromium } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const env = (k, d) => Number(process.env[k] ?? d);
const N = env('PLAYERS', 2);
const BOTS = env('BOTS', 0);
const TILT = env('TILT', 1);

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const tall = new Set();
  const hostCtx = await browser.newContext({ viewport: { width: env('VW', 1280), height: env('VH', 720) }, ...(process.env.VIDEO && { recordVideo: { dir: S, size: { width: 1280, height: 720 } } }) });
  await mockVoice(hostCtx);
  const host = await hostCtx.newPage();
  host.on('pageerror', (e) => errors.push('host: ' + e.message));
  await host.goto(`${BASE}/host`);
  await host.waitForSelector('text=Заходьте з телефонів');
  const code = await host.locator('[data-testid=room-code]').getAttribute('data-code');
  const names = ['Оля', 'Петро', 'Марта', 'Тарас', 'Іра', 'Богдан', 'Софія', 'Макс'].slice(0, N);
  const phones = [];
  const join = async (n, i) => {
    const c = await browser.newContext({ viewport: { width: env('PW', 360), height: env('PH', 640) }, hasTouch: true, isMobile: true });
    // Без цього дозволу браузер для перевірок датчика не показує — тоді телефон грає кнопками
    if (i < TILT) await c.grantPermissions(['accelerometer', 'gyroscope', 'magnetometer'], { origin: new URL(BASE).origin });
    if (process.env.THEME) await c.addInitScript((t) => localStorage.setItem('vk.theme', t), process.env.THEME);
    const p = await c.newPage();
    p.setDefaultTimeout(5000);
    p.on('pageerror', (e) => errors.push(n + ': ' + e.message));
    const cdp = await c.newCDPSession(p);
    await p.goto(`${BASE}/?code=${code}`);
    await p.fill('input[autocomplete=nickname]', n);
    await p.click('text=Погнали!');
    await p.waitForSelector('text=Ти в грі!', { timeout: 15000 });
    phones[i] = { n, page: p, cdp, tilt: i < TILT, id: await p.evaluate(() => localStorage.getItem('vk.playerId')), roll: 0 };
  };
  await join(names[0], 0);
  await Promise.all(names.slice(1).map((n, i) => join(n, i + 1)));
  /** Телефон тримають майже сторчма й повернули на r радіан за годинниковою */
  const setRoll = (ph, r) => {
    const [x, y] = [0.9 * Math.sin(r), 0.9 * Math.cos(r)];
    const b = Math.asin(y);
    const g = Math.asin(Math.max(-1, Math.min(1, x / Math.cos(b))));
    return ph.cdp.send('DeviceOrientation.setDeviceOrientationOverride', { alpha: 0, beta: (b * 180) / Math.PI, gamma: (g * 180) / Math.PI });
  };
  // Датчик «оживає» ще до гри, як на справжньому телефоні
  await Promise.all(phones.filter((p) => p.tilt).map((p) => setRoll(p, 0)));
  // Рука трохи тремтить, тож події йдуть безперервно
  const hand = setInterval(() => phones.forEach((p) => p.tilt && setRoll(p, p.roll + (Math.random() - 0.5) * 0.01).catch(() => {})), 60);
  const vip = phones[0].page;
  for (let i = 0; i < BOTS; i++) {
    await host.click('[data-testid=add-bot]');
    await host.waitForTimeout(200);
  }
  await vip.locator('text=Переїзд').first().click();
  if (process.env.MODE) await vip.click(`[data-testid=mode-${process.env.MODE}]`);
  await vip.click('text=Всі в зборі');

  const shots = new Set();
  const shot = async (page, name) => {
    if (shots.has(name)) return;
    shots.add(name);
    const over = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    if (over > 2) tall.add(`${name} +${over}px`);
    await page.screenshot({ path: `${S}/${name}.png` }).catch(() => {});
  };
  const state = () => host.evaluate(() => window.__gamePublic).catch(() => null);
  const frame = () => host.evaluate(() => window.__move).catch(() => null);
  const deadline = Date.now() + env('LIMIT', 540) * 1000;
  let steered = 0;
  let aimed = 0;
  let done = false;
  let ok = true;
  const sums = [];

  // Кожен телефон грає сам, як у житті
  const play = async (ph, idx) => {
    const p = ph.page;
    let last = '';
    while (!done) {
      const g = await state();
      if (!g) {
        await p.waitForTimeout(150);
        continue;
      }
      if (g.phase === 'drive') {
        const f = await frame();
        const ms = f?.d?.[0] ?? 0;
        await shot(p, `mv-05-phone-lean-${ph.tilt ? 'tilt' : 'btn'}`);
        const cue = g.ride.find((r) => (r.cue === 'gas' || r.cue === 'brake') && ms >= r.at - 700 && ms < r.at + r.len);
        const dir = !cue ? 0 : cue.cue === 'gas' ? 1 : -1;
        if (ph.tilt) ph.roll = dir * 0.5;
        else if (dir !== (ph.dir ?? 0)) {
          await p.mouse.up();
          if (dir) {
            const b = await p.locator(`[data-testid=lean-${dir > 0 ? 'right' : 'left'}]`).boundingBox().catch(() => null);
            if (b) {
              await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
              await p.mouse.down();
            }
          }
          ph.dir = dir;
        }
        await p.waitForTimeout(120);
        continue;
      }
      const t = g.phase === 'load' && g.things.find((x) => x.state === 'fly' && x.by.includes(ph.id));
      if (!t) {
        if (g.phase === 'load') await shot(p, 'mv-03-phone-wait');
        await p.waitForTimeout(150);
        continue;
      }
      const role = t.by.indexOf(ph.id);
      const mover = role === 0;
      const turner = role === t.by.length - 1;
      const key = `${g.round}-${t.id}`;
      if (key === last) {
        await p.waitForTimeout(120);
        continue;
      }
      last = key;
      steered++;
      try {
        await p.waitForSelector('[data-testid=move-steer]', { timeout: 2500 });
        // Рівно — так, як річ стоїть удома
        const goal = 0;
        if (turner && ph.tilt) ph.roll = (t.a0 - goal) / 2;
        if (mover) {
          const pad = await p.locator('[data-testid=move-pad]').boundingBox();
          const bad = process.env.BAD && idx === 0;
          const x = bad ? 9.3 : [10.8, 19.8, 15.2, 12.8, 17.6][(t.id * 2 + idx) % 5];
          const dx = ((x - t.x0) / (12.2 * 1.15)) * Math.max(200, pad.width);
          const from = pad.x + pad.width / 2 - dx / 2;
          await p.mouse.move(from, pad.y + pad.height / 2);
          await p.mouse.down();
          await p.mouse.move(from + dx / 2, pad.y + pad.height / 2, { steps: 4 });
          await p.mouse.move(from + dx, pad.y + pad.height / 2, { steps: 4 });
          await p.mouse.up();
          ph.want = x;
        }
        if (turner && !ph.tilt) {
          const b = await p.locator(`[data-testid=move-${t.a0 > goal ? 'right' : 'left'}]`).boundingBox();
          await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
          await p.mouse.down();
          const from = Date.now();
          while (Date.now() - from < 2500) {
            const o = (await frame())?.o.find((q) => q[0] === t.id);
            if (!o || Math.abs(o[3] / 1000 - goal) < 0.12) break;
            await p.waitForTimeout(25);
          }
          await p.mouse.up();
        }
        await p.waitForTimeout(700);
        await shot(p, `mv-04-phone-${mover && turner ? 'both' : mover ? 'move' : 'turn'}-${ph.tilt ? 'tilt' : 'btn'}`);
        await p.waitForTimeout(500);
        const now = (await state()).things.find((x) => x.id === t.id);
        const o = (await frame())?.o.find((q) => q[0] === t.id);
        if (o && now?.state === 'fly') {
          const good = (!mover || g.twist === 'wind' || t.kind === 'goose' || Math.abs(o[1] / 100 - ph.want) < 1) && (!turner || Math.abs(o[3] / 1000 - goal) < 0.35);
          if (good) aimed++;
          else console.log('мимо', ph.n, t.kind, JSON.stringify({ x: o[1] / 100, want: ph.want, a: o[3] / 1000, a0: t.a0, tilt: ph.tilt }));
        } else aimed++;
        if (mover && t.kind !== 'servant' && t.id % 3 === 0) await p.click('[data-testid=move-cut]', { timeout: 800 }).catch(() => {});
      } catch (e) {
        const now = await state();
        if (now?.things.find((x) => x.id === t.id)?.state === 'fly' && now.round === g.round) errors.push(`${ph.n}: ${e.message.split('\n')[0]}`);
      }
    }
  };
  const games = phones.map(play);

  let last = '';
  let paused = false;
  while (Date.now() < deadline) {
    if (await host.locator('text=Ще раз!').count()) break;
    const g = await state();
    if (!g) {
      await host.waitForTimeout(150);
      continue;
    }
    if (g.phase === 'load') {
      const n = g.total - g.turns.length;
      if (n === 3 || n === Math.round(g.total * 0.7)) await shot(host, `mv-04-load-r${g.round}-${n}`);
      if (g.bills.length > 1) await shot(host, `mv-04-bills-r${g.round}`);
      if (await host.locator('[data-testid=move-collapse]').count()) {
        await host.waitForTimeout(350);
        await shot(host, `mv-04-collapse-r${g.round}`);
      }
      if (process.env.PAUSE && !paused && n === 4) {
        paused = true;
        await host.click('[data-testid=pause]');
        await host.waitForTimeout(400);
        const a = JSON.stringify((await frame()).o);
        await host.waitForTimeout(1500);
        if (JSON.stringify((await frame()).o) !== a) errors.push('пауза не тримає');
        await host.locator('button:has-text("Продовжити")').first().click();
      }
    }
    if (g.phase === 'drive') {
      const ms = (await frame())?.d?.[0] ?? 0;
      if (ms > 1700 && ms < 2600) await shot(host, `mv-05-gas-r${g.round}`);
      if (ms > 8300 && ms < 9000) await shot(host, `mv-05-bridge-r${g.round}`);
    }
    const key = `${g.phase}-${g.round}`;
    if (key === last) {
      await host.waitForTimeout(100);
      continue;
    }
    last = key;
    if (g.phase === 'intro') {
      await host.waitForTimeout(g.timer.duration * 0.85);
      await shot(host, 'mv-01-intro');
      await shot(vip, 'mv-01-phone');
      if (TILT && !(await vip.locator('[data-testid=tilt-on]').count())) errors.push('нахил не ввімкнувся');
    }
    if (g.phase === 'brief') {
      await host.waitForTimeout(500);
      await shot(host, `mv-02-brief-r${g.round}`);
      const t = g.turns.find((x) => x.offers.length > 1 && phones.some((p) => p.id === x.by[0]));
      const ph = t && phones.find((p) => p.id === t.by[0]);
      if (ph && g.turns.find((x) => x.by.includes(ph.id)) === t) {
        await ph.page.click('[data-testid=move-pick-1]').catch(() => errors.push('вибір не натискається'));
        await host.waitForTimeout(300);
        if ((await state()).turns.find((x) => x.n === t.n)?.pick !== 1) errors.push('вибір не записався');
        await shot(ph.page, 'mv-02-phone-pick');
      }
      await shot(phones[N - 1].page, 'mv-02-phone-brief');
    }
    if (g.phase === 'bill') {
      await host.waitForTimeout(900);
      await shot(host, `mv-07-bill-r${g.round}`);
      await shot(vip, 'mv-07-phone');
      sums.push(`${Object.values(g.delivered).flat().length}/${g.total}${g.twist ? ` (${g.twist})` : ''}, рахунків ${g.bills.length}`);
      if (process.env.ROUNDS && g.round >= Number(process.env.ROUNDS)) break;
    }
  }
  done = true;
  clearInterval(hand);
  await Promise.race([Promise.all(games), host.waitForTimeout(3000)]);
  await host.waitForTimeout(1200);
  const final = (await host.locator('text=Ще раз!').count()) > 0;
  if (final) await shot(host, 'mv-08-final');
  ok = final || !!process.env.ROUNDS;
  if (steered && aimed / steered < 0.8) errors.push('телефони погано слухаються');
  const cut = await host.evaluate(() => window.__cut);
  console.log(`гравців: ${N}+${BOTS} | речей вели: ${steered}, влучно: ${aimed} | доїхало: ${sums.join('; ')} | фінал: ${ok ? 'так' : 'НІ'}`);
  console.log('не вміщається:', tall.size ? [...tall].join(' | ') : 'усе вміщається');
  console.log(`обірвано фраз: ${cut.length}${cut.length ? ' — ' + cut.slice(0, 4).join(' | ') : ''}`);
  console.log('errors:', errors.length ? errors.join('\n') : 'none');
  const video = host.video();
  await hostCtx.close();
  if (video) await video.saveAs(`${S}/tv.webm`);
  await browser.close();
  process.exit(errors.length || !ok ? 1 : 0);
})();
