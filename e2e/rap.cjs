// «Енімем»: ТВ + 4 телефони. Боти обирають псевдоніми (один — після 🎲, один не встигає),
// вписують слова (хтось читає сам, хтось довіряє грі), тиснуть 🔥 і голосують не за себе.
// Сервер краще запускати з GAME_SPEED=2.
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const N = Number(process.env.PLAYERS ?? 4);

const WORDS = ['холодцем', 'бегемот', 'шпаклівку', 'гикавка', 'танцювати', 'пельмень', 'ополоником', 'сорок', 'кактуси'];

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

  const names = ['Оля', 'Петро', 'Марта', 'Тарас', 'Іра', 'Богдан', 'Софія', 'Макс'].slice(0, N);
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
  await phones[0].click('text=Енімем');
  await phones[0].click('text=Всі в зборі');
  await host.waitForSelector('text=реп-батл зі слів', { timeout: 10000 });
  await host.waitForTimeout(2500);
  await host.screenshot({ path: `${S}/rap-01-intro.png` });

  // Псевдоніми
  await phones[0].waitForSelector('[data-testid=nick-ok]', { timeout: 30000 });
  await phones[0].screenshot({ path: `${S}/rap-02-phone-nick.png` });
  for (let i = 0; i < phones.length - 1; i++) {
    const p = phones[i];
    if (i === 1) {
      await p.click('[aria-label="Інші варіанти"]');
      await p.waitForTimeout(400);
    }
    const prefixes = p.locator('[data-testid^=prefix-]');
    const suffixes = p.locator('[data-testid^=suffix-]');
    await prefixes.nth(i % (await prefixes.count())).click();
    await suffixes.nth((i * 3) % (await suffixes.count())).click();
    await p.click('[data-testid=nick-ok]');
    await p.waitForTimeout(250);
  }
  await host.waitForTimeout(500);
  await host.screenshot({ path: `${S}/rap-02-nicks.png` });
  // Останній гравець не обирає — гра дасть псевдонім сама

  let round = 0;
  let performances = 0;
  let hypes = 0;
  let votes = 0;
  const shots = new Set();
  const modes = [];
  const deadline = Date.now() + 480_000;
  while (Date.now() < deadline) {
    if (await host.locator('text=Ще раз!').count()) break;

    // Пишемо слова
    if (await phones[0].locator('[data-testid=blank-0]').count()) {
      round++;
      for (let i = 0; i < phones.length; i++) {
        const p = phones[i];
        if (i === phones.length - 1 && round === 1) continue; // не встигає — гра допише сама
        const blanks = p.locator('[data-testid^=blank-]');
        const n = await blanks.count();
        for (let k = 0; k < n; k++) await blanks.nth(k).fill(WORDS[(k + i * 2 + round) % WORDS.length]);
        if (i === 0 && round === 1) await p.screenshot({ path: `${S}/rap-03-phone-words.png` });
        await p.click('[data-testid=words-ok]');
        // Фіт: перші двоє підміняють слово в чужому треку, решта відмовляється
        await p.waitForSelector('[data-testid=feat-input]');
        if (i < 2) {
          await p.fill('[data-testid=feat-input]', WORDS[(i + 5) % WORDS.length]);
          if (i === 0) await p.screenshot({ path: `${S}/rap-03-phone-feat-${round}.png` });
          await p.click('[data-testid=feat-ok]');
        } else await p.click('[data-testid=feat-skip]');
        await p.waitForSelector('[data-testid=verse]');
        const mode = (i + round) % 2 === 0 ? 'self' : 'tts';
        modes.push(mode);
        if (i === 0 && round === 1) await p.screenshot({ path: `${S}/rap-03-phone-verse.png` });
        await p.click(`[data-testid=mode-${mode}]`);
        if (i === 0 && round === 1) {
          await host.waitForTimeout(300);
          await host.screenshot({ path: `${S}/rap-03-write.png` });
        }
      }
    }

    // Виступи: фанати тиснуть 🔥
    const state = await host.evaluate(() => window.__gamePublic).catch(() => null);
    if (state?.phase === 'perform' && state.performance) {
      const key = `p${state.round}-${state.performance.index}`;
      if (!shots.has(key)) {
        shots.add(key);
        performances++;
        for (let i = 0; i < phones.length; i++) {
          const btn = phones[i].locator('[data-testid=hype]');
          if (!(await btn.count())) continue;
          const taps = 2 + ((i + performances) % 4);
          for (let t = 0; t < taps; t++) {
            await btn.click();
            hypes++;
          }
        }
        if (performances === 1 || (state.round === 2 && !shots.has('perf2'))) {
          if (state.round === 2) shots.add('perf2');
          await host.waitForTimeout(2600);
          await host.screenshot({ path: `${S}/rap-04-perform-r${state.round}.png` });
          let self = -1;
          for (let i = 0; i < phones.length; i++) if (!(await phones[i].locator('[data-testid=hype]').count())) self = i;
          await phones[(self + 1) % phones.length].screenshot({ path: `${S}/rap-04-phone-hype.png` });
          if (self >= 0) await phones[self].screenshot({ path: `${S}/rap-04-phone-prompter-r${state.round}.png` });
        }
      }
    }
    if (state?.phase === 'stage' && !shots.has('stage')) {
      shots.add('stage');
      await host.waitForTimeout(600);
      await host.screenshot({ path: `${S}/rap-04-stage.png` });
    }

    // Голосування: більшість — за першу чужу картку
    if (await phones[0].locator('[data-vote]').count()) {
      const key = 'vote' + round;
      if (!shots.has(key)) {
        shots.add(key);
        await host.waitForTimeout(700);
        if (round === 1) {
          await host.screenshot({ path: `${S}/rap-05-vote.png` });
          await phones[1].screenshot({ path: `${S}/rap-05-phone-vote.png` });
        }
        for (let i = 0; i < phones.length; i++) {
          const cards = phones[i].locator('[data-vote]:not([disabled])');
          const n = await cards.count();
          const need = state?.votesEach ?? 1;
          for (let k = 0; k < Math.min(need, n); k++) {
            await cards.nth(i === phones.length - 1 ? n - 1 - k : k).click();
            votes++;
            await phones[i].waitForTimeout(150);
          }
        }
      }
    }
    if (state?.phase === 'result' && !shots.has('result' + round)) {
      shots.add('result' + round);
      await host.waitForTimeout(3500);
      await host.screenshot({ path: `${S}/rap-06-result-r${round}.png` });
    }
    if (state?.phase === 'roundIntro' && state.round === 2 && !shots.has('r2')) {
      shots.add('r2');
      await host.waitForTimeout(800);
      await host.screenshot({ path: `${S}/rap-07-round2.png` });
    }
    if (state?.phase === 'write' && state.round === 2 && !shots.has('w2')) {
      shots.add('w2');
      await host.waitForTimeout(1000);
      await host.screenshot({ path: `${S}/rap-07-write-diss.png` });
    }
    await host.waitForTimeout(150);
  }
  await host.waitForTimeout(3500);
  await host.screenshot({ path: `${S}/rap-08-final.png` });
  const finished = (await host.locator('text=Ще раз!').count()) > 0;
  const spoken = await host.evaluate(() => window.__spoken);
  const cut = await host.evaluate(() => window.__cut);
  const music = await host.evaluate(() => window.__music?.());
  console.log(`гравців: ${N} | раундів: ${round} | виступів: ${performances} | 🔥: ${hypes} | голосів: ${votes} | фінал: ${finished ? 'так' : 'НІ'}`);
  console.log(`режими: ${modes.join(', ')}`);
  console.log(`обірвано фраз: ${cut.length}${cut.length ? ' — ' + cut.slice(0, 5).join(' | ') : ''}`);
  console.log('музика:', JSON.stringify(music));
  console.log(`озвучено реплік: ${spoken.length}`);
  for (const line of spoken.slice(0, 14)) console.log('  🗣️ ' + line);
  console.log('errors:', errors.length ? errors.join('\n') : 'none');
  await browser.close();
  process.exit(errors.length || !finished ? 1 : 0);
})();
