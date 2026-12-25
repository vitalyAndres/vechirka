// «Пальцеплут»: справжні багатоторкові дотики (CDP) на телефоні-столі, ТВ і кухня.
//   PLAYERS=2…8  BOTS=n  VW/VH — розмір ТВ  PW/PH — розмір телефона  THEME=paper  MODE=quick|duet|wild
//   FALL=8 — на якій команді починають падати столи (99 — тримаються до кінця)
//   PAUSE=1 — пауза посеред раунду  CANCEL=1 — телефон сам збиває дотики  VIDEO=1 — запис ТВ  ROUNDS=1 — досить одного раунду
// Сервер краще запускати з GAME_SPEED=2 INTRO_HOLD=off; PLUT_TWISTS=dark,both — лише ці підлянки.
const { chromium } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const env = (k, d) => Number(process.env[k] ?? d);
const N = env('PLAYERS', 2);
const BOTS = env('BOTS', 0);
const FALL = env('FALL', 8);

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
  const phones = {};
  const join = async (n) => {
    const c = await browser.newContext({ viewport: { width: env('PW', 360), height: env('PH', 640) }, hasTouch: true, isMobile: true });
    if (process.env.THEME) await c.addInitScript((t) => localStorage.setItem('vk.theme', t), process.env.THEME);
    const p = await c.newPage();
    p.setDefaultTimeout(4000);
    p.on('pageerror', (e) => errors.push(n + ': ' + e.message));
    await p.goto(`${BASE}/?code=${code}`);
    await p.fill('input[autocomplete=nickname]', n);
    await p.click('text=Погнали!');
    await p.waitForSelector('text=Ти в грі!', { timeout: 15000 });
    phones[n] = { page: p, cdp: await c.newCDPSession(p), touches: new Map(), next: 1 };
    return p;
  };
  const vip = await join(names[0]);
  await Promise.all(names.slice(1).map(join));
  for (let i = 0; i < BOTS; i++) {
    await host.click('[data-testid=add-bot]');
    await host.waitForTimeout(200);
  }
  await vip.locator('text=Пальцеплут').first().click();
  if (process.env.MODE) await vip.click(`[data-testid=mode-${process.env.MODE}]`);
  await vip.click('text=Всі в зборі');

  const shots = new Set();
  const shot = async (page, name) => {
    if (shots.has(name)) return;
    shots.add(name);
    const over = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    if (over > 2 && !(await page.locator('[data-testid=plut-touch]').count())) tall.add(`${name} +${over}px`);
    await page.screenshot({ path: `${S}/${name}.png` });
  };
  const state = () => host.evaluate(() => window.__gamePublic).catch(() => null);
  // Хто на якому телефоні: id гравця знаємо з його сторінки
  const ids = {};
  for (const n of names) ids[await phones[n].page.evaluate(() => localStorage.getItem('vk.playerId'))] = n;
  const nameOf = (id) => ids[id];

  const pts = (ph) => [...ph.touches].map(([id, q]) => ({ id, x: q.x, y: q.y, radiusX: 9, radiusY: 9, force: 1 }));
  const down = async (ph, cell) => {
    const l = JSON.parse(await ph.page.locator('[data-testid=plut-touch]').getAttribute('data-layout'));
    const id = ph.next++;
    ph.touches.set(id, { x: l.ox + ((cell % 4) + 0.5) * l.cw + 5, y: l.oy + (Math.floor(cell / 4) + 0.5) * l.ch - 4 });
    await ph.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(ph) });
    return id;
  };
  const up = async (ph, id) => {
    const q = ph.touches.get(id);
    if (!q) return;
    ph.touches.delete(id);
    // У CDP touchEnd отримує саме ті точки, що піднялися
    await ph.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ id, x: q.x, y: q.y }] });
  };
  const free = (g, t, color) => {
    const busy = new Set(t.spots.flat().map((s) => s.cell));
    return g.board.flatMap((c, i) => (c === color && !busy.has(i) && !t.eaten.includes(i) ? [i] : []));
  };

  /** Де чий дотик: стіл → бік → [id, id] */
  let hold = {};
  let last = '';
  let calls = 0;
  let puts = 0;
  let paused = false;
  const why = {};
  const seen = new Set();
  const deadline = Date.now() + env('LIMIT', 420) * 1000;
  while (Date.now() < deadline) {
    if (await host.locator('text=Ще раз!').count()) break;
    const g = await state();
    if (!g) {
      await host.waitForTimeout(200);
      continue;
    }
    for (const t of g.tables) {
      if (t.out && !seen.has(`${g.round}-${t.id}`)) {
        seen.add(`${g.round}-${t.id}`);
        why[t.out.why] = (why[t.out.why] ?? 0) + 1;
        const ph = phones[nameOf(t.device)];
        if (ph) {
          await host.waitForTimeout(250);
          await shot(ph.page, `pl-05-phone-out-${t.out.why}`);
          for (const id of [...ph.touches.keys()]) await up(ph, id);
        }
        await shot(host, `pl-05-out-${g.round}-${t.id}`);
        // Хто вилетів, той замовляє
        const cook = t.ids.map(nameOf).find((n) => n && nameOf(t.device) !== n);
        if (cook && g.tables.some((x) => !x.out)) {
          await phones[cook].page.click('[data-testid=plut-order-2]').catch(() => errors.push('кухня не відчинилась'));
          await shot(phones[cook].page, 'pl-06-phone-order');
        }
      }
    }
    const key = `${g.phase}-${g.round}-${g.call?.n ?? ''}`;
    if (key === last) {
      await host.waitForTimeout(60);
      continue;
    }
    last = key;
    if (g.phase === 'intro') {
      await host.waitForTimeout((g.timer.duration ?? 4000) * 0.8);
      await shot(host, 'pl-01-intro');
      await shot(vip, 'pl-01-phone');
    }
    if (g.phase === 'seat') {
      hold = {};
      await host.waitForTimeout(700);
      await shot(host, `pl-02-seat-${g.round}`);
      if (g.chef) await shot(phones[nameOf(g.chef)]?.page ?? vip, 'pl-02-phone-chef');
      for (const t of g.tables) {
        if (!t.device) continue;
        const mate = t.ids.map(nameOf).find((n) => n && n !== nameOf(t.device));
        if (mate) await shot(phones[mate].page, 'pl-02-phone-mate');
        const p = phones[nameOf(t.device)].page;
        await shot(p, 'pl-02-phone-device');
        await p.click('[data-testid=plut-ready]');
      }
    }
    if (g.phase === 'play' && !g.call) {
      await host.waitForTimeout(400);
      if (g.chef && nameOf(g.chef)) {
        await phones[nameOf(g.chef)].page.click('[data-testid=plut-order-1]');
        await shot(phones[nameOf(g.chef)].page, 'pl-03-phone-chef');
      }
    }
    if (g.phase === 'play' && g.call) {
      calls++;
      const c = g.call;
      if (c.n === 1 || c.n === 6 || c.twist || c.n === 11) {
        await host.waitForTimeout(350);
        await shot(host, `pl-04-call-${c.twist ?? c.n}${c.twist ? '' : `-r${g.round}`}`);
      }
      if (process.env.PAUSE && !paused && c.n === 5) {
        paused = true;
        await host.click('[data-testid=pause]');
        await host.waitForTimeout(2500);
        const now = await state();
        if (now.call.n !== 5 || now.tables.some((t) => t.out)) errors.push('пауза не тримає');
        await host.locator('button:has-text("Продовжити")').first().click();
        await host.waitForTimeout(300);
      }
      await Promise.all(
        g.tables.map(async (t) => {
          const ph = phones[nameOf(t.device)];
          if (!ph || t.out) return;
          const slots = (hold[t.id] ??= [[], []]);
          const falls = c.n >= FALL + t.id * 3;
          for (const s of [0, 1]) {
            const ask = c.asks[s];
            if (!ask || !nameOf(t.ids[s])) continue;
            // Падаємо по-різному: хто не встиг, у кого зіскочив палець
            if (falls && (t.id + g.round) % 2) continue;
            if (falls) {
              const other = slots[s][1 - ask.slot];
              await up(ph, other);
              await ph.page.waitForTimeout(500);
              await shot(ph.page, 'pl-04-phone-lost');
              await shot(host, 'pl-04-lost');
              continue;
            }
            if (c.n === 2 && t.id === 0) {
              const bad = g.board.findIndex((x, i) => x !== ask.color && !t.spots.flat().some((q) => q.cell === i));
              const id = await down(ph, bad);
              await ph.page.waitForTimeout(150);
              await shot(ph.page, 'pl-04-phone-wrong');
              await up(ph, id);
              const now = (await state()).tables[t.id];
              if (now.spots[s].length) errors.push('чужий колір зарахувався');
            }
            const list = free(g, t, ask.color);
            const mine = t.spots[s].filter((_, i) => i !== ask.slot)[0]?.cell ?? (s ? 1 : 21);
            list.sort((a, b) => Math.hypot((a % 4) - (mine % 4), (a >> 2) - (mine >> 2)) - Math.hypot((b % 4) - (mine % 4), (b >> 2) - (mine >> 2)));
            await ph.page.waitForTimeout(200 + 150 * t.id);
            await shot(ph.page, `pl-04-phone-${c.twist ?? c.n}`);
            if (ask.slot !== null) await up(ph, slots[s][ask.slot]);
            const id = await down(ph, list[0]);
            slots[s][ask.slot ?? slots[s].length] = id;
            puts++;
          }
          if (process.env.CANCEL && c.n === 6 && t.id === 0) {
            await ph.page.waitForTimeout(250);
            const old = pts(ph);
            ph.touches.clear();
            await ph.cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
            await ph.page.waitForTimeout(500);
            await shot(ph.page, 'pl-04-phone-broken');
            await shot(host, 'pl-04-broken');
            if (!(await state()).tables[t.id].broken) errors.push('збій не помічено');
            for (const q of old) {
              ph.touches.set(q.id, q);
              await ph.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(ph) });
            }
            await ph.page.waitForTimeout(400);
            const now = (await state()).tables[t.id];
            if (now.broken || now.out) errors.push('після збою стіл не ожив: ' + JSON.stringify(now.out));
          }
        }),
      );
      const mate = g.tables.flatMap((t) => (t.out ? [] : t.ids.map(nameOf).filter((n) => n && n !== nameOf(t.device))))[0];
      if (mate) await shot(phones[mate].page, 'pl-04-phone-mate');
    }
    if (g.phase === 'result') {
      await host.waitForTimeout(900);
      await shot(host, `pl-07-result-${g.round}`);
      await shot(vip, 'pl-07-phone');
      if (process.env.ROUNDS && g.round >= Number(process.env.ROUNDS)) break;
    }
  }
  await host.waitForTimeout(1500);
  await shot(host, 'pl-08-final');
  const done = !!process.env.ROUNDS || (await host.locator('text=Ще раз!').count()) > 0;
  const cut = await host.evaluate(() => window.__cut);
  console.log(`гравців: ${N}+${BOTS} | команд: ${calls} | пальців поставлено: ${puts} | падіння: ${JSON.stringify(why)} | фінал: ${done ? 'так' : 'НІ'}`);
  console.log('не вміщається:', tall.size ? [...tall].join(' | ') : 'усе вміщається');
  console.log(`обірвано фраз: ${cut.length}${cut.length ? ' — ' + cut.slice(0, 4).join(' | ') : ''}`);
  console.log('errors:', errors.length ? errors.join('\n') : 'none');
  const video = host.video();
  await hostCtx.close();
  if (video) await video.saveAs(`${S}/tv.webm`);
  await browser.close();
  process.exit(errors.length || !done ? 1 : 0);
})();
