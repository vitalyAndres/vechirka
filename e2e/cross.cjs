// «Кросворд-диверсія»: ТВ + телефони + боти. Знаходить відповіді за підказками, диверсант підсовує підробки й міняє літери; знімає фази й перевіряє краї екрана.
// MODE=main|paranoia|blitz, PHONES=3, BOTS=1, THEME=paper, W=1280 H=720, LIMIT=110 (с), LONG=1 — довгі імена, CALM=1, ONE=1 — лише перший номер
// Сервер: GAME_SPEED=2..5 INTRO_HOLD=off, CROSS_SPY=human (диверсант — людина) або bot
const { chromium, devices } = require('playwright');
const os = require('os');
const fs = require('fs');
const path = require('path');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? os.tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const MODE = process.env.MODE ?? 'main';
const NAMES = (process.env.LONG ? ['Максиміліан Великий', 'Олександра-Марія К', 'Зоряна Непосидюча', 'Тарас Бульба Молод'] : ['Оля', 'Петро', 'Марта', 'Іван']).slice(0, Number(process.env.PHONES ?? 3));
const LIMIT = Number(process.env.LIMIT ?? 110) * 1000;
/** підказка → слово, прямо з бази гри */
const ANSWERS = new Map(
  fs
    .readFileSync(path.join(__dirname, '../apps/server/src/games/cross/words.ts'), 'utf8')
    .split('\n')
    .filter((l) => /^[а-щьюяєіїґ]+\|/.test(l))
    .map((l) => [l.slice(l.indexOf('|') + 1).trim(), l.slice(0, l.indexOf('|'))]),
);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const watch = (p, who) => p.on('pageerror', (e) => errors.push(`${who}: ${e.message}`));
  const hostCtx = await browser.newContext({ viewport: { width: Number(process.env.W ?? 1280), height: Number(process.env.H ?? 720) }, deviceScaleFactor: Number(process.env.DPR ?? 1), reducedMotion: process.env.CALM ? 'reduce' : 'no-preference' });
  await mockVoice(hostCtx);
  if (process.env.THEME) await hostCtx.addInitScript((t) => localStorage.setItem('vk.theme', t), process.env.THEME);
  const host = await hostCtx.newPage();
  watch(host, 'ТВ');
  // Щойно піднятий сервер інколи рве перше з'єднання
  await host.goto(`${BASE}/host`).catch(() => sleep(1500).then(() => host.goto(`${BASE}/host`)));
  await host.waitForSelector('text=Заходьте з телефонів');
  await host.mouse.click(5, 5);
  const code = await host.locator('[data-testid=room-code]').getAttribute('data-code');
  const phones = [];
  for (const [i, n] of NAMES.entries()) {
    const ctx = await browser.newContext(i === 0 ? { ...devices['iPhone 13'], viewport: { width: 360, height: 640 } } : devices['Pixel 7']);
    if (process.env.THEME) await ctx.addInitScript((t) => localStorage.setItem('vk.theme', t), process.env.THEME);
    const p = await ctx.newPage();
    p.setDefaultTimeout(2500);
    watch(p, n);
    await p.goto(`${BASE}/?code=${code}`);
    await p.fill('input[autocomplete=nickname]', n);
    await p.click('text=Погнали!');
    await p.waitForSelector('text=Ти в грі!', { timeout: 10000 });
    phones.push(p);
  }
  for (let i = 0; i < Number(process.env.BOTS ?? 1); i++) await host.click('[data-testid=add-bot]').then(() => sleep(250));
  let vip = phones[0];
  for (const p of phones) if (await p.locator('text=Ти VIP').count()) vip = p;
  await vip.locator('text=Кросворд-диверсія').first().click();
  await vip.locator(`[data-testid=mode-${MODE}]`).first().click();
  await vip.click('text=Всі в зборі');
  const t0 = Date.now();
  const pub = () => host.evaluate(() => window.__gamePublic);
  const shots = new Map();
  /** Що вилазить за край: ТВ — вміст шпальти й колонки, телефон — вміст нижче краю */
  const edges = async (key) => {
    const tv = await host.evaluate(() => {
      const bad = [];
      for (const [box, sel] of [['.cw-side', 'p, b, span, h2, .cw-row, .cw-open'], ['.cw-sheet', '.cw-cell, h1, h2, p, figure']]) {
        const el = document.querySelector(box);
        if (!el) continue;
        const r0 = el.getBoundingClientRect();
        for (const e of el.querySelectorAll(sel)) {
          const r = e.getBoundingClientRect();
          if (r.width && (r.right > r0.right + 2 || r.bottom > r0.bottom + 2 || r.left < r0.left - 2 || r.top < r0.top - 2)) bad.push((e.textContent || e.className).slice(0, 40));
        }
      }
      // Рядок редакції: значки не мають виштовхувати ім'я
      for (const e of document.querySelectorAll('.cw-row')) if (e.scrollWidth > e.clientWidth + 2) bad.push('рядок ' + e.textContent.slice(0, 30));
      if (document.documentElement.scrollHeight > innerHeight + 2) bad.push('сторінка');
      return bad;
    });
    if (tv.length) console.log(`  ТВ ${key}: за краєм «${tv.join('», «')}»`);
    for (const [i, p] of phones.entries()) {
      const tall = await p.evaluate(() => Math.max(document.documentElement.scrollHeight - innerHeight, (document.querySelector('.cw-ph')?.scrollHeight ?? 0) - (document.querySelector('.cw-ph')?.clientHeight ?? 0))).catch(() => 0);
      if (tall > 4) console.log(`  телефон ${i} ${key}: вміст вищий за екран на ${tall}`);
    }
  };
  const snap = async (key, wait = 0) => {
    if (shots.has(key)) return;
    shots.set(key, 1);
    if (wait) await sleep(wait);
    await Promise.all([host.screenshot({ path: `${S}/cw-${key}.png` }), ...phones.map((p, i) => p.screenshot({ path: `${S}/cw-${key}-p${i}.png` }).catch(() => {}))]);
    await edges(key);
  };
  const tap = (p, sel, n = 0) => p.locator(sel).nth(n).click({ timeout: 900 }).then(() => true, () => false);
  const count = { typed: 0, fake: 0, smudge: 0, hint: 0, rescued: 0, pick: 0, accuse: 0 };
  const speed = Number(process.env.SPEED ?? 2);

  const write = async (p, text) => {
    await p.fill('[data-testid=cw-input]', text, { timeout: 900 }).catch(() => {});
    await tap(p, '[data-testid=cw-send]');
    await sleep(200);
  };
  const work = async (p, i, g) => {
    const alive = async () => ((await pub())?.phase === 'work');
    const spy = (await p.locator('[data-testid=cw-secret]').count()) > 0;
    const tabs = await p.locator('[data-testid^=cw-tab-]').evaluateAll((l) => l.map((e) => e.dataset.testid));
    for (const [k, id] of tabs.entries()) {
      if (!(await alive())) return;
      const w = Number(id.split('-')[2]);
      const now = (await pub()).words[w];
      if (now.text) continue;
      if (!(await tap(p, `[data-testid=${id}]`))) continue;
      const clue = ((await p.locator('[data-testid=cw-clue]').textContent({ timeout: 900 }).catch(() => '')) ?? '').trim();
      const answer = ANSWERS.get(clue);
      if (!answer) {
        errors.push(`нема відповіді на «${clue}»`);
        continue;
      }
      if (spy && k === 0) {
        await tap(p, '[data-testid=cw-secret]');
        await sleep(200);
        await snap('drawer');
        if (await tap(p, '[data-testid=cw-fake]', g.part === 1 ? 1 : 0)) count.fake++;
      } else if (!spy && i === 0 && k === 1 && g.part === 1) {
        await tap(p, '[data-testid=cw-hint]');
        await p.fill('[data-testid=cw-input]', answer.slice(0, 2)).catch(() => {});
        await snap('typing');
        count.hint++;
        await write(p, answer);
      } else {
        await write(p, answer);
        count[now.owner ? 'typed' : 'rescued']++;
      }
      await sleep(500 / speed);
    }
    if (spy) {
      // Чекаємо, поки можна підмінити літеру
      for (let t = 0; t < 60 && (await alive()); t++) {
        if (!(await p.locator('[data-testid=cw-drawer]').count())) await tap(p, '[data-testid=cw-secret]');
        if (await p.locator('[data-testid=cw-smudge]').count()) {
          await tap(p, '[data-testid=cw-smudge]');
          await sleep(150);
          await snap('smudge');
          if (await tap(p, '[data-testid=cw-smudge-at]', 1)) count.smudge++;
          break;
        }
        await sleep(300);
      }
      await snap('blots', 400);
    }
    if (!spy || i !== 0) await tap(p, '[data-testid=cw-ready]');
  };
  const act = async (p, i, g) => {
    if (g.phase === 'work') return work(p, i, g);
    await sleep(500);
    if (g.phase === 'desk') {
      const blot = await p.locator('[data-testid=cw-pick]').count();
      if (blot && (await tap(p, '[data-testid=cw-pick]', (i * 3 + 1) % blot))) count.pick++;
    }
    if (g.phase === 'vote' && (await tap(p, '[data-testid=cw-accuse]', 0))) count.accuse++;
  };
  const WAIT = { intro: 5000, role: 1500, work: 3500, desk: 7000, proof: 4500, vote: 7000, print: 6500, unmask: 4500 };
  const busy = new Set();
  const seen = new Set();
  let key = '';
  let g = null;
  while (Date.now() - t0 < LIMIT) {
    g = await pub().catch(() => null);
    const k = g?.phase && `${g.phase}|${g.issue}|${g.part}|${g.proofs.length}`;
    if (!k || k === key) {
      await sleep(100);
      continue;
    }
    key = k;
    seen.add(g.phase);
    if (g.phase === 'final') break;
    if (process.env.ONE && g.issue === 2) break;
    phones.forEach((p, i) => {
      if (busy.has(i)) return;
      busy.add(i);
      act(p, i, g).finally(() => busy.delete(i));
    });
    const tag = `${g.phase}${g.phase === 'work' ? g.part : ''}`;
    void snap(tag, WAIT[g.phase] / speed);
    if (g.phase === 'intro') void snap('rules', g.timer.duration * 0.8);
    if (g.phase === 'print') void snap('print-end', g.timer.duration * 0.93);
  }
  if (g?.phase !== 'final' && !(process.env.ONE && g?.issue === 2)) errors.push(`не дійшли до фіналу: ${g?.phase}, номер ${g?.issue}`);
  await sleep(2500);
  await snap(process.env.ONE ? 'second' : 'final');
  console.log(`фази: ${[...seen].join(', ')}; дії: ${JSON.stringify(count)}; ${Math.round((Date.now() - t0) / 1000)} с`);
  console.log(errors.length ? `ПОМИЛКИ:\n${errors.join('\n')}` : 'без помилок');
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})();
