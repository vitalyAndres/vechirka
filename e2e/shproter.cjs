// «Гарі Шпротер»: ТВ + 4 телефони. Боти обирають на телефоні ціль з найкращим передпереглядом
// (data-gain), а якщо корисного ходу нема — пропускають раунд. Іноді шкодять навмисно — для жартів.
// Сервер: GAME_SPEED=2.
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const hostCtx = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 });
  await mockVoice(hostCtx);
  const host = await hostCtx.newPage();
  host.on('pageerror', (e) => errors.push('host: ' + e.message));
  await host.goto(`${BASE}/host`);
  await host.waitForSelector('text=Заходьте з телефонів');
  const code = (await host.locator('section .h-24').allInnerTexts()).join('').trim();

  const music = await host.evaluate(async () => (await fetch('/music/magic-town.mp3', { method: 'HEAD' })).status);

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
  await phones[0].click('text=Гарі Шпротер');
  await phones[0].click('text=Всі в зборі');
  await host.waitForSelector('text=Школа чарів', { timeout: 10000 });
  await host.waitForTimeout(3500);
  await host.screenshot({ path: `${S}/sh-01-intro.png` });

  const pub = () => host.evaluate(() => window.__gamePublic);
  const shots = new Set();
  const results = [];
  let casts = 0;
  let passes = 0;
  let harmful = 0;
  let bestGainSeen = 0;
  const deadline = Date.now() + 420_000;
  while (Date.now() < deadline) {
    const g = await pub();
    if (!g) {
      await host.waitForTimeout(200);
      continue;
    }
    if (g.phase === 'final') break;

    if (g.phase === 'lesson' && !shots.has('lesson-' + g.lesson)) {
      shots.add('lesson-' + g.lesson);
      await host.waitForTimeout(1600);
      await host.screenshot({ path: `${S}/sh-02-lesson-${g.lesson}.png` });
      if (g.lesson === 1) await phones[1].screenshot({ path: `${S}/sh-02-phone-wand.png` });
    }

    if (g.phase === 'cast') {
      if (!shots.has('cast-start-' + g.lesson)) {
        shots.add('cast-start-' + g.lesson);
        await host.waitForTimeout(400);
        if (g.lesson === 1) {
          await host.screenshot({ path: `${S}/sh-03-cast-start.png` });
          await phones[0].screenshot({ path: `${S}/sh-03-phone-targets.png` });
        }
      }
      for (let i = 0; i < phones.length; i++) {
        const p = phones[i];
        const g2 = await pub();
        if (g2.phase !== 'cast') break;
        const me = Object.keys(g2.forms)[i];
        if (g2.acted.includes(me)) continue;
        const buttons = p.locator('[data-testid=sh-target]');
        const n = await buttons.count().catch(() => 0);
        if (!n) continue;
        let best = -99;
        let bestIdx = -1;
        let worstIdx = -1;
        let worst = 99;
        for (let b = 0; b < n; b++) {
          const gain = Number(await buttons.nth(b).getAttribute('data-gain'));
          if (gain > best) [best, bestIdx] = [gain, b];
          if (gain < worst) [worst, worstIdx] = [gain, b];
        }
        bestGainSeen = Math.max(bestGainSeen, best);
        // Ярема на першому уроці трохи шкодить — заради жартів
        if (i === 3 && g2.lesson === 1 && g2.round === 1 && worst < 0) {
          await buttons.nth(worstIdx).click();
          harmful++;
          casts++;
        } else if (best > 0) {
          await buttons.nth(bestIdx).click();
          casts++;
        } else if (g2.round >= g2.rounds - 1 && g2.canUndo === false && n > 0 && best === 0 && Math.random() < 0.5) {
          await buttons.nth(bestIdx).click();
          casts++;
        } else {
          await p.click('[data-testid=sh-pass]');
          passes++;
        }
        await host.waitForTimeout(900);
        if (!shots.has('event-' + g2.lesson) && casts > 0) {
          shots.add('event-' + g2.lesson);
          await host.waitForTimeout(250);
          await host.screenshot({ path: `${S}/sh-04-event-${g2.lesson}.png` });
          if (g2.lesson === 1) await phones[3].screenshot({ path: `${S}/sh-04-phone-after.png` });
        }
      }
      const g3 = await pub();
      if (g3.hint && !shots.has('hint')) {
        shots.add('hint');
        await host.screenshot({ path: `${S}/sh-05-hint.png` });
      }
    }

    if ((g.phase === 'cleared' || g.phase === 'failed') && !shots.has('end-' + g.lesson)) {
      shots.add('end-' + g.lesson);
      results.push(`${g.lesson}:${g.phase}(${g.result.roundsUsed}/${g.rounds}, left ${g.result.left})`);
      await host.waitForTimeout(1300);
      await host.screenshot({ path: `${S}/sh-06-${g.phase}-${g.lesson}.png` });
    }
    await host.waitForTimeout(250);
  }

  await host.waitForSelector('text=Ще раз!', { timeout: 30000 });
  await host.waitForTimeout(3500);
  await host.screenshot({ path: `${S}/sh-07-final.png` });
  await phones[0].screenshot({ path: `${S}/sh-07-phone-final.png` });
  const final = await pub();
  console.log('MUSIC', music);
  console.log('LESSONS', results.join(' '));
  console.log('CASTS', casts, 'PASSES', passes, 'HARMFUL', harmful, 'BEST GAIN', bestGainSeen);
  console.log('AWARDS', final.awards.map((a) => a.title).join(', '));
  console.log('ERRORS', errors.length, errors.slice(0, 5));
  await browser.close();
})();
