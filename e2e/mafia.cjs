// «Мафія»: ТВ + телефони + боти до фіналу. Знімає кожну фазу на ТВ і на першому телефоні.
// MODE=main|classic|wild, PHONES=2, BOTS=4, THEME=paper, W=1280 H=720, LIMIT=100 (с), SPOKEN=1 — репліки ведучого, CALM=1
// Сервер: GAME_SPEED=2..4 INTRO_HOLD=off, MAFIA_ROLES=don,cop,… — ролі за порядком входу, MAFIA_EVENTS=masks,silence,…
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const MODE = process.env.MODE ?? 'main';
const TITLE = { main: 'Місто не спить', classic: 'Заплющені очі', wild: 'Божевільне місто' }[MODE];
const NAMES = ['Оля', 'Петро', 'Максиміліан', 'Марта', 'Іван', 'Зоряна', 'Тарас', 'Ліна'].slice(0, Number(process.env.PHONES ?? 2));
const LIMIT = Number(process.env.LIMIT ?? 100) * 1000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const hostCtx = await browser.newContext({ viewport: { width: Number(process.env.W ?? 1280), height: Number(process.env.H ?? 720) }, reducedMotion: process.env.CALM ? 'reduce' : 'no-preference', ...(process.env.VIDEO ? { recordVideo: { dir: S, size: { width: 1280, height: 720 } } } : {}) });
  await mockVoice(hostCtx);
  const host = await hostCtx.newPage();
  host.on('pageerror', (e) => errors.push('ТВ: ' + e.message));
  await host.goto(`${BASE}/host`);
  await host.waitForSelector('text=Заходьте з телефонів');
  const code = await host.locator('[data-testid=room-code]').getAttribute('data-code');
  const phones = [];
  for (const [i, n] of NAMES.entries()) {
    const ctx = await browser.newContext(i === 0 ? { ...devices['iPhone 13'], viewport: { width: 360, height: 640 } } : devices['Pixel 7']);
    if (process.env.THEME) await ctx.addInitScript((t) => localStorage.setItem('vk.theme', t), process.env.THEME);
    const p = await ctx.newPage();
    p.setDefaultTimeout(2500);
    p.on('pageerror', (e) => errors.push(n + ': ' + e.message));
    await p.goto(`${BASE}/?code=${code}`);
    await p.fill('input[autocomplete=nickname]', n);
    await p.click('text=Погнали!');
    await p.waitForSelector('text=Ти в грі!', { timeout: 10000 });
    phones.push(p);
  }
  for (let i = 0; i < Number(process.env.BOTS ?? 4); i++) await host.click('[data-testid=add-bot]').then(() => sleep(250));
  let vip = phones[0];
  for (const p of phones) if (await p.locator('text=Ти VIP').count()) vip = p;
  await vip.locator('text=Мафія').first().click();
  await vip.locator(`text=${TITLE}`).first().click();
  await vip.click('text=Всі в зборі');
  const t0 = Date.now();
  const pub = () => host.evaluate(() => window.__gamePublic);
  const shots = new Map();
  /** Не більше двох знімків кожної фази */
  const snap = async (key, wait = 0) => {
    const n = shots.get(key) ?? 0;
    if (n >= Number(process.env.SHOTS ?? 2)) return;
    shots.set(key, n + 1);
    if (wait) await sleep(wait);
    await Promise.all([host.screenshot({ path: `${S}/mf-${key}-${n}.png` }), phones[0].screenshot({ path: `${S}/mf-${key}-${n}-p.png` })]);
    const tall = await phones[0].evaluate(() => document.documentElement.scrollHeight - innerHeight);
    if (tall > 4) console.log(`  телефон ${key}: вміст вищий за екран на ${tall}`);
  };
  const tap = async (p, sel, k = 0) => {
    const all = p.locator(sel);
    const n = await all.count();
    if (!n) return false;
    return all
      .nth(Math.floor((k % 1) * n))
      .click({ timeout: 900 })
      .then(() => true, () => false);
  };
  /** Що робить телефон у цій фазі */
  const play = async (p, g, i) => {
    const r = Math.random();
    if (g.phase === 'roles') {
      if (await tap(p, '[data-testid=mafia-card]')) {
        await sleep(700);
        if (!i) await snap('role');
        await tap(p, '[data-testid=mafia-seen]:enabled');
      }
    } else if (g.phase === 'night') {
      if (await p.locator('[data-testid=mafia-ghost]').count()) await tap(p, '[data-testid=mafia-person]', r);
      else {
        if (r < 0.4) await tap(p, '[data-testid=mafia-pocket]');
        await tap(p, '[data-testid=mafia-person]:enabled', r);
      }
    } else if (g.phase === 'dawn') await tap(p, '[data-testid=mafia-dying] [data-testid=mafia-person]:enabled', r);
    else if (g.phase === 'talk') {
      await tap(p, '[data-testid=mafia-talk] [data-testid=mafia-person]', r);
      await tap(p, '[data-testid=mafia-why] button', Math.random());
      if (r < 0.5 && (await tap(p, '[data-testid=mafia-claim-open]'))) await tap(p, '[data-testid=mafia-claims] button', Math.random());
      if (!i) await snap('talk', 900);
      await sleep(Number(process.env.TALK ?? 2500));
      await tap(p, '[data-testid=mafia-ready][data-on=false]');
    } else if (g.phase === 'vote' || g.phase === 'revote') await tap(p, '[data-testid=mafia-vote] [data-testid=mafia-person]', r);
  };
  const WAIT = { intro: 1500, roles: 1600, dusk: 900, night: 1700, dawn: 2400, paper: 1500, count: 1900, exile: 2100, truth: 3300 };
  const speed = Number(process.env.SPEED ?? 2);
  let key = '';
  let g = null;
  const seen = new Set();
  while (Date.now() - t0 < LIMIT) {
    g = await pub().catch(() => null);
    if (!g?.phase) {
      await sleep(150);
      continue;
    }
    const k = `${g.phase}|${g.day}|${g.turn}|${g.tally?.again}`;
    if (k === key) {
      await sleep(120);
      continue;
    }
    key = k;
    seen.add(g.phase);
    if (g.phase === 'final') break;
    const name = g.phase + (g.turn ? `-${g.turn}` : '') + (g.phase === 'dawn' && g.morning?.victim ? '-lost' : '');
    const work = Promise.all(phones.map((p, i) => play(p, g, i).catch((e) => errors.push(`${NAMES[i]} ${g.phase}: ${e.message.split('\n')[0]}`))));
    if (g.phase !== 'talk') await snap(name, ((WAIT[g.phase] ?? 1200) * 2) / speed);
    await work;
  }
  await sleep(2500);
  if (g?.phase === 'final') await host.screenshot({ path: `${S}/mf-final.png` });
  const wide = await host.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  if (wide > 4) errors.push(`ТВ вищий за екран на ${wide}`);
  console.log(`режим ${MODE} | гравців ${NAMES.length}+${process.env.BOTS ?? 4} | ніч ${g?.day} | ${((Date.now() - t0) / 1000) | 0} с | фінал: ${g?.phase === 'final' ? 'так' : 'НІ, ' + g?.phase} | фази: ${[...seen].join(', ')}`);
  console.log('errors:', errors.length ? errors.join('\n') : 'none');
  if (process.env.SPOKEN) for (const l of await host.evaluate(() => window.__spoken)) console.log('  ' + l);
  await hostCtx.close();
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
