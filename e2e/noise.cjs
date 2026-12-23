// «Що це за звук?»: ТВ з підставним мікрофоном + телефони + боти в кімнаті 18+ до фіналу.
// Перевіряє, що запис доходить і звучить, екран не видає таємницю, ніщо не вилазить за край.
// PHONES=2, BOTS=1, MODE=full|duets|quick, THEME=…, CALM=1, SIZE=1920x1080, SPOKEN=1, LIMIT=100 (с)
// MIC=off — екран без мікрофона (граємо наживо), PHONEMIC=1 — перший телефон пише сам. Сервер: GAME_SPEED=3 INTRO_HOLD=off.
const { chromium, devices } = require('playwright');
const fs = require('fs');
const os = require('os');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? os.tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const NAMES = ['Оля', 'Довгоіменний К', 'Марта', 'Бабуся Галя', 'Петро', 'Зорян', 'Квітка', 'Ярема'].slice(0, Number(process.env.PHONES ?? 2));
const LIMIT = Number(process.env.LIMIT ?? 100) * 1000;
const [W, H] = (process.env.SIZE ?? '1280x720').split('x').map(Number);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Мугикання замість людини біля мікрофона */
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

/** Що вилізло за край або обрізалось */
const overflow = () => {
  const out = [];
  const root = document.querySelector('[data-testid=noise]');
  const box = root?.getBoundingClientRect();
  if (document.documentElement.scrollWidth > innerWidth + 1) out.push(`сторінка ширша за екран: ${document.documentElement.scrollWidth}`);
  if (root && document.documentElement.scrollHeight > innerHeight + 1) out.push(`екран ТВ прокручується: ${document.documentElement.scrollHeight}`);
  if (root)
    for (const e of root.querySelectorAll('.nz-card, .nz-tag, .nz-title, .nz-meter')) {
      const r = e.getBoundingClientRect();
      if (r.bottom > box.bottom + 1 || r.top < box.top - 1 || r.right > box.right + 1) out.push(`за краєм сцени: «${e.textContent.trim().slice(0, 40)}»`);
    }
  for (const e of document.querySelectorAll('.nz-opt, .nz-btn')) if (e.scrollWidth > e.clientWidth + 2) out.push(`не влазить: «${e.textContent.slice(0, 40)}»`);
  return [...new Set(out)];
};

(async () => {
  const wav = `${S}/mic.wav`;
  hum(wav);
  const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required', `--use-file-for-fake-audio-capture=${wav}`] });
  const errors = [];
  const watch = (p, who) => {
    p.on('pageerror', (e) => errors.push(`${who}: ${e.message}`));
    p.on('response', (r) => r.status() >= 400 && r.url().includes('/reverse/') && errors.push(`${who}: ${r.status()} ${r.url()}`));
  };
  const hostCtx = await browser.newContext({ viewport: { width: W, height: H }, reducedMotion: process.env.CALM ? 'reduce' : 'no-preference' });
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
  await vip.locator('text=/Режим 18/').first().click();
  await vip.locator('text=Що це за звук?').first().click();
  await vip.locator(`[data-testid=mode-${process.env.MODE ?? 'full'}]`).first().click();
  await vip.click('text=Всі в зборі');
  const t0 = Date.now();
  const pub = () => host.evaluate(() => window.__gamePublic).catch(() => null);
  const count = { takes: 0, live: 0, plays: 0, guesses: 0, laugh: 0 };
  let done = false;
  let micAsked = !process.env.PHONEMIC;

  const drivers = phones.map(async (p, i) => {
    const quick = { timeout: 600 };
    while (!done) {
      try {
        if (i === 0 && !micAsked && (await p.locator('[data-testid=rev-mic]').count())) {
          await p.locator('[data-testid=rev-mic]').click(quick);
          micAsked = true;
        } else if (await p.locator('[data-testid=noise-card]').count()) {
          await sleep(900);
          await p.locator('[data-testid=noise-card]').nth(i % 2).click(quick);
        } else if (await p.locator('[data-testid=noise-send]').count()) {
          await p.locator('[data-testid=noise-fx]').nth((count.takes + 1) % 5).click(quick);
          await sleep(700);
          await p.locator('[data-testid=noise-send]').click(quick);
        } else if (await p.locator('[data-testid=rev-rec]:enabled').count()) {
          await sleep(700);
          const b = await p.locator('[data-testid=rev-rec]').boundingBox();
          const live = (await pub())?.rec?.device === 'live';
          await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
          await p.mouse.down();
          await sleep(1900);
          await p.mouse.up();
          if (live) count.live++;
          else if (await p.waitForSelector('[data-testid=noise-send]', { timeout: 6000 }).catch(() => null)) count.takes++;
          else errors.push(`запис не дійшов: ${JSON.stringify((await pub())?.rec)}`);
        } else if (await p.locator('[data-testid=noise-option]:enabled').count() > 1) {
          await sleep(1200 + i * 300);
          await p.locator('[data-testid=noise-option]:enabled').nth(i % 3 === 1 ? 5 : Math.floor(Math.random() * 5)).click(quick);
          count.guesses++;
        } else if (await p.locator('[data-testid=hall-laugh]:enabled').count()) {
          await p.locator('[data-testid=hall-laugh]').click(quick);
          count.laugh++;
        }
      } catch { /* фаза змінилась під пальцем */ }
      await sleep(200);
    }
  });

  let key = '';
  let n = 0;
  let play = 0;
  while (Date.now() - t0 < LIMIT) {
    const g = await pub();
    if (!g?.phase) { await sleep(150); continue; }
    if (g.play && g.play.id !== play) { play = g.play.id; count.plays++; }
    if (g.phase === 'final') break;
    const k = `${g.round}-${g.phase}-${g.turn}-${g.rec?.state ?? ''}`;
    if (k !== key) {
      key = k;
      n++;
      await sleep(g.phase === 'intro' ? 4200 : 550);
      const tag = `${S}/noise-${String(n).padStart(2, '0')}-${g.phase}${g.rec ? `-${g.rec.state}` : ''}`;
      const wide = (await host.evaluate(overflow)).map((x) => `ТВ ${k}: ${x}`);
      for (const [i, p] of phones.entries()) if (i < 2) wide.push(...(await p.evaluate(overflow).catch(() => [])).map((x) => `${NAMES[i]} ${k}: ${x}`));
      errors.push(...wide);
      const tall = await phones[0].evaluate(() => document.documentElement.scrollHeight - innerHeight).catch(() => 0);
      if (tall > 4) console.log(`  телефон 360×640 ${k}: вміст вищий за екран на ${tall}`);
      await Promise.all([host.screenshot({ path: `${tag}.png` }), ...phones.slice(0, 2).map((p, i) => p.screenshot({ path: `${tag}-p${i}.png` }).catch(() => {}))]);
    }
    await sleep(120);
  }
  const g = await pub();
  done = true;
  await Promise.all(drivers);
  await sleep(800);
  await host.screenshot({ path: `${S}/noise-final.png` });
  if (g?.phase !== 'final') errors.push(`до фіналу не дійшли: ${g?.phase}`);
  if (process.env.MIC !== 'off' && !count.takes) errors.push('жодного запису');
  if (count.takes && !count.plays) errors.push('записи не звучали');
  console.log('noise', JSON.stringify(count), '| нагороди:', g?.awards?.map((a) => a.title).join(', '));
  if (process.env.SPOKEN) for (const l of await host.evaluate(() => window.__spoken ?? [])) console.log('  ', typeof l === 'string' ? l : l.text);
  console.log('Помилки:', errors.length ? `\n  ${[...new Set(errors)].join('\n  ')}` : 'немає');
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})().catch((e) => (console.error(e), process.exit(1)));
