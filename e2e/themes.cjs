// Теми оформлення: ведучий перемикає тему — ТВ і телефони змінюються разом. Скриншоти лобі, гри й телефона для кожної теми.
// node e2e/themes.cjs [тека] (сервер: GAME_SPEED=2 краще не ставити — гра має постояти на питанні)
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const THEMES = ['graphite', 'paper', 'swiss', 'party', 'neon', 'ocean', 'space', 'winter', 'sunflower', 'spooky', 'arcade'];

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
  const phones = [];
  for (const n of ['Оля', 'Петро', 'Марта']) {
    const p = await (await browser.newContext({ ...devices['iPhone 13'] })).newPage();
    p.on('pageerror', (e) => errors.push(n + ': ' + e.message));
    await p.goto(`${BASE}/?code=${code}`);
    await p.fill('input[autocomplete=nickname]', n);
    await p.click('text=Погнали!');
    await p.waitForSelector('text=Ти в грі!');
    phones.push(p);
  }
  await phones[0].click('text=Бліц-квіз');

  const mismatch = [];
  const pick = async (id) => {
    await host.click('[data-testid=theme-button]');
    await host.click(`[data-testid=theme-${id}]`);
    await host.keyboard.press('Escape');
    await host.mouse.click(5, 890);
    await host.waitForTimeout(900);
    for (const p of phones) {
      const t = await p.evaluate(() => document.documentElement.dataset.theme);
      if (t !== id) mismatch.push(`${id}: телефон показує ${t}`);
    }
  };
  for (const id of THEMES) {
    await pick(id);
    await host.screenshot({ path: `${S}/theme-${id}-lobby.png` });
    await phones[0].screenshot({ path: `${S}/theme-${id}-phone.png` });
  }
  // VIP змінює тему з телефона
  await phones[0].click('[data-testid=theme-ocean]');
  await host.waitForTimeout(700);
  const fromVip = await host.evaluate(() => document.documentElement.dataset.theme);
  if (fromVip !== 'ocean') mismatch.push('VIP не змінив тему: ' + fromVip);

  // Гра: питання в кожній темі
  await phones[0].click('text=Всі в зборі');
  await host.waitForSelector('[data-testid=question], text=/Питання/', { timeout: 30000 }).catch(() => {});
  await host.waitForFunction(() => window.__gamePublic?.phase === 'question', null, { timeout: 40000 });
  for (const id of THEMES) {
    await host.click('[data-testid=theme-button]');
    await host.click(`[data-testid=theme-${id}]`);
    await host.mouse.click(5, 890);
    await host.waitForTimeout(700);
    await host.screenshot({ path: `${S}/theme-${id}-game.png` });
    await phones[1].screenshot({ path: `${S}/theme-${id}-phone-game.png` });
    if ((await host.evaluate(() => window.__gamePublic?.phase)) !== 'question') break;
  }
  console.log('розбіжності:', mismatch.length ? mismatch.join('; ') : 'немає');
  console.log('errors:', errors.length ? errors.join('\n') : 'none');
  await browser.close();
  process.exit(errors.length || mismatch.length ? 1 : 0);
})();
