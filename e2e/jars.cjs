// «Закрутки»: ТВ + телефони. Пальці ставлять банки, обирають смак, беруть, кричать «Остання!» і ловлять мовчунів.
// Перевіряє, що нічого не вилазить за екран і що вся полиця вміщається на телефоні без гортання.
// PLAYERS=2..8, BOTS=0..7 — боти з лобі, MODE=main|calm|wild, ADULT=1 — кімната 18+, THEME=paper|graphite|…, CALM=1 — без анімацій,
// SHOTS=1 — знімки, SIZE=1920x1080 — розмір ТВ, HOARD=1 — телефони лише беруть, щоб полиця розрослась. Сервер: GAME_SPEED=3, INTRO_HOLD=off.
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const PLAYERS = Number(process.env.PLAYERS) || 2;
const BOTS = Number(process.env.BOTS ?? 0);
const TAG = process.env.TAG ?? 'jars';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function drive(p, log, i) {
  const hit = async (sel, key) => {
    const b = p.locator(sel);
    if (!(await b.count())) return false;
    await b.first().click({ timeout: 400 }).then(() => (log[key] = (log[key] ?? 0) + 1), () => {});
    return true;
  };
  const step = await p.locator('[data-testid=jars-phone]').getAttribute('data-step', { timeout: 300 }).catch(() => null);
  if (process.env.SHOTS && (step === 'shout' || step === 'catch') && !log[`shot-${step}`]) { log[`shot-${step}`] = 1; await p.screenshot({ path: `${S}/${TAG}-${step}.png` }); }
  if (step === 'shout') { if (Math.random() < 0.6) { await hit('[data-testid=jars-shout]', 'shout'); } else await sleep(900); return; }
  if (step === 'catch') { await hit('[data-testid=jars-catch]', 'catch'); return; }
  if (await p.locator('[data-testid=jars-tastes]').count()) {
    if (process.env.SHOTS && !log.tastes) await p.screenshot({ path: `${S}/${TAG}-tastes.png` });
    await p.locator('[data-testid=jars-tastes] button').nth(Math.floor(Math.random() * 4)).click({ timeout: 400 }).catch(() => {});
    log.tastes = (log.tastes ?? 0) + 1;
    return sleep(150);
  }
  if (await hit('[data-testid=jars-hand] button[data-jump]', 'jump')) return sleep(100);
  // Полиця має вміщатись уся
  const hand = await p.evaluate(() => {
    const h = document.querySelector('[data-testid=jars-hand]');
    if (!h) return null;
    const b = h.parentElement.getBoundingClientRect();
    const rs = [...h.children].map((x) => x.getBoundingClientRect());
    return { n: rs.length, w: Math.round(rs[0]?.width ?? 0), over: Math.round(Math.max(...rs.map((r) => Math.max(r.bottom - b.bottom, r.right - b.right, b.left - r.left)))) };
  }).catch(() => null);
  if (hand) {
    if (hand.n > (log.most ?? 0)) { log.most = hand.n; log.jarW = hand.w; if (process.env.SHOTS && hand.n > 12) await p.screenshot({ path: `${S}/${TAG}-most${i}.png` }); }
    if (hand.over > 2) log.cut = `${hand.n} банок, стирчить на ${hand.over}px`;
  }
  if (step === 'move' || step === 'drawn' || step === 'answer') {
    if (process.env.SHOTS && step !== 'move' && !log[`shot-${step}`]) { log[`shot-${step}`] = 1; await p.screenshot({ path: `${S}/${TAG}-${step}.png` }); }
    if ((process.env.HOARD && i === 1) || !(await hit('[data-testid=jars-hand] button[data-can=true]', 'play'))) await hit('[data-testid=jars-take]', 'take');
  }
  return sleep(120);
}

/** Що стирчить за межі екрана чи обрізане */
const spill = (page) => page.evaluate(() => {
  const out = [];
  const { innerWidth: W, innerHeight: H } = window;
  if (document.documentElement.scrollHeight > H + 1) out.push(`сторінка вища на ${document.documentElement.scrollHeight - H}px`);
  for (const e of document.querySelectorAll('main *, [data-testid]')) {
    const r = e.getBoundingClientRect();
    if (!r.width || !r.height || getComputedStyle(e).position === 'fixed' || e.closest('svg')) continue;
    if (e.children.length || !e.textContent.trim()) { if (e.tagName !== 'BUTTON') continue; }
    if (r.right > W + 2 || r.left < -2 || r.bottom > H + 2) out.push(`«${e.textContent.trim().slice(0, 30)}» ${Math.round(r.left)},${Math.round(r.top)}–${Math.round(r.right)},${Math.round(r.bottom)}`);
  }
  // Полиці не мають налазити одна на одну й на напис угорі
  const box = [...document.querySelectorAll('[data-testid=jars-shelf]')].map((e) => e.getBoundingClientRect());
  for (let i = 0; i < box.length; i++) for (let j = i + 1; j < box.length; j++) if (box[i].left < box[j].right && box[j].left < box[i].right && box[i].top < box[j].bottom - 2 && box[j].top < box[i].bottom - 2) out.push(`полиці ${i} і ${j} налазять`);
  const cap = document.querySelector('[data-testid=jars-caption]')?.getBoundingClientRect();
  if (cap) for (const b of box) if (cap.left < b.right && cap.right > b.left && cap.top < b.bottom && cap.bottom > b.top) out.push('напис налазить на полицю');
  return [...new Set(out)].slice(0, 4);
}).catch(() => []);

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const init = (t) => localStorage.setItem('vk.theme', t);
  const calm = process.env.CALM ? { reducedMotion: 'reduce' } : {};
  const [width, height] = (process.env.SIZE ?? '1280x720').split('x').map(Number);
  const hostCtx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, ...calm });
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
  const names = ['Оля', 'Довгоіменний Ко', 'Марта', 'Ярема', 'Бабуся Галя', 'Зорян', 'Квітка', 'Петро'].slice(0, PLAYERS);
  // Перший — VIP, тож заходить сам; решта гуртом
  const phones = [await join(names[0], 0)];
  phones.push(...(await Promise.all(names.slice(1).map((n, i) => join(n, i + 1)))));
  for (let i = 0; i < BOTS; i++) await host.click('[data-testid=add-bot]').then(() => sleep(200));
  if (process.env.ADULT) await phones[0].locator('text=/Режим 18/').click();
  await phones[0].locator('text=/^Закрутки$/').first().click();
  await phones[0].click(`[data-testid=mode-${process.env.MODE ?? 'main'}]`);
  await phones[0].click('text=Всі в зборі');

  const pub = () => host.evaluate(() => window.__gamePublic).catch(() => null);
  while (!(await pub())?.seats) await sleep(100);
  let done = false;
  const log = {};
  const drivers = phones.map(async (p, i) => {
    while (!done) await drive(p, log, i).catch(() => sleep(200));
  });
  const seen = new Set();
  const kinds = {};
  let lastN = 0;
  const deadline = Date.now() + (Number(process.env.LIMIT) || 540) * 1000;
  let g;
  while (Date.now() < deadline) {
    g = await pub();
    if (!g) { await sleep(200); continue; }
    if (g.event && g.event.n !== lastN) { lastN = g.event.n; const k = g.event.jump ? 'jump' : g.event.kind; kinds[k] = (kinds[k] ?? 0) + 1; }
    // Знімок — на кожну фазу, а посеред раунду — на борг, пізні ходи й кожну примху
    const key = `${g.round}-${g.phase}-${g.phase === 'play' ? `${Math.floor(lastN / 14)}${g.owed ? 'owed' : ''}${g.hurry ? 'hurry' : ''}` : (g.gran?.mood ?? '')}`;
    if (!seen.has(key)) {
      seen.add(key);
      await sleep(g.phase === 'intro' ? Number(process.env.INTRO_WAIT ?? 4600) : g.phase === 'shout' ? 250 : g.phase === 'gran' ? 900 : g.phase === 'deal' ? 900 : 500);
      const n = String(seen.size).padStart(2, '0');
      if (process.env.SHOTS) {
        await host.screenshot({ path: `${S}/${TAG}-${n}-${g.phase}.png` });
        for (const [k, p] of phones.slice(0, 2).entries()) await p.screenshot({ path: `${S}/${TAG}-${n}-${g.phase}-p${k}.png` });
      }
      // Фінал спільний для всіх ігор і на телефоні гортається
      for (const [who, page] of [['ТВ', host], ...(g.phase === 'final' ? [] : phones).slice(0, 2).map((p, i) => [`телефон ${i + 1}`, p])])
        for (const s of (await spill(page)).length ? (await sleep(600), await spill(page)) : []) if ((await pub())?.phase !== 'final') errors.push(`${who}, ${key}: ${s}`);
    }
    if (g.phase === 'final') break;
    await sleep(100);
  }
  done = true;
  await Promise.all(drivers);
  console.log(TAG, 'подій:', lastN, JSON.stringify(kinds), '| телефони:', JSON.stringify(log), '| нагороди:', g?.awards?.map((a) => a.title).join(', '));
  if (log.cut) errors.push('полиця не вміщається: ' + log.cut);
  if (g?.phase !== 'final') errors.push('гра не дійшла до фіналу');
  if (!log.play || !log.take) errors.push('телефони не ходили');
  console.log('Помилки:', errors.length ? errors : 'немає');
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
