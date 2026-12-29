// «Екскурсія з підставою»: ТВ + телефони. Телефони самі обирають експонат, міняють слово, питають наосліп, позначають сказане,
// б'ють тривогу, вписують здогадки з клавіатури, плескають і заперечують. Перевіряє, що таємні слова не потрапляють у спільний стан до викриття.
// PLAYERS=3..6, BOTS=0..7 (разом до 10), MODE=short|full|teams|duo, THEME=paper|graphite|…, CALM=1, W=1920 H=1080, SHOTS=1, LOBBY=1 — глянути ще й на лобі після гри.
// Сервер: GAME_SPEED=3 INTRO_HOLD=off — швидка гра. Викриття цілком видно на GAME_SPEED=1.7 з CHECK_MS=4600.
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const PLAYERS = Number(process.env.PLAYERS) || 3;
const BOTS = Number(process.env.BOTS ?? 2);
const TAG = process.env.TAG ?? 'tour';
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

/** Що звучало в поточній залі: телефони «чують» слова, які бачить гід */
let heard = [];
const NOISE = ['бегемот', 'люстра', 'якийсь чемодан', 'парасольки', 'борщ'];

/** Один крок телефона: що на екрані, те й тиснемо */
async function drive(p, log) {
  if (await has(p, 'tour-team')) {
    if (Math.random() < 0.25) await p.click('[data-testid=tour-team-swap]', T).then(() => log.teamSwaps++);
    return sleep(900);
  }
  if (await has(p, 'tour-ready')) {
    if ((await has(p, 'tour-other')) && Math.random() < 0.3) return p.click('[data-testid=tour-other]', T).then(() => log.other++);
    if (await has(p, 'tour-swap')) {
      await p.click('[data-testid=tour-swap]', T);
      return p.locator('[data-testid=tour-secret]').last().click(T).then(() => log.swaps++);
    }
    await sleep(900);
    return p.click('[data-testid=tour-go]', T).then(() => log.ready++);
  }
  if (await has(p, 'tour-ask')) {
    if (await has(p, 'tour-asked-ok')) return sleep(300);
    if (Math.random() < 0.4) {
      await p.fill('[data-testid=tour-own]', 'А чому воно на мене так дивиться, і де тут буфет?', T);
      return p.click('text=Спитати', T).then(() => log.own++);
    }
    return any(await p.locator('[data-testid=tour-question-option]').all()).click(T).then(() => log.asks++);
  }
  if (await has(p, 'tour-help')) {
    await sleep(1500);
    const left = await p.locator('[data-testid^=tour-say][aria-pressed=false]').all();
    return left.length > 1 ? any(left).click(T).then(() => log.helps++) : undefined;
  }
  if (await has(p, 'tour-speak')) {
    await sleep(700);
    heard = await p.locator('[data-testid^=tour-say]').allInnerTexts();
    const left = await p.locator('[data-testid^=tour-say][aria-pressed=false]').all();
    if (left.length > 1) return any(left).click(T).then(() => log.said++);
    if (await p.locator('[data-testid=tour-end]:enabled').count()) return sleep(2500).then(() => p.click('[data-testid=tour-end]', T)).then(() => log.ends++);
    return;
  }
  if (await has(p, 'tour-listen')) {
    await sleep(900 + Math.random() * 3000);
    return p.locator('[data-testid=tour-alarm]:enabled').click(T).then(() => log.alarms++);
  }
  if (await has(p, 'tour-guess')) {
    if ((await p.getAttribute('[data-testid=tour-lock]', 'data-on', T)) === 'true') return sleep(300);
    const slots = p.locator('[data-testid=tour-slot]');
    for (let i = 0; i < (await slots.count()); i++) {
      if ((await slots.nth(i).inputValue(T)) || (await p.locator('[data-busy]').nth(i).getAttribute('data-busy', T)) === 'true') continue;
      const w = any(heard.length && Math.random() < 0.75 ? heard : NOISE);
      await slots.nth(i).click(T);
      await slots.nth(i).pressSequentially(Math.random() < 0.3 ? w.toUpperCase() : w, { delay: 15, timeout: 1500 });
      log.typed++;
      return Math.random() < 0.5 ? slots.nth(i).press('Enter', T) : undefined;
    }
    await sleep(500);
    return p.click('[data-testid=tour-lock]', T).then(() => log.locks++);
  }
  if (await has(p, 'tour-clap')) {
    if (await p.locator('[aria-pressed=true]').count()) return sleep(300);
    return any(await p.locator('[data-testid=tour-clap] button').all()).click(T).then(() => log.claps++);
  }
  if ((await has(p, 'tour-check')) && (await has(p, 'tour-fair'))) {
    await sleep(500);
    if (Math.random() < 0.3 && (await has(p, 'tour-deny'))) return p.locator('[data-testid=tour-deny]').first().click(T).then(() => log.denies++);
    return p.locator('[data-testid=tour-fair]:enabled').click(T).then(() => log.fair++);
  }
  return sleep(200);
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
  await phones[0].locator('text=Екскурсія з підставою').first().click();
  await phones[0].click(`[data-testid=mode-${process.env.MODE ?? 'short'}]`);
  await phones[0].click('text=Всі в зборі');

  const pub = () => host.evaluate(() => window.__gamePublic).catch(() => null);
  while (!(await pub())?.order) await sleep(100);
  let done = false;
  const log = { other: 0, swaps: 0, ready: 0, asks: 0, own: 0, said: 0, ends: 0, alarms: 0, claps: 0, typed: 0, locks: 0, helps: 0, teamSwaps: 0, denies: 0, fair: 0 };
  const drivers = phones.map(async (p) => {
    while (!done) await drive(p, log).catch(() => sleep(150));
  });
  const seen = new Set();
  const results = [];
  const deadline = Date.now() + (Number(process.env.LIMIT) || 300) * 1000;
  while (Date.now() < deadline) {
    const g = await pub();
    if (!g) { await sleep(200); continue; }
    if (g.phase !== 'check' && g.phase !== 'score' && g.phase !== 'final' && (g.reveal || g.words.length || /"(secret|bait|said)"/.test(JSON.stringify(g)))) errors.push(`таємниця у спільному стані: ${g.phase}`);
    const key = `${g.tour}-${g.phase}${g.phase === 'talk' ? (g.question ? '-питання' : g.alarms.length > 1 ? '-тривога' : g.line ? '-бот' : '') : ''}`;
    if (!seen.has(key)) {
      seen.add(key);
      // Викриття на GAME_SPEED=3 триває 5 с: чекаємо на останню підставу
      await sleep(g.phase === 'check' ? Number(process.env.CHECK_MS ?? 3600) : g.phase === 'intro' || g.phase === 'final' ? 4300 : key.endsWith('тривога') ? 350 : 1000);
      const n = String(seen.size).padStart(2, '0');
      if (process.env.SHOTS) {
        await host.screenshot({ path: `${S}/${TAG}-${n}-${key}.png` });
        await Promise.all(phones.slice(0, 2).map((p, i) => p.screenshot({ path: `${S}/${TAG}-${n}-${key}-p${i}.png` })));
      }
      for (const [who, page] of [['ТВ', host], ...(g.phase === 'final' ? [] : phones).slice(0, 4).map((p, i) => [`телефон ${i + 1}`, p])])
        for (const s of await spill(page)) if ((await pub())?.phase !== 'final') errors.push(`${who}, ${key}: ${s}`);
    }
    if (g.result && results.length < g.tour && g.phase === 'score') results.push(`${g.tour}: сховано ${g.result.hidden}/${g.result.said}, ${g.teams ? `рахунок ${g.teams.score.join(':')}` : `оплески ${g.result.clap}`}`);
    if (g.phase === 'final') break;
    await sleep(60);
  }
  done = true;
  await Promise.all(drivers);
  const last = await pub();
  // Лобі після гри: табло вечора й повна кімната мають влазити разом
  if (process.env.LOBBY) {
    await host.click('text=Інша гра');
    await host.waitForSelector('text=Заходьте з телефонів');
    await sleep(1500);
    await host.screenshot({ path: `${S}/${TAG}-лобі-після.png` });
    for (const s of await spill(host)) errors.push(`лобі: ${s}`);
  }
  console.log(TAG, results.join('; '), '|', JSON.stringify(log), '| нагороди:', last?.awards?.map((x) => x.title).join(', '));
  if (last?.phase !== 'final') errors.push(`гра не дійшла до фіналу: ${last?.phase}`);
  for (const k of ['ready', 'said', 'alarms', 'typed', 'locks', ...(process.env.MODE === 'teams' ? ['helps'] : ['claps']), 'fair']) if (!log[k]) errors.push(`телефони жодного разу: ${k}`);
  console.log('Помилки:', errors.length ? [...new Set(errors)] : 'немає');
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
