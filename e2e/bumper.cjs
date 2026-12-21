// Заставка гри: кадри шторок і назви на ТВ та телефоні (THEME=graphite node e2e/bumper.cjs <dir> — у будь-якій темі).
// VIDEO=1 — ще й відео ТВ (лобі → старт → заставка → гра) у <dir>/video.
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const GAME = process.env.GAME ?? 'quiz';
const tag = process.env.THEME ?? 'party';

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const hostCtx = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    ...(process.env.VIDEO ? { recordVideo: { dir: `${S}/video`, size: { width: 1440, height: 900 } } } : {}),
  });
  await mockVoice(hostCtx);
  const host = await hostCtx.newPage();
  host.on('pageerror', (e) => errors.push('host: ' + e.message));
  await host.goto(`${BASE}/host`);
  await host.waitForSelector('text=Заходьте з телефонів');
  await host.waitForTimeout(1500);
  const code = (await host.locator('[data-testid=room-code]').getAttribute('data-code').catch(() => null)) ?? (await host.locator('section .h-24').allInnerTexts()).join('').trim();
  const phoneCtx = await browser.newContext({ ...devices['iPhone 13'] });
  await mockVoice(phoneCtx);
  const phone = await phoneCtx.newPage();
  phone.on('pageerror', (e) => errors.push('phone: ' + e.message));
  await phone.goto(`${BASE}/?code=${code}`);
  await phone.fill('input[autocomplete=nickname]', 'Оля');
  await phone.click('text=Погнали!');
  await phone.waitForSelector('text=Ти в грі!');
  await host.click('[data-testid=add-bot]');
  await host.waitForTimeout(400);
  await host.click('[data-testid=add-bot]');
  await host.waitForTimeout(600);
  await host.click(`[data-game=${GAME}]`);
  await host.waitForFunction(() => document.querySelectorAll('[data-testid=selected-bill]').length === 1);
  await host.waitForTimeout(1200);
  await host.screenshot({ path: `${S}/bumper-${tag}-0-lobby.png` });
  await host.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.includes('Почати гру')).click());
  await host.waitForSelector('[data-testid=game-bumper]', { timeout: 10000 });
  const t0 = Date.now();
  const at = async (ms, name, page = host) => {
    const left = ms - (Date.now() - t0);
    if (left > 0) await host.waitForTimeout(left);
    await page.screenshot({ path: `${S}/bumper-${tag}-${name}.png` });
  };
  await at(250, '1-wipe');
  await at(900, '2-title');
  await at(1900, '3-full');
  await at(2000, 'phone', phone);
  await at(3750, '4-exit');
  await host.waitForSelector('[data-testid=game-bumper]', { state: 'detached', timeout: 5000 });
  await host.waitForTimeout(800);
  await host.screenshot({ path: `${S}/bumper-${tag}-5-game.png` });
  // «Ще раз!» з фіналу теж показує заставку: перевіряємо через «Пропустити» до фіналу
  if (process.env.AGAIN) {
    while ((await host.evaluate(() => window.__gamePublic?.phase)) !== 'final') {
      await host.click('[data-testid=skip]').catch(() => {});
      await host.waitForTimeout(500);
    }
    await host.waitForTimeout(2500);
    await host.click('text=Ще раз!');
    await host.waitForSelector('[data-testid=game-bumper]', { timeout: 10000 });
    console.log('заставка після «Ще раз!» — є');
  }
  if (errors.length) throw new Error(errors.join('; '));
  await hostCtx.close();
  console.log('✅ bumper', tag);
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
