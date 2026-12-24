// «Тоталізатор»: ТВ + телефони. Телефони ставлять квитки, підкидають речі на арену; перевірка країв екрана й фінал.
// PLAYERS=2..8, BOTS=…, MODE=evening|quick|rigged, THEME=…, CALM=1, SIZE=1920x1080, SHOTS=1, LAZY=1 — один телефон мовчить, VIDEO=1 — запис ТВ,
// SPOKEN=1 — що сказав ведучий. Сервер: GAME_SPEED=2..3, TOTE_ITEMS=can,oil, TOTE_ARENAS=pit,wheel, TOTE_BOTS=ram,plug,pea,top.
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const PLAYERS = Number(process.env.PLAYERS) || 3;
const TAG = process.env.TAG ?? 'tote';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const spill = (page) => page.evaluate(() => {
  const out = [];
  const { innerWidth: W, innerHeight: H } = window;
  const tv = !!document.querySelector('[data-testid=tote]');
  const phone = document.querySelector('[data-testid=tt-bet], [data-testid=tt-fight], [data-testid=tt-pocket], [data-testid=tt-result]');
  if ((tv || phone) && document.documentElement.scrollHeight > H + 1) out.push(`сторінка вища на ${document.documentElement.scrollHeight - H}px`);
  if (document.documentElement.scrollWidth > W + 1) out.push(`сторінка ширша на ${document.documentElement.scrollWidth - W}px`);
  for (const e of document.querySelectorAll('[data-testid=tote] *, [data-testid=tt-bet] *, [data-testid=tt-fight] *, [data-testid=tt-pocket] *, [data-testid=tt-result] *')) {
    if (e.closest('svg') || e.children.length || !e.textContent.trim()) continue;
    const r = e.getBoundingClientRect();
    if (!r.width) continue;
    if (r.right > W + 2 || r.left < -2 || r.bottom > H + 2) out.push(`«${e.textContent.trim().slice(0, 30)}» до ${Math.round(r.right)},${Math.round(r.bottom)}`);
  }
  return [...new Set(out)].slice(0, 4);
}).catch(() => []);

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const init = (t) => localStorage.setItem('vk.theme', t);
  const calm = process.env.CALM ? { reducedMotion: 'reduce' } : {};
  const [width, height] = (process.env.SIZE ?? '1280x720').split('x').map(Number);
  const hostCtx = await browser.newContext({ viewport: { width, height }, ...calm, ...(process.env.VIDEO ? { recordVideo: { dir: S, size: { width, height } } } : {}) });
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
  for (let i = 0; i < Number(process.env.BOTS ?? 0); i++) {
    await host.click('[data-testid=add-bot]');
    await sleep(250);
  }
  const vip = phones[0];
  await vip.locator('text=Тоталізатор').first().click();
  await vip.click(`[data-testid=mode-${process.env.MODE ?? 'evening'}]`);
  await vip.click('text=Всі в зборі');

  const pub = () => host.evaluate(() => window.__gamePublic).catch(() => null);
  const log = {};
  const bump = (k) => (log[k] = (log[k] ?? 0) + 1);
  let done = false;
  const quiet = { timeout: 600 };
  const drivers = phones.map(async (p, i) => {
    const seen = {};
    const shot = async (k) => { if (process.env.SHOTS && i < 2 && !seen[k]) { seen[k] = 1; await p.screenshot({ path: `${S}/${TAG}-${k}-p${i}.png` }); } };
    while (!done) {
      try {
        const g = await pub();
        if (await p.locator('[data-testid=tt-bet]').count()) {
          const ready = p.locator('[data-testid=tt-ready]');
          const text = await ready.innerText(quiet);
          await shot('bet');
          if (process.env.LAZY && i === 1) {
            // мовчить
          } else if (text.includes('Розклади')) {
            const n = Math.floor(Math.random() * 4);
            await p.locator(Math.random() < 0.5 ? `[data-testid=tt-plus-${n}]` : `[data-testid=tt-bot-${n}]`).click(quiet);
            bump('квитків');
          } else if (text.includes('Здати')) {
            await shot('placed');
            await sleep(500);
            await ready.click(quiet);
            bump('здано');
          } else await shot('ready');
        } else if (await p.locator('[data-testid=tt-fight]').count()) {
          await shot(g?.phase === 'fight' ? 'fight' : 'closed');
          if (g?.phase === 'fight' && !(process.env.LAZY && i === 1) && Math.random() < 0.12) {
            const items = p.locator('[data-testid=tt-item]');
            const n = await items.count();
            if (n) {
              await items.nth(Math.floor(Math.random() * n)).click(quiet);
              const box = await p.locator('[data-testid=tt-map]').boundingBox();
              await p.touchscreen.tap(box.x + box.width * (0.15 + Math.random() * 0.7), box.y + box.height * (0.15 + Math.random() * 0.7));
              bump('кидків');
              await sleep(200);
              await shot('tossed');
            } else await shot('empty');
          }
        } else if (await p.locator('[data-testid=tt-pocket]').count()) await shot(g?.phase ?? 'pocket');
        else if (await p.locator('[data-testid=tt-result]').count()) await shot('result');
        const bad = await spill(p);
        if (bad.length && !seen[bad[0]]) {
          seen[bad[0]] = 1;
          errors.push(`${names[i]}: ${bad.join('; ')}`);
          await p.screenshot({ path: `${S}/${TAG}-bad-p${i}-${Object.keys(seen).length}.png` });
        }
      } catch {}
      await sleep(250);
    }
  });

  let prev = '';
  let lastFrame = 0;
  let tossed = 0;
  let shots = 0;
  const deadline = Date.now() + 560_000;
  while (Date.now() < deadline) {
    const g = await pub();
    if (!g) {
      await sleep(200);
      continue;
    }
    const key = `${g.round}-${g.phase}`;
    if (key !== prev) {
      prev = key;
      shots = 0;
      await sleep(g.phase === 'intro' ? 1500 : g.phase === 'roundIntro' ? 2600 : 600);
      if (process.env.SHOTS || g.phase === 'final') await host.screenshot({ path: `${S}/${TAG}-${key}.png` });
      if (g.phase === 'ready') console.log('бій', g.round, g.arena, g.fighters.map((f) => `${f.bot} ×${f.odds} [${f.tickets}]`).join(', '));
      if (g.phase === 'roundEnd') console.log('  перемога', g.fighters.find((f) => f.place === 1)?.bot, 'речей', tossed, 'бали', g.result.map((r) => r.points).join(' '));
      tossed = 0;
    }
    if (g.phase === 'fight') {
      tossed = g.tossed;
      const t = await host.evaluate(() => window.__tote?.t ?? 0);
      if (t !== lastFrame) bump('кадрів');
      lastFrame = t;
      if (process.env.SHOTS && shots < 5 && Math.random() < 0.09) await host.screenshot({ path: `${S}/${TAG}-${key}-${++shots}.png` });
    }
    const bad = g.phase === 'final' ? [] : await spill(host);
    if (bad.length && !log[bad[0]]) {
      log[bad[0]] = 1;
      errors.push(`ТВ ${key}: ${bad.join('; ')}`);
      await host.screenshot({ path: `${S}/${TAG}-bad-${key}.png` });
    }
    if (g.phase === 'final') break;
    await sleep(120);
  }
  const g = await pub();
  if (g?.phase !== 'final') errors.push(`до фіналу не дійшли: ${g?.phase}`);
  else {
    await sleep(3500);
    await host.screenshot({ path: `${S}/${TAG}-final.png` });
    await vip.screenshot({ path: `${S}/${TAG}-final-p0.png` });
  }
  done = true;
  await Promise.all(drivers);
  if (process.env.SPOKEN) console.log((await host.evaluate(() => window.__spoken ?? [])).map((s) => (typeof s === 'string' ? s : s.text)).join('\n'));
  await hostCtx.close();
  await browser.close();
  if (!lastFrame) errors.push('на ТВ не прийшло жодного кадру бою');
  console.log(JSON.stringify(log));
  console.log(errors.length ? 'ПОМИЛКИ:\n' + errors.join('\n') : 'без помилок');
  process.exit(errors.length ? 1 : 0);
})();
