// «Градус маразму»: ТВ + телефони. Малюнки, речення, гібрид; позначки на колбі, ставки на чуйку, екран автора.
//   PLAYERS=3…8  BOTS=n  VW/VH — розмір ТВ  THEME=paper  ADULT=1  MODE=quick|art|words
//   PAUSE=1 — пауза, поки рідина ллється  LAZY=1 — останній гравець нічого не здає й не вгадує  VIDEO=1 — запис ТВ
// Сервер краще запускати з GAME_SPEED=3 INTRO_HOLD=off.
const { chromium } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const N = Number(process.env.PLAYERS ?? 4);
const BOTS = Number(process.env.BOTS ?? 0);
const busy = process.env.LAZY ? N - 1 : N;
const TEXTS = ['Кіт зʼїв інспектора, але чемно', 'Тихіше, бабуся точить ножі й співає колискову про всіх нас', 'Жах', 'Ця історія почалася з пельменя, а закінчилась у залі суду, де плакав навіть суддя'];

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const tall = new Set();
  const hostCtx = await browser.newContext({ viewport: { width: Number(process.env.VW ?? 1280), height: Number(process.env.VH ?? 720) }, ...(process.env.VIDEO && { recordVideo: { dir: S, size: { width: 1280, height: 720 } } }) });
  await mockVoice(hostCtx);
  const host = await hostCtx.newPage();
  host.on('pageerror', (e) => errors.push('host: ' + e.message));
  await host.goto(`${BASE}/host`);
  await host.waitForSelector('text=Заходьте з телефонів');
  const code = await host.locator('[data-testid=room-code]').getAttribute('data-code');
  const names = ['Оля', 'Петро', 'Марта', 'Тарас', 'Іра', 'Богдан', 'Софія', 'Макс'].slice(0, N);
  const join = async (n) => {
    const c = await browser.newContext({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true });
    if (process.env.THEME) await c.addInitScript((t) => localStorage.setItem('vk.theme', t), process.env.THEME);
    const p = await c.newPage();
    p.setDefaultTimeout(4000);
    p.on('pageerror', (e) => errors.push(n + ': ' + e.message));
    await p.goto(`${BASE}/?code=${code}`);
    await p.fill('input[autocomplete=nickname]', n);
    await p.click('text=Погнали!');
    await p.waitForSelector('text=Ти в грі!', { timeout: 15000 });
    return p;
  };
  const phones = [await join(names[0])];
  phones.push(...(await Promise.all(names.slice(1).map(join))));
  for (let i = 0; i < BOTS; i++) {
    await host.click('[data-testid=add-bot]');
    await host.waitForTimeout(200);
  }
  const vip = phones[0];
  if (process.env.ADULT) await vip.locator('text=/Режим 18/').first().click();
  await vip.locator('text=Градус маразму').first().click();
  if (process.env.MODE) await vip.click(`[data-testid=mode-${process.env.MODE}]`);
  await vip.click('text=Всі в зборі');

  const shots = new Set();
  const shot = async (page, name) => {
    if (shots.has(name)) return;
    shots.add(name);
    const over = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    if (over > 2) tall.add(`${name} +${over}px`);
    await page.screenshot({ path: `${S}/${name}.png` });
  };
  const state = () => host.evaluate(() => window.__gamePublic).catch(() => null);
  const draw = async (p, i) => {
    const b = await p.locator('[data-testid=sketchpad]').boundingBox();
    const at = (x, y) => [b.x + b.width * x, b.y + b.height * y];
    const line = async (pts) => {
      await p.mouse.move(...at(...pts[0]));
      await p.mouse.down();
      for (const q of pts.slice(1)) await p.mouse.move(...at(...q), { steps: 3 });
      await p.mouse.up();
    };
    const ring = (x, y, r) => Array.from({ length: 13 }, (_, k) => [x + Math.cos((k / 6) * Math.PI) * r * 0.75, y + Math.sin((k / 6) * Math.PI) * r]);
    await p.click(`[aria-label="Колір ${2 + (i % 6)}"]`);
    await line(ring(0.5, 0.55, 0.3));
    await p.click('[aria-label="Колір 1"]');
    await line(ring(0.42, 0.48, 0.04));
    await line(ring(0.58, 0.48, 0.04));
    await line([[0.4, 0.68], [0.5, 0.75], [0.6, 0.66]]);
    await line([[0.34, 0.32], [0.3, 0.12], [0.44, 0.27]]);
    await line([[0.66, 0.32], [0.7, 0.12], [0.56, 0.27]]);
  };

  let last = '';
  let works = 0;
  let locks = 0;
  let sures = 0;
  let paused = false;
  let leaked = 0;
  const deadline = Date.now() + Number(process.env.LIMIT ?? 420) * 1000;
  while (Date.now() < deadline) {
    if (await host.locator('text=Ще раз!').count()) break;
    const g = await state();
    if (!g) {
      await host.waitForTimeout(200);
      continue;
    }
    const key = `${g.phase}-${g.round}-${g.work?.index ?? ''}`;
    if (key === last) {
      await host.waitForTimeout(80);
      continue;
    }
    last = key;
    const r = g.round;
    if (g.phase === 'guess' && g.target !== null) leaked++;
    if (g.phase === 'intro') {
      await host.waitForTimeout((g.timer.duration ?? 4000) * 0.7);
      await shot(host, 'gm-01-intro');
      await shot(phones[0], 'gm-01-phone');
    }
    if (g.phase === 'roundIntro') {
      await host.waitForTimeout(1100);
      await shot(host, `gm-02-round${r}`);
    }
    if (g.phase === 'make') {
      await Promise.all(
        phones.slice(0, busy).map(async (p, i) => {
          await p.waitForSelector('[data-testid=gm-target]');
          if (i === 1) {
            await p.click('[data-testid=gm-swap]');
            await p.waitForSelector('[data-testid=gm-swap]', { state: 'detached' });
          }
          if (g.info.medium === 'draw') await draw(p, i + r);
          else {
            if (i === 0) {
              await p.fill('[data-testid=gm-text]', 'на всі 80%');
              if (await p.locator('[data-testid=gm-send]').isEnabled()) errors.push('цифри в тексті пройшли');
              await shot(p, `gm-03-phone-bad-${r}`);
            }
            await p.fill('[data-testid=gm-text]', TEXTS[(i + r) % TEXTS.length]);
          }
          if (i === 0) await shot(p, `gm-03-phone-make-${r}`);
          if (i === 1) await host.waitForTimeout(400).then(() => shot(host, `gm-03-make-${r}`));
          await p.click('[data-testid=gm-send]');
        }),
      );
    }
    if (g.phase === 'guess') {
      works++;
      const roles = await Promise.all(phones.map((p) => p.waitForSelector('[data-testid=gm-glass], [data-testid=gm-lean]').then((e) => e.getAttribute('data-testid')).catch(() => '')));
      await Promise.all(
        phones.slice(0, busy).map(async (p, i) => {
          if (roles[i] !== 'gm-glass') return;
          const b = await p.locator('[data-testid=gm-glass]').boundingBox();
          const y = 0.15 + ((i * 29 + works * 17) % 70) / 100;
          await p.mouse.move(b.x + 40, b.y + b.height * 0.9);
          await p.mouse.down();
          await p.mouse.move(b.x + 60, b.y + b.height * y, { steps: 6 });
          await p.mouse.up();
          if (i % 2 === works % 2 && (await p.locator('[data-testid=gm-sure]').isEnabled())) {
            await p.click('[data-testid=gm-sure]');
            sures++;
          }
          await p.waitForTimeout(500);
          await shot(p, `gm-04-phone-guess-${r}`);
        }),
      );
      await shot(host, `gm-04-guess-${r}-${g.work.index}`);
      const a = roles.indexOf('gm-lean');
      if (a >= 0) await shot(phones[a], `gm-04-phone-author-${r}`);
      await Promise.all(phones.slice(0, busy).map((p, i) => roles[i] === 'gm-glass' && p.click('[data-testid=gm-lock]').then(() => locks++).catch(() => {})));
    }
    if (g.phase === 'pour') {
      if (process.env.PAUSE && !paused) {
        paused = true;
        await host.waitForTimeout(300);
        await host.click('text=Пауза');
        const p1 = (await state()).phase;
        await host.waitForTimeout(3000);
        if ((await state()).phase !== p1) errors.push('пауза не тримає');
        await shot(host, 'gm-05-paused');
        await host.locator('button:has-text("Продовжити")').first().click();
      } else {
        await host.waitForTimeout(g.timer.duration * 0.55);
        await shot(host, `gm-05-pour-${r}`);
      }
    }
    if (g.phase === 'result') {
      await host.waitForTimeout(900);
      await shot(host, `gm-06-result-${r}-${g.work.index}`);
      for (const [i, p] of phones.entries()) if (i < 3) await shot(p, `gm-06-phone-result-${r}-${i}`);
    }
    if (g.phase === 'scores') {
      await host.waitForTimeout(1700);
      await shot(host, `gm-07-scores-${r}`);
    }
  }
  await host.waitForTimeout(2000);
  await shot(host, 'gm-08-final');
  const done = (await host.locator('text=Ще раз!').count()) > 0;
  const cut = await host.evaluate(() => window.__cut);
  console.log(`гравців: ${N}+${BOTS} | робіт: ${works} | позначок: ${locks} | ставок: ${sures} | градус видно зарано: ${leaked} | фінал: ${done ? 'так' : 'НІ'}`);
  console.log('не вміщається:', tall.size ? [...tall].join(' | ') : 'усе вміщається');
  console.log(`обірвано фраз: ${cut.length}${cut.length ? ' — ' + cut.slice(0, 4).join(' | ') : ''}`);
  console.log('errors:', errors.length ? errors.join('\n') : 'none');
  const video = host.video();
  await hostCtx.close();
  if (video) await video.saveAs(`${S}/tv.webm`);
  await browser.close();
  process.exit(errors.length || !done ? 1 : 0);
})();
