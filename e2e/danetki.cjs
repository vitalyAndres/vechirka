// «Данетки»: ТВ + телефони + боти до фіналу. Знімає кожну фазу на ТВ і телефонах, перевіряє краї екрана.
// MODE=main|keeper|short, PHONES=2, BOTS=2, THEME=paper, W=1280 H=720, LIMIT=110 (с), LONG=1 — довгі імена, CALM=1
// Сервер: GAME_SPEED=2..4 INTRO_HOLD=off, DANETKI_TWISTS=liar,hush
const { chromium, devices } = require('playwright');
const os = require('os');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? os.tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const MODE = process.env.MODE ?? 'main';
const NAMES = (process.env.LONG ? ['Максиміліан Великий', 'Олександра-Марія К', 'Зоряна Непосидюча', 'Тарас Бульба Молод'] : ['Оля', 'Петро', 'Марта', 'Іван']).slice(0, Number(process.env.PHONES ?? 2));
const LIMIT = Number(process.env.LIMIT ?? 110) * 1000;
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
  await host.goto(`${BASE}/host`);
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
  for (let i = 0; i < Number(process.env.BOTS ?? 2); i++) await host.click('[data-testid=add-bot]').then(() => sleep(250));
  let vip = phones[0];
  for (const p of phones) if (await p.locator('text=Ти VIP').count()) vip = p;
  await vip.locator('text=Данетки').first().click();
  await vip.locator(`[data-testid=mode-${MODE}]`).first().click();
  await vip.click('text=Всі в зборі');
  const t0 = Date.now();
  const pub = () => host.evaluate(() => window.__gamePublic);
  const shots = new Map();
  /** Що вилазить за край: ТВ — тексти поза екраном, телефон — вміст нижче краю */
  const edges = async (key) => {
    const tv = await host.evaluate(() => {
      const box = document.querySelector('.dn-in')?.getBoundingClientRect();
      if (!box) return [];
      const bad = [...document.querySelectorAll('.dn-in p, .dn-in h1, .dn-in h2, .dn-row, .dn-slip, .dn-tag, .dn-face')].filter((e) => {
        const r = e.getBoundingClientRect();
        return r.width && getComputedStyle(e).opacity > 0 && (r.right > box.right + 2 || r.bottom > box.bottom + 2 || r.left < box.left - 2 || r.top < box.top - 2);
      });
      const log = document.querySelector('.dn-log');
      if (log && log.scrollHeight > log.clientHeight + 2) bad.push(log);
      for (const t of document.querySelectorAll('.dn-tale')) if (t.scrollHeight > t.parentElement.clientHeight + 2) bad.push(t);
      return bad.map((e) => e.textContent.slice(0, 40));
    });
    if (tv.length) console.log(`  ТВ ${key}: за краєм «${tv.join('», «')}»`);
    const tall = await phones[0].evaluate(() => Math.max(document.documentElement.scrollHeight - innerHeight, (document.querySelector('.dn-ph')?.scrollHeight ?? 0) - (document.querySelector('.dn-ph')?.clientHeight ?? 0))).catch(() => 0);
    if (tall > 4) console.log(`  телефон ${key}: вміст вищий за екран на ${tall}`);
  };
  const snap = async (key, wait = 0) => {
    const n = shots.get(key) ?? 0;
    if (n >= Number(process.env.SHOTS ?? 1)) return;
    shots.set(key, n + 1);
    if (wait) await sleep(wait);
    await Promise.all([host.screenshot({ path: `${S}/dn-${key}-${n}.png` }), ...phones.slice(0, 2).map((p, i) => p.screenshot({ path: `${S}/dn-${key}-${n}-p${i}.png` }).catch(() => {}))]);
    await edges(key);
  };
  const tap = (p, sel, n = 0) => p.locator(sel).nth(n).click({ timeout: 900 }).then(() => true, () => false);
  const count = { asked: 0, found: 0, solved: 0, early: 0, said: 0, claims: 0 };
  const solve = async (p) => {
    for (let i = 0; i < 3; i++) await tap(p.locator('[data-testid=dan-gap]').nth(i), '.dn-opt', Math.floor(Math.random() * 4));
    await snap('solve-pick');
    if (await tap(p, '[data-testid=dan-lock]')) count.solved++;
  };
  const words = ['хвороба', 'гроші', 'робота', 'смерть', 'тварина', 'людина'];
  const act = async (p, i, g, id) => {
    if (g.phase === 'ask' && !g.locked.includes(id)) {
      if (i === 0 && g.wave === 2 && g.round > 1 && !count.early) {
        await tap(p, '[data-testid=dan-solve]');
        await snap('sure');
        if (await tap(p, '[data-testid=dan-solve-yes]')) count.early++;
        await p.waitForSelector('[data-testid=dan-gap]').catch(() => errors.push('розгадка не відкрилась'));
        return solve(p);
      }
      if (i === 0) {
        await p.fill('[data-testid=dan-find]', words[(g.round * 3 + g.wave) % words.length]).catch(() => {});
        await p.keyboard.press('Enter');
        await sleep(300);
        const hit = await p.locator('[data-testid=dan-reset]').count();
        await snap(hit ? 'found' : 'nofound');
        if (hit) count.found++;
        if (g.round === 1 && g.wave === 1) await tap(p, '[data-testid=dan-whisper]');
      }
      if (await tap(p, '[data-testid=dan-card]', i % 2)) count.asked++;
    } else if (g.phase === 'solve') await solve(p);
    else if (g.phase === 'story' && g.keeper === id) {
      await sleep(1500);
      await tap(p, '[data-testid=dan-ready]');
    } else if (g.phase === 'talk' && g.asker === id && !g.current) {
      if (g.log.length > 5 && Math.random() < 0.4) return void ((await tap(p, '[data-testid=dan-claim]')) && count.claims++);
      await tap(p, '[data-testid=dan-bank]');
      await snap('bank');
      if (await tap(p, '[data-testid=dan-card]')) count.asked++;
    } else if (g.phase === 'talk' && g.keeper === id && g.current) {
      await sleep(400);
      await snap('keeper');
      const free = await p.locator('[data-testid=dan-knot]:enabled').count();
      if (free && Math.random() < 0.3) await tap(p, '[data-testid=dan-knot]:enabled');
      else await tap(p, `[data-testid=dan-say-${['yes', 'no', 'skip'][g.log.length % 3]}]`);
      count.said++;
      await sleep(350);
      await snap('said');
    } else if (g.phase === 'claim' && g.keeper === id) {
      await sleep(700);
      await tap(p, `[data-testid=dan-judge-${count.claims > 1 ? 'yes' : 'no'}]`);
    }
  };
  const ids = [];
  for (const p of phones) ids.push(await p.evaluate(() => localStorage.getItem('vk.playerId')));
  const WAIT = { intro: 8000, story: 3000, ask: 900, answer: 3900, solve: 2200, talk: 700, claim: 900, truth: 9000, tally: 3500 };
  const speed = Number(process.env.SPEED ?? 2);
  const busy = new Set();
  const seen = new Set();
  let key = '';
  let g = null;
  while (Date.now() - t0 < LIMIT) {
    g = await pub().catch(() => null);
    const k = g?.phase && `${g.phase}|${g.round}|${g.wave}|${g.asker}|${g.current}|${g.log.length}|${g.claimer}`;
    if (!k || k === key) {
      await sleep(100);
      continue;
    }
    key = k;
    seen.add(g.phase);
    if (g.phase === 'final') break;
    phones.forEach((p, i) => {
      if (busy.has(i)) return;
      busy.add(i);
      act(p, i, g, ids[i]).finally(() => busy.delete(i));
    });
    void snap(g.phase === 'ask' ? `ask${g.wave}` : g.phase === 'story' ? `story${g.round}` : g.twist && g.phase === 'answer' ? `answer-${g.twist}` : g.phase, WAIT[g.phase] / speed);
    if (g.phase === 'answer' && g.log.at(-1).knot !== null) void snap('knot', 4600 / speed);
  }
  if (g?.phase !== 'final') errors.push(`не дійшли до фіналу: ${g?.phase}, історія ${g?.round}`);
  await sleep(2500);
  await snap('final');
  console.log(`фази: ${[...seen].join(', ')}; дії: ${JSON.stringify(count)}; ${Math.round((Date.now() - t0) / 1000)} с`);
  console.log(errors.length ? `ПОМИЛКИ:\n${errors.join('\n')}` : 'без помилок');
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})();
