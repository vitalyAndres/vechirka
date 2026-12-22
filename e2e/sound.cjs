// Звук: кожен ефект — у WAV з вимірами (пік, гучність, тривалість), пульт музики, зміна настрою між грами.
// node e2e/sound.cjs <тека>   (сервер: GAME_SPEED=2). ONLY=render — лише ефекти, ONLY=panel — лише пульт
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const S = process.argv[2] ?? require('os').tmpdir();
const MOODS = ['party', 'lounge', 'intrigue', 'arcade', 'circus', 'neon', 'spooky', 'hiphop'];

function wav(l, r, rate) {
  const b = Buffer.alloc(44 + l.length * 4);
  b.write('RIFF', 0); b.writeUInt32LE(36 + l.length * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(l.length * 4, 40);
  const q = (v) => Math.max(-32768, Math.min(32767, Math.round(v * 32767)));
  for (let i = 0; i < l.length; i++) { b.writeInt16LE(q(l[i]), 44 + i * 4); b.writeInt16LE(q(r[i]), 46 + i * 4); }
  return b;
}

async function render(browser, bad) {
  const page = await (await browser.newContext()).newPage();
  await page.goto(`${BASE}/host`);
  await page.waitForFunction(() => window.__sfx);
  const names = await page.evaluate(() => window.__sfx.names);
  // Випадкових варіантів кілька — малюємо по три проби
  const jobs = names.filter((n) => n !== 'sting').flatMap((n) => (['ding', 'wrong', 'fanfare'].includes(n) ? [0, 1, 2, 3] : [0]).map((k) => [n, [], k]));
  for (const m of MOODS) jobs.push(['sting', [m, 'golf'], m]);
  for (const [name, args, tag] of jobs) {
    const [l64, r64] = await page.evaluate(async ([n, a]) => {
      const chans = await window.__sfx.render(n, a, n === 'victory' ? 7 : 3.5);
      return chans.map((c) => { const u = new Uint8Array(c.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); });
    }, [name, args]);
    const f = (b64) => { const b = Buffer.from(b64, 'base64'); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
    const [l, r] = [f(l64), f(r64)];
    let peak = 0, loud = 0, end = 0, sum = 0;
    const win = 2205;
    for (let i = 0; i < l.length; i++) {
      const v = Math.max(Math.abs(l[i]), Math.abs(r[i]));
      if (!Number.isFinite(v)) bad.push(`${name}: не число у звуці`);
      if (v > peak) peak = v;
      if (v > 0.003) end = i;
      sum += l[i] ** 2 + r[i] ** 2;
      if (i % win === win - 1) { loud = Math.max(loud, Math.sqrt(sum / win / 2)); sum = 0; }
    }
    const db = (v) => (20 * Math.log10(v || 1e-9)).toFixed(1);
    console.log(`${(name + (tag ? '-' + tag : '')).padEnd(16)} пік ${db(peak).padStart(6)} дБ | гучність ${db(loud).padStart(6)} дБ | ${(end / 44100).toFixed(2)} с`);
    if (peak > 0.99) bad.push(`${name} ${tag}: хрипить, пік ${peak.toFixed(2)}`);
    if (loud < 0.004) bad.push(`${name} ${tag}: майже не чути`);
    if (end >= l.length - 10) bad.push(`${name} ${tag}: не встигає стихнути`);
    fs.writeFileSync(path.join(S, `${name}${tag ? '-' + tag : ''}.wav`), wav(l, r, 44100));
  }
}

async function panel(browser, bad) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await mockVoice(ctx);
  const host = await ctx.newPage();
  const watch = (p, who) => p.on('pageerror', (e) => bad.push(`${who}: ${e.message}`));
  watch(host, 'ТВ');
  host.on('response', (r) => r.url().includes('/music/') && r.status() >= 400 && bad.push(`немає файлу ${r.url()}`));
  await host.goto(`${BASE}/host`);
  const code = await host.locator('[data-testid=room-code]').getAttribute('data-code');
  const music = () => host.evaluate(() => window.__music());
  const until = async (what, fn) => { for (let i = 0; i < 60; i++) { if (fn(await music())) return; await host.waitForTimeout(100); } bad.push(`${what}: ${JSON.stringify(await music())}`); };
  await host.click('[data-testid=music-button]');
  await until('музика не заграла', (m) => m.playing && m.volume > 0.05);
  await host.screenshot({ path: `${S}/panel-auto.png` });
  const box = await host.locator('[data-testid=music-panel]').boundingBox();
  if (box.y + box.height > 720 || box.x < 0) bad.push(`пульт не вміщається: ${JSON.stringify(box)}`);
  for (const m of [...MOODS, 'all']) {
    await host.click(`[data-testid=mood-${m}]`);
    await until(`настрій ${m}`, (x) => x.playlist === m && x.playing);
    const rows = await host.locator('[data-testid=track-list] li').count();
    if (rows < 4) bad.push(`${m}: лише ${rows} треків`);
    if (m === 'spooky' || m === 'all') await host.screenshot({ path: `${S}/panel-${m}.png` });
  }
  // Кожен файл із переліку справді є і вмикається
  const files = fs.readdirSync(path.join(__dirname, '../apps/client/public/music')).filter((f) => f.endsWith('.mp3')).length;
  const rows = host.locator('[data-testid=track-list] li');
  if ((await rows.count()) !== files) bad.push(`у пульті ${await rows.count()} треків, а файлів ${files}`);
  for (let i = 0; i < files; i++) {
    await rows.nth(i).locator('button').first().click();
    await until(`трек ${i}`, (m) => m.playing && m.time > 0);
  }
  await host.click('[data-testid=mood-lounge]');
  await until('лаунж', (m) => m.playlist === 'lounge');
  const first = (await music()).file;
  await host.click('[data-testid=music-next]');
  if ((await music()).file === first) bad.push('«наступний» не змінив трек');
  await host.click('[aria-label="Попередній трек"]');
  if ((await music()).file !== first) bad.push('«попередній» не повернув трек');
  await host.locator('[data-testid=track-list] li[aria-current]').getByText('Прибрати').click();
  if ((await music()).file === first) bad.push('прибраний трек грає далі');
  await host.screenshot({ path: `${S}/panel-off.png` });
  await host.click('[data-testid=mood-auto]');
  await host.mouse.click(5, 715);

  const p = await (await browser.newContext({ viewport: { width: 390, height: 780 } })).newPage();
  watch(p, 'телефон');
  await p.goto(`${BASE}/?code=${code}`);
  await p.fill('input[autocomplete=nickname]', 'Оля');
  await p.click('text=Погнали!');
  await p.waitForSelector('text=Ти в грі!');
  for (let i = 0; i < 3; i++) await host.click('[data-testid=add-bot]').then(() => host.waitForTimeout(250));
  await until('у лобі має бути вечірка', (m) => m.playlist === 'party');
  for (const [title, mood] of [['Танчики з рикошетами', 'arcade'], ['Міні-гольф', 'lounge'], ['Енімем', 'hiphop']]) {
    await p.click(`text=${title}`);
    await p.click('text=Всі в зборі');
    await until(`${title}: має бути ${mood}`, (m) => m.playlist === mood && m.playing);
    await host.waitForTimeout(3500);
    console.log(title, JSON.stringify(await music()));
    host.once('dialog', (d) => d.accept());
    await host.click('text=Зупинити');
    await until('після гри має бути вечірка', (m) => m.playlist === 'party');
    await p.waitForSelector('text=Всі в зборі');
  }
  console.log('лунали:', JSON.stringify(await host.evaluate(() => window.__sfx.counts)));
}

(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const bad = [];
  fs.mkdirSync(S, { recursive: true });
  try {
    await Promise.all([process.env.ONLY !== 'panel' && render(browser, bad), process.env.ONLY !== 'render' && panel(browser, bad)]);
  } catch (e) {
    bad.push(e.message.split('\n')[0]);
  }
  console.log('помилки:', bad.length ? '\n  ' + bad.join('\n  ') : 'немає');
  await browser.close();
  process.exit(bad.length ? 1 : 0);
})();
