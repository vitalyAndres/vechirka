// «Абсурдна інструкція»: ТВ + N телефонів. Боти пишуть кроки (частина — із секретним словом),
// хтось в одному раунді не встигає, всі голосують не за себе. Сервер краще запускати з GAME_SPEED=2.
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const N = Number(process.env.PLAYERS ?? 4);
const STEPS = [
  'Покладіть усе в мікрохвильовку на 40 хвилин',
  'Заспівайте гімн задом наперед',
  'Обгорніть результат фольгою і помоліться',
  'Подзвоніть мамі й запитайте, що вона думає',
  'Додайте трохи цементу для міцності',
  'Сховайтеся під ковдру і чекайте',
  'Візьміть швабру — далі вона сама знає',
  'Підпаліть свічку і прочитайте вірш Шевченка',
];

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
  const names = ['Оля', 'Петро', 'Марта', 'Тарас', 'Іра', 'Богдан'].slice(0, N);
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
  await phones[0].click('text=Абсурдна інструкція');
  await phones[0].click('text=Всі в зборі');
  await host.waitForSelector('text=Інструкція з використання, text=+400 за голос', { timeout: 10000 }).catch(() => {});
  await host.waitForTimeout(2500);
  await host.screenshot({ path: `${S}/manual-01-intro.png` });

  let round = 0, steps = 0, votes = 0, n = 0;
  const done = new Set();
  const deadline = Date.now() + 420_000;
  while (Date.now() < deadline) {
    if (await host.locator('text=Ще раз!').count()) break;
    const g = await host.evaluate(() => window.__gamePublic).catch(() => null);
    if (g?.phase === 'write' && !done.has('w' + g.round)) {
      done.add('w' + g.round);
      round = g.round;
      for (let i = 0; i < phones.length; i++) {
        const p = phones[i];
        if (round === 2 && i === phones.length - 1) continue; // не встигає — допише гра
        await p.waitForSelector('[data-testid=step-input]', { timeout: 5000 }).catch(() => {});
        for (let k = 0; k < 2 && (await p.locator('[data-testid=step-input]').count()); k++) {
          const word = (await p.locator('form .bg-sun').first().innerText().catch(() => '')).trim();
          const text = (i + k) % 2 === 0 && word ? `${STEPS[n % STEPS.length]}, а потім ${word}` : STEPS[n % STEPS.length];
          n++;
          await p.fill('[data-testid=step-input]', text);
          if (round === 1 && i === 0 && k === 0) await p.screenshot({ path: `${S}/manual-02-phone-write.png` });
          await p.click('[data-testid=step-ok]');
          steps++;
          // Картка кроку виїжджає з анімацією — чекаємо наступну
          await p.waitForTimeout(1300);
        }
        if (round === 1 && i === 0) await host.screenshot({ path: `${S}/manual-02-write.png` });
      }
    }
    if (g?.phase === 'read' && !done.has('r' + g.round) && round === 1) {
      done.add('r' + g.round);
      await host.waitForTimeout(6000);
      await host.screenshot({ path: `${S}/manual-03-read.png` });
    }
    if (g?.phase === 'vote' && !done.has('v' + g.round)) {
      done.add('v' + g.round);
      await host.waitForTimeout(800);
      if (g.round === 1) {
        await host.screenshot({ path: `${S}/manual-04-vote.png` });
        await phones[1].screenshot({ path: `${S}/manual-04-phone-vote.png` });
      }
      for (let i = 0; i < phones.length; i++) {
        const cards = phones[i].locator('[data-step]:not([disabled])');
        const c = await cards.count();
        for (let k = 0; k < Math.min(g.votesEach, c); k++) {
          await cards.nth(i === phones.length - 1 ? c - 1 - k : k).click();
          votes++;
          await phones[i].waitForTimeout(150);
        }
      }
    }
    if (g?.phase === 'result' && !done.has('res' + g.round)) {
      done.add('res' + g.round);
      await host.waitForTimeout(3000);
      await host.screenshot({ path: `${S}/manual-05-result-r${g.round}.png` });
    }
    await host.waitForTimeout(150);
  }
  await host.waitForTimeout(3500);
  await host.screenshot({ path: `${S}/manual-06-final.png` });
  const finished = (await host.locator('text=Ще раз!').count()) > 0;
  const spoken = await host.evaluate(() => window.__spoken);
  const cut = await host.evaluate(() => window.__cut);
  console.log(`гравців: ${N} | раундів: ${round} | кроків: ${steps} | голосів: ${votes} | фінал: ${finished ? 'так' : 'НІ'}`);
  console.log(`обірвано фраз: ${cut.length}`);
  for (const line of spoken.slice(0, 10)) console.log('  🗣️ ' + line);
  console.log('errors:', errors.length ? errors.join('\n') : 'none');
  await browser.close();
  process.exit(errors.length || !finished ? 1 : 0);
})();
