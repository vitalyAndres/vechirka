// Режим 18+: ведучий вмикає перемикач, і в «Хто смішніше?» трапляються питання з набору «Після опівночі».
// GAME=manual — замість дуелі «Абсурдна інструкція»: знімок теми на ТВ (дорослі теми трапляються приблизно в половині раундів).
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const hostCtx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await mockVoice(hostCtx);
  const host = await hostCtx.newPage();
  host.on('pageerror', (e) => errors.push('host: ' + e.message));
  await host.goto(`${BASE}/host`);
  await host.waitForSelector('text=Заходьте з телефонів');
  const code = await host.locator('[data-testid=room-code]').getAttribute('data-code');
  const phones = [];
  for (const n of ['Оля', 'Петро', 'Марта', 'Тарас']) {
    const p = await (await browser.newContext({ ...devices['iPhone 13'] })).newPage();
    p.on('pageerror', (e) => errors.push(n + ': ' + e.message));
    await p.goto(`${BASE}/?code=${code}`);
    await p.fill('input[autocomplete=nickname]', n);
    await p.click('text=Погнали!');
    await p.waitForSelector('text=Ти в грі!');
    phones.push(p);
  }
  await host.click('text=/18\\+ вимкнено/');
  await host.waitForSelector('text=/18\\+ увімкнено/');
  await host.waitForTimeout(500);
  await host.screenshot({ path: `${S}/adult-01-lobby.png` });
  if (process.env.GAME === 'manual') {
    await phones[0].click('text=Абсурдна інструкція');
    await phones[0].click('text=Всі в зборі');
    await host.waitForSelector('text=/^Як /', { timeout: 30000 });
    await host.waitForTimeout(4000);
    await host.screenshot({ path: `${S}/adult-03-manual.png` });
    console.log('TOPIC', await host.evaluate(() => window.__gamePublic?.topic?.title));
    console.log('ERRORS', errors.length, errors.join('\n'));
    await browser.close();
    console.log('EXIT 0');
    return;
  }
  await phones[0].click('text=Хто смішніше?');
  await phones[0].click('text=Всі в зборі');
  await host.waitForSelector('text=Відповідайте на телефонах', { timeout: 30000 });
  await phones[0].waitForTimeout(800);
  await phones[0].screenshot({ path: `${S}/adult-02-phone.png` });
  const prompts = new Set();
  for (const p of phones) {
    const lines = (await p.locator('body').innerText()).split('\n').map((l) => l.trim()).filter(Boolean);
    const i = lines.findIndex((l) => /^Питання \d/.test(l));
    if (i >= 0) prompts.add(lines[i + 1]);
  }
  console.log('PROMPTS', [...prompts].join(' | '));
  console.log('ERRORS', errors.length, errors.join('\n'));
  await browser.close();
  console.log('EXIT 0');
})().catch((e) => { console.error(e); process.exit(1); });
