// «Бліц-квіз»: ТВ + 3 телефони, повна гра. Сервер: GAME_SPEED=2, бажано QUIZ_TWISTS=runaway,fog,shuffle,memory,leader,golden,theft,bet.
// «Бот»: телефони відповідають, у пастках один тисне зарано, інші — читаючи ТВ.
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';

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
  await phones[0].click('text=Бліц-квіз');
  await phones[0].click('text=Всі в зборі');

  const shots = new Set();
  const shot = async (name, page = host) => {
    if (shots.has(name)) return;
    shots.add(name);
    await page.screenshot({ path: `${S}/quiz-${name}.png` });
  };
  const has = (page, sel) => page.locator(sel).count().catch(() => 0);

  const t0 = Date.now();
  let questions = 0, traps = 0, lastQ = '';
  while (Date.now() - t0 < 280_000) {
    if (await has(host, 'text=Ще раз!')) break;
    if (await has(host, 'text=Бліц-квіз >> visible=true') && !shots.has('01-intro')) {
      await host.waitForTimeout(900);
      await shot('01-intro');
    }
    if (await has(host, 'text=Фішечка!')) {
      const t = (await host.locator('h2').first().innerText().catch(() => '')).trim();
      await host.waitForTimeout(900);
      await shot('02-twist-' + t.replace(/[^\p{L}]/gu, ''));
      await phones[1].screenshot({ path: `${S}/quiz-02-phone-twist.png` }).catch(() => {});
    }
    if (await has(host, 'text=Ставки на фінал')) {
      await shot('03-bet');
      for (const [i, p] of phones.entries()) await p.click(`text=${['Обережно', 'Ризик', 'Ва-банк'][i]}`).catch(() => {});
      await phones[2].screenshot({ path: `${S}/quiz-03-phone-bet.png` });
    }
    if (await has(host, 'text=Відповіли:')) {
      const q = await host.locator('h2').first().innerText().catch(() => '');
      if (q && q !== lastQ) {
        lastQ = q;
        questions++;
        const twist = (await host.locator('span.bg-grape').first().innerText().catch(() => '')).replace(/[^\p{L} ]/gu, '').trim().split(' ')[0] || 'plain';
        await host.waitForTimeout(twist === 'Туман' ? 600 : 1200);
        await shot('04-question-' + twist);
        for (const [i, p] of phones.entries()) {
          await p.waitForTimeout(200 + i * 300);
          if (i === 0) await shot('05-phone-' + twist, p);
          const runaway = p.locator('[data-testid=runaway] button');
          if (await runaway.count()) {
            await runaway.nth(i % 4).dispatchEvent('pointerdown').catch(() => {});
          } else {
            await p.locator('button.sticker').nth(i % 4).click({ timeout: 1500 }).catch(() => {});
          }
        }
        await host.waitForSelector('text=Правильно, text=Найшвидше', { timeout: 100 }).catch(() => {});
      }
    }
    if (await has(host, 'text=Ніхто не вгадав, text=⚡ Найшвидше')) await shot('06-reveal');
    if ((await has(host, 'text=⚡ Найшвидше')) || (await has(host, 'text=Ніхто не вгадав'))) {
      await host.waitForTimeout(300);
      await shot('06-reveal');
      await shot('06-phone-reveal', phones[0]);
    }
    // Пастки
    const stage = host.locator('[data-item]');
    if (await stage.count()) {
      traps++;
      await shot('07-phone-flash', phones[1]);
      await phones[0].locator('text=ТИСНИ!').dispatchEvent('pointerdown').catch(() => {}); // зарано
      const target = await stage.getAttribute('data-target');
      const until = Date.now() + 15000;
      let pressed = false;
      while (Date.now() < until && (await stage.count())) {
        const item = await stage.getAttribute('data-item').catch(() => null);
        if (item === target && !pressed) {
          await shot('07-flash-target');
          await phones[1].locator('text=ТИСНИ!').dispatchEvent('pointerdown').catch(() => {});
          await host.waitForTimeout(120);
          await phones[2].locator('text=ТИСНИ!').dispatchEvent('pointerdown').catch(() => {});
          pressed = true;
        }
        await host.waitForTimeout(30);
      }
    }
    const ink = host.locator('[data-ink]');
    if (await ink.count()) {
      traps++;
      const c = await ink.getAttribute('data-ink');
      await shot('08-stroop');
      const labels = { red: 'ЧЕРВОНИЙ', blue: 'СИНІЙ', green: 'ЗЕЛЕНИЙ', yellow: 'ЖОВТИЙ' };
      await phones[1].locator(`[aria-label="${labels[c]}"]`).dispatchEvent('pointerdown').catch(() => {});
      await shot('08-phone-stroop', phones[2]);
      await phones[2].locator(`[aria-label="ЧЕРВОНИЙ"]`).dispatchEvent('pointerdown').catch(() => {});
      await host.waitForSelector('text=Встигли', { timeout: 8000 }).catch(() => {});
    }
    if (await has(host, 'text=Попалися')) {
      await host.waitForTimeout(800);
      await shot('09-trap-reveal');
    }
    if (await has(host, 'h2:has-text("Рахунок")')) {
      await host.waitForTimeout(1500);
      await shot('10-scores');
    }
    await host.waitForTimeout(60);
  }
  await host.waitForTimeout(2500);
  await shot('11-final');
  await shot('11-phone-final', phones[0]);
  console.log('питань:', questions, '| пасток побачено:', traps, '| скриншотів:', shots.size);
  console.log('errors:', errors.length ? errors : 'none');
  const spoken = await host.evaluate(() => window.__spoken);
  const cut = await host.evaluate(() => window.__cut);
  console.log(`обірвано фраз: ${cut.length}${cut.length ? ' — ' + cut.join(' | ') : ''}`);
  console.log('музика:', JSON.stringify(await host.evaluate(() => window.__music?.())));
  console.log(`озвучено реплік: ${spoken.length}`);
  for (const line of spoken.slice(0, 40)) console.log('  🗣️ ' + line);
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
