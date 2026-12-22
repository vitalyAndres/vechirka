// «Контрабанда»: ТВ + телефони + боти. Телефони пакують валізи (і подвійне дно), пишуть декларації, суть конверти,
// відповідають на допит, стукають; митник обирає закон, витріщається, кличе пса й штампує.
// Перевіряє, що ніщо не вилазить за екран. PLAYERS=1..8, BOTS=0..7, MODE=short|full, THEME=<тема>, CALM=1, SHOTS=1.
// Сервер краще запускати з GAME_SPEED=2.
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const PLAYERS = Number(process.env.PLAYERS ?? 2);
const BOTS = Number(process.env.BOTS ?? 2);
const TAG = process.env.TAG ?? 'customs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rnd = (n) => Math.floor(Math.random() * n);

const log = { packed: 0, bottoms: 0, bribes: 0, marked: 0, replies: 0, snitches: 0, laws: 0, stares: 0, asks: 0, tools: 0, stamps: 0 };

/** Один крок телефона: робить те, що зараз пропонує екран */
async function drive(p, mem) {
  const g = await p.evaluate(() => window.__gamePublic).catch(() => null);
  if (!g) return sleep(200);
  const tap = async (sel, n = 0) => p.locator(sel).nth(n).click({ timeout: 600 }).then(() => true, () => false);
  const count = (sel) => p.locator(sel).count().catch(() => 0);
  const key = `${g.round}-${g.phase}`;
  if (mem.key !== key) Object.assign(mem, { key, bribed: false, told: false, done: false, stares: 0 });

  if (await count('[data-testid=customs-laws]')) {
    await sleep(900);
    if (await tap('[data-law]', rnd(3))) log.laws++;
    return sleep(300);
  }
  if ((await count('[data-testid=customs-stares]')) && mem.stares < 4) {
    if (await tap('[data-testid=customs-stares] button', rnd(await count('[data-testid=customs-stares] button')))) (mem.stares++, log.stares++);
    return sleep(900);
  }
  if (await count('[data-testid=customs-hand]')) {
    await sleep(500);
    const bad = '[data-testid=customs-hand] [data-bad]:not([data-on])';
    const good = '[data-testid=customs-hand] .cs-tile:not([data-bad]):not([data-on])';
    for (let i = rnd(3); i > 0; i--) await tap(bad);
    if ((await count('[data-testid=customs-bottom]')) && Math.random() < 0.5 && (await tap('[data-testid=customs-bottom]'))) if (await tap(bad)) log.bottoms++;
    while ((await count('.cs-slot[data-full]')) < 3) if (!(await tap(good))) break;
    if (Math.random() < 0.5) await tap('[data-testid=customs-excuse]');
    else await p.fill('textarea', 'Це бабусин компот, він завжди так ворушиться, не звертайте уваги').catch(() => {});
    await sleep(mem.slow ?? 500);
    if (await tap('[data-testid=customs-close]')) log.packed++;
    return sleep(500);
  }
  if (g.phase !== 'desk') return sleep(200);
  if (await count('[data-testid=customs-replies]')) {
    await sleep(500);
    if (await tap('[data-testid=customs-replies] button', rnd(3))) log.replies++;
    return sleep(300);
  }
  if ((await count('[data-testid=customs-bribe]')) && !mem.bribed) {
    mem.bribed = true;
    if (Math.random() < 0.4 && (await tap('[data-testid=customs-marked]'))) log.marked++;
    if (await tap('[data-testid=customs-bribe] .grid button', 1 + rnd(3))) log.bribes++;
    return sleep(300);
  }
  if ((await count('[data-testid=customs-snitch] button')) && !mem.told) {
    mem.told = true;
    if (Math.random() < 0.7 && (await tap('[data-testid=customs-snitch] button', rnd(await count('[data-testid=customs-snitch] button'))))) log.snitches++;
    return sleep(300);
  }
  if (await count('[data-testid=customs-tabs]')) {
    await sleep(1500);
    if (await p.locator('[data-testid=customs-ask]').isEnabled({ timeout: 300 }).catch(() => false)) {
      await tap('[data-testid=customs-ask]');
      await sleep(400);
      if (mem.shot) await mem.shot('questions');
      if (await tap('[data-testid=customs-questions] button', rnd(3))) log.asks++;
      return sleep(1800);
    }
    const tool = Math.random() < 0.5 ? 'dog' : 'lens';
    if (await p.locator(`[data-testid=customs-${tool}]`).isEnabled({ timeout: 300 }).catch(() => false)) {
      if (await tap(`[data-testid=customs-${tool}]`)) log.tools++;
      return sleep(900);
    }
    for (const k of Math.random() < 0.5 ? ['search', 'envelope', 'pass'] : ['envelope', 'pass'])
      if (await p.locator(`.cs-big[data-kind=${k}]`).isEnabled({ timeout: 300 }).catch(() => false)) {
        if (await tap(`.cs-big[data-kind=${k}]`)) log.stamps++;
        break;
      }
    return sleep(500);
  }
  return sleep(200);
}

/** Що стирчить за межі екрана (або обрізане сценою). Телефон може гортатися вниз — там дивимось лише боки */
const spill = (page, tv) => page.evaluate((tv) => {
  const out = [];
  const { innerWidth: W, innerHeight: H } = window;
  const doc = document.documentElement;
  if (tv && doc.scrollHeight > H + 1) out.push(`сторінка вища на ${doc.scrollHeight - H}px`);
  if (doc.scrollWidth > W + 1) out.push(`сторінка ширша на ${doc.scrollWidth - W}px`);
  const stage = document.querySelector('[data-testid=customs]')?.getBoundingClientRect();
  for (const e of document.querySelectorAll('.cs *')) {
    if (e.closest('svg') || e.children.length || !e.textContent.trim()) continue;
    const r = e.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    if (r.right > W + 2 || r.left < -2 || (tv && (r.bottom > H + 2 || (stage && r.top < stage.top - 2)))) out.push(`«${e.textContent.trim().slice(0, 30)}» ${Math.round(r.left)},${Math.round(r.top)}–${Math.round(r.right)},${Math.round(r.bottom)}`);
  }
  // Папір, що перекриває сусіда або вилазить із валізи
  if (tv) for (const n of document.querySelectorAll('.cs-bag')) {
    const b = n.getBoundingClientRect();
    const t = n.querySelector('.cs-note')?.getBoundingClientRect();
    const s = n.querySelector('.cs-screen')?.getBoundingClientRect();
    if (t && t.bottom > b.bottom + 2) out.push(`папір вилазить із валізи на ${Math.round(t.bottom - b.bottom)}px`);
    if (s && s.height < 70) out.push(`рентген завбільшки ${Math.round(s.height)}px`);
  }
  return [...new Set(out)].slice(0, 4);
}, tv).catch(() => []);

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const init = (t) => localStorage.setItem('vk.theme', t);
  const calm = process.env.CALM ? { reducedMotion: 'reduce' } : {};
  const hostCtx = await browser.newContext({ viewport: { width: 1280, height: 720 }, ...calm });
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
  for (let i = 0; i < BOTS; i++) await host.click('[data-testid=add-bot]').then(() => sleep(200));
  await phones[0].locator('text=Контрабанда').first().click();
  await phones[0].click(`[data-testid=mode-${process.env.MODE ?? 'short'}]`);
  await phones[0].click('text=Всі в зборі');

  const pub = () => host.evaluate(() => window.__gamePublic).catch(() => null);
  while (!(await pub())?.line) await sleep(100);
  let done = false;
  const seen = new Set();
  const shoot = async (key, pages) => {
    if (process.env.SHOTS) for (const [suffix, page] of pages) await page.screenshot({ path: `${S}/${TAG}-${key}${suffix}.png` }).catch(() => {});
  };
  const drivers = phones.map(async (p, i) => {
    const mem = { slow: i === 0 ? 1500 : 400 };
    mem.shot = async (what) => {
      if (!seen.has(what)) (seen.add(what), await shoot(what, [['-p', p]]));
    };
    while (!done) await drive(p, mem).catch(() => sleep(200));
  });
  const tvAndPhones = [['', host], ...phones.slice(0, 3).map((p, i) => [`-p${i + 1}`, p])];
  const verdicts = [];
  const deadline = Date.now() + (Number(process.env.LIMIT) || 400) * 1000;
  while (Date.now() < deadline) {
    const g = await pub();
    if (!g) { await sleep(200); continue; }
    if (g.phase === 'final') break;
    const stamped = g.phase === 'desk' ? g.cases.filter((c) => c.stamp).length : 0;
    const key = `${g.round}-${g.phase}-${g.phase === 'open' || g.phase === 'tour' ? g.at : g.phase === 'desk' ? stamped : g.phase === 'pack' ? g.packed.length : ''}`;
    if (!seen.has(key)) {
      seen.add(key);
      // Розкриття чекає кінця дробу й печатки
      await sleep(g.phase === 'intro' ? 2500 : g.phase === 'open' ? Math.min(3000, g.timer.duration * 0.8) : 900);
      await shoot(key, tvAndPhones);
      for (const [who, page] of tvAndPhones) for (const s of await spill(page, page === host)) if ((await pub())?.phase !== 'final') errors.push(`${who || 'ТВ'}, ${key}: ${s}`);
      if (g.reveal) verdicts.push((await host.locator('[data-testid=customs-verdict]').textContent({ timeout: 500 }).catch(() => null)) ?? '…');
    }
    await sleep(100);
  }
  done = true;
  await Promise.all(drivers);
  await sleep(1500);
  await shoot('final', tvAndPhones);
  const last = await pub();
  console.log(TAG, '| вироки:', verdicts.join('; '), '\n', JSON.stringify(log), '| нагороди:', last?.awards?.map((a) => a.title).join(', '));
  if (last?.phase !== 'final') errors.push('гра не дійшла до фіналу');
  if (!log.packed || !(log.stamps || BOTS)) errors.push('телефони нічого не зробили');
  console.log('Помилки:', errors.length ? [...new Set(errors)].slice(0, 25) : 'немає');
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
