// «Кріт у бригаді»: ТВ + телефони. Телефони самі кладуть тюбінги, крутять їх, підривають, пишуть догани й пояснювальні,
// брешуть про люки, псують уночі, голосують і викривають. Перевіряє, що роль і знання про люки не потрапляють у спільний стан.
// PLAYERS=3..6, BOTS=0..7 (разом до 10), MODE=short|full|plain, THEME=paper|graphite|…, CALM=1, W=1920 H=1080, SHOTS=1, LOBBY=1 — глянути ще й на лобі після гри.
// Сервер: GAME_SPEED=3 INTRO_HOLD=off — швидка гра.
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const PLAYERS = Number(process.env.PLAYERS) || 3;
const BOTS = Number(process.env.BOTS ?? 2);
const TAG = process.env.TAG ?? 'krit';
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

const one = (a) => a[Math.floor(Math.random() * a.length)];
const has = (p, id) => p.locator(`[data-testid=${id}]`).count().catch(() => 0);

/** Торкнутися однієї з жовтих клітинок мапи */
async function tapSpot(p) {
  const spots = await p.locator('[data-testid=krit-map] rect[stroke="#f7c93f"]').all();
  if (!spots.length) return false;
  const b = await one(spots).boundingBox(T);
  if (!b) return false;
  await p.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  return true;
}
async function someone(p) {
  const list = await p.locator('[data-testid=krit-person]:enabled').all();
  if (!list.length) return false;
  await one(list).click(T);
  return true;
}

/** Один крок телефона: що на екрані, те й тиснемо */
async function drive(p, log) {
  if (await has(p, 'krit-turn')) {
    const cards = await p.locator('[data-testid=krit-card]').all();
    const kinds = await Promise.all(cards.map((c) => c.getAttribute('data-kind', T)));
    const order = cards.map((_, i) => i).sort(() => Math.random() - 0.5);
    for (const i of order) {
      if ((await cards[i].getAttribute('aria-pressed', T)) !== 'true') await cards[i].click(T);
      const ok = kinds[i] === 'scold' ? await someone(p) : await tapSpot(p);
      if (!ok) continue;
      if (kinds[i] === 'tile' && (await p.locator('[data-testid=krit-rotate]').isEnabled(T))) await p.click('[data-testid=krit-rotate]', T).then(() => log.turns++);
      if (process.env.SHOTS && !log.shot[kinds[i]]) {
        log.shot[kinds[i]] = 1;
        await p.screenshot({ path: `${S}/${TAG}-хід-${kinds[i]}.png` });
      }
      await p.click('[data-testid=krit-go]', T);
      log[kinds[i]] = (log[kinds[i]] ?? 0) + 1;
      return sleep(300);
    }
    await p.click('[data-testid=krit-drop]', T);
    log.drop++;
    return sleep(300);
  }
  if (await has(p, 'krit-peek')) {
    if (process.env.SHOTS && !log.shot.peek) (log.shot.peek = 1), await p.screenshot({ path: `${S}/${TAG}-хід-peek.png` });
    return p.click(`[data-testid=krit-say-${one(['yes', 'no'])}]`, T).then(() => log.claims++);
  }
  if (await has(p, 'krit-excuse-option')) return p.locator('[data-testid=krit-excuse-option]').nth(1).click(T).then(() => log.excuses++);
  if (await has(p, 'krit-believe')) {
    if (await p.locator('[aria-pressed=true]').count()) return sleep(300);
    return p.click(`[data-testid=${one(['krit-believe', 'krit-doubt'])}]`, T).then(() => log.judged++);
  }
  if (await has(p, 'krit-night')) {
    if (await p.locator('[aria-pressed=true]').count()) return sleep(300);
    if ((await p.locator('[data-testid=krit-night]').getAttribute('data-lead', T)) === 'true' && (await tapSpot(p))) return log.hits++, sleep(1500);
    return Math.random() < 0.3 ? p.click('[data-testid=krit-sleep]', T) : someone(p).then(() => log.watched++);
  }
  if (await has(p, 'krit-council-vote')) {
    if (await p.locator('[aria-pressed=true]').count()) return sleep(300);
    return Math.random() < 0.2 ? p.click('[data-testid=krit-nobody]', T) : someone(p).then(() => log.votes++);
  }
  if (await has(p, 'krit-accuse-pick')) {
    if (await p.locator('[data-testid=krit-marks]').isEnabled(T)) return p.click('[data-testid=krit-marks]', T).then(() => log.marks++);
    return someone(p);
  }
  if ((await has(p, 'krit-idle')) && Math.random() < 0.06) return someone(p).then(() => log.sus++);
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
  await phones[0].locator('text=Кріт у бригаді').first().click();
  await phones[0].click(`[data-testid=mode-${process.env.MODE ?? 'short'}]`);
  await phones[0].click('text=Всі в зборі');

  const pub = () => host.evaluate(() => window.__gamePublic).catch(() => null);
  while (!(await pub())?.order) await sleep(100);
  let done = false;
  const log = { turns: 0, drop: 0, claims: 0, excuses: 0, judged: 0, hits: 0, watched: 0, votes: 0, marks: 0, sus: 0, shot: {} };
  const drivers = phones.map(async (p) => {
    while (!done) await drive(p, log).catch(() => sleep(150));
  });
  const seen = new Set();
  const results = [];
  const deadline = Date.now() + (Number(process.env.LIMIT) || 300) * 1000;
  while (Date.now() < deadline) {
    const g = await pub();
    if (!g) { await sleep(200); continue; }
    if (['turn', 'show', 'night'].includes(g.phase) && /"(role|mates|inside|lead|known)"/.test(JSON.stringify(g))) errors.push('таємниця у спільному стані');
    const a = g.act;
    const key = `${g.round}-${g.phase}${g.phase === 'show' && a ? `-${a.kind}${a.find ? '-' + a.find : ''}${a.opened !== undefined ? '-люк' + (g.hatches[a.opened] === -1 ? '-згущик' : '') : ''}` : ''}${g.phase === 'dawn' ? (g.night.fell ? '-обвал' : '') : ''}`;
    if (!seen.has(key)) {
      seen.add(key);
      await sleep(g.phase === 'show' ? 750 : g.phase === 'reveal' ? 2100 : g.phase === 'intro' ? 4200 : g.phase === 'dawn' ? 1300 : 600);
      const n = String(seen.size).padStart(2, '0');
      if (process.env.SHOTS) {
        await host.screenshot({ path: `${S}/${TAG}-${n}-${key}.png` });
        if (g.phase !== 'show') await Promise.all(phones.slice(0, 2).map((p, i) => p.screenshot({ path: `${S}/${TAG}-${n}-${key}-p${i}.png` })));
      }
      for (const [who, page] of [['ТВ', host], ...(g.phase === 'final' ? [] : phones).slice(0, 4).map((p, i) => [`телефон ${i + 1}`, p])])
        for (const s of await spill(page)) if ((await pub())?.phase !== 'final') errors.push(`${who}, ${key}: ${s}`);
      if (g.phase === 'reveal') {
        const r = (await pub()).results.at(-1);
        // Картка підсумку з'являється, коли спали всі костюми (на GAME_SPEED=3 не встигає)
        if (await host.waitForSelector('[data-testid=krit-reveal]', { timeout: 6000 }).catch(() => null)) {
          log.cards = (log.cards ?? 0) + 1;
          await sleep(300);
          if (process.env.SHOTS) await host.screenshot({ path: `${S}/${TAG}-${n}-${key}-картка.png` });
          for (const s of await spill(host)) if ((await pub())?.phase === 'reveal') errors.push(`ТВ, підсумок: ${s}`);
        }
        results.push(`${r.win === 'crew' ? 'бригада' : 'кроти'}, лишилось ходів ${g.left}`);
      }
    }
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
  delete log.shot;
  console.log(TAG, results.join('; '), '|', JSON.stringify(log), '| нагороди:', last?.awards?.map((x) => x.title).join(', '));
  if (last?.phase !== 'final') errors.push(`гра не дійшла до фіналу: ${last?.phase}`);
  if (!log.tile) errors.push('телефони не копали');
  if (!log.marks) errors.push('телефони нікого не викрили');
  console.log('Помилки:', errors.length ? [...new Set(errors)] : 'немає');
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
