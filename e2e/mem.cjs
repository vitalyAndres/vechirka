// «Перша приватна мемарня»: ТВ + телефони. Телефони пишуть підписи, міняють картинку, беруть тему й початок, коркують і відкорковують,
// здають фото (без людей: намальовані плями), ставлять міцність і зберігають меми. Перевіряє, що автора дегустації в спільному стані нема, а верстка влазить.
// PLAYERS=3..6, BOTS=0..5 (разом до 8), MODE=full|short|photos, THEME=paper|graphite|…, CALM=1, ADULT=1, W=1920 H=1080, SHOTS=1.
// Сервер: GAME_SPEED=2.5 INTRO_HOLD=off — швидка гра.
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const PLAYERS = Number(process.env.PLAYERS) || 3;
const BOTS = Number(process.env.BOTS ?? 2);
const TAG = process.env.TAG ?? 'mem';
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
const CAPS = ['Коли до зарплати лишилося одинадцять днів і один пельмень', 'А я казала', 'Тим часом у сусідів', 'Мій внутрішній голос о третій ночі', 'Ґанок, їжак і щастя', 'Понеділок'];

/** Один крок телефона: що на екрані, те й тиснемо */
async function drive(p, log, i, pub) {
  if (await has(p, 'mem-give')) {
    if (log[`photo${i}`] >= 2) return sleep(300);
    if (i === 2 && log[`photo${i}`]) return p.click('[data-testid=mem-enough]', T).then(() => log.enough++);
    const at = await p.evaluate(([i, n]) => {
      const c = document.createElement('canvas');
      c.width = i % 2 ? 600 : 1200;
      c.height = i % 2 ? 1100 : 700;
      const g = c.getContext('2d');
      g.fillStyle = ['#8cbf5f', '#5aa7d6', '#d98f6c', '#b98fc0'][(i + n) % 4];
      g.fillRect(0, 0, c.width, c.height);
      for (let k = 0; k < 14; k++) (g.fillStyle = `hsl(${k * 41 + i * 60} 60% 55%)`), g.fillRect(Math.random() * c.width, Math.random() * c.height, 190, 130);
      return c.toDataURL('image/jpeg', 0.8).split(',')[1];
    }, [i, log[`photo${i}`] ?? 0]);
    await p.setInputFiles('[data-testid=where-file]', { name: 'a.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(at, 'base64') });
    await p.locator('[data-testid=mem-give]:enabled').click({ timeout: 4000 });
    log[`photo${i}`] = (log[`photo${i}`] ?? 0) + 1;
    log.photos++;
    return sleep(700);
  }
  if (await has(p, 'mem-uncork')) {
    if (Math.random() < 0.1) return p.click('[data-testid=mem-uncork]', T).then(() => log.uncorks++);
    return sleep(500);
  }
  if (await has(p, 'mem-write')) {
    if (Math.random() < 0.3 && (await p.locator('[data-testid=mem-swap]:enabled').count())) return p.click('[data-testid=mem-swap]', T).then(() => log.swaps++);
    if (Math.random() < 0.4) await p.click('[data-testid=mem-yeast]', T).then(() => log.yeast++);
    const starter = p.locator('[data-testid=mem-starter]');
    if ((await starter.count()) && Math.random() < 0.4) await starter.first().click(T).then(() => log.starters++);
    const slots = Math.max(1, await has(p, 'mem-slot'));
    const g = await pub();
    for (let k = 0; k < slots; k++) {
      if (slots > 1) await p.locator('[data-testid=mem-slot]').nth(k).click(T);
      const text = g?.ingredient && !k && Math.random() < 0.7 ? `Це ${g.ingredient}` : any(CAPS);
      await p.locator('[data-testid=mem-text]').pressSequentially(text, { delay: 8, timeout: 2500 });
      log.typed++;
    }
    await sleep(900);
    return p.locator('[data-testid=mem-ready]:enabled').click(T).then(() => log.corks++);
  }
  if (await has(p, 'mem-grades')) {
    if (await p.locator('[data-testid=mem-grades] [aria-pressed=true]').count()) return sleep(200);
    await sleep(400 + Math.random() * 900);
    return p.click(`[data-testid=mem-grade-${Math.floor(Math.random() * 4)}]`, T).then(() => log.grades++);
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
  if (process.env.ADULT) await phones[0].locator('text=/Режим 18/').first().click();
  await phones[0].locator('text=Перша приватна мемарня').first().click();
  await phones[0].click(`[data-testid=mode-${process.env.MODE ?? 'full'}]`);
  await phones[0].click('text=Всі в зборі');

  const pub = () => host.evaluate(() => window.__gamePublic).catch(() => null);
  while (!(await pub())?.order) await sleep(100);
  let done = false;
  const log = { typed: 0, corks: 0, uncorks: 0, swaps: 0, yeast: 0, starters: 0, grades: 0, photos: 0, enough: 0 };
  const drivers = phones.map(async (p, i) => {
    while (!done) await drive(p, log, i, pub).catch(() => sleep(150));
  });
  const seen = new Set();
  const results = [];
  const deadline = Date.now() + (Number(process.env.LIMIT) || 300) * 1000;
  while (Date.now() < deadline) {
    const g = await pub();
    if (!g) { await sleep(200); continue; }
    if (g.phase === 'taste' && (g.meme?.author || g.meme?.grades || g.results.length || g.album.length)) errors.push('автора видно під час дегустації');
    // Перші два меми варки знімаємо цілком, решту — лише перевіряємо
    const key = `${g.round}-${g.phase}${g.meme ? `-${g.meme.n}` : ''}`;
    if (!seen.has(key)) {
      seen.add(key);
      await sleep(g.phase === 'pour' ? 2500 : g.phase === 'brew' ? 3000 : g.phase === 'snap' ? 1300 : g.phase === 'final' ? 4300 : g.phase === 'intro' ? 5600 : 1000);
      const n = String(seen.size).padStart(2, '0');
      if (process.env.SHOTS && (!g.meme || g.at < 2)) {
        await host.screenshot({ path: `${S}/${TAG}-${n}-${key}.png` });
        await Promise.all(phones.slice(0, 2).map((p, i) => p.screenshot({ path: `${S}/${TAG}-${n}-${key}-p${i}.png` })));
      }
      for (const [who, page] of [['ТВ', host], ...(['final', 'cellar'].includes(g.phase) ? [] : phones).slice(0, 4).map((p, i) => [`телефон ${i + 1}`, p])])
        for (const s of await spill(page)) if ((await pub())?.phase === g.phase) errors.push(`${who}, ${key}: ${s}`);
    }
    if (g.phase === 'round' && results.length < g.round) results.push(`${g.round}: ${g.results.map((m) => m.avg.toFixed(1)).join('/')}`);
    if (g.phase === 'final') break;
    await sleep(60);
  }
  done = true;
  await Promise.all(drivers);
  const last = await pub();
  if (last?.phase === 'final') {
    // Зберегти мем: картинка справжня, а не порожня
    const p = phones[0];
    await p.click('[data-testid=mem-open-cellar]');
    await p.click('[data-testid=mem-all]');
    await p.waitForFunction((n) => document.querySelectorAll('[data-testid=mem-save]').length === n, last.album.length, { timeout: 15000 }).catch(() => errors.push('не всі меми стали картинками'));
    const [file] = await Promise.all([p.waitForEvent('download', { timeout: 5000 }), p.locator('[data-testid=mem-save]').first().click()]);
    const png = require('fs').readFileSync(await file.path());
    if (!/\.png$/.test(file.suggestedFilename()) || png.length < 20000 || png.readUInt32BE(16) !== 1200) errors.push(`збережений мем дивний: ${file.suggestedFilename()} ${png.length}`);
    await file.saveAs(`${S}/${TAG}-мем.png`);
    await p.screenshot({ path: `${S}/${TAG}-погріб-p0.png` });
    for (const s of (await spill(p)).filter((x) => !x.startsWith('сторінка') && /,-/.test(x))) errors.push(`погріб: ${s}`);
    await p.click('[data-testid=mem-back]');
  } else errors.push(`гра не дійшла до фіналу: ${last?.phase}`);
  console.log(TAG, results.join('; '), '|', JSON.stringify(log), '| нагороди:', last?.awards?.map((x) => x.title).join(', '));
  for (const k of ['typed', 'corks', 'grades', ...(process.env.MODE === 'photos' ? ['photos'] : [])]) if (!log[k]) errors.push(`телефони жодного разу: ${k}`);
  console.log('Помилки:', errors.length ? [...new Set(errors)] : 'немає');
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
