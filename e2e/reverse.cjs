// «Реверс»: ТВ з підставним мікрофоном + телефони + боти до фіналу. Знімає кожну фазу на ТВ і телефонах.
// MODE=main|parrot|guess|chain, PHONES=2, BOTS=2, THEME=paper, W=1280 H=720, LIMIT=110 (с), SPOKEN=1, CALM=1
// LAN=192.0.2.2 — перший телефон заходить за цією адресою по http і сам переходить на https (запис на телефон);
// якщо в системі налаштовано проксі, додайте цю адресу в NO_PROXY
// MIC=off — екран без мікрофона (разом із LAN пишуть лише телефони). LONG=1 — довгі імена.
// Сервер: GAME_SPEED=2..4 INTRO_HOLD=off, REVERSE_KINDS=guess,parrot,…, REVERSE_TWISTS=chip,none,…
const { chromium, devices } = require('playwright');
const fs = require('fs');
const os = require('os');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? os.tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const MODE = process.env.MODE ?? 'main';
const NAMES = (process.env.LONG ? ['Максиміліан Великий', 'Олександра-Марія К', 'Зоряна Непосидюча', 'Тарас Бульба Молод'] : ['Оля', 'Петро', 'Марта', 'Іван']).slice(0, Number(process.env.PHONES ?? 2));
const LIMIT = Number(process.env.LIMIT ?? 110) * 1000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Мугикання зі складами замість людини біля мікрофона */
function hum(file) {
  const rate = 16000;
  const n = rate * 4;
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    let v = 0;
    for (let k = 1; k < 14; k++) v += Math.sin(2 * Math.PI * 130 * k * t) / (1 + Math.abs(k * 130 - (500 + 300 * Math.sin(t * 7))) / 200);
    b.writeInt16LE(Math.max(-1, Math.min(1, v * 0.16 * Math.max(0, Math.sin(t * 13)))) * 32000, 44 + i * 2);
  }
  fs.writeFileSync(file, b);
}

(async () => {
  const wav = `${S}/mic.wav`;
  hum(wav);
  const args = ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required', `--use-file-for-fake-audio-capture=${wav}`];
  const browser = await chromium.launch({ args });
  const errors = [];
  const watch = (p, who) => {
    p.on('pageerror', (e) => errors.push(`${who}: ${e.message}`));
    p.on('response', (r) => r.status() >= 400 && r.url().includes('/reverse/') && errors.push(`${who}: ${r.status()} ${r.url()}`));
  };
  const hostCtx = await browser.newContext({ viewport: { width: Number(process.env.W ?? 1280), height: Number(process.env.H ?? 720) }, reducedMotion: process.env.CALM ? 'reduce' : 'no-preference', ...(process.env.VIDEO ? { recordVideo: { dir: S, size: { width: 1280, height: 720 } } } : {}) });
  await mockVoice(hostCtx);
  if (process.env.MIC === 'off') await hostCtx.addInitScript(() => (navigator.mediaDevices.getUserMedia = () => Promise.reject(new Error('нема'))));
  if (process.env.THEME) await hostCtx.addInitScript((t) => localStorage.setItem('vk.theme', t), process.env.THEME);
  const host = await hostCtx.newPage();
  watch(host, 'ТВ');
  await host.goto(`${BASE}/host`);
  await host.waitForSelector('text=Заходьте з телефонів');
  await host.mouse.click(5, 5);
  const code = await host.locator('[data-testid=room-code]').getAttribute('data-code');
  const phones = [];
  for (const [i, n] of NAMES.entries()) {
    const lan = i === 0 && process.env.LAN;
    const ctx = await browser.newContext({ ...(i === 0 ? { ...devices['iPhone 13'], viewport: { width: 360, height: 640 } } : devices['Pixel 7']), ignoreHTTPSErrors: true });
    if (process.env.THEME) await ctx.addInitScript((t) => localStorage.setItem('vk.theme', t), process.env.THEME);
    const p = await ctx.newPage();
    p.setDefaultTimeout(2500);
    watch(p, n);
    await p.goto(`${lan ? BASE.replace('localhost', process.env.LAN) : BASE}/?code=${code}`);
    await p.fill('input[autocomplete=nickname]', n);
    await p.click('text=Погнали!');
    await p.waitForSelector('text=Ти в грі!', { timeout: 10000 });
    phones.push(p);
  }
  for (let i = 0; i < Number(process.env.BOTS ?? 2); i++) await host.click('[data-testid=add-bot]').then(() => sleep(250));
  let vip = phones[0];
  for (const p of phones) if (await p.locator('text=Ти VIP').count()) vip = p;
  await vip.locator('text=Реверс').first().click();
  await vip.locator(`[data-testid=mode-${MODE}]`).first().click();
  await vip.click('text=Всі в зборі');
  const t0 = Date.now();
  const pub = () => host.evaluate(() => window.__gamePublic);
  const shots = new Map();
  const snap = async (key, wait = 0) => {
    const n = shots.get(key) ?? 0;
    if (n >= Number(process.env.SHOTS ?? 1)) return;
    shots.set(key, n + 1);
    if (wait) await sleep(wait);
    await Promise.all([host.screenshot({ path: `${S}/rv-${key}-${n}.png` }), ...phones.slice(0, 2).map((p, i) => p.screenshot({ path: `${S}/rv-${key}-${n}-p${i}.png` }).catch(() => {}))]);
    const tall = await phones[0].evaluate(() => Math.max(document.documentElement.scrollHeight - innerHeight, (document.querySelector('.rv-ph')?.scrollHeight ?? 0) - (document.querySelector('.rv-ph')?.clientHeight ?? 0))).catch(() => 0);
    if (tall > 4) console.log(`  телефон ${key}: вміст вищий за екран на ${tall}`);
  };
  const count = { takes: 0, sims: [] };
  /** Натиснути запис, почекати, відпустити; далі лишити як є */
  const record = async (p, g) => {
    const btn = p.locator('[data-testid=rev-rec]');
    if (g.phase === 'rec' && Math.random() < 0.5) {
      await p.locator('[data-testid=rev-again]:enabled').click({ timeout: 700 }).catch(() => {});
      await sleep(500);
    }
    const b = await btn.boundingBox();
    if (!b) return;
    await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await p.mouse.down();
    await sleep(900);
    await snap(`${g.phase}-on-${g.rec.device}`);
    await sleep(500);
    await p.mouse.up();
    count.takes++;
    if (await p.waitForSelector('[data-testid=rev-send]', { timeout: 6000 }).catch(() => null)) {
      await snap(`${g.phase}-done`);
      await p.click('[data-testid=rev-send]', { timeout: 900 }).catch(() => {});
    } else errors.push(`запис не дійшов (${g.phase}, ${(await pub())?.rec?.error ?? 'без помилки'})`);
  };
  const act = async (p, i, g, id) => {
    if (g.phase === 'intro' || g.phase === 'mic') {
      if (i === 0 && process.env.LAN && !p.url().startsWith('https')) {
        await p.click('text=Хочу писати на свій телефон', { timeout: 4000 }).catch(() => {});
        if (await p.waitForSelector('[data-testid=rev-secure]', { timeout: 4000 }).catch(() => null)) {
          await snap('secure');
          await p.click('[data-testid=rev-secure]');
          await p.waitForSelector('[data-testid=rev-mic]', { timeout: 10000 }).then(() => console.log('  телефон перейшов на', p.url().split('/')[2]), () => errors.push('після переходу на https гри не видно'));
        }
        // Після переходу телефон знову показує заставку гри
        await p.click('[data-testid=rev-mic]', { timeout: 9000 }).catch(() => errors.push('кнопки мікрофона не дочекались'));
        await sleep(700);
        await snap('mic-ready');
      }
    } else if (g.phase === 'write' && g.author === id) {
      if (i === 0) await snap('author');
      await p.locator('[data-testid=rev-pick]').nth(1).click({ timeout: 1500 }).catch(() => {});
    } else if (g.rec?.by === id && g.rec.state === 'ready') await record(p, g);
    else if (g.phase === 'flip' && g.options.length) {
      await sleep(300 + i * 400);
      await p.locator('[data-testid=rev-option]:enabled').nth(Math.floor(Math.random() * 5)).click({ timeout: 800 }).catch(() => {});
    } else if (g.phase === 'vote') await p.locator('[data-testid=rev-vote]:enabled').first().click({ timeout: 900 }).catch(() => {});
  };
  const ids = [];
  for (const p of phones) ids.push(await p.evaluate(() => localStorage.getItem('vk.playerId')));
  const WAIT = { intro: 3600, mic: 800, card: 1800, write: 700, listen: 900, rec: 500, flip: 1100, vote: 1000, reveal: 4600, hits: 1500 };
  const speed = Number(process.env.SPEED ?? 2);
  const busy = new Set();
  const seen = new Set();
  let key = '';
  let g = null;
  while (Date.now() - t0 < LIMIT) {
    g = await pub().catch(() => null);
    const k = g?.phase && `${g.phase}|${g.round}|${g.turn}|${g.rec?.by}|${g.rec?.state === 'ready'}|${g.hits.length}`;
    if (!k || k === key) {
      await sleep(100);
      continue;
    }
    key = k;
    seen.add(g.phase);
    if (g.phase === 'final') break;
    if (g.phase === 'reveal') count.sims.push(g.takes.map((x) => x.sim).join('/'));
    phones.forEach((p, i) => {
      if (busy.has(i)) return;
      busy.add(i);
      act(p, i, g, ids[i]).catch((e) => errors.push(`${NAMES[i]} ${g.phase}: ${e.message.split('\n')[0]}`)).finally(() => busy.delete(i));
    });
    const name = g.phase + (['card', 'flip', 'reveal', 'rec'].includes(g.phase) ? `-${g.kind}` : '');
    await snap(name, ((WAIT[g.phase] ?? 700) * 2) / speed);
  }
  await sleep(2500);
  if (g?.phase === 'final') await host.screenshot({ path: `${S}/rv-final.png` });
  const wide = await host.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  if (wide > 4) errors.push(`ТВ вищий за екран на ${wide}`);
  console.log(`режим ${MODE} | гравців ${NAMES.length}+${process.env.BOTS ?? 2} | раунд ${g?.round}/${g?.rounds} | ${((Date.now() - t0) / 1000) | 0} с | фінал: ${g?.phase === 'final' ? 'так' : 'НІ, ' + g?.phase} | записів ${count.takes} | схожість ${count.sims.join(', ')} | фази: ${[...seen].join(', ')}`);
  console.log('errors:', errors.length ? errors.join('\n') : 'none');
  if (process.env.SPOKEN) for (const l of await host.evaluate(() => window.__spoken)) console.log('  ' + l);
  await hostCtx.close();
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
