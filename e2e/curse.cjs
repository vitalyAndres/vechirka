// «Матюкальна дуель»: ТВ + телефони в кімнаті 18+. Телефони підкидають слово, складають прокляття, голосують.
// Перевіряє, що нічого не вилазить за край, що прокляття звучить цілим і що всі доходять до фіналу.
// PLAYERS=3..8, MODE=three|quick|magic, THEME=…, CALM=1, SIZE=1920x1080, SHOTS=1, LAZY=1 — один телефон мовчить, LONG=1 — найдовші прокляття,
// SPOKEN=1 — що сказав ведучий. Сервер: GAME_SPEED=3.
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const PLAYERS = Number(process.env.PLAYERS) || 3;
const TAG = process.env.TAG ?? 'curse';
const TITLE = 'Матюкальна дуель';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const spill = (page) => page.evaluate(() => {
  const out = [];
  const { innerWidth: W, innerHeight: H } = window;
  const tv = !!document.querySelector('[data-testid=curse]');
  if (tv && document.documentElement.scrollHeight > H + 1) out.push(`сторінка вища на ${document.documentElement.scrollHeight - H}px`);
  if (document.documentElement.scrollWidth > W + 1) out.push(`сторінка ширша на ${document.documentElement.scrollWidth - W}px`);
  const box = document.querySelector('[data-testid=curse]')?.getBoundingClientRect();
  for (const e of document.querySelectorAll('.cu *')) {
    if (e.closest('svg') || e.children.length || !e.textContent.trim()) continue;
    const r = e.getBoundingClientRect();
    if (!r.width) continue;
    if (r.right > W + 2 || r.left < -2 || (box && r.bottom > box.bottom + 2)) out.push(`«${e.textContent.trim().slice(0, 30)}» до ${Math.round(r.right)},${Math.round(r.bottom)}`);
  }
  // Картки не налазять на дуелянтів і не ховаються під край сцени
  for (const e of document.querySelectorAll('[data-testid=curse] .cu-card, [data-testid=curse] .cu-title')) {
    const r = e.getBoundingClientRect();
    if (box && (r.bottom > box.bottom + 1 || r.top < box.top - 1)) out.push(`картка за краєм сцени: «${e.textContent.trim().slice(0, 30)}» ${Math.round(r.top)}–${Math.round(r.bottom)}`);
  }
  return [...new Set(out)].slice(0, 4);
}).catch(() => []);

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const init = (t) => localStorage.setItem('vk.theme', t);
  const calm = process.env.CALM ? { reducedMotion: 'reduce' } : {};
  const [width, height] = (process.env.SIZE ?? '1280x720').split('x').map(Number);
  const hostCtx = await browser.newContext({ viewport: { width, height }, ...calm });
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
  const vip = phones[0];
  const inLobby = async (p) => p.locator(`text=${TITLE}`).count();
  const adult = vip.locator('text=/Режим 18/').first();
  await adult.click();
  await vip.locator(`text=${TITLE}`).first().click();
  await vip.click(`[data-testid=mode-${process.env.MODE ?? 'three'}]`);
  await vip.click('text=Всі в зборі');

  const pub = () => host.evaluate(() => window.__gamePublic).catch(() => null);
  const log = {};
  const bump = (k) => (log[k] = (log[k] ?? 0) + 1);
  let done = false;
  const drivers = phones.map(async (p, i) => {
    const quiet = { timeout: 500 };
    while (!done) {
      try {
        if (await p.locator('[data-testid=curse-poison]').count()) {
          if (!(await p.locator('[data-testid=poison-word][data-on=true]').count())) { if (process.env.SHOTS && i === 1) await sleep(1500); await p.locator('[data-testid=poison-word]').nth(i % 4).click(quiet); bump('poison'); }
        } else if (await p.locator('[data-testid=curse-write]').count()) {
          if (!(process.env.LAZY && i === 1)) {
            const word = (kind, n) => p.locator(`.cu-word[data-kind=${kind}][data-on=false]`).nth(n).click(quiet);
            const poisoned = await p.locator('.cu-word[data-poison=true]').count();
            if (process.env.MODE === 'magic') await p.locator('.cu-word[data-kind=spell]').nth(i % 3).click(quiet);
            await word('adj', 0);
            if (process.env.LONG) await word('adj', 0);
            if (!poisoned || process.env.LONG) await word('noun', i % 3);
            if (i % 2 || process.env.LONG) await word('tail', 0);
            await word('wish', 0);
            if (process.env.LONG) await word('wish', 0);
            await p.locator('.cu-word:not([data-kind])').nth(i % 4).click(quiet);
            if (process.env.SHOTS && !log[`shot${i}`]) { log[`shot${i}`] = 1; if (i < 2) await p.screenshot({ path: `${S}/${TAG}-write-p${i}.png`, fullPage: true }); }
            await p.click('[data-testid=curse-go]', quiet);
            await p.waitForSelector('[data-testid=curse-ready]', { timeout: 2000 });
            bump('curse');
          }
        } else if ((await p.locator('[data-testid=curse-pick]').count()) && !(await p.locator('[data-testid=curse-pick][data-on=true]').count())) {
          if (process.env.SHOTS) await sleep(700);
          await p.locator('[data-testid=curse-pick]').nth(Math.floor(Math.random() * 2)).click(quiet);
          bump('vote');
        } else if (await p.locator('[data-testid=hall-laugh]:enabled').count()) { await p.locator('[data-testid=hall-laugh]').click(quiet); bump('laugh'); }
      } catch { /* фаза змінилась під пальцем */ }
      await sleep(250);
    }
  });
  const seen = new Set();
  const deadline = Date.now() + (Number(process.env.LIMIT) || 400) * 1000;
  let last = null;
  while (Date.now() < deadline) {
    const g = await pub();
    if (!g) { await sleep(150); continue; }
    last = g;
    const key = `${g.round}-${g.phase}-${['fight', 'vote', 'fall'].includes(g.phase) ? g.duel : ''}${g.phase === 'fight' && g.serverNow ? Math.floor((Date.now() / 2500) % 100) : ''}`;
    if (!seen.has(key)) {
      seen.add(key);
      await sleep(g.phase === 'intro' ? 5200 / (Number(process.env.SPEED) || 1) + 2200 : 900);
      if ((await pub())?.phase === g.phase) {
        const n = String(seen.size).padStart(2, '0');
        if (process.env.SHOTS) await Promise.all([host.screenshot({ path: `${S}/${TAG}-${n}-${g.phase}.png` }), phones[1].screenshot({ path: `${S}/${TAG}-${n}-${g.phase}-q.png` })]);
        if (g.phase !== 'final') for (const [who, page] of [['ТВ', host], ['тел 1', phones[0]], ['тел 2', phones[1]]]) for (const s of (await spill(page)).length ? (await sleep(500), (await pub())?.phase === g.phase ? await spill(page) : []) : []) errors.push(`${who}, ${key}: ${s}`);
      }
    }
    if (g.phase === 'final') break;
    await sleep(100);
  }
  done = true;
  await Promise.all(drivers);
  const spoken = await host.evaluate(() => window.__spoken).catch(() => []);
  console.log(TAG, JSON.stringify(log), '| нагороди:', last?.awards?.map((a) => a.title).join(', '));
  if (process.env.SPOKEN) for (const l of spoken) console.log('  ', l);
  if (last?.phase !== 'final') errors.push('гра не дійшла до фіналу');
  for (const k of ['curse', 'vote', 'poison']) if (!log[k]) errors.push(`телефони не робили: ${k}`);
  console.log('Помилки:', errors.length ? errors : 'немає');
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
