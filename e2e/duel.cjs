// Повна гра «Хто смішніше?»: ведучий + 4 телефони. Сервер запускати з GAME_SPEED=3.
const { chromium, devices } = require('playwright');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const host = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  host.on('pageerror', (e) => errors.push('host: ' + e.message));
  await host.goto(`${BASE}/host`);
  await host.waitForSelector('text=Заходьте з телефонів');
  const code = await host.locator('[data-testid=room-code]').getAttribute('data-code');

  const names = ['Оля', 'Петро', 'Іван', 'Марта'];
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
  await phones[0].click('text=Хто смішніше?');
  await phones[0].click('text=Всі в зборі');
  await host.waitForSelector('h1:has-text("Хто смішніше?")');
  await host.waitForTimeout(1800);
  await host.screenshot({ path: S + '/duel-01-intro.png' });

  // Знімки екранів: перший раз, коли на ТВ з'являється текст
  const shots = [
    ['duel-02-write', 'text=Відповідайте на телефонах'],
    ['duel-04-vote', 'text=Голосують:'],
    ['duel-06-result', 'text=/Технічна перемога|Нокаут|Без шансів|Чистий розгром|Зал одностайний|Нічия|Сили рівні|розколовся|Зал зробив|Перемога на очках|Смішніше —|Ніхто не проголосував/'],
    ['duel-08-scores', 'text=Рахунок після раунду 1'],
    ['duel-09-round2', 'h1:has-text("Раунд 2")'],
    ['duel-10-showdown-intro', 'h1:has-text("Фінальна битва!")'],
    ['duel-11-showdown-write', 'text=Усі відповідають на одне питання'],
    ['duel-13-showdown-vote', 'text=Голосують:'],
    ['duel-14-showdown-reveal', 'text=🏆 Переможець!'],
  ];
  const phoneShots = { write: false, vote: false, result: false, sdvote: false, author: false };
  let n = 0;
  const start = Date.now();
  while (Date.now() - start < 600_000) {
    if (await host.locator('text=/Перемагає|Перемагають/').count()) break;
    if (shots.length && (await host.locator(shots[0][1]).count())) {
      const [name] = shots.shift();
      await host.waitForTimeout(name.includes('result') || name.includes('reveal') ? Number(process.env.REVEAL_SHOT_DELAY ?? 1800) : 700);
      await host.screenshot({ path: `${S}/${name}.png` });
    }
    for (let i = 0; i < phones.length; i++) {
      const p = phones[i];
      const input = p.locator('input[placeholder="Твоя смішна відповідь…"]');
      if (await input.count()) {
        if (!phoneShots.write && i === 0) {
          await p.screenshot({ path: S + '/duel-03-write-phone.png' });
          phoneShots.write = true;
        }
        const texts = ['Кіт у шкарпетках', 'Борщ з ананасом', 'Бабусин ремінь', 'Танці на столі', 'Мем про понеділок', 'Сусід з перфоратором'];
        // Форма анімовано змінюється — дії можуть не встигнути, тоді просто повторимо на наступному колі
        try {
          await input.last().fill(`${texts[(n++ + i) % texts.length]} ${n}`, { timeout: 1500 });
          await input.last().press('Enter', { timeout: 1500 });
        } catch {}
        await p.waitForTimeout(400);
        continue;
      }
      if (await p.locator('text=Що смішніше?').count()) {
        const btn = p.locator('button.sticker:not([disabled])');
        if (await btn.count()) {
          if (!phoneShots.vote) {
            await p.screenshot({ path: S + '/duel-05-vote-phone.png' });
            phoneShots.vote = true;
          }
          await btn.nth(n++ % 2).click({ timeout: 1500 }).catch(() => {});
        }
        continue;
      }
      if (!phoneShots.author && (await p.locator('text=Це твоя дуель!').count())) {
        await p.screenshot({ path: S + '/duel-05b-author-phone.png' });
        phoneShots.author = true;
      }
      if (await p.locator('text=Найсмішніше?').count()) {
        const btn = p.locator('button.sticker-sm:not([disabled])');
        if (await btn.count()) {
          if (!phoneShots.sdvote) {
            await p.screenshot({ path: S + '/duel-12-showdown-vote-phone.png' });
            phoneShots.sdvote = true;
          }
          // Усі голосують за варіант, що не свій: перший доступний — для гарантованого переможця
          await btn.first().click({ timeout: 1500 }).catch(() => {});
        }
        continue;
      }
      if (!phoneShots.result && i === 0 && (await p.locator('.sticker .text-6xl').count()) && (await host.locator('text=Голосують:').count()) === 0) {
        if (await host.locator('text=/Дуель/').count()) {
          await p.screenshot({ path: S + '/duel-07-result-phone.png' });
          phoneShots.result = true;
        }
      }
    }
    await host.waitForTimeout(200);
  }
  await host.waitForSelector('text=/Перемагає|Перемагають/', { timeout: 5000 });
  await host.waitForTimeout(2500);
  await host.screenshot({ path: S + '/duel-15-final-host.png' });
  await phones[0].waitForSelector('text=місце');
  await phones[0].screenshot({ path: S + '/duel-16-final-phone.png' });
  if (shots.length) console.log('не знято:', shots.map((s) => s[0]).join(', '));

  await phones[0].click('text=Інша гра');
  await host.waitForSelector('text=Заходьте з телефонів');

  if (errors.length) throw new Error('Помилки на сторінках: ' + errors.join('; '));
  console.log('✅ повна гра «Хто смішніше?» пройдена за', Math.round((Date.now() - start) / 1000), 'с');
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
