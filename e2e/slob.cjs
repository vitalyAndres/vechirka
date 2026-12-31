// «Розгільдяй»: ТВ + телефони. Пальці тягнуть карти, підкладають сусідам, криють найдешевшим або забирають.
// Перевіряє, що нічого не вилазить за екран і що вся рука вміщається на телефоні без гортання.
// PLAYERS=2..6, BOTS=0..5 — боти з лобі, MODE=d36|d52, ADULT=1 — кімната 18+, THEME=paper|graphite|…, CALM=1 — без анімацій,
// SHOTS=1 — знімки, SIZE=1920x1080 — розмір ТВ, LAZY=1 — телефони частіше забирають. Сервер: GAME_SPEED=3.
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const PLAYERS = Number(process.env.PLAYERS) || 2;
const BOTS = Number(process.env.BOTS ?? 0);
const TAG = process.env.TAG ?? 'slob';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function drive(p, log) {
  // Є що віддати: інколи перемикаємо карту, далі віддаємо або лишаємо собі; нема — тягнемо
  const put = p.locator('[data-testid=slob-put]');
  if (await put.count()) {
    log.offers = (log.offers ?? 0) + 1;
    const picks = p.locator('[data-testid=slob-pick]:enabled');
    if ((await picks.count()) > 1) { log.two = (log.two ?? 0) + 1; await picks.last().click({ timeout: 500 }).catch(() => {}); }
    if (process.env.SHOTS && (log.offers <= 3 || ((await p.locator('[data-testid=slob-pick]').count()) > 1 && !log.pickShot++))) await p.screenshot({ path: `${S}/${TAG}-give-${log.offers}.png` });
    const keep = p.locator('[data-testid=slob-keep]');
    if ((await keep.count()) && Math.random() < 0.25) { await keep.click({ timeout: 500 }).catch(() => {}); log.keep = (log.keep ?? 0) + 1; }
    else { await put.first().click({ timeout: 500 }).catch(() => {}); log.give = (log.give ?? 0) + 1; }
    return sleep(250);
  }
  const pull = p.locator('[data-testid=slob-pull]');
  if (await pull.count()) { await pull.click({ timeout: 500 }).catch(() => {}); log['slob-pull'] = (log['slob-pull'] ?? 0) + 1; return sleep(200); }
  const step = await p.locator('[data-testid=slob-phone]').getAttribute('data-step', { timeout: 300 }).catch(() => null);
  if (step === 'beat') {
    // Піку криє лише піка, навіть коли в руці є козирі
    const odd = await p.evaluate(() => {
      const top = document.querySelector('[data-testid=slob-phone][data-step=beat] svg[data-card]');
      if (!top || top.closest('[data-testid=slob-hand]') || !top.getAttribute('aria-label').endsWith('♠')) return null;
      const can = [...document.querySelectorAll('[data-testid=slob-hand] button[data-can=true] svg[data-card]')].map((x) => x.getAttribute('aria-label'));
      return { bad: can.filter((x) => !x.endsWith('♠')), hint: document.body.innerText.includes('Козир піку не бере') };
    }).catch(() => null);
    if (odd) { log.spades = (log.spades ?? 0) + 1; if (odd.bad.length) log.spadeBad = odd.bad.join(' '); if (odd.hint && process.env.SHOTS && !log.hintShot) { log.hintShot = 1; await p.screenshot({ path: `${S}/${TAG}-spade.png` }); } }
  }
  if (step === 'lead' || step === 'beat') {
    const can = p.locator('[data-testid=slob-hand] button[data-can=true]');
    const n = await can.count();
    const take = p.locator('[data-testid=slob-take]:enabled');
    if (step === 'beat' && (!n || Math.random() < (process.env.LAZY ? 0.5 : 0.1)) && await take.count()) { await take.click({ timeout: 500 }).catch(() => {}); log.take = (log.take ?? 0) + 1; }
    else if (n) { await can.first().click({ timeout: 500 }).catch(() => {}); log.play = (log.play ?? 0) + 1; }
  }
  // Рука має вміщатись уся
  const measure = () => p.evaluate(() => {
    const h = document.querySelector('[data-testid=slob-hand]');
    if (!h) return null;
    const box = h.parentElement.getBoundingClientRect();
    const last = h.lastElementChild?.getBoundingClientRect();
    return last && last.bottom > box.bottom + 2 ? `${h.children.length} карт, стирчить на ${Math.round(last.bottom - box.bottom)}px` : null;
  }).catch(() => null);
  // Між новою картою й новим розміром є мить: рахуємо лише те, що лишилось
  const cut = (await measure()) && (await sleep(150), await measure());
  if (cut) { log.cut = cut; await p.screenshot({ path: `${S}/${TAG}-cut.png` }); }
  const count = await p.locator('[data-testid=slob-hand] button').count();
  log.most = Math.max(log.most ?? 0, count);
  return sleep(120);
}

/** Що стирчить за межі екрана чи обрізане */
const spill = (page) => page.evaluate(() => {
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

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const init = (t) => localStorage.setItem('vk.theme', t);
  const calm = process.env.CALM ? { reducedMotion: 'reduce' } : {};
  const hostCtx = await browser.newContext({ viewport: (([width, height]) => ({ width, height }))((process.env.SIZE ?? '1280x720').split('x').map(Number)), deviceScaleFactor: 1, ...calm });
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
  // Перший — VIP, тож заходить сам; решта гуртом
  const phones = [await join(names[0], 0)];
  phones.push(...(await Promise.all(names.slice(1).map((n, i) => join(n, i + 1)))));
  for (let i = 0; i < BOTS; i++) await host.click('[data-testid=add-bot]').then(() => sleep(200));
  if (process.env.ADULT) await phones[0].locator('text=/Режим 18/').click();
  await phones[0].locator('text=/^(Розгільдяй|Розпиздяй)$/').first().click();
  await phones[0].click(`[data-testid=mode-${process.env.MODE ?? 'd36'}]`);
  await phones[0].click('text=Всі в зборі');

  const pub = () => host.evaluate(() => window.__gamePublic).catch(() => null);
  while (!(await pub())?.seats) await sleep(100);
  let done = false;
  const log = { pickShot: 0 };
  const drivers = phones.map(async (p) => {
    while (!done) await drive(p, log).catch(() => sleep(200));
  });
  const seen = new Set();
  const kinds = {};
  let lastN = 0;
  const deadline = Date.now() + (Number(process.env.LIMIT) || 540) * 1000;
  while (Date.now() < deadline) {
    const g = await pub();
    if (!g) { await sleep(200); continue; }
    if (g.event && g.event.n !== lastN) { lastN = g.event.n; const k = g.event.after ?? g.event.kind; kinds[k] = (kinds[k] ?? 0) + 1;
      // Наймолодшу карту можна віддати лише на туза
      const pile = g.seats.find((x) => x.id === g.event.to)?.stack ?? [];
      if (g.event.kind === 'gift' && g.event.card % 20 === (g.mode === 'd52' ? 2 : 6)) {
        if (pile.at(-2) % 20 === 14 || pile.at(-1) !== g.event.card) kinds.onAce = (kinds.onAce ?? 0) + 1;
        else errors.push(`наймолодша лягла не на туза: ${pile.slice(-2)}`);
        if (process.env.SHOTS && !kinds.aceShot) { kinds.aceShot = 1; await sleep(500); await host.screenshot({ path: `${S}/${TAG}-ace.png` }); }
      }
    }
    // Знімок — на кожну фазу, а в етапах іще й що десять подій
    const key = `${g.phase}-${g.phase === 'draw' ? `${Math.floor(g.stock / 10)}${g.drawn !== null}` : g.phase === 'play' ? Math.floor(lastN / 10) : ''}`;
    if (!seen.has(key)) {
      seen.add(key);
      await sleep(g.phase === 'intro' ? 4500 : g.phase === 'draw' ? 250 : 700);
      const n = String(seen.size).padStart(2, '0');
      if (process.env.SHOTS) {
        await host.screenshot({ path: `${S}/${TAG}-${n}.png` });
        await phones[0].screenshot({ path: `${S}/${TAG}-${n}-p.png` });
        if (phones[1]) await phones[1].screenshot({ path: `${S}/${TAG}-${n}-q.png` });
      }
      for (const [who, page] of [['ТВ', host], ...(g.phase === 'final' ? [] : phones).slice(0, 2).map((p, i) => [`телефон ${i + 1}`, p])])
        // Фінал спільний для всіх ігор і на телефоні гортається
        // Картка ставок в'їжджає знизу: дивимось, що лишилось за краєм, коли вона стала
        for (const s of (await spill(page)).length ? (await sleep(700), await spill(page)) : []) if ((await pub())?.phase !== 'final') errors.push(`${who}, ${key}: ${s}`);
    }
    if (g.phase === 'final') break;
    await sleep(120);
  }
  done = true;
  await Promise.all(drivers);
  const last = await pub();
  console.log(TAG, 'подій:', lastN, JSON.stringify(kinds), '| телефони:', JSON.stringify(log), '| козир:', last?.trump, '| нагороди:', last?.awards?.map((a) => a.title).join(', '));
  if (log.cut) errors.push('рука не вміщається: ' + log.cut);
  if (log.spadeBad) errors.push('піку дають бити не пікою: ' + log.spadeBad);
  if (last?.phase !== 'final') errors.push('гра не дійшла до фіналу');
  if (!log.give) errors.push('жодної карти не віддано');
  if (!log['slob-pull'] || !log.play) errors.push('телефони не ходили');
  console.log('Помилки:', errors.length ? errors : 'немає');
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
