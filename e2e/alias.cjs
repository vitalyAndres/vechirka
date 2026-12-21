// «Австралійський еліас»: ТВ + 3 телефони. Бот читає першу підказку з ТВ і знаходить слово
// у вбудованому списку. Оля вгадує одразу, Петро спершу помиляється («гаряче»), Марта — через раз.
// Сервер краще запускати з GAME_SPEED=2.
const fs = require('fs');
const path = require('path');
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';

// Слово за першою підказкою — з вбудованого списку
const src = fs.readFileSync(path.join(__dirname, '../apps/server/src/games/alias/content.ts'), 'utf8');
const answers = new Map();
for (const m of src.matchAll(/\["([^"]+)", \[[^\]]*\], \["([^"]+)"/g)) answers.set(m[2], m[1]);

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

  const names = ['Оля', 'Петро', 'Марта'];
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
  await phones[0].click('text=Австралійський еліас');
  await phones[0].click('text=Всі в зборі');
  await phones[0].waitForSelector('text=Яка складність?');
  await phones[0].click('text=Наростання');
  await phones[1].click('text=Наростання');
  await host.waitForTimeout(600);
  await host.screenshot({ path: `${S}/alias-01-intro.png` });
  await phones[2].screenshot({ path: `${S}/alias-01-phone-vote.png` });
  await phones[2].click('text=Складний');

  await host.waitForSelector('text=Раунд 1', { timeout: 20000 });
  await host.waitForTimeout(800);
  await host.screenshot({ path: `${S}/alias-02-round.png` });

  const guess = async (p, text) => {
    await p.fill('[data-testid=guess-input]', text);
    await p.press('[data-testid=guess-input]', 'Enter');
    await p.waitForTimeout(320);
  };

  let words = 0;
  let unknown = 0;
  const shots = new Set();
  const seenWords = new Set();
  const deadline = Date.now() + 240_000;
  while (Date.now() < deadline) {
    if (await host.locator('text=Ще раз!').count()) break;
    const clue = host.locator('[data-testid=clue]').first();
    if (!(await clue.count())) {
      if (!shots.has('reveal') && (await host.locator('[data-testid=answer]').count())) {
        shots.add('reveal');
        await host.screenshot({ path: `${S}/alias-05-reveal.png` });
        await phones[2].screenshot({ path: `${S}/alias-05-phone-reveal.png` });
      }
      if (!shots.has('scores') && (await host.locator('text=/Раунд 1: підсумки/').count())) {
        shots.add('scores');
        await host.waitForTimeout(1200);
        await host.screenshot({ path: `${S}/alias-06-scores.png` });
      }
      await host.waitForTimeout(150);
      continue;
    }
    const first = (await clue.innerText().catch(() => '')).trim();
    const word = answers.get(first);
    if (!word) {
      unknown++;
      await host.waitForTimeout(200);
      continue;
    }
    if (seenWords.has(first)) {
      await host.waitForTimeout(150);
      continue;
    }
    seenWords.add(first);
    words++;
    const level = (await host.locator('text=/Легкий|Середній|Складний/').first().innerText()).trim();
    // Петро: спершу мимо, потім «гаряче» (обрізане слово), потім правильно
    await guess(phones[1], 'ананас');
    if (word.length >= 6) await guess(phones[1], word.slice(0, -2) + 'ок');
    if (!shots.has('typing') && word.length >= 6) {
      shots.add('typing');
      await phones[1].screenshot({ path: `${S}/alias-04-phone-attempts.png` });
    }
    // Чекаємо другу підказку для скриншота ТВ
    if (!shots.has('tv-' + level)) {
      shots.add('tv-' + level);
      await host.waitForFunction(() => document.querySelectorAll('[data-testid=clue]').length >= 2, null, { timeout: 15000 }).catch(() => {});
      await host.screenshot({ path: `${S}/alias-03-word-${level}.png` });
    }
    await guess(phones[0], word);
    if (!shots.has('guessed')) {
      shots.add('guessed');
      await phones[0].waitForSelector('[data-testid=guessed]', { timeout: 3000 }).catch(() => {});
      await phones[0].screenshot({ path: `${S}/alias-04-phone-guessed.png` });
      await host.screenshot({ path: `${S}/alias-04-guessed-tv.png` });
    }
    await guess(phones[1], word.toUpperCase());
    if (words % 2) await guess(phones[2], word);
    await host.waitForTimeout(200);
  }
  await host.waitForTimeout(3500);
  await host.screenshot({ path: `${S}/alias-07-final.png` });
  await phones[1].screenshot({ path: `${S}/alias-07-phone-final.png` });
  const finished = (await host.locator('text=Ще раз!').count()) > 0;
  const spoken = await host.evaluate(() => window.__spoken);
  const cut = await host.evaluate(() => window.__cut);
  console.log(`обірвано фраз: ${cut.length}${cut.length ? ' — ' + cut.join(' | ') : ''}`);
  console.log('музика:', JSON.stringify(await host.evaluate(() => window.__music?.())));
  console.log(`слів: ${words} | невідомих підказок: ${unknown} | фінал: ${finished ? 'так' : 'НІ'}`);
  console.log(`озвучено реплік: ${spoken.length}`);
  for (const line of spoken.slice(0, 16)) console.log('  🗣️ ' + line);
  console.log('errors:', errors.length ? errors.join('\n') : 'none');
  await browser.close();
  process.exit(errors.length || !finished ? 1 : 0);
})();
