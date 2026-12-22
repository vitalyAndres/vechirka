// «Пінбол по колу»: ТВ + PLAYERS телефонів (типово 3) і BOTS ботів із лобі. Телефони бачать кульки з кадрів ТВ і тиснуть фліпери.
// MODE=mix|battle|coop|sprint, THEME — тема, TV=1280x720, SHOT — префікс скріншотів, VIDEO=1 — записати відео ТВ.
// Сервер: GAME_SPEED=2; потрібні раунди — PINBALL_RULE=paint,bomb PINBALL_ARENA=mill,ring PINBALL_TWIST=dark.
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const N = Number(process.env.PLAYERS ?? 3);
const P = process.env.SHOT ?? 'pb';
const [TW, TH] = (process.env.TV ?? '1440x900').split('x').map(Number);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const theme = (ctx) => process.env.THEME && ctx.addInitScript((t) => localStorage.setItem('vk.theme', t), process.env.THEME);
  const hostCtx = await browser.newContext({ viewport: { width: TW, height: TH }, ...(process.env.VIDEO ? { recordVideo: { dir: S, size: { width: TW, height: TH } } } : {}) });
  await theme(hostCtx);
  await mockVoice(hostCtx);
  const host = await hostCtx.newPage();
  host.on('pageerror', (e) => errors.push('host: ' + e.message));
  await host.goto(`${BASE}/host`);
  await host.waitForSelector('text=Заходьте з телефонів');
  const code = await host.locator('[data-testid=room-code]').getAttribute('data-code');
  const phones = [];
  for (const n of ['Оля', 'Петро', 'Марта', 'Ярема', 'Соня', 'Тарас', 'Ліна', 'Богдан'].slice(0, N)) {
    const ctx = await browser.newContext({ ...devices['iPhone 13'], ...(phones.length === 1 ? { viewport: { width: 360, height: 640 } } : {}) });
    await theme(ctx);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(n + ': ' + e.message));
    await p.goto(`${BASE}/?code=${code}`);
    await p.fill('input[autocomplete=nickname]', n);
    await p.click('text=Погнали!');
    await p.waitForSelector('text=Ти в грі!');
    phones.push(p);
  }
  for (let i = 0; i < Number(process.env.BOTS ?? 0); i++) {
    await host.click('[data-testid=add-bot]');
    await sleep(250);
  }
  await phones[0].click('text=Пінбол по колу');
  const title = { mix: 'Мішаний турнір', battle: 'Битва', coop: 'Разом проти босів', sprint: 'Коротка партія' }[process.env.MODE];
  if (title) await phones[0].locator(`text=${title}`).first().click();
  await phones[0].click('text=Всі в зборі');
  await host.waitForSelector('[data-testid=pb-intro]', { timeout: 15000 });
  await sleep(Number(process.env.INTRO ?? 4200)); // заставка гри відкриває вступ не одразу
  await host.screenshot({ path: `${S}/${P}-01-intro.png` });
  await phones[0].screenshot({ path: `${S}/${P}-02-phone-intro.png` });

  const pub = () => host.evaluate(() => window.__gamePublic);
  let done = false;

  // Боти на телефонах: кулька майже на фліпері — тиснемо, із запізненням, як людина
  const seatOf = async (p) => Number(((await p.locator('[data-seat]').getAttribute('data-seat', { timeout: 20000 })) ?? '-1'));
  const players = phones.map(async (p, i) => {
    const seat = await seatOf(p);
    const last = { l: 0, r: 0 };
    while (!done) {
      const want = await host
        .evaluate((seat) => {
          const f = window.__pinball;
          const t = window.__pinballTable;
          const g = window.__gamePublic;
          if (!f || !t || g?.phase !== 'play') return null;
          const s = t.sides[t.seats[seat]];
          const out = { l: false, r: false, item: !!g.items[g.seats[seat]] };
          for (const [, x, y] of f.b) {
            const dx = x - s.m[0];
            const dy = y - s.m[1];
            const lx = dx * s.u[0] + dy * s.u[1];
            const ly = dx * s.d[0] + dy * s.d[1];
            if (ly < -125 || ly > -5 || Math.abs(lx) > t.gap) continue;
            out[lx < 0 ? 'l' : 'r'] = true;
          }
          return out;
        }, seat)
        .catch(() => null);
      if (!want) {
        await sleep(120);
        continue;
      }
      for (const side of ['l', 'r'])
        if (want[side] && Date.now() - last[side] > 380) {
          last[side] = Date.now();
          const btn = p.locator(`[data-testid=flip-${side}]`);
          await btn.dispatchEvent('pointerdown', { pointerId: 1 }, { timeout: 300 }).catch(() => {});
          setTimeout(() => btn.dispatchEvent('pointerup', { pointerId: 1 }, { timeout: 300 }).catch(() => {}), 140);
        }
      if (want.item && Math.random() < 0.02) await p.locator('[data-testid=pb-item]').dispatchEvent('pointerdown', {}, { timeout: 300 }).catch(() => {});
      if (i === 0 && Math.random() < 0.004) await p.locator('[data-testid=nudge]').dispatchEvent('pointerdown', {}, { timeout: 300 }).catch(() => {});
      await sleep(16);
    }
  });

  const shots = new Set();
  const shot = async (key, page = host, wait = 0) => {
    if (shots.has(key)) return;
    shots.add(key);
    if (wait) await sleep(wait);
    await page.screenshot({ path: `${S}/${P}-${key}.png` });
  };
  const log = [];
  const deadline = Date.now() + 540_000;
  let prev = '';
  while (Date.now() < deadline) {
    const g = await pub();
    if (!g) {
      await sleep(200);
      continue;
    }
    const r = g.round;
    const tag = `${r?.number}-${r?.rule}`;
    if (g.phase === 'roundIntro') await shot(`${tag}-a-card`, host, 700);
    if (g.phase === 'roundIntro' && r.number === 1) await shot('03-phone-round', phones[0]);
    if (g.phase === 'play') {
      if (!shots.has(`${tag}-b-play`)) {
        await sleep(Number(process.env.WAIT ?? 9000));
        await shot(`${tag}-b-play`);
        for (const [i, p] of phones.entries()) if (i < 3 && r.number === 1) await shot(`04-phone-${i}`, p);
      }
    }
    if (g.phase === 'roundEnd') {
      if (prev !== tag) {
        prev = tag;
        log.push(`${tag}/${r.arena}/${r.twist ?? '-'}: ${g.result.rows.map((x) => x.score).join(', ')}${g.hearts ? ` серця ${g.hearts.left}` : ''}`);
        console.log(log.at(-1));
      }
      await shot(`${tag}-c-end`, host, 800);
      if (r.number === 1) await shot('05-phone-end', phones[0]);
    }
    if (g.phase === 'final') break;
    await sleep(120);
  }
  done = true;
  await Promise.all(players);
  await sleep(3500);
  const g = await pub();
  await host.screenshot({ path: `${S}/${P}-99-final.png` });
  console.log('awards', (g?.awards ?? []).map((a) => a.title).join(', '));
  console.log('errors', errors.length, errors.slice(0, 5));
  await hostCtx.close();
  await browser.close();
  process.exit(g?.phase === 'final' && !errors.length ? 0 : 1);
})();
