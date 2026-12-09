const { chromium, devices } = require('playwright');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const hostCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const host = await hostCtx.newPage();
  host.on('pageerror', e => errors.push('host: ' + e.message));
  await host.goto(`${BASE}/host`);
  await host.waitForSelector('text=Заходьте з телефонів');
  const code = (await host.locator('header .text-cream.font-black.text-3xl:not(.leading-none)').innerText()).trim();
  console.log('code', code);

  const names = ['Оля', 'Петро', 'Іван'];
  const phones = [];
  for (const n of names) {
    const ctx = await browser.newContext({ ...devices['iPhone 13'] });
    const p = await ctx.newPage();
    p.on('pageerror', e => errors.push(n + ': ' + e.message));
    await p.goto(`${BASE}/?code=${code}`);
    await p.fill('input[autocomplete=nickname]', n);
    await p.click('text=Погнали!');
    await p.waitForSelector('text=Ти в грі!');
    phones.push(p);
  }
  await phones[0].screenshot({ path: S + '/phone-home-vip.png' });
  // duplicate name
  const ctx = await browser.newContext({ ...devices['iPhone 13'] });
  const dup = await ctx.newPage();
  await dup.goto(`${BASE}/?code=${code}`);
  await dup.fill('input[autocomplete=nickname]', 'оля');
  await dup.click('text=Погнали!');
  await dup.waitForSelector('text=Це ім\'я вже зайняте');
  await dup.screenshot({ path: S + '/phone-join-error.png' });

  // VIP selects game
  await phones[0].click('text=Хто смішніше?');
  await host.waitForSelector('.bg-sun >> text=Хто смішніше?');
  // reload phone 2 -> should come back
  await phones[1].reload();
  await phones[1].waitForTimeout(300);
  await phones[1].waitForSelector('text=Ти в грі!', { timeout: 10000 });
  // avatar change
  await phones[2].click('button[aria-label="Змінити аватарку"]');
  await phones[2].waitForSelector('text=Обери свого персонажа');
  await phones[2].screenshot({ path: S + '/phone-avatars.png' });
  await phones[2].locator('.grid button:not([disabled])').last().click();
  await phones[1].screenshot({ path: S + '/phone-waiting.png' });
  await host.waitForTimeout(500);
  await host.screenshot({ path: S + '/host-lobby.png' });
  // host reload keeps same room
  await host.reload();
  await host.waitForSelector('text=Заходьте з телефонів');
  const code2 = (await host.locator('header .text-cream.font-black.text-3xl:not(.leading-none)').innerText()).trim();
  console.log('code after reload', code2, 'players', await host.locator('section .group').count());
  const home = await (await browser.newContext({ ...devices['iPhone 13'] })).newPage();
  await home.goto(`${BASE}/`);
  await home.screenshot({ path: S + '/phone-home.png' });
  if (errors.length) throw new Error('Помилки на сторінках: ' + errors.join('; '));
  console.log('✅ сценарій лобі пройдено');
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
