// Спільний прогін для ігор з аркушем посеред ТВ («Склади казку», «Абсурдна інструкція»): лобі, телефони, верстка на кожній фазі, знімки.
// PLAYERS=2..6, BOTS=0..6 (разом 3–8), MODE=…, ADULT=1, THEME=paper|graphite|…, CALM=1, LONG=1 (найдовші тексти), W=1920 H=1080, SHOTS=1.
// Сервер: GAME_SPEED=2..4 INTRO_HOLD=off.
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const spill = (p, tv) => p.evaluate((tv) => {
  const out = [];
  const { innerWidth: W, innerHeight: H } = window;
  // Довгі списки на голосуванні телефон гортає, решта має ставати цілком
  const list = document.querySelector('[data-line], [data-step]');
  if (!list && document.documentElement.scrollHeight > H + 1) out.push(`сторінка вища на ${document.documentElement.scrollHeight - H}px`);
  if (document.documentElement.scrollWidth > W + 1) out.push('сторінка ширша за екран');
  const boxes = tv ? [...document.querySelectorAll('.sk-page, .sk-wide, .pg-card, .ab-sheet, .ab-cell')] : [];
  for (const e of document.querySelectorAll('main *')) {
    if (e.closest('svg, .sk-scroll, .pg-stamp, .ab-stamp')) continue;
    if (![...e.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim())) continue;
    if (getComputedStyle(e).webkitLineClamp !== 'none') continue;
    const r = e.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const t = e.textContent.trim().slice(0, 30);
    if (r.right > W + 2 || r.left < -2 || (tv && r.bottom > H + 2)) out.push(`за екраном «${t}» ${Math.round(r.left)},${Math.round(r.top)}–${Math.round(r.right)},${Math.round(r.bottom)}`);
    for (const b of boxes) {
      if (b === e || !b.contains(e)) continue;
      const q = b.getBoundingClientRect();
      const d = Math.max(q.top - r.top, r.bottom - q.bottom, q.left - r.left, r.right - q.right);
      if (d > 3) out.push(`за рамкою .${b.className.split(' ')[0]} «${t}» на ${Math.round(d)}px`);
    }
  }
  return [...new Set(out)].slice(0, 4);
}, tv).catch(() => []);

const has = (p, id) => p.locator(`[data-testid=${id}]`).count().catch(() => 0);
const any = (list) => list[Math.floor(Math.random() * list.length)];

/** title — назва в лобі; drive(p, ctx) — один крок телефона; need — що телефони мусять зробити хоч раз; key(g) — що вважати новим екраном */
async function run({ title, tag, drive, need, key }) {
  const S = process.argv[2] ?? require('os').tmpdir();
  const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
  const PLAYERS = Number(process.env.PLAYERS) || 3;
  const BOTS = Number(process.env.BOTS ?? 1);
  const TAG = process.env.TAG ?? tag;
  const mode = process.env.MODE ?? 'main';
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const errors = [];
  const init = (t) => localStorage.setItem('vk.theme', t);
  const calm = process.env.CALM ? { reducedMotion: 'reduce' } : {};
  const size = { width: Number(process.env.W ?? 1280), height: Number(process.env.H ?? 720) };
  const video = process.env.VIDEO ? { recordVideo: { dir: `${S}/video`, size } } : {};
  const hostCtx = await browser.newContext({ viewport: size, deviceScaleFactor: 1, ...calm, ...video });
  if (process.env.THEME) await hostCtx.addInitScript(init, process.env.THEME);
  await mockVoice(hostCtx);
  const host = await hostCtx.newPage();
  host.on('pageerror', (e) => errors.push('host: ' + e.message));
  await host.goto(`${BASE}/host`);
  await host.waitForSelector('text=Заходьте з телефонів');
  await host.mouse.click(5, 5);
  const code = await host.locator('[data-testid=room-code]').getAttribute('data-code');
  const names = ['Оля', 'Бабуся Галя', 'Довгоіменний Ко', 'Ярема', 'Марта', 'Зорян'].slice(0, PLAYERS);
  const phones = [];
  for (const [i, n] of names.entries()) {
    const small = i % 2 ? devices['iPhone 13'] : { viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
    const ctx = await browser.newContext({ ...small, ...calm });
    if (process.env.THEME) await ctx.addInitScript(init, process.env.THEME);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(n + ': ' + e.message));
    await p.goto(`${BASE}/?code=${code}`);
    await p.fill('input[autocomplete=nickname]', n);
    await p.click('text=Погнали!');
    await p.waitForSelector('text=Ти в грі!');
    phones.push(p);
  }
  for (let i = 0; i < BOTS; i++) await host.click('[data-testid=add-bot]').then(() => sleep(200));
  if (process.env.ADULT) await phones[0].locator('text=/Режим 18/').first().click().catch(() => errors.push('немає перемикача 18+'));
  await phones[0].locator(`text=${title}`).first().click();
  await phones[0].click(`[data-testid=mode-${mode}]`);
  await phones[0].click('text=Всі в зборі');

  const pub = () => host.evaluate(() => window.__gamePublic).catch(() => null);
  while (!(await pub())?.plan) await sleep(100);
  let done = false;
  const log = {};
  const drivers = phones.map(async (p, i) => {
    const mark = (k) => (log[k] = (log[k] ?? 0) + 1);
    const tap = (sel, n = 0) => p.locator(sel).nth(n).click({ timeout: 700 });
    while (!done) await drive({ p, i, mark, tap, has: (id) => has(p, id), pub, long: !!process.env.LONG }).catch(() => sleep(120));
  });
  const seen = new Set();
  const deadline = Date.now() + (Number(process.env.LIMIT) || 420) * 1000;
  while (Date.now() < deadline) {
    const g = await pub();
    if (!g) { await sleep(200); continue; }
    const k = key(g);
    if (!seen.has(k)) {
      seen.add(k);
      await sleep(g.phase === 'final' ? 4300 : 750);
      const n = String(seen.size).padStart(3, '0');
      if (process.env.SHOTS) {
        await host.screenshot({ path: `${S}/${TAG}-${n}-${k}.png` });
        await Promise.all(phones.slice(0, 2).map((p, i) => p.screenshot({ path: `${S}/${TAG}-${n}-${k}-p${i}.png` })));
      }
      // Звіряємо лише те, що стоїть: фаза могла змінитися, поки знімали
      if (g.phase !== 'final')
        for (const [who, page] of [['ТВ', host], ...phones.slice(0, 3).map((p, i) => [`телефон ${i + 1}`, p])])
          for (const s of await spill(page, page === host)) if ((await pub())?.phase === g.phase) errors.push(`${who}, ${k}: ${s}`);
    }
    if (g.phase === 'final') break;
    await sleep(50);
  }
  done = true;
  await Promise.all(drivers);
  const last = await pub();
  if (last?.phase !== 'final') errors.push(`гра не дійшла до фіналу: ${last?.phase}`);
  const place = await host.locator('body').innerText().catch(() => '');
  if (!/\d/.test(place)) errors.push('у фіналі немає балів');
  console.log(TAG, `екранів ${seen.size}`, JSON.stringify(log), '| нагороди:', (last?.awards ?? []).map((a) => a.title).join(', '));
  for (const k of need(mode)) if (!log[k]) errors.push(`телефони жодного разу: ${k}`);
  console.log('Помилки:', errors.length ? [...new Set(errors)] : 'немає');
  await hostCtx.close();
  await browser.close();
  process.exit(errors.length ? 1 : 0);
}

module.exports = { run, sleep, any };
