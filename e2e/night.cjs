// «До перших півнів»: ТВ + телефони (PLAYERS, типово 4). Гравці відповідають навмання, а у випробуваннях
// грають «по-людськи»: запам'ятовують те, що показує ТВ, іноді помиляються.
// Заодно міряє, чи все влазить: ТВ 1280×720 і телефон 360×640, без прокрутки й обрізаного тексту.
// Сервер краще запускати з GAME_SPEED=2; NIGHT_ROOMS=hide,hush,… задає кімнати, NIGHT_HOURS=4 — скільки годин.
const { chromium } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const N = Number(process.env.PLAYERS ?? 4);
const LIMIT = Number(process.env.LIMIT ?? 480_000);
const MIRROR = ['🐈‍⬛', '🕯️', '🌙', '🦉', '🍄', '🔮'];
const rnd = (n) => Math.floor(Math.random() * n);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = (at) => sleep(Math.max(0, at - Date.now())); // сервер на тій самій машині — годинник спільний

/** Що не влізло: прокрутка сторінки, текст за межами екрана гри, сцена поверх столу */
const misfits = () => {
  const out = [];
  const d = document.documentElement;
  if (d.scrollHeight > innerHeight + 1) out.push(`прокрутка ${d.scrollHeight - innerHeight}px`);
  if (d.scrollWidth > innerWidth + 1) out.push(`вбік ${d.scrollWidth - innerWidth}px`);
  const nt = document.querySelector('.nt');
  if (!nt) return out;
  const box = nt.getBoundingClientRect();
  const stage = nt.querySelector('.nt-stage');
  const floor = stage ? stage.getBoundingClientRect().bottom : box.bottom;
  for (const el of nt.querySelectorAll('h1,h2,p,span,button,input')) {
    if (!el.textContent.trim() || !el.getClientRects().length) continue;
    const r = el.getBoundingClientRect();
    const low = stage?.contains(el) ? floor : box.bottom;
    if (r.bottom > low + 3 || r.top < box.top - 3 || r.right > box.right + 3 || r.left < box.left - 3) out.push(`«${el.textContent.trim().slice(0, 30)}» ${Math.round(Math.max(r.bottom - low, box.top - r.top, r.right - box.right, box.left - r.left))}px`);
  }
  return out;
};

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const hostCtx = await browser.newContext({ viewport: { width: 1280, height: 720 }, ...(process.env.CALM ? { reducedMotion: 'reduce' } : {}) });
  await mockVoice(hostCtx);
  const host = await hostCtx.newPage();
  host.on('pageerror', (e) => errors.push('host: ' + e.message));
  await host.goto(`${BASE}/host`);
  await host.waitForSelector('text=Заходьте з телефонів');
  const code = await host.locator('[data-testid=room-code]').getAttribute('data-code');
  const names = ['Оля', 'Петро', 'Марта', 'Тарас', 'Іра', 'Богдан', 'Валентина-Марія', 'Лев'].slice(0, N);
  // Перший заходить сам — йому дістається пульт; решта — разом
  const join = async (n) => {
    const ctx = await browser.newContext({ viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true });
    if (process.env.THEME) await ctx.addInitScript((t) => localStorage.setItem('vk.theme', t), process.env.THEME);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(n + ': ' + e.message));
    p.setDefaultTimeout(2500);
    await p.goto(`${BASE}/?code=${code}`);
    await p.fill('input[autocomplete=nickname]', n);
    await p.click('text=Погнали!');
    await p.waitForSelector('text=Ти в грі!', { timeout: 15000 });
    return p;
  };
  const phones = [await join(names[0])];
  phones.push(...(await Promise.all(names.slice(1).map(join))));
  const vip = phones[0];
  await vip.click('text=До перших півнів', { timeout: 8000 });
  await vip.click('text=Всі в зборі', { timeout: 8000 });

  let G = null;
  const seen = {};
  let stop = false;
  const roomKey = () => `${G?.hour}-${G?.trial?.kind}`;
  (async () => {
    while (!stop) {
      G = await host.evaluate(() => window.__gamePublic).catch(() => G);
      const t = G?.trial;
      if (t) {
        const m = (seen[roomKey()] ??= {});
        if (t.seq) m.seq = t.seq;
        if (t.spiders) m.spiders = t.spiders;
        if (t.scene) m.cats = t.scene.filter((c) => c === '🐈‍⬛').length;
        if (t.word) m.word = t.word;
        if (t.keys) m.keys = t.keys;
      }
      await sleep(80);
    }
  })();

  const stats = { answers: 0, votes: 0, haunts: 0, trials: {}, turns: 0, died: 0, revived: 0, events: {} };
  const fit = new Set();
  const shots = new Set();
  async function shot(name, page = host, delay = 0) {
    if (shots.has(name)) return;
    shots.add(name);
    const phase = G?.phase;
    if (delay) await page.waitForTimeout(delay);
    if (G?.phase !== phase) return void shots.delete(name);
    for (const m of await page.evaluate(misfits).catch(() => [])) fit.add(`${name}: ${m}`);
    await page.screenshot({ path: `${S}/night-${name}.png` }).catch(() => {});
  }

  /** Один хід гравця на телефоні */
  async function play(p, i) {
    const g = G;
    if (!g) return;
    const tap = (sel) => p.locator(sel).first().dispatchEvent('pointerdown').catch(() => {});
    if (g.phase === 'doors') {
      if (i === 1) await shot('phone-doors', p, 300);
      await sleep(400 + rnd(1500));
      await p.locator(`[data-door="${rnd(3)}"]`).click().catch(() => {});
      stats.votes++;
      return sleep(1500);
    }
    if (g.phase === 'question') {
      const haunt = p.locator('[data-testid=haunt] button');
      if (await haunt.count()) {
        await shot('phone-haunt', p);
        await haunt.first().click().then(() => stats.haunts++).catch(() => {});
      }
      if (await p.locator('[data-testid=haunted]').count()) return shot('phone-haunted', p);
      if (!(await p.locator('[data-answer]').count())) return;
      await shot(`phone-q-${g.room}`, p);
      await sleep(300 + rnd(1800));
      await p.locator(`[data-answer="${rnd(4)}"]`).click({ timeout: 1000 }).then(() => stats.answers++).catch(() => {});
      return;
    }
    if (g.phase === 'plan') {
      if (!(await p.locator('[data-go]:not([disabled])').count())) return;
      await shot(`phone-plan-${(await p.locator('.nt-ph').getAttribute('data-ghost')) === 'true' ? 'ghost' : 'alive'}`, p, 200);
      const dirs = ['r', 'r', 'r', 'u', 'd'];
      for (let k = 0; k < 3; k++) await p.locator(`[data-dir="${dirs[rnd(5)]}"]:not([disabled])`).click({ timeout: 400 }).catch(() => {});
      await p.locator('[data-go]').click().catch(() => {});
      return;
    }
    if (g.phase !== 'trial') return;
    const box = p.locator('[data-night-input]');
    if (!(await box.count())) return;
    const kind = await box.getAttribute('data-night-input').catch(() => null);
    const stage = await box.getAttribute('data-stage').catch(() => null);
    if (!kind) return;
    const mem = seen[roomKey()] ?? {};
    const sloppy = Math.random() < 0.3;
    await shot(`phone-${kind}${stage && stage !== kind ? '-' + stage : ''}`, p, 150);
    switch (kind) {
      case 'candle':
        await until(g.trial.inputAt + (sloppy ? 4500 + rnd(5000) : 6600 + rnd(800)));
        await tap('[data-big]');
        break;
      case 'broom':
        await until(g.trial.inputAt + 400 + rnd(6000));
        await tap('[data-big]:not([disabled])');
        break;
      case 'chest':
      case 'paths':
      case 'hide':
      case 'court': {
        await sleep(300 + rnd(1500));
        const opts = p.locator('[data-opt]');
        const n = await opts.count();
        if (n) await opts.nth(rnd(n)).click().catch(() => {});
        break;
      }
      case 'double':
        if (stage === 'write') {
          await sleep(500 + rnd(1500));
          await p.fill('input', ['темно', 'холодно', 'щось знайоме', 'у бабусі таке', 'ніч'][rnd(5)]).catch(() => {});
          await p.locator('[data-ready]').click().catch(() => {});
        } else {
          await sleep(800 + rnd(2500));
          const opts = p.locator('[data-opt]');
          const n = await opts.count();
          if (n) await opts.nth(rnd(n)).click().catch(() => {});
        }
        break;
      case 'mirror':
        for (let k = 0; k < 5; k++) await p.locator(`[data-mirror="${sloppy && k === 2 ? rnd(6) : Math.max(0, MIRROR.indexOf(mem.seq?.[k]))}"]`).click().catch(() => {});
        break;
      case 'spiders': {
        const cells = [...(mem.spiders ?? [0, 1, 2, 3])];
        if (sloppy) cells[0] = [...Array(16).keys()].find((c) => !cells.includes(c));
        for (const c of cells) await p.locator(`[data-spider="${c}"]`).click().catch(() => {});
        await p.locator('[data-ready]').click().catch(() => {});
        break;
      }
      case 'cats':
      case 'fortune':
      case 'backwards': {
        const w = [...(mem.word ?? 'КІТ')].reverse().join('').toLowerCase();
        await p.fill('input', kind === 'cats' ? String((mem.cats ?? 9) + (sloppy ? 2 : 0)) : kind === 'fortune' ? String(10 + rnd(200)) : sloppy ? w.slice(1) : w).catch(() => {});
        await p.locator('[data-ready]').click().catch(() => {});
        break;
      }
      case 'spin':
        await until(g.trial.inputAt);
        while (Date.now() < g.trial.endsAt - 200 && G?.phase === 'trial') {
          await tap('[data-spin]:not([disabled])');
          await sleep(60 + rnd(90));
        }
        break;
      case 'keys':
        for (let r = 0; r < (mem.keys?.lit.length ?? 0); r++) {
          await until(mem.keys.at[r] + 300 + rnd(500));
          await tap(`[data-key="${sloppy && r === 1 ? (mem.keys.lit[r] + 1) % 6 : mem.keys.lit[r]}"]`);
        }
        break;
      case 'hush': {
        // Перший іде напролом, решта стежать за очима
        await until(g.trial.inputAt + 100);
        const b = p.locator('[data-hush]');
        const send = (type) => b.dispatchEvent(type, { pointerId: 1 }, { timeout: 500 }).catch(() => {});
        let on = false;
        while (G?.phase === 'trial' && Date.now() < g.trial.endsAt && (await b.count())) {
          const want = i === 0 || G.trial?.hush?.eyes === 'shut';
          if (want !== on) await send((on = want) ? 'pointerdown' : 'pointerup');
          await sleep(60);
        }
        break;
      }
    }
    stats.trials[kind] = (stats.trials[kind] ?? 0) + 1;
  }

  const busy = new Set();
  const deadline = Date.now() + LIMIT;
  let last = '';
  while (Date.now() < deadline && G?.phase !== 'final') {
    const g = G;
    if (g) {
      const key = `${g.phase}-${g.hour}-${g.question?.number}-${g.trial?.stage}-${g.yard?.turn}`;
      if (key !== last) {
        last = key;
        const t = g.trial;
        if (g.phase === 'intro') shot('01-intro', host, 5200);
        if (g.phase === 'doors') shot(g.hour === 1 ? '02-doors' : '03-doors-later', host, 1800);
        if (g.phase === 'enter') {
          shot(`04-enter-${g.room}`, host, 2900);
          shot('phone-enter', phones[1], 500);
          console.log(`${g.hour}: ${g.room}${g.omen ? ', прикмета ' + g.omen : ''}`);
        }
        if (g.phase === 'question') shot(`05-q-${g.room}`, host, 900);
        if (g.phase === 'reveal') {
          shot(`06-reveal-${g.room}`, host, 500);
          shot('phone-reveal', phones[1], 300);
        }
        if (t && g.phase === 'trial') {
          const show = t.inputAt - g.serverNow;
          const tag = t.kind + (t.stage ? '-' + t.stage : '');
          shot(`10-${tag}`, host, t.stage === 'search' ? 3200 : show > 1500 ? show * 0.6 : 1200);
          if (show > 800) shot(`11-${tag}-input`, host, show + 900);
        }
        if (g.phase === 'verdict') {
          stats.died += g.verdict.died.length;
          stats.revived += g.verdict.revived.length;
          shot(`12-verdict-${g.room}`, host, 1900);
          shot(`phone-verdict-${g.verdict.burned && Object.keys(g.verdict.burned).length ? 'burn' : 'ok'}`, phones[1], 400);
        }
        if (g.phase === 'yardIntro') {
          shot('20-yard-intro', host, 1000);
          shot('phone-yard-intro', phones[1], 300);
        }
        if (g.phase === 'plan') {
          stats.turns = g.yard.turn;
          shot(`21-plan-${g.yard.turn}`, host, 1300);
        }
        if (g.phase === 'move') {
          for (const e of g.yard.frames.flatMap((f) => f.events)) stats.events[e.t] = (stats.events[e.t] ?? 0) + 1;
          shot(`22-move-${g.yard.turn}`, host, 1000);
          shot('phone-moved', phones[1], (g.yard.stepMs ?? 800) * 3 + 200);
        }
      }
      if (g.trial?.hush?.eyes === 'open') shot('11-hush-open', host);
      phones.forEach((p, i) => {
        if (busy.has(i)) return;
        busy.add(i);
        play(p, i)
          .catch((e) => console.log('гравець', e.message.split('\n')[0]))
          .finally(() => setTimeout(() => busy.delete(i), 150));
      });
    }
    await sleep(100);
  }
  stop = true;
  const finished = G?.phase === 'final';
  await host.waitForTimeout(3500);
  await host.screenshot({ path: `${S}/night-30-final.png` });
  const spoken = (await host.evaluate(() => window.__spoken)) ?? [];
  const cut = (await host.evaluate(() => window.__cut)) ?? [];
  if (process.env.VOICE) console.log(spoken.map((s) => '  🗣️ ' + s).join('\n'));
  console.log(`гравців: ${N} | ${JSON.stringify(stats)} | обірвано фраз: ${cut.length} | фінал: ${finished ? 'так' : 'НІ'}`);
  console.log('не влізло:', fit.size ? [...fit] : 'усе влізло');
  console.log('помилки:', errors.length ? errors : 'немає');
  await browser.close();
  process.exit(errors.length || fit.size || !finished ? 1 : 0);
})();
