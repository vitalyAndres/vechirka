// «Цить!»: ТВ + телефони. Мікрофон екрана підставний: тихий шум кімнати, а «кімната» гукає «СИР!» й час від часу регоче.
// Миші тягнуть сир, завмирають під поглядом, шепочуть за завданням. Перевіряє, що велетень чує регіт і не чує тиші.
// PLAYERS=2..8, BOTS=0..6, MODE=short|full|light, MIC=off — без мікрофона, MIC=phone — слухає телефон (через localhost),
// ECHO=0.3 — мікрофон чує й самі колонки ТВ, LAUGH=8 — реготати щостільки секунд (0 — ніколи), THEME=paper|graphite|…, CALM=1, W=1920 H=1080, SHOTS=1.
// Сервер: GAME_SPEED=1, TSYT_TWISTS=none|cat,dark,dishes,cold — які напасті, TSYT_PRANKS=goose,talk,phones,whisper,… — які витівки.
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const PLAYERS = Number(process.env.PLAYERS) || 3;
const BOTS = Number(process.env.BOTS ?? 0);
const TAG = process.env.TAG ?? 'tsyt';
const MIC = process.env.MIC ?? 'tv';
const LAUGH = Number(process.env.LAUGH ?? 8);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Кімната: шум + «голос», гучність якого крутить __room(0…1) */
const fakeRoom = (echo) => {
  // Відлуння: усе, що грає сама гра, повертається в мікрофон із запізненням, як із колонок ТВ
  const heard = [];
  const connect = AudioNode.prototype.connect;
  if (echo)
    AudioNode.prototype.connect = function (to, ...rest) {
      if (to === this.context.destination && this.context instanceof AudioContext) {
        const tap = (this.context.__tap ??= this.context.createMediaStreamDestination());
        connect.call(this, tap);
        if (!heard.includes(tap.stream)) heard.push(tap.stream);
      }
      return connect.call(this, to, ...rest);
    };
  navigator.mediaDevices.getUserMedia = async () => {
    const ac = new AudioContext();
    const out = ac.createMediaStreamDestination();
    const buf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const hiss = new AudioBufferSourceNode(ac, { buffer: buf, loop: true });
    hiss.connect(new GainNode(ac, { gain: 0.003 })).connect(out);
    hiss.start();
    const voice = new OscillatorNode(ac, { type: 'sawtooth', frequency: 290 });
    const gain = new GainNode(ac, { gain: 0 });
    voice.connect(gain).connect(out);
    voice.start();
    const wired = new Set();
    if (echo)
      setInterval(() => {
        for (const s of heard) if (!wired.has(s)) {
          wired.add(s);
          ac.createMediaStreamSource(s).connect(new DelayNode(ac, { delayTime: 0.09 })).connect(new GainNode(ac, { gain: echo })).connect(out);
        }
      }, 300);
    window.__room = (v) => gain.gain.setTargetAtTime(v, ac.currentTime, 0.03);
    return out.stream;
  };
};
const noMic = () => (navigator.mediaDevices.getUserMedia = () => Promise.reject(new Error('нема')));

const has = (p, id) => p.locator(`[data-testid=${id}]`).count().catch(() => 0);
async function tilt(p, x, y, ms) {
  const j = await p.locator('[data-testid=joystick]').boundingBox({ timeout: 300 }).catch(() => null);
  if (!j) return sleep(120);
  const [cx, cy, r] = [j.x + j.width / 2, j.y + j.height / 2, j.width * 0.4];
  await p.mouse.move(cx, cy);
  await p.mouse.down();
  await p.mouse.move(cx + x * r, cy + y * r, { steps: 2 });
  await sleep(ms);
  await p.mouse.up();
}

async function drive(p, i, host, log) {
  const g = await host.evaluate(() => ({ g: window.__gamePublic, f: window.__tsyt })).catch(() => null);
  if (g?.g?.phase !== 'night' || !g.f || g.g.mood === 'wake' || g.g.mood === 'look' || g.g.mood === 'up') return sleep(120);
  if (await has(p, 'tsyt-task')) {
    const b = await p.locator('[data-testid=tsyt-hold]').boundingBox({ timeout: 300 }).catch(() => null);
    if (b) {
      await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
      await p.mouse.down();
      for (let k = 0; k < 16 && (await has(p, 'tsyt-task')); k++) await sleep(200);
      await p.mouse.up();
      if (!(await has(p, 'tsyt-task'))) log.whispers++;
    }
    return;
  }
  const m = g.f.m.find((q) => q[0] === i);
  if (!m || m[3] & 4) return sleep(150);
  let to = [70, 220];
  if (m[4] < 0) {
    const free = g.f.c.filter((c) => !c[4] && c[1] !== 2).sort((a, b) => Math.hypot(a[2] - m[1], a[3] - m[2]) - Math.hypot(b[2] - m[1], b[3] - m[2]))[i % 2];
    if (!free) return sleep(200);
    to = [free[2], free[3]];
  } else log.carries++;
  const [dx, dy] = [to[0] - m[1], to[1] - m[2]];
  const d = Math.max(1, Math.hypot(dx, dy));
  const pan = g.f.p.some((q) => Math.hypot(q[1] - m[1], q[2] - m[2]) < 110);
  if (m[4] < 0 && Math.random() < 0.04) await p.locator('[data-testid=tsyt-press]').dispatchEvent('pointerdown', { pointerId: 7, bubbles: true }, { timeout: 200 }).then(() => log.dashes++, () => {});
  log.walks++;
  await tilt(p, (dx / d) * (pan ? 0.5 : 1), (dy / d) * (pan ? 0.5 : 1), Math.min(500, d * 3));
}

const spill = (p) => p.evaluate(() => {
  const out = [];
  const { innerWidth: W, innerHeight: H } = window;
  if (document.documentElement.scrollHeight > H + 1) out.push(`сторінка вища на ${document.documentElement.scrollHeight - H}px`);
  for (const e of document.querySelectorAll('main *, [data-testid]')) {
    const r = e.getBoundingClientRect();
    if (!r.width || !r.height || getComputedStyle(e).position === 'fixed') continue;
    if (e.children.length || !e.textContent.trim()) { if (e.tagName !== 'BUTTON') continue; }
    if (r.right > W + 2 || r.left < -2 || r.bottom > H + 2) out.push(`«${e.textContent.trim().slice(0, 30)}» ${Math.round(r.left)},${Math.round(r.top)}–${Math.round(r.right)},${Math.round(r.bottom)}`);
  }
  return [...new Set(out)].slice(0, 4);
}).catch(() => []);

(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const errors = [];
  const init = (t) => localStorage.setItem('vk.theme', t);
  const calm = process.env.CALM ? { reducedMotion: 'reduce' } : {};
  const hostCtx = await browser.newContext({ viewport: { width: Number(process.env.W ?? 1280), height: Number(process.env.H ?? 720) }, deviceScaleFactor: 1, ...calm });
  if (process.env.THEME) await hostCtx.addInitScript(init, process.env.THEME);
  await hostCtx.addInitScript(MIC === 'tv' ? fakeRoom : noMic, Number(process.env.ECHO ?? 0));
  await mockVoice(hostCtx);
  const host = await hostCtx.newPage();
  host.on('pageerror', (e) => errors.push('host: ' + e.message));
  await host.goto(`${BASE}/host`);
  await host.waitForSelector('text=Заходьте з телефонів');
  await host.mouse.click(5, 5);
  const code = await host.locator('[data-testid=room-code]').getAttribute('data-code');
  const join = async (n, i) => {
    const small = i % 2 ? devices['iPhone 13'] : { viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
    const ctx = await browser.newContext({ ...small, ...calm });
    if (process.env.THEME) await ctx.addInitScript(init, process.env.THEME);
    await ctx.addInitScript(MIC === 'phone' ? fakeRoom : noMic, 0);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(n + ': ' + e.message));
    await p.goto(`${BASE}/?code=${code}`);
    await p.fill('input[autocomplete=nickname]', n);
    await p.click('text=Погнали!');
    await p.waitForSelector('text=Ти в грі!');
    return p;
  };
  const names = ['Оля', 'Петро', 'Марта', 'Ярема', 'Бабуся Галя', 'Зорян', 'Квітка', 'Довгоіменний Ко'].slice(0, PLAYERS);
  // По одному: номер телефона — то й номер його миші
  const phones = [];
  for (const [i, n] of names.entries()) phones.push(await join(n, i));
  for (let i = 0; i < BOTS; i++) await host.click('[data-testid=add-bot]').then(() => sleep(200));
  if (process.env.SHOTS) await host.screenshot({ path: `${S}/${TAG}-00.png` });
  await phones[0].locator('text=Цить!').first().click();
  await phones[0].click(`[data-testid=mode-${process.env.MODE ?? 'short'}]`);
  await phones[0].click('text=Всі в зборі');

  const pub = () => host.evaluate(() => window.__gamePublic).catch(() => null);
  const ear = MIC === 'phone' ? phones[1] : host;
  const room = (v) => ear.evaluate((x) => window.__room?.(x), v).catch(() => {});
  while (!(await pub())?.order) await sleep(100);
  let done = false;
  const log = { walks: 0, carries: 0, dashes: 0, whispers: 0, laughs: 0, heard: 0, quietMax: 0, wakes: 0 };
  const drivers = phones.map(async (p, i) => {
    while (!done) await drive(p, i, host, log).catch(() => sleep(200));
  });
  const crowd = (async () => {
    let next = 0;
    while (!done) {
      const g = await pub();
      if (g?.phase === 'shout') { await room(0.5); await sleep(300); continue; }
      if (g?.phase === 'night' && MIC !== 'off') {
        if (!next) next = Date.now() + 5000;
        const quiet = await host.evaluate(() => window.__tsyt?.n ?? 0).catch(() => 0);
        log.quietMax = Math.max(log.quietMax, quiet);
        if (LAUGH && Date.now() > next) {
          log.laughs++;
          let top = 0;
          for (let k = 0; k < 6; k++) {
            await room(k % 2 ? 0.05 : 0.35);
            await sleep(170);
            top = Math.max(top, await host.evaluate(() => window.__tsyt?.n ?? 0).catch(() => 0));
          }
          if (top > 100) log.heard++;
          await room(0);
          await sleep(900);
          next = Date.now() + LAUGH * 1000;
        }
      } else next = 0;
      await room(0);
      await sleep(80);
    }
  })();
  if (MIC === 'phone') await phones[1].click('[data-testid=tsyt-mic]', { timeout: 60000 });

  const seen = new Set();
  const results = [];
  const deadline = Date.now() + (Number(process.env.LIMIT) || 420) * 1000;
  while (Date.now() < deadline) {
    const g = await pub();
    if (!g) { await sleep(200); continue; }
    const key = `${g.night}-${g.phase}-${g.phase === 'night' ? `${g.mood}-${g.prank?.kind ?? ''}${g.whisper ? '-w' : ''}` : g.phase === 'ears' ? `${g.tv}${g.phones.length}` : ''}`;
    if (!seen.has(key) && !(g.phase === 'night' && seen.size > 60)) {
      seen.add(key);
      await sleep(g.phase === 'intro' ? 5200 : g.phase === 'night' ? 650 : 900);
      const n = String(seen.size).padStart(2, '0');
      if (process.env.SHOTS) {
        await host.screenshot({ path: `${S}/${TAG}-${n}-${key}.png` });
        await Promise.all(phones.slice(0, 2).map((p, i) => p.screenshot({ path: `${S}/${TAG}-${n}-${key}-p${i}.png` })));
      }
      for (const [who, page] of [['ТВ', host], ...(g.phase === 'final' ? [] : phones).slice(0, 4).map((p, i) => [`телефон ${i + 1}`, p])])
        // Фінал спільний для всіх ігор і на телефоні гортається
        for (const s of await spill(page)) if ((await pub())?.phase !== 'final') errors.push(`${who}, ${key}: ${s}`);
      const r = g.results[g.results.length - 1];
      if (g.phase === 'morning' && r) (results.push(`${g.twist ?? 'тиха'}: сир ${r.cheese}/${r.quota}, ${r.how}, прокидався ${r.wakes}`), (log.wakes += r.wakes));
    }
    if (g.phase === 'final') break;
    await sleep(100);
  }
  done = true;
  await Promise.all([...drivers, crowd]);
  const last = await pub();
  const tuned = await ear.evaluate(() => window.__ear?.()).catch(() => null);
  console.log(TAG, results.join('; '), '|', JSON.stringify(log), '| вухо:', JSON.stringify(tuned), '| нагороди:', last?.awards?.map((a) => a.title).join(', '));
  if (last?.phase !== 'final') errors.push('гра не дійшла до фіналу');
  if (!log.walks || !log.carries) errors.push('телефони не керували');
  if (MIC === 'off' ? !last?.deaf : last?.deaf) errors.push(`глухий режим: ${last?.deaf}`);
  if (log.quietMax > 100) errors.push(`велетень почув тишу: ${log.quietMax}`);
  if (LAUGH && MIC !== 'off' && log.heard < log.laughs / 2) errors.push(`велетень чув лише ${log.heard} з ${log.laughs} реготів`);
  console.log('Помилки:', errors.length ? errors : 'немає');
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
