// Спільне для перевірок «Бліц-квізу», «Вигадай!» і «Хто смішніше?»: кімната, телефони, знімки, пошук того, що стирчить за екран.
// PLAYERS=2..8, BOTS=0..7 — боти з лобі, ADULT=1 — кімната 18+, THEME=paper|graphite|…, CALM=1 — без анімацій, SIZE=1920x1080 — розмір ТВ.
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Що стирчить за межі екрана: написи й кнопки (намальоване може виходити за край навмисно) */
const spill = (page) => page.evaluate(() => {
  const out = [];
  const { innerWidth: W, innerHeight: H } = window;
  if (document.documentElement.scrollHeight > H + 1) out.push(`сторінка вища на ${document.documentElement.scrollHeight - H}px`);
  for (const e of document.querySelectorAll('main *, .tv-stage *')) {
    if (e.closest('svg') || e.closest('[aria-hidden]') || e.closest('[data-testid=runaway]')) continue;
    const own = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (!own && e.tagName !== 'BUTTON') continue;
    const r = e.getBoundingClientRect();
    if (!r.width || !r.height || Number(getComputedStyle(e).opacity) === 0) continue;
    if (e.closest('[data-swim]')) continue;
    if (r.right > W + 2 || r.left < -2 || r.bottom > H + 2) out.push(`«${e.textContent.trim().slice(0, 30)}» ${Math.round(r.left)},${Math.round(r.top)}–${Math.round(r.right)},${Math.round(r.bottom)}`);
    // Напис, ширший за свою табличку
    if (own && e.scrollWidth > e.clientWidth + 3 && e.clientWidth > 0 && getComputedStyle(e).textOverflow !== 'ellipsis' && getComputedStyle(e).display !== 'inline') out.push(`«${e.textContent.trim().slice(0, 30)}» ширше за рамку на ${e.scrollWidth - e.clientWidth}px`);
  }
  // Табличка, вужча чи нижча за власний текст
  for (const e of document.querySelectorAll('[data-fit]')) {
    // data-fit="text": у рамки є хвостик, тож міряємо сам текст
    const h = e.dataset.fit === 'text' ? e.firstElementChild.offsetHeight : e.scrollHeight;
    if (h > e.clientHeight + 7) out.push(`«${e.textContent.trim().slice(0, 30)}» вище за рамку на ${h - e.clientHeight}px`);
  }
  return [...new Set(out)].slice(0, 5);
}).catch(() => []);

/** play({ tag, title, names, tick }) — заводить кімнату й кличе tick({ g, host, phones, shot, log }), доки не настане фінал */
exports.play = async function play({ tag, title, min = 2, tick, minutes = 6 }) {
  const PLAYERS = Number(process.env.PLAYERS) || Math.max(min, 3);
  const BOTS = Number(process.env.BOTS ?? 0);
  const TAG = process.env.TAG ?? tag;
  const browser = await chromium.launch();
  const errors = [];
  const init = (t) => localStorage.setItem('vk.theme', t);
  const calm = process.env.CALM ? { reducedMotion: 'reduce' } : {};
  const [width, height] = (process.env.SIZE ?? '1280x720').split('x').map(Number);
  const hostCtx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, ...calm, ...(process.env.VIDEO ? { recordVideo: { dir: S, size: { width, height } } } : {}) });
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
  const phones = [await join(names[0], 0)];
  phones.push(...(await Promise.all(names.slice(1).map((n, i) => join(n, i + 1)))));
  for (let i = 0; i < BOTS; i++) await host.click('[data-testid=add-bot]').then(() => sleep(200));
  if (process.env.ADULT) await phones[0].locator('text=/Режим 18/').click();
  await phones[0].locator(`text=/^${title.replace(/[?!]/g, '\\$&')}$/`).first().click();
  await phones[0].click('text=Всі в зборі');

  const log = { shots: new Set(), spills: new Map(), phases: new Map() };
  /** Знімок ТВ (і телефонів, коли просять) — один на назву */
  const shot = async (name, ...pages) => {
    const key = name + (pages.length ? '-ph' : '');
    if (log.shots.has(key)) return;
    log.shots.add(key);
    if (!pages.length) await host.screenshot({ path: `${S}/${TAG}-${name}.png` });
    for (const [i, p] of pages.entries()) await p.screenshot({ path: `${S}/${TAG}-${name}-ph${i}.png` });
  };
  const pub = () => host.evaluate(() => window.__gamePublic).catch(() => null);
  const t0 = Date.now();
  let last = '';
  while (Date.now() - t0 < minutes * 60_000) {
    const g = await pub();
    if (g?.phase === 'final') break;
    if (g?.phase) {
      if (g.phase !== last) log.phases.set(g.phase, (log.phases.get(g.phase) ?? 0) + 1);
      last = g.phase;
      await tick({ g, host, phones, names, shot, log, sleep });
      for (const [who, p] of [['ТВ', host], ['тел', phones[0]], ['тел360', phones[1]]]) for (const s of await spill(p)) if (!log.spills.has(`${who} ${s}`)) {
        log.spills.set(`${who} ${s}`, g.phase);
        if (log.spills.size < 12) await p.screenshot({ path: `${S}/${TAG}-spill-${log.spills.size}.png` });
      }
    }
    await sleep(40);
  }
  const ended = (await pub())?.phase === 'final';
  await sleep(2500);
  if (ended) { await shot('final'); await shot('final', phones[0]); }
  const run = await host.evaluate(() => ({ cut: window.__cut, spoken: window.__spoken })).catch(() => ({ cut: [], spoken: [] }));
  console.log(`${TAG}: ${ended ? 'фінал' : 'НЕ ДІЙШЛО ДО ФІНАЛУ'} за ${Math.round((Date.now() - t0) / 1000)} с; фази: ${[...log.phases].map(([k, n]) => `${k}×${n}`).join(' ')}`);
  console.log('помилки:', errors.length ? errors : 'немає');
  console.log('стирчить:', log.spills.size ? [...log.spills].map(([k, p]) => `${p}: ${k}`) : 'нічого');
  console.log(`реплік: ${run.spoken?.length}, обірвано: ${run.cut?.length}`, run.cut?.slice(0, 6));
  if (process.env.LINES) for (const l of run.spoken) console.log('  — ' + l);
  await hostCtx.close();
  await browser.close();
  return { ended, errors };
};
