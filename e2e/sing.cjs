// «Ду ю сінг інгліш?»: ТВ + телефони. Телефони вгадують (латиницею й кирилицею), помиляються, називають виконавців, просять далі,
// співають і ставлять оцінки. Перевіряє, що до відповіді назви в спільному стані нема, а верстка влазить.
// PLAYERS=2..6, BOTS=0..6 (разом до 8), MODE=full|short|en|uk, THEME=paper|graphite|…, CALM=1, W=1920 H=1080, SHOTS=1.
// Сервер: GAME_SPEED=2.5 INTRO_HOLD=off — швидка гра.
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const PLAYERS = Number(process.env.PLAYERS) || 3;
const BOTS = Number(process.env.BOTS ?? 2);
const TAG = process.env.TAG ?? 'sing';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const T = { timeout: 700 };

const spill = (p) => p.evaluate(() => {
  const out = [];
  const { innerWidth: W, innerHeight: H } = window;
  if (document.documentElement.scrollHeight > H + 1) out.push(`сторінка вища на ${document.documentElement.scrollHeight - H}px`);
  for (const e of document.querySelectorAll('main *, [data-testid]')) {
    const r = e.getBoundingClientRect();
    if (!r.width || !r.height || getComputedStyle(e).position === 'fixed') continue;
    if (e.children.length || !e.textContent.trim()) { if (e.tagName !== 'BUTTON') continue; }
    if (r.right > W + 2 || r.left < -2 || r.bottom > H + 2) out.push(`«${e.textContent.trim().slice(0, 30)}» ${Math.round(r.left)},${Math.round(r.top)}–${Math.round(r.right)},${Math.round(r.bottom)}`);
  }
  return [...new Set(out)].slice(0, 4);
}).catch(() => []);

const has = (p, id) => p.locator(`[data-testid=${id}]`).count().catch(() => 0);
const any = (list) => list[Math.floor(Math.random() * list.length)];
const WRONG = ['Пісня про мого сусіда', 'Despacito', 'Ой мороз мороз', 'Щось на літеру Ф', 'Та знаю я її, на весіллі грали тричі поспіль'];
/** Відповіді беремо просто з файла пісень: рядок на екрані → назва */
const SONGS = require('fs').readFileSync(`${__dirname}/../apps/server/src/games/sing/songs.ts`, 'utf8').split(/^  (?=(?:en|uk)\()/m).slice(1).map((t) => ({ t, title: t.match(/^\w+\("\w+", "([^"]+)"/)[1], by: t.match(/^\w+\("\w+", "[^"]+", "([^"]*)"/)[1] }));
const find = (line) => SONGS.find((s) => s.t.includes(JSON.stringify(line)));

/** Один крок телефона: що на екрані, те й тиснемо */
async function drive(p, log, i, pub) {
  if (await has(p, 'sing-go')) {
    if (Math.random() < 0.25) return p.click('[data-testid=sing-go]', T).then(() => log.sings++);
    return sleep(500);
  }
  if (await has(p, 'sing-enough')) {
    await sleep(1800);
    return p.locator('[data-testid=sing-enough]:enabled').click(T).then(() => log.enough++);
  }
  if (await has(p, 'sing-grades')) {
    if (await p.locator('[data-testid=sing-grades] [aria-pressed=true]').count()) return sleep(200);
    return p.locator(`[data-testid=sing-grade-${any([0, 1, 2, 3])}]:enabled`).click(T).then(() => log.grades++);
  }
  if (await has(p, 'sing-input')) {
    const g = await pub();
    const s = g?.lines?.[0] && find(g.lines[0]);
    if (!s || g.phase !== 'song') return sleep(200);
    const naming = (await p.locator('[data-testid=sing-input]').getAttribute('placeholder', T)) === 'Виконавець';
    const r = Math.random();
    if (r < 0.25 && (await p.locator('[data-testid=sing-next]:enabled').count())) return p.click('[data-testid=sing-next]', T).then(() => log.next++);
    const text = naming ? s.by : r < 0.55 ? any(WRONG) : s.title;
    await p.locator('[data-testid=sing-input]').fill('', T);
    await p.locator('[data-testid=sing-input]').pressSequentially(text, { delay: 12, timeout: 2500 });
    await p.locator('[data-testid=sing-send]:enabled').click(T);
    log[naming ? 'by' : text === s.title ? 'right' : 'wrong']++;
    return sleep(500 + Math.random() * 1500);
  }
  return sleep(150);
}

(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const errors = [];
  const init = (t) => localStorage.setItem('vk.theme', t);
  const calm = process.env.CALM ? { reducedMotion: 'reduce' } : {};
  const hostCtx = await browser.newContext({ viewport: { width: Number(process.env.W ?? 1280), height: Number(process.env.H ?? 720) }, deviceScaleFactor: 1, ...calm });
  if (process.env.THEME) await hostCtx.addInitScript(init, process.env.THEME);
  await mockVoice(hostCtx);
  const host = await hostCtx.newPage();
  host.on('pageerror', (e) => errors.push('host: ' + e.message));
  await host.goto(`${BASE}/host`);
  await host.waitForSelector('text=Заходьте з телефонів');
  await host.mouse.click(5, 5);
  const code = await host.locator('[data-testid=room-code]').getAttribute('data-code');
  const join = async (n, i) => {
    const small = i % 2 ? devices['iPhone 13'] : { viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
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
  const names = ['Оля', 'Бабуся Галя', 'Довгоіменний Ко', 'Ярема', 'Марта', 'Зорян'].slice(0, PLAYERS);
  const phones = [];
  for (const [i, n] of names.entries()) phones.push(await join(n, i));
  for (let i = 0; i < BOTS; i++) await host.click('[data-testid=add-bot]').then(() => sleep(200));
  if (process.env.SHOTS) await host.screenshot({ path: `${S}/${TAG}-00-лобі.png` });
  await phones[0].locator('text=Ду ю сінг інгліш?').first().click();
  await phones[0].click(`[data-testid=mode-${process.env.MODE ?? 'full'}]`);
  await phones[0].click('text=Всі в зборі');

  const pub = () => host.evaluate(() => window.__gamePublic).catch(() => null);
  while (!(await pub())?.order) await sleep(100);
  let done = false;
  const log = { right: 0, wrong: 0, by: 0, next: 0, sings: 0, enough: 0, grades: 0 };
  const drivers = phones.map(async (p, i) => {
    while (!done) await drive(p, log, i, pub).catch(() => sleep(150));
  });
  const seen = new Set();
  const results = [];
  const deadline = Date.now() + (Number(process.env.LIMIT) || 300) * 1000;
  while (Date.now() < deadline) {
    const g = await pub();
    if (!g) { await sleep(200); continue; }
    if (g.phase === 'song' && (g.answer || g.wrong.length || JSON.stringify(g).includes(`"${find(g.lines[0])?.title}"`))) errors.push('назву видно до відповіді');
    if (g.phase === 'song' && !find(g.lines[0])) errors.push('невідома пісня');
    const key = `${g.actNo}-${g.song}-${g.phase}${g.phase === 'song' ? `-${g.step}` : ''}`;
    if (!seen.has(key)) {
      seen.add(key);
      await sleep(g.phase === 'song' ? 1400 : g.phase === 'intro' ? 5600 : g.phase === 'final' ? 4300 : 1000);
      const n = String(seen.size).padStart(2, '0');
      if (process.env.SHOTS) {
        await host.screenshot({ path: `${S}/${TAG}-${n}-${key}.png` });
        await Promise.all(phones.slice(0, 2).map((p, i) => p.screenshot({ path: `${S}/${TAG}-${n}-${key}-p${i}.png` })));
      }
      for (const [who, page] of [['ТВ', host], ...(g.phase === 'final' ? [] : phones).slice(0, 4).map((p, i) => [`телефон ${i + 1}`, p])])
        for (const s of await spill(page)) if ((await pub())?.phase === g.phase) errors.push(`${who}, ${key}: ${s}`);
    }
    if (g.phase === 'reveal' && results.length < g.song) results.push(`${g.answer.title}: ${g.hits.length}`);
    if (g.phase === 'final') break;
    await sleep(60);
  }
  done = true;
  await Promise.all(drivers);
  const last = await pub();
  if (last?.phase !== 'final') errors.push(`гра не дійшла до фіналу: ${last?.phase}`);
  else if (results.length !== last.songs) errors.push(`пісень ${results.length} з ${last.songs}`);
  console.log(TAG, results.join('; '), '|', JSON.stringify(log), '| нагороди:', last?.awards?.map((x) => x.title).join(', '));
  for (const k of ['right', 'wrong', 'by', 'next', 'grades', 'sings']) if (!log[k]) errors.push(`телефони жодного разу: ${k}`);
  console.log('Помилки:', errors.length ? [...new Set(errors)] : 'немає');
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
