// «Цитати мудрєців Водопоя»: ТВ + 4 телефони. Боти дописують приказки (один — кнопкою 🎲) і голосують не за себе.
// Сервер краще запускати з GAME_SPEED=2.
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';

const JOKES = [
  ['кредит у банку', 'кіт у мішку', 'Wi-Fi у сусіда', 'борщ у мами'],
  ['а в понеділок — на роботу', 'але спершу кава', 'якщо мама дозволить', 'і жаба погодилась'],
  ['тому я сплю до обіду', 'а бегемот — у болоті', 'сказав податковий інспектор', 'хоч і не хочеться'],
  ['тільки не в п\'ятницю', 'як казав мій кіт', 'але це не точно', 'а сусід — дрель'],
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

  const names = ['Оля', 'Петро', 'Марта', 'Тарас'];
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
  await phones[0].click('text=Цитати мудрєців Водопоя');
  await phones[0].click('text=Всі в зборі');
  await host.waitForSelector('text=кредит у банку', { timeout: 10000 });
  await host.waitForTimeout(1800);
  await host.screenshot({ path: `${S}/wisdom-01-intro.png` });

  let rounds = 0;
  let voted = 0;
  const shots = new Set();
  const deadline = Date.now() + 300_000;
  while (Date.now() < deadline) {
    if (await host.locator('text=Ще раз!').count()) break;
    if (!shots.has('roundIntro') && (await host.locator('text=промовляє').count())) {
      shots.add('roundIntro');
      await host.waitForTimeout(900);
      await host.screenshot({ path: `${S}/wisdom-02-round.png` });
    }
    // Письмо
    if (await phones[0].locator('[data-testid=answer-input]').count()) {
      const saying = (await phones[0].locator('[data-testid=phone-saying]').innerText({ timeout: 500 }).catch(() => '')).trim();
      if (!shots.has('w-' + saying)) {
        shots.add('w-' + saying);
        rounds++;
        for (let i = 0; i < phones.length; i++) {
          const p = phones[i];
          if (i === 3 && rounds % 2 === 0) continue; // Тарас іноді мовчить
          if (i === 2) await p.click('[data-testid=rescue]');
          else await p.fill('[data-testid=answer-input]', JOKES[i][rounds % JOKES[i].length]);
          if (rounds === 1 && i === 2) await p.screenshot({ path: `${S}/wisdom-03-phone-write.png` });
          await p.click('[data-testid=send]');
          if (rounds === 1 && i === 1) {
            await host.waitForTimeout(300);
            await host.screenshot({ path: `${S}/wisdom-03-write.png` });
          }
        }
      }
    }
    // Голосування
    if (await phones[0].locator('[data-testid=vote-card], [data-testid=own-card]').count()) {
      const key = 'v' + rounds;
      if (!shots.has(key)) {
        shots.add(key);
        await host.waitForTimeout(800);
        if (rounds === 1) {
          await host.screenshot({ path: `${S}/wisdom-04-vote.png` });
          await phones[1].screenshot({ path: `${S}/wisdom-04-phone-vote.png` });
        }
        for (let i = 0; i < phones.length; i++) {
          const cards = phones[i].locator('[data-testid=vote-card]');
          const n = await cards.count();
          if (!n) continue;
          // Більшість голосує за першу чужу картку — щоб був явний переможець
          await cards.nth(i === 3 ? n - 1 : 0).click();
          voted++;
        }
      }
    }
    // Розкриття
    if (await host.locator('[data-testid=real-ending]').count()) {
      if (!shots.has('reveal' + rounds)) {
        shots.add('reveal' + rounds);
        if (rounds <= 1 || rounds === 6) {
          await host.waitForTimeout(400);
          await host.screenshot({ path: `${S}/wisdom-05-reveal-${rounds}.png` });
          await phones[0].screenshot({ path: `${S}/wisdom-05-phone-result-${rounds}.png` });
        }
      }
    }
    if (!shots.has('scores') && (await host.locator('text=/Рахунок після/').count())) {
      shots.add('scores');
      await host.waitForTimeout(1500);
      await host.screenshot({ path: `${S}/wisdom-06-scores.png` });
    }
    await host.waitForTimeout(150);
  }
  await host.waitForTimeout(3500);
  await host.screenshot({ path: `${S}/wisdom-07-final.png` });
  await phones[2].screenshot({ path: `${S}/wisdom-07-phone-final.png` });
  const finished = (await host.locator('text=Ще раз!').count()) > 0;
  const spoken = await host.evaluate(() => window.__spoken);
  const cut = await host.evaluate(() => window.__cut);
  console.log(`обірвано фраз: ${cut.length}${cut.length ? ' — ' + cut.join(' | ') : ''}`);
  console.log('музика:', JSON.stringify(await host.evaluate(() => window.__music?.())));
  console.log(`раундів: ${rounds} | голосів: ${voted} | фінал: ${finished ? 'так' : 'НІ'}`);
  console.log(`озвучено реплік: ${spoken.length}`);
  for (const line of spoken.slice(0, 8)) console.log('  🗣️ ' + line);
  console.log('errors:', errors.length ? errors.join('\n') : 'none');
  await browser.close();
  process.exit(errors.length || !finished ? 1 : 0);
})();
