// «До перших півнів»: ТВ + телефони (PLAYERS, типово 4). Боти відповідають навмання (тож часто
// потрапляють на випробування), а у випробуваннях грають «по-людськи»: запам'ятовують те, що
// показує ТВ, іноді помиляються. Сервер краще запускати з GAME_SPEED=2 і NIGHT_QUESTIONS=6;
// NIGHT_TRIALS=mirror,keys,… задає порядок випробувань.
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const N = Number(process.env.PLAYERS ?? 4);
const MIRROR = ['🐈‍⬛', '🕯️', '🌙', '🦉', '🍄', '🔮'];
const rnd = (n) => Math.floor(Math.random() * n);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const hostCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await mockVoice(hostCtx);
  const host = await hostCtx.newPage();
  host.on('pageerror', (e) => errors.push('host: ' + e.message));
  await host.goto(`${BASE}/host`);
  await host.waitForSelector('text=Заходьте з телефонів');
  const code = await host.locator('[data-testid=room-code]').getAttribute('data-code');
  const names = ['Оля', 'Петро', 'Марта', 'Тарас', 'Іра', 'Богдан'].slice(0, N);
  const phones = [];
  for (const n of names) {
    const p = await (await browser.newContext({ ...devices['iPhone 13'] })).newPage();
    p.on('pageerror', (e) => errors.push(n + ': ' + e.message));
    p.setDefaultTimeout(2500);
    await p.goto(`${BASE}/?code=${code}`);
    await p.fill('input[autocomplete=nickname]', n);
    await p.click('text=Погнали!');
    await p.waitForSelector('text=Ти в грі!');
    phones.push(p);
  }
  await phones[0].click('text=До перших півнів');
  await phones[0].click('text=Всі в зборі');
  await host.waitForSelector('text=Ви ночуєте в хаті', { timeout: 10000 });
  await host.waitForTimeout(1500);
  await host.screenshot({ path: `${S}/night-01-intro.png` });

  // Стан гри з ТВ + те, що ТВ показувало (боти «запам'ятовують»)
  let G = null;
  const seen = {};
  let stop = false;
  (async () => {
    while (!stop) {
      G = await host.evaluate(() => window.__gamePublic).catch(() => G);
      const t = G?.trial;
      if (t) {
        const k = `${G.question?.number}-${t.kind}`;
        seen[k] ??= {};
        if (t.seq) seen[k].seq = t.seq;
        if (t.spiders) seen[k].spiders = t.spiders;
        if (t.scene) seen[k].cats = t.scene.filter((c) => c === '🐈‍⬛').length;
        if (t.word) seen[k].word = t.word;
        if (t.broom) seen[k].broom = t.broom;
        if (t.keys) seen[k].keys = t.keys;
      }
      await sleep(80);
    }
  })();

  const stats = { answers: 0, trials: {}, ghosts: 0, finalRounds: 0 };
  const shots = new Set();
  async function shot(name, page = host, delay = 0) {
    if (shots.has(name)) return;
    shots.add(name);
    if (delay) await page.waitForTimeout(delay);
    await page.screenshot({ path: `${S}/night-${name}.png` });
  }

  /** Один хід бота на телефоні */
  async function play(p, i) {
    const g = G;
    if (!g) return;
    if (g.phase === 'question') {
      const b = p.locator('[data-answer]');
      if (await b.count()) {
        await sleep(400 + rnd(2500));
        await p.locator(`[data-answer="${Math.random() < 0.45 ? 0 : rnd(4)}"]`).click().catch(() => {});
        stats.answers++;
      }
      return;
    }
    if (g.phase === 'finalRound') {
      if (!(await p.locator('[data-run]:not([disabled])').count())) return;
      await sleep(500 + rnd(2500));
      for (let w = 0; w < 6; w++) if (Math.random() < 0.5) await p.locator(`[data-word="${w}"]`).click().catch(() => {});
      await p.locator('[data-run]').click().catch(() => {});
      return;
    }
    if (g.phase !== 'trial') return;
    const box = p.locator('[data-night-input]');
    if (!(await box.count())) return;
    const kind = await box.getAttribute('data-night-input').catch(() => null);
    // Поки ТВ показує — дивимося (ключі, прядка й мітла чекають усередині)
    if (!['keys', 'spin', 'broom', 'candle'].includes(kind) && Date.now() < g.trial.inputAt + 300) return;
    const mem = seen[`${g.question?.number}-${kind}`] ?? {};
    const sloppy = Math.random() < 0.3;
    // Сервер на тій самій машині — годинник спільний
    const serverNow = () => Date.now();
    switch (kind) {
      case 'candle': {
        const target = g.trial.inputAt + (sloppy ? 4500 + rnd(5000) : 6600 + rnd(800));
        await sleep(Math.max(0, target - serverNow()));
        await p.locator('[data-big]').dispatchEvent('pointerdown').catch(() => {});
        break;
      }
      case 'broom':
        await sleep(400 + rnd(6000));
        await p.locator('[data-big]:not([disabled])').dispatchEvent('pointerdown').catch(() => {});
        break;
      case 'chest':
      case 'paths':
      case 'court': {
        const opts = p.locator('[data-opt]');
        const n = await opts.count();
        if (n) await opts.nth(rnd(n)).click().catch(() => {});
        break;
      }
      case 'mirror': {
        const seq = mem.seq ?? [];
        for (let k = 0; k < 5; k++) {
          const idx = sloppy && k === 2 ? rnd(6) : Math.max(0, MIRROR.indexOf(seq[k]));
          await p.locator(`[data-mirror="${idx}"]`).click().catch(() => {});
        }
        break;
      }
      case 'spiders': {
        const cells = [...(mem.spiders ?? [])];
        if (sloppy) cells[0] = (cells[0] + 1) % 16;
        for (const c of new Set(cells)) await p.locator(`[data-spider="${c}"]`).click().catch(() => {});
        await p.locator('text=Готово').click({ timeout: 2000 }).catch(() => {});
        break;
      }
      case 'cats':
      case 'fortune': {
        const n = kind === 'cats' ? (mem.cats ?? 9) + (sloppy ? rnd(3) - 1 : 0) : 10 + rnd(200);
        await p.fill('input', String(n)).catch(() => {});
        await p.locator('text=Відповісти').click().catch(() => {});
        break;
      }
      case 'backwards': {
        const w = [...(mem.word ?? 'КІТ')].reverse().join('');
        await p.fill('input', sloppy ? w.slice(1) : w.toLowerCase()).catch(() => {});
        await p.locator('text=Готово').click().catch(() => {});
        break;
      }
      case 'spin': {
        const end = g.trial.endsAt;
        while (serverNow() < end - 200 && G?.phase === 'trial') {
          await p.locator('[data-spin]:not([disabled])').dispatchEvent('pointerdown').catch(() => {});
          await sleep(60 + rnd(90));
        }
        break;
      }
      case 'keys': {
        const k = mem.keys;
        if (!k) return;
        for (let r = 0; r < k.lit.length; r++) {
          const at = k.at[r] + 300 + rnd(700);
          await sleep(Math.max(0, at - serverNow()));
          await p.locator(`[data-key="${sloppy && r === 1 ? (k.lit[r] + 1) % 6 : k.lit[r]}"]`).dispatchEvent('pointerdown').catch(() => {});
        }
        break;
      }
    }
    stats.trials[kind] = (stats.trials[kind] ?? 0) + 1;
    if (i === 0 || !shots.has(`phone-${kind}`)) await shot(`phone-${kind}`, p);
  }

  // Боти грають паралельно
  const busy = new Set();
  const deadline = Date.now() + 600_000;
  let lastPhase = '';
  while (Date.now() < deadline) {
    if (await host.locator('text=Ще раз!').count()) break;
    const g = G;
    if (g) {
      const key = `${g.phase}-${g.question?.number}-${g.trial?.kind}-${g.final?.round}`;
      if (key !== lastPhase) {
        lastPhase = key;
        if (g.phase === 'trialResult') stats.ghosts = g.ghosts.length;
        if (g.phase === 'finalReveal') stats.finalRounds++;
        console.log(`${g.phase} ${g.question?.number ?? ''} ${g.trial?.kind ?? ''} привиди: ${g.ghosts.length}${g.losers?.length ? ' програли: ' + g.losers.length : ''}`);
        if (g.phase === 'question') shot(`02-question`, host, 1500);
        if (g.phase === 'reveal') shot(`03-reveal`, host, 1200);
        if (g.phase === 'trialIntro') shot(`10-intro-${g.trial.kind}`, host, 1200);
        if (g.phase === 'trial') {
          shot(`11-trial-${g.trial.kind}`, host, ['mirror', 'cats', 'spiders'].includes(g.trial.kind) ? 1400 : 2500);
          if (['mirror', 'cats', 'spiders', 'keys', 'broom'].includes(g.trial.kind)) shot(`12-trial-${g.trial.kind}-input`, host, Math.max(0, g.trial.inputAt - g.serverNow) + 1200);
        }
        if (g.phase === 'trialResult') shot(`13-result-${g.trial.kind}`, host, 1800);
        if (g.phase === 'calm') shot(`04-calm`, host, 800);
        if (g.phase === 'finalIntro') shot(`20-final-intro`, host, 1200);
        if (g.phase === 'finalRound') shot(`21-escape`, host, 3500);
        if (g.phase === 'finalReveal') shot(`22-escape-reveal-${g.final.round}`, host, 1500);
      }
      phones.forEach((p, i) => {
        if (busy.has(i)) return;
        busy.add(i);
        play(p, i)
          .catch((e) => console.log('bot', e.message))
          .finally(() => setTimeout(() => busy.delete(i), 150));
      });
      if (g.phase === 'question' && !shots.has('phone-question')) shot('phone-question', phones[1], 300);
      if (g.phase === 'finalRound' && !shots.has('phone-final')) shot('phone-final', phones[1], 600);
    }
    await sleep(120);
  }
  stop = true;
  await host.waitForTimeout(3500);
  await host.screenshot({ path: `${S}/night-30-final.png` });
  await phones[0].screenshot({ path: `${S}/night-30-phone-final.png` });
  const spoken = await host.evaluate(() => window.__spoken);
  const cut = await host.evaluate(() => window.__cut);
  const finished = (await host.locator('text=Ще раз!').count()) > 0;
  console.log(spoken.map((s) => '  🗣️ ' + s).join('\n'));
  console.log(
    `гравців: ${N} | відповідей: ${stats.answers} | випробування: ${JSON.stringify(stats.trials)} | духів: ${stats.ghosts} | раундів утечі: ${stats.finalRounds} | обірвано фраз: ${cut.length} | фінал: ${finished ? 'так' : 'НІ'}`,
  );
  console.log('помилки:', errors.length ? errors : 'немає');
  await browser.close();
  process.exit(errors.length || !finished ? 1 : 0);
})();
