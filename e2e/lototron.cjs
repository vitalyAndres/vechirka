// «Лототрон»: ТВ + телефони. Телефони обирають жолоб, ставлять деталі, гупають по автомату; перевірка країв екрана й фінал.
// PLAYERS=2..8, BOTS=…, MODE=five|quick|mess, THEME=…, CALM=1, SIZE=1920x1080, SHOTS=1, LAZY=1 — один телефон мовчить, VIDEO=1 — запис ТВ,
// SPOKEN=1 — що сказав ведучий. Сервер: GAME_SPEED=2..3, LOTOTRON_PARTS=glue,dice, LOTOTRON_EVENTS=walk,gold.
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const PLAYERS = Number(process.env.PLAYERS) || 3;
const TAG = process.env.TAG ?? 'lototron';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const spill = (page) => page.evaluate(() => {
  const out = [];
  const { innerWidth: W, innerHeight: H } = window;
  const tv = !!document.querySelector('[data-testid=lototron]');
  const phone = document.querySelector('[data-testid=lt-build], [data-testid=lt-drop], [data-testid=lt-wait]');
  if ((tv || phone) && document.documentElement.scrollHeight > H + 1) out.push(`сторінка вища на ${document.documentElement.scrollHeight - H}px`);
  if (document.documentElement.scrollWidth > W + 1) out.push(`сторінка ширша на ${document.documentElement.scrollWidth - W}px`);
  for (const e of document.querySelectorAll('[data-testid=lototron] *, [data-testid=lt-build] *, [data-testid=lt-drop] *, [data-testid=lt-wait] *')) {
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
  await vip.locator('text=Лототрон').first().click();
  await vip.click(`[data-testid=mode-${process.env.MODE ?? 'five'}]`);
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
        if (await p.locator('[data-testid=lt-build]').count()) {
          const ready = p.locator('[data-testid=lt-ready]');
          const text = await ready.innerText(quiet);
          await shot('build');
          if (process.env.LAZY && i === 1) {
            // мовчить
          } else if (/Торкнися|Постав деталі/.test(text)) {
            await p.locator(`[data-testid=lt-slot-${Math.floor(Math.random() * 7)}]`).click(quiet);
            const cards = p.locator('[data-testid=lt-card][data-placed=false]');
            await cards.nth(Math.floor(Math.random() * (await cards.count()))).click(quiet);
            await p.locator(`[data-testid=lt-spot-${Math.floor(Math.random() * 16)}]`).click({ ...quiet, force: true });
            bump('поставлено');
            await sleep(150);
          } else if (text.includes('Готово')) {
            await shot('placed');
            await ready.click(quiet);
            bump('готово');
          } else await shot('ready');
        } else if (await p.locator('[data-testid=lt-drop]').count()) {
          const l = p.locator(`[data-testid=lt-nudge-${Math.random() < 0.5 ? 'l' : 'r'}]`);
          if (await l.count()) {
            await shot('drop');
            if (Math.random() < 0.12) {
              await l.dispatchEvent('pointerdown', {}, quiet);
              bump('гупнуто');
            }
          } else await shot('nudged');
        } else if (await p.locator('[data-testid=lt-wait]').count()) await shot((await pub())?.phase ?? 'wait');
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
  let maxBalls = 0;
  let lastFrame = 0;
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
      await sleep(g.phase === 'intro' ? 1500 : g.phase === 'drop' ? 2600 : 450);
      if (process.env.SHOTS || g.phase === 'final') await host.screenshot({ path: `${S}/${TAG}-${key}.png` });
      if (g.phase === 'reveal') console.log('залп', g.round, g.event ?? '—', g.parts.map((p) => p.kind).join(','), g.bumped.length ? `зіткнень ${g.bumped.length}` : '');
      if (g.phase === 'roundEnd') console.log('  бали', g.result.map((r) => r.score).join(' '));
    }
    if (g.phase === 'drop') {
      const f = await host.evaluate(() => ({ n: window.__lototron?.b.length ?? 0, t: window.__lototron?.t ?? 0 }));
      maxBalls = Math.max(maxBalls, f.n);
      if (f.t !== lastFrame) bump('кадрів');
      lastFrame = f.t;
    }
    if (g.phase === 'reveal' && process.env.SHOTS && !log[`rev${g.round}`]) {
      log[`rev${g.round}`] = 1;
      await sleep(900);
      await host.screenshot({ path: `${S}/${TAG}-${key}-b.png` });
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
  console.log('найбільше кульок', maxBalls, JSON.stringify(log));
  console.log(errors.length ? 'ПОМИЛКИ:\n' + errors.join('\n') : 'без помилок');
  process.exit(errors.length ? 1 : 0);
})();
