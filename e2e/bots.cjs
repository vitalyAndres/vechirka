// Боти в лобі: ведучий додає двох ботів, VIP обирає «Крути-верти» без загадки й грає разом з ними.
const { chromium, devices } = require('playwright');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const FREQ = [..."ОАНІИЕТРВСКЛДМПУЯЗЬГБЧЙХЖШЮЦЩЄФЇҐ"];
(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const host = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  host.on('pageerror', (e) => errors.push('host: ' + e.message));
  await host.goto(`${BASE}/host`);
  await host.waitForSelector('text=Заходьте з телефонів');
  const code = await host.locator('[data-testid=room-code]').getAttribute('data-code');
  const p = await (await browser.newContext({ ...devices['Pixel 7'] })).newPage();
  p.on('pageerror', (e) => errors.push('phone: ' + e.message));
  await p.goto(`${BASE}/?code=${code}`);
  await p.fill('input[autocomplete=nickname]', 'Оля');
  await p.click('text=Погнали!');
  await p.waitForSelector('text=Ти в грі!');
  await host.click('[data-testid=add-bot]');
  await p.click('[data-testid=add-bot]');
  await host.waitForFunction(() => document.querySelectorAll('[title="Бот"]').length === 2);
  await p.click('text=Крути-верти');
  await p.click('[data-testid=mode-blind]');
  await host.waitForSelector('[data-testid=mode-blind][aria-checked=true]');
  await host.waitForTimeout(600);
  await host.screenshot({ path: S + '/bots-1-lobby.png' });
  await p.screenshot({ path: S + '/bots-2-phone-vip.png', fullPage: true });
  await p.click('text=Всі в зборі');
  await host.waitForSelector('[data-testid=no-clue]', { timeout: 20000 });
  await host.waitForTimeout(1500);
  await host.screenshot({ path: S + '/bots-3-round-blind.png' });
  // Граємо ~70 секунд: людина ходить, коли її черга; боти — самі
  const seen = new Set();
  let shots = 0;
  const end = Date.now() + 70_000;
  while (Date.now() < end) {
    const g = await host.evaluate(() => window.__gamePublic);
    if (g?.turn) seen.add(g.turn);
    if (await p.locator('[data-testid=spin]:not([disabled])').count()) await p.click('[data-testid=spin]');
    else if (await p.locator('[data-testid=keyboard]').count()) {
      const letter = FREQ.find((l) => !g.used.includes(l));
      await p.locator(`[data-letter="${letter}"]`).click().catch(() => {});
    } else if (await p.locator('[data-testid=task-done]:not([disabled])').count()) await p.click('[data-testid=task-done]');
    else if (await p.locator('[data-testid=vote-up]').count()) await p.click('[data-testid=vote-up]').catch(() => {});
    else if (await p.locator('[data-cell]:not([disabled])').count()) await p.locator('[data-cell]:not([disabled])').first().click().catch(() => {});
    if (g && (g.phase === 'letter' || g.phase === 'result') && shots < 2 && g.turn && !(await p.locator('[data-testid=keyboard]').count())) {
      await host.screenshot({ path: `${S}/bots-4-play-${shots++}.png` });
    }
    await host.waitForTimeout(400);
  }
  const g = await host.evaluate(() => window.__gamePublic);
  console.log('phase', g.phase, 'round', g.round?.number, 'turns by', seen.size, 'players', 'used', g.used.join(''));
  if (errors.length) throw new Error(errors.join('; '));
  if (seen.size < 2) throw new Error('боти так і не отримали хід');
  console.log('✅ bots');
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
