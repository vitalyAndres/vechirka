// Повна гра «Вигадай!»: ведучий + 3 телефони. Сервер запускати з GAME_SPEED=3.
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
  const code = (await host.locator('header .text-cream.font-black.text-3xl:not(.leading-none)').innerText()).trim();

  const names = ['Оля', 'Петро', 'Іван'];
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
  await phones[0].click('text=Вигадай!');
  await phones[0].click('text=Всі в зборі');
  await host.waitForSelector('h1:has-text("Вигадай!")');
  await host.waitForTimeout(1500);
  await host.screenshot({ path: S + '/bluff-1-intro.png' });

  let shotsTaken = false;
  for (let q = 0; q < 7; q++) {
    for (let i = 0; i < 3; i++) await phones[i].waitForSelector('input[placeholder="Вигадай відповідь…"]', { timeout: 30000 });
    if (!shotsTaken) {
      await host.screenshot({ path: S + '/bluff-2-write-host.png' });
      await phones[0].fill('input[placeholder="Вигадай відповідь…"]', 'Моя хитра брехня');
      await phones[0].click('text=Надіслати');
      await phones[0].waitForSelector('text=Твоя брехня:');
      await phones[1].screenshot({ path: S + '/bluff-3-write-phone.png' });
    } else {
      await phones[0].fill('input[placeholder="Вигадай відповідь…"]', `Олина брехня ${q}`);
      await phones[0].click('text=Надіслати');
    }
    await phones[1].fill('input[placeholder="Вигадай відповідь…"]', `Петрова версія ${q}`);
    await phones[1].click('text=Надіслати');
    await phones[2].fill('input[placeholder="Вигадай відповідь…"]', `Іванова вигадка ${q}`);
    await phones[2].click('text=Надіслати');

    for (const p of phones) await p.waitForSelector('text=Де правда?', { timeout: 15000 });
    if (!shotsTaken) {
      await host.waitForTimeout(800);
      await host.screenshot({ path: S + '/bluff-4-choose-host.png' });
      await phones[0].screenshot({ path: S + '/bluff-5-choose-phone.png' });
    }
    // Кожен обирає перший доступний варіант
    for (const p of phones) await p.locator('button.bg-night-3:not([disabled])').first().click();
    await host.waitForSelector('text=Обрали:', { timeout: 15000 });
    if (!shotsTaken) {
      await host.waitForTimeout(700);
      await host.screenshot({ path: S + '/bluff-6-reveal.png' });
      await host.waitForSelector('h2:has-text("Рахунок")', { timeout: 30000 });
      await host.waitForTimeout(800);
      await host.screenshot({ path: S + '/bluff-7-scores.png' });
      shotsTaken = true;
    }
    console.log('питання', q + 1, 'пройдено');
  }
  await host.waitForSelector('text=Переможець', { timeout: 60000 });
  await host.waitForTimeout(2000);
  await host.screenshot({ path: S + '/bluff-8-final-host.png' });
  await phones[0].waitForSelector('text=місце');
  await phones[0].screenshot({ path: S + '/bluff-9-final-phone.png' });

  // Ще раз → нова гра; потім VIP повертає всіх у лобі
  await phones[0].click('text=Ще раз');
  await host.waitForSelector('h1:has-text("Вигадай!")');
  host.once('dialog', (d) => d.accept());
  await host.click('text=Зупинити гру');
  await host.waitForSelector('text=Заходьте з телефонів');

  if (errors.length) throw new Error('Помилки на сторінках: ' + errors.join('; '));
  console.log('✅ повна гра пройдена');
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
