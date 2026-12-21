// «Зіпсований телефон: Малювання»: ТВ + 4 телефони. Боти пишуть фрази (частину — з підказок),
// малюють пальцем (мишею) прості фігури, описують малюнки й ставлять «😂» на показі.
// Сервер: GAME_SPEED=2.
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';

const OWN = ['Кіт на скейті ловить сосиску', 'Сонце в окулярах п\'є лимонад'];
const GUESSES = ['Якийсь звір їде на машині', 'Сонечко на пляжі', 'Інопланетянин їсть кавун', 'Будинок, що втікає', 'Риба з парасолькою', 'Сніговик на дискотеці'];

async function scribble(p, seed) {
  const box = await p.locator('[data-testid=sketchpad]').boundingBox({ timeout: 1000 }).catch(() => null);
  if (!box) return; // полотно вже зникло — крок закінчився
  const R = (a) => box.x + box.width * a;
  const Y = (a) => box.y + box.height * a;
  // Коло
  const cx = 0.3 + (seed % 3) * 0.2;
  await p.mouse.move(R(cx + 0.15), Y(0.5));
  await p.mouse.down();
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    await p.mouse.move(R(cx + 0.15 * Math.cos(a)), Y(0.5 + 0.2 * Math.sin(a)));
  }
  await p.mouse.up();
  // Інший колір і хвилька
  await p.locator('[aria-label="Колір 2"]').click();
  await p.mouse.move(R(0.1), Y(0.85));
  await p.mouse.down();
  for (let i = 0; i <= 20; i++) await p.mouse.move(R(0.1 + i * 0.04), Y(0.85 + 0.05 * Math.sin(i + seed)));
  await p.mouse.up();
  // Очі
  await p.locator('[aria-label="Колір 1"]').click();
  await p.locator('[aria-label="Товщина 3"]').click();
  for (const dx of [-0.05, 0.05]) {
    await p.mouse.move(R(cx + dx), Y(0.45));
    await p.mouse.down();
    await p.mouse.move(R(cx + dx + 0.005), Y(0.455));
    await p.mouse.up();
  }
}

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const hostCtx = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 });
  await mockVoice(hostCtx);
  const host = await hostCtx.newPage();
  host.on('pageerror', (e) => errors.push('host: ' + e.message));
  await host.goto(`${BASE}/host`);
  await host.waitForSelector('text=Заходьте з телефонів');
  const code = await host.locator('[data-testid=room-code]').getAttribute('data-code');

  const names = ['Оля', 'Петро', 'Марта', 'Ярема'];
  const phones = [];
  for (const n of names) {
    const p = await (await browser.newContext({ ...devices['iPhone 13'] })).newPage();
    p.on('pageerror', (e) => errors.push(n + ': ' + e.message));
    await p.goto(`${BASE}/?code=${code}`);
    await p.fill('input[autocomplete=nickname]', n);
    await p.click('text=Погнали!');
    await p.waitForSelector('text=Ти в грі!');
    phones.push(p);
  }
  await phones[0].click('text=Зіпсований телефон');
  await phones[0].click('text=Всі в зборі');
  await host.waitForSelector('text=Зіпсований телефон', { timeout: 10000 });
  await host.waitForTimeout(3000);
  await host.screenshot({ path: `${S}/tel-01-intro.png` });

  const pub = () => host.evaluate(() => window.__gamePublic);
  const shots = new Set();
  let drawings = 0;
  let texts = 0;
  let likes = 0;
  let guess = 0;
  const seen = new Set();
  const deadline = Date.now() + 420_000;
  while (Date.now() < deadline) {
    const g = await pub();
    if (!g) {
      await host.waitForTimeout(200);
      continue;
    }
    if (g.phase === 'final') break;
    const working = g.phase === 'write' || g.phase === 'draw' || g.phase === 'describe';
    if (working) {
      for (let i = 0; i < phones.length; i++) {
        const p = phones[i];
        const key = `${g.step}-${i}`;
        if (seen.has(key)) continue;
        // Марта на другому малюнку не встигає — перевіряємо автоздачу чернетки
        const slow = i === 2 && g.step === 3;
        if (g.phase === 'draw' && (await p.locator('[data-testid=sketchpad]').count())) {
          seen.add(key);
          await scribble(p, i + g.step);
          drawings++;
          if (!shots.has('phone-draw')) {
            shots.add('phone-draw');
            await p.screenshot({ path: `${S}/tel-03-phone-draw.png` });
            await host.screenshot({ path: `${S}/tel-03-tv-draw.png` });
          }
          if (!slow) await p.click('[data-testid=tel-send]');
        } else if (g.phase !== 'draw' && (await p.locator('[data-testid=tel-input]').count())) {
          seen.add(key);
          if (g.phase === 'write' && i >= 2) await p.locator('[data-testid=tel-suggestion]').first().click();
          else await p.fill('[data-testid=tel-input]', g.phase === 'write' ? OWN[i] : GUESSES[guess++ % GUESSES.length]);
          if (!shots.has('phone-' + g.phase)) {
            shots.add('phone-' + g.phase);
            await p.screenshot({ path: `${S}/tel-02-phone-${g.phase}.png` });
          }
          await p.click('[data-testid=tel-send]');
          texts++;
        }
      }
    }
    if (g.phase === 'reveal') {
      const r = g.reveal;
      const k = `${r.chain}-${r.entries.length}-${r.complete}`;
      if (!shots.has(k)) {
        shots.add(k);
        // Лайкають усі, крім автора, на малюнках і описах
        if (r.entries.length > 1 && !r.complete) {
          for (const p of phones) {
            const btn = p.locator('[data-testid=tel-like]');
            if ((await btn.count()) && (await btn.isEnabled())) {
              await btn.click();
              likes++;
            }
          }
        }
        if (r.chain === 0 && !r.complete && r.entries.length < g.steps) {
          await host.waitForTimeout(3200);
          const now = (await pub()).reveal;
          if (now && !now.complete) await host.screenshot({ path: `${S}/tel-04-reveal-${now.chain + 1}-${now.entries.length}.png` });
          if (r.entries.length === 2) await phones[0].screenshot({ path: `${S}/tel-04-phone-like.png` });
        }
        if (r.complete && !shots.has('all')) {
          shots.add('all');
          await host.waitForTimeout(1000);
          await host.screenshot({ path: `${S}/tel-04-reveal-all.png` });
        }
      }
    }
    await host.waitForTimeout(200);
  }
  await host.waitForSelector('text=Ще раз!', { timeout: 60000 });
  await host.waitForTimeout(3500);
  await host.screenshot({ path: `${S}/tel-05-final.png` });
  const g = await pub();
  console.log('DRAWINGS', drawings, 'TEXTS', texts, 'LIKES', likes);
  console.log('AWARDS', g.awards.map((a) => `${a.title}: ${a.text}`).join(' | '));
  console.log('ERRORS', errors.length, errors.slice(0, 5));
  await browser.close();
})();
