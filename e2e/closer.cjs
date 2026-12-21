// «Ближче до правди»: ТВ + 3 телефони. Бот бачить питання на ТВ і знає відповідь з вбудованого списку.
// Оля відповідає майже точно, Петро — +30%, Марта — навмання (і на «шпигунах» передумує).
// MODE=stat|wunder — за який режим голосують телефони (за замовчуванням stat).
// Сервер: GAME_SPEED=2 CLOSER_TWISTS=spy,sabotage,compass,theft,golden,sniper,blitz,none — щоб побачити всі фішечки.
const fs = require('fs');
const path = require('path');
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const MODE = process.env.MODE ?? 'stat';

const src = fs.readFileSync(path.join(__dirname, '../apps/server/src/games/closer/content.ts'), 'utf8');
const answers = new Map();
for (const m of src.matchAll(/q\("cl\d+", "[^"]+", "([^"]+)", (-?[\d.]+), "([^"]*)"/g)) answers.set(m[1], { answer: Number(m[2]), unit: m[3] });

const fmt = (n) => {
  const r = Math.abs(n) >= 100 ? Math.round(n) : Math.round(n * 10) / 10;
  return String(r).replace('.', ',');
};

async function typeNumber(p, value) {
  if (MODE === 'stat') value = Math.min(100, Math.max(0, value));
  const text = fmt(value);
  // Стираємо попереднє
  for (let i = 0; i < 14; i++) {
    const disp = (await p.locator('[data-testid=number-display]').innerText({ timeout: 2000 })).replace(/[?\s]/g, '');
    if (!disp || /^[^\d−-]*$/.test(disp)) break;
    await p.click('[aria-label=Стерти]');
  }
  if (text.startsWith('-')) await p.click('[aria-label=Мінус]');
  for (const ch of text.replace('-', '')) {
    if (ch === ',') await p.click('[aria-label=Кома]');
    else await p.locator(`[data-testid=keypad] [data-key="${ch}"]`).click();
  }
  await p.click('[data-testid=send]');
}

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

  const names = ['Оля', 'Петро', 'Марта'];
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
  await phones[0].click('text=Ближче до правди');
  await phones[0].click('text=Всі в зборі');
  await host.waitForSelector('text=Іноді трапляються', { timeout: 10000 });
  await host.waitForTimeout(2500);
  await host.screenshot({ path: `${S}/closer-01-intro.png` });

  // Голосування за режим
  await phones[0].waitForSelector(`[data-testid=mode-${MODE}]`, { timeout: 15000 });
  await phones[0].click(`[data-testid=mode-${MODE}]`);
  await phones[1].click(`[data-testid=mode-${MODE}]`);
  await host.waitForSelector('text=Обирайте режим на телефонах', { timeout: 20000 });
  await host.waitForTimeout(600);
  await host.screenshot({ path: `${S}/closer-01-vote.png` });
  await phones[1].screenshot({ path: `${S}/closer-01-vote-phone.png` });
  await phones[2].click(`[data-testid=mode-${MODE === 'stat' ? 'wunder' : 'stat'}]`);
  let notPercent = 0;

  const shots = new Set();
  const answered = new Set();
  let questions = 0;
  let unknown = 0;
  let sabotaged = false;
  const deadline = Date.now() + 300_000;
  while (Date.now() < deadline) {
    if (await host.locator('text=Ще раз!').count()) break;

    // Фішечка
    const twistTitle = await host.locator('h2.text-sun').first().innerText({ timeout: 150 }).catch(() => '');
    if (twistTitle && !shots.has('twist-' + twistTitle) && (await host.locator('text=/Фішечка!|Підлянка!/').count())) {
      shots.add('twist-' + twistTitle);
      await host.waitForTimeout(1200);
      await host.screenshot({ path: `${S}/closer-02-twist-${twistTitle}.png` });
    }

    // Підлянка: аутсайдер обирає жертву
    for (const p of phones) {
      if (!sabotaged && (await p.locator('text=Кому зіпсувати клавіатуру?').count())) {
        sabotaged = true;
        await host.screenshot({ path: `${S}/closer-03-sabotage-tv.png` });
        await p.screenshot({ path: `${S}/closer-03-sabotage-phone.png` });
        await p.locator('[data-testid=victim]').first().click();
        await host.waitForTimeout(700);
        await host.screenshot({ path: `${S}/closer-03-sabotage-victim.png` });
      }
    }

    // Питання
    const qText = (await host.locator('[data-testid=question]').innerText({ timeout: 150 }).catch(() => '')).trim();
    const asking = qText && (await phones[0].locator('[data-testid=keypad]').count()) > 0;
    if (asking && !answered.has(qText)) {
      answered.add(qText);
      questions++;
      const info = answers.get(qText);
      if (!info) unknown++;
      if (info && MODE === 'stat' && info.unit !== '%') notPercent++;
      const a = info ? info.answer : 100;
      const chip = await host.locator('text=/Шпигуни|Компас|Крадіжка|Золоте|Пан або пропав|Бліц|Підлянка/').first().innerText({ timeout: 150 }).catch(() => '');
      const theft = /Крадіжка/.test(chip);
      await typeNumber(phones[0], theft ? a * 2 + 10 : a * 1.02);
      await typeNumber(phones[1], a * 1.3 + (a < 0 ? -5 : 5));
      if (!shots.has('question')) {
        shots.add('question');
        await host.screenshot({ path: `${S}/closer-06-question.png` });
        await phones[1].screenshot({ path: `${S}/closer-06-phone-sent.png` });
      }
      await typeNumber(phones[2], theft ? a : a * (0.2 + Math.random() * 3));
      if (/Шпигуни/.test(chip)) {
        await host.waitForTimeout(500);
        await host.screenshot({ path: `${S}/closer-04-spy.png` });
        await typeNumber(phones[2], a * 0.95);
        await host.waitForTimeout(600);
        await host.screenshot({ path: `${S}/closer-04-spy-changed.png` });
      }
      if (/Компас/.test(chip)) {
        await host.waitForSelector('[data-testid=compass]', { timeout: 15000 }).catch(() => {});
        await host.screenshot({ path: `${S}/closer-05-compass.png` });
        await phones[1].screenshot({ path: `${S}/closer-05-compass-phone.png` });
      }

      for (const p of phones) {
        if (!shots.has('victim-phone') && (await p.locator('text=тобі перемішали цифри').count())) {
          shots.add('victim-phone');
          await p.screenshot({ path: `${S}/closer-03-victim-keypad.png` });
        }
      }
      continue;
    }

    // Розкриття
    if (!shots.has('reveal-' + questions) && (await host.locator('[data-testid=answer]').count())) {
      shots.add('reveal-' + questions);
      if (questions <= 2 || /Крадіжка|Пан або пропав/.test(await host.locator('body').innerText())) {
        await host.waitForTimeout(1900);
        if (questions === 1) await phones[1].screenshot({ path: `${S}/closer-07-phone-result.png` });
        await host.waitForTimeout(300);
        await host.screenshot({ path: `${S}/closer-07-reveal-${questions}.png` });
      }
    }
    if (!shots.has('scores') && (await host.locator('text=/Рахунок після/').count())) {
      shots.add('scores');
      await host.waitForTimeout(1500);
      await host.screenshot({ path: `${S}/closer-08-scores.png` });
    }
    await host.waitForTimeout(150);
  }
  await host.waitForTimeout(3500);
  await host.screenshot({ path: `${S}/closer-09-final.png` });
  await phones[0].screenshot({ path: `${S}/closer-09-phone-final.png` });
  const finished = (await host.locator('text=Ще раз!').count()) > 0;
  const spoken = await host.evaluate(() => window.__spoken);
  const cut = await host.evaluate(() => window.__cut);
  console.log(`обірвано фраз: ${cut.length}${cut.length ? ' — ' + cut.join(' | ') : ''}`);
  console.log('музика:', JSON.stringify(await host.evaluate(() => window.__music?.())));
  console.log(`режим: ${MODE} | не у відсотках: ${notPercent}`);
  console.log(`питань: ${questions} | невідомих: ${unknown} | підлянка: ${sabotaged ? 'так' : 'ні'} | фінал: ${finished ? 'так' : 'НІ'}`);
  console.log(`озвучено реплік: ${spoken.length}`);
  for (const line of spoken.slice(0, 14)) console.log('  🗣️ ' + line);
  console.log('errors:', errors.length ? errors.join('\n') : 'none');
  await browser.close();
  process.exit(errors.length || !finished || notPercent ? 1 : 0);
})();
