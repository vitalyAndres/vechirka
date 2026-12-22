// «Емодзі-кіно»: ТВ + 4 телефони. Автор складає ребус з палітри (іноді міняє назву),
// інші спершу помиляються, потім вгадують (один — з опискою), ще один іноді мовчить.
// Сервер краще запускати з GAME_SPEED=2.
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const N = Number(process.env.PLAYERS ?? 4);
const WRONG = ['Титанік', 'Колобок', 'щось про кота', 'Шрек', 'Гаррі Поттер'];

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
  await phones[0].click('text=Емодзі-кіно');
  await phones[0].click('text=Всі в зборі');
  await host.waitForSelector('text=до 1000 за відгадку', { timeout: 10000 });
  await host.waitForTimeout(2500);
  await host.screenshot({ path: `${S}/emoji-01-intro.png` });

  let turns = 0, solved = 0, misses = 0;
  const done = new Set();
  const answers = [];
  const titles = [];
  const deadline = Date.now() + 420_000;
  while (Date.now() < deadline) {
    if (await host.locator('text=Ще раз!').count()) break;
    const g = await host.evaluate(() => window.__gamePublic).catch(() => null);
    if (g?.phase === 'compose' && !done.has('c' + g.lap)) {
      done.add('c' + g.lap);
      if (g.lap === 1) await host.screenshot({ path: `${S}/emoji-02-compose.png` }).catch(() => {});
      // Усі складають одночасно, кожен — свою назву
      await Promise.all(phones.map(async (p, i) => {
        await p.waitForSelector('[data-testid=secret-title]', { timeout: 8000 });
        if (i === 1) {
          await p.click('text=Інша назва');
          await p.waitForTimeout(400);
        }
        const tabs = p.locator('button:has-text("Тварини"), button:has-text("Їжа"), button:has-text("Речі")');
        for (let k = 0; k < 3; k++) {
          await tabs.nth(k % (await tabs.count())).click();
          await p.locator('[data-testid=palette] button').nth(((i + g.lap) * 5 + k * 3) % 20).click();
        }
        if (i === 0 && g.lap === 1) await p.screenshot({ path: `${S}/emoji-02-phone-compose.png` });
        titles[i] = (await p.locator('[data-testid=secret-title]').innerText()).trim();
        answers.push(titles[i]);
        await p.click('[data-testid=compose-ok]');
      }));
    }
    if (g?.phase === 'guess' && !done.has('g' + g.turn)) {
      done.add('g' + g.turn);
      turns++;
      await host.waitForTimeout(400);
      const guessers = [];
      let title = '';
      for (const [i, p] of phones.entries()) {
        if (await p.locator('[data-testid=guess-input]').count()) guessers.push(p);
        else {
          title = titles[i];
          // Автор другого ребуса рятує його підказкою
          if (turns === 2) {
            await p.click('[data-testid=emoji-boost]', { timeout: 4000 });
            await p.screenshot({ path: `${S}/emoji-03-phone-boost.png` });
            await p.locator('.grid button').nth(3).click();
          }
        }
      }
      // Спершу — невдалі версії, щоб на ТВ полетіли наліпки
      for (let i = 0; i < guessers.length; i++) {
        const wrong = WRONG.filter((w) => w !== title)[(i + turns) % (WRONG.length - 1)];
        try {
          await guessers[i].fill('[data-testid=guess-input]', wrong, { timeout: 4000 });
          await guessers[i].click('[data-testid=guess-ok]', { timeout: 4000 });
          misses++;
        } catch (e) {
          console.log('bot: промах не вдався', String(e).slice(0, 80));
        }
      }
      await host.waitForTimeout(1200);
      if (turns === 1) {
        await host.screenshot({ path: `${S}/emoji-03-guess.png` });
        await guessers[0].screenshot({ path: `${S}/emoji-03-phone-guess.png` });
      }
      for (let i = 0; i < guessers.length; i++) {
        if (i === guessers.length - 1 && turns % 3 === 0) continue; // мовчить
        // Друга відповідь — з опискою: остання літера подвоєна
        const text = i === 1 ? title.toLowerCase() + title.slice(-1) : title;
        try {
          await guessers[i].fill('[data-testid=guess-input]', text, { timeout: 4000 });
          await guessers[i].click('[data-testid=guess-ok]', { timeout: 4000 });
          solved++;
        } catch (e) {
          console.log('bot: відгадка не вдалася', String(e).slice(0, 80));
        }
        await guessers[i].waitForTimeout(300);
      }
    }
    if (g?.phase === 'reveal' && !done.has('r' + g.turn)) {
      done.add('r' + g.turn);
      if (turns <= 2) {
        await host.waitForTimeout(1200);
        await host.screenshot({ path: `${S}/emoji-04-reveal-${turns}.png` });
      }
    }
    if (g?.phase === 'scores' && !done.has('s')) {
      done.add('s');
      await host.waitForTimeout(1500);
      await host.screenshot({ path: `${S}/emoji-05-scores.png` });
    }
    await host.waitForTimeout(150);
  }
  await host.waitForTimeout(3500);
  await host.screenshot({ path: `${S}/emoji-06-final.png` });
  const finished = (await host.locator('text=Ще раз!').count()) > 0;
  const spoken = await host.evaluate(() => window.__spoken);
  const cut = await host.evaluate(() => window.__cut);
  console.log(`гравців: ${N} | ребусів: ${turns} | відгадок: ${solved} | промахів: ${misses} | фінал: ${finished ? 'так' : 'НІ'}`);
  console.log('назви:', answers.join(' · '));
  console.log(`обірвано фраз: ${cut.length}`);
  for (const line of spoken.slice(0, 10)) console.log('  🗣️ ' + line);
  console.log('errors:', errors.length ? errors.join('\n') : 'none');
  await browser.close();
  process.exit(errors.length || !finished ? 1 : 0);
})();
