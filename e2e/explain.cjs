// Пояснення: ведучий дочитує вступ до кінця (жодної обірваної фрази), пауза не губить решту, «Пропустити» з телефонів діє.
// GAMES='Аерохокей,На око' — назви ігор із лобі. Сервер: GAME_SPEED=1
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const GAMES = (process.env.GAMES ?? 'Аерохокей,Морський бій,Хто це зліпив?').split(',');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function check(browser, title, i) {
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await mockVoice(ctx);
  const host = await ctx.newPage();
  host.on('pageerror', (e) => errors.push('host: ' + e.message));
  await host.goto(`${BASE}/host`);
  await host.waitForSelector('text=Заходьте з телефонів');
  await host.mouse.click(5, 5);
  const code = await host.locator('[data-testid=room-code]').getAttribute('data-code');
  const phones = [];
  for (const n of ['Оля', 'Петро', 'Марта']) {
    const p = await (await browser.newContext(n === 'Петро' ? { ...devices['iPhone 13'], viewport: { width: 360, height: 640 } } : devices['Pixel 7'])).newPage();
    p.on('pageerror', (e) => errors.push(n + ': ' + e.message));
    await p.goto(`${BASE}/?code=${code}`);
    await p.fill('input[autocomplete=nickname]', n);
    await p.click('text=Погнали!');
    await p.waitForSelector('text=Ти в грі!');
    phones.push(p);
  }
  let vip = phones[0];
  for (const p of phones) if (await p.locator('text=Ти VIP').count()) vip = p;
  const start = async () => {
    await phones[0].waitForSelector('[data-testid=skip-explain]', { timeout: 15000 });
    return Date.now();
  };
  await vip.locator(`text=${title}`).first().click();
  await vip.click('text=Всі в зборі');

  // 1. Вступ до кінця, з паузою посередині
  let t = await start();
  await sleep(5000);
  await host.screenshot({ path: `${S}/ex-${i}-tv.png` });
  await phones[1].screenshot({ path: `${S}/ex-${i}-phone.png` });
  await host.keyboard.press('p');
  await sleep(1500);
  await host.keyboard.press('p');
  await phones[0].waitForSelector('[data-testid=skip-explain]', { state: 'detached', timeout: 70000 });
  const took = Date.now() - t;
  const said = await host.evaluate(() => ({ spoken: window.__spoken.slice(), cut: window.__cut.slice() }));
  // Єдиний дозволений обрив — пауза; те саме речення після неї прочитано знову
  const lost = said.cut.filter((c) => said.spoken.filter((s) => s === c).length < 2);
  if (lost.length) errors.push('обірвано: ' + lost.join(' | '));

  // 2. Ще раз ту саму гру — і пропускаємо з двох телефонів із трьох
  host.once('dialog', (d) => d.accept());
  await host.click('text=Зупинити');
  await host.waitForSelector('text=Заходьте з телефонів');
  await vip.click('text=Всі в зборі');
  t = await start();
  await sleep(3500);
  await phones[0].click('[data-testid=skip-explain]');
  await sleep(400);
  if (!(await phones[1].locator('[data-testid=skip-explain]').count())) errors.push('пропущено від одного голосу з трьох');
  await phones[0].screenshot({ path: `${S}/ex-${i}-voted.png` });
  await host.screenshot({ path: `${S}/ex-${i}-votes-tv.png` });
  await phones[1].click('[data-testid=skip-explain]');
  await phones[2].waitForSelector('[data-testid=skip-explain]', { state: 'detached', timeout: 3000 }).catch(() => errors.push('не пропускає'));
  console.log(`${title}: вступ ${(took / 1000).toFixed(1)} с, пропуск за ${((Date.now() - t) / 1000).toFixed(1)} с | ${said.spoken.join(' ').slice(0, 420)}\n   помилки: ${errors.length ? errors.join('; ') : 'немає'}`);
  await ctx.close();
  return errors.length;
}

(async () => {
  const browser = await chromium.launch();
  const bad = await Promise.all(GAMES.map((g, i) => check(browser, g, i).catch((e) => (console.log(g, 'ЗБІЙ', e.message.split('\n')[0]), 1))));
  await browser.close();
  process.exit(bad.some(Boolean) ? 1 : 0);
})();
