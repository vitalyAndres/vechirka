// Скриншоти нового лобі: каталог на ТВ, «Навмання», «Лише для N», VIP-телефон.
const { chromium, devices } = require('playwright');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const host = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  host.on('pageerror', e => errors.push('host: ' + e.message));
  await host.goto(`${BASE}/host`);
  await host.waitForSelector('text=Заходьте з телефонів');
  const code = await host.locator('[data-testid=room-code]').getAttribute('data-code');
  const phones = [];
  for (const n of ['Оля', 'Петро', 'Іван']) {
    const p = await (await browser.newContext({ ...devices['Pixel 7'] })).newPage();
    p.on('pageerror', e => errors.push(n + ': ' + e.message));
    await p.goto(`${BASE}/?code=${code}`);
    await p.fill('input[autocomplete=nickname]', n);
    await p.click('text=Погнали!');
    await p.waitForSelector('text=Ти в грі!');
    phones.push(p);
  }
  await host.waitForTimeout(800);
  await host.screenshot({ path: S + '/host-1-catalog.png' });
  await host.click('[data-testid=random-game]');
  await host.waitForTimeout(4500);
  const picked = await host.locator('[data-testid=selected-bill]').innerText();
  console.log('random ->', picked.split('\n').slice(0, 3).join(' | '));
  await host.screenshot({ path: S + '/host-2-random.png' });
  await host.click('[data-testid=tab-joystick]');
  await host.click('[data-testid=fit-only]');
  await host.waitForTimeout(500);
  await host.screenshot({ path: S + '/host-3-joystick-fit.png' });
  await phones[0].click('[data-testid=tab-quiz]');
  await phones[0].click('text=Крути-верти');
  await phones[0].waitForTimeout(600);
  await phones[0].screenshot({ path: S + '/phone-vip.png' });
  await phones[0].screenshot({ path: S + '/phone-vip-full.png', fullPage: true });
  await phones[1].screenshot({ path: S + '/phone-guest.png', fullPage: true });
  await host.waitForTimeout(300);
  await host.screenshot({ path: S + '/host-4-vip-picked.png' });
  if (errors.length) throw new Error(errors.join('; '));
  console.log('✅ lobby-ui');
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
