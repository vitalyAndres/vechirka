// Ведучий-«Перчик» 🌶️: що він каже за гру. Бліц-квіз, гравці тиснуть навмання.
// ADULT=1 — увімкнути 18+; GAME — назва гри (типово «Бліц-квіз»). node e2e/roast.cjs [секунд]
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const SECS = Number(process.argv[2] ?? 90);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const hostCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await mockVoice(hostCtx);
  await hostCtx.addInitScript(() => localStorage.setItem('vk.voice', JSON.stringify({ on: true, persona: 'spicy', rate: 2 })));
  const host = await hostCtx.newPage();
  host.on('pageerror', (e) => errors.push('host: ' + e.message));
  await host.goto(`${BASE}/host`);
  await host.waitForSelector('text=Заходьте з телефонів');
  const code = await host.locator('[data-testid=room-code]').getAttribute('data-code');
  if (process.env.ADULT) {
    await host.click('text=/18\\+ вимкнено/');
    await host.waitForSelector('text=/18\\+ увімкнено/');
  }
  const phones = [];
  for (const n of ['Оля', 'Петро', 'Марта']) {
    const p = await (await browser.newContext({ ...devices['Pixel 7'] })).newPage();
    p.on('pageerror', (e) => errors.push(n + ': ' + e.message));
    await p.goto(`${BASE}/?code=${code}`);
    await p.fill('input[autocomplete=nickname]', n);
    await p.click('text=Погнали!');
    await p.waitForSelector('text=Ти в грі!');
    phones.push(p);
  }
  await phones[0].click(`text=${process.env.GAME ?? 'Бліц-квіз'}`);
  await phones[0].click('text=Всі в зборі');
  const t0 = Date.now();
  while (Date.now() - t0 < SECS * 1000) {
    for (const [i, p] of phones.entries()) {
      await p.locator('button.sticker').nth((i + Math.floor(Date.now() / 7000)) % 4).click({ timeout: 300 }).catch(() => {});
      await p.click(`text=${['Обережно', 'Ризик', 'Ва-банк'][i]}`, { timeout: 100 }).catch(() => {});
      const f = p.locator('[data-alb="text"]');
      if (await f.count().catch(() => 0)) {
        if (!(await f.first().inputValue().catch(() => 'x'))) await f.first().fill(['Мамин борщ', 'Сусідський кіт', 'Розсіл'][i]).catch(() => {});
        await p.locator('form button:not([type=button])').last().click({ timeout: 200 }).catch(() => {});
      }
      await p.locator('[data-alb^="opt-"]').nth(i % 2).click({ timeout: 200 }).catch(() => {});
    }
    await sleep(700);
  }
  const spoken = await host.evaluate(() => window.__spoken);
  for (const s of spoken) console.log('🌶️', s);
  console.log('реплік:', spoken.length, '| помилки:', errors.length ? errors : 'немає');
  await browser.close();
})();
