// Пауза, «Пропустити» й «Підсумки вечора»: три гри (люди + бот), пауза з ТВ і продовження з телефона VIP,
// перемотування кнопкою до фіналу, табло вечора в лобі й церемонія нагородження на ТВ і телефонах.
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const GAMES = (process.env.GAMES ?? 'quiz,closer,quiz').split(',');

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
  for (const name of ['Оля', 'Петро']) {
    const ctx = await browser.newContext({ ...devices['iPhone 13'] });
    await mockVoice(ctx);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(name + ': ' + e.message));
    await p.goto(`${BASE}/?code=${code}`);
    await p.fill('input[autocomplete=nickname]', name);
    await p.click('text=Погнали!');
    await p.waitForSelector('text=Ти в грі!');
    phones.push(p);
  }
  const [vip, other] = phones;
  await host.click('[data-testid=add-bot]');
  await host.click('[data-testid=add-bot]');
  await host.waitForFunction(() => document.querySelectorAll('[title="Бот"]').length === 2);

  const g = () => host.evaluate(() => window.__gamePublic ?? null);
  for (const [gi, id] of GAMES.entries()) {
    await host.click(`[data-game=${id}]`);
    await host.waitForSelector(`[data-testid=selected-bill] >> text=${await host.locator(`[data-game=${id}] .font-display`).first().innerText()}`);
    await host.waitForFunction(() => document.querySelectorAll('[data-testid=selected-bill]').length === 1);
    if (process.env.DEBUG) {
      await host.screenshot({ path: `${S}/debug-before-start-${gi}.png` });
      console.log(await host.evaluate(() => [...document.querySelectorAll('button')].filter((b) => b.textContent.includes('Почати гру')).map((b) => ({ dis: b.disabled, r: JSON.stringify(b.getBoundingClientRect()), top: document.elementFromPoint(b.getBoundingClientRect().x + 20, b.getBoundingClientRect().y + 20)?.outerHTML.slice(0, 120) }))));
    }
    await host.locator('text=Почати гру').click({ force: true });
    await host.waitForFunction(() => !!window.__gamePublic && window.__gamePublic.phase !== 'final', null, { timeout: 15000 });
    await host.waitForTimeout(2500);

    if (gi === 0) {
      // Пауза з ТВ: завіса на ТВ і на телефонах; VIP продовжує зі свого телефона
      await host.click('[data-testid=pause]');
      await host.waitForSelector('[data-testid=pause-overlay]');
      await vip.waitForSelector('[data-testid=pause-overlay] >> text=Продовжити');
      await other.waitForSelector('[data-testid=pause-overlay]');
      if (await other.locator('[data-testid=pause-overlay] >> text=Продовжити').count()) throw new Error('звичайний гравець бачить кнопку «Продовжити»');
      const before = JSON.stringify(await g());
      await host.waitForTimeout(1200);
      await host.screenshot({ path: `${S}/evening-01-pause-tv.png` });
      await vip.screenshot({ path: `${S}/evening-02-pause-vip.png` });
      await other.screenshot({ path: `${S}/evening-03-pause-phone.png` });
      if (JSON.stringify(await g()) !== before) throw new Error('на паузі стан гри змінився');
      await vip.click('[data-testid=resume]');
      await host.waitForSelector('[data-testid=pause-overlay]', { state: 'detached' });
      // VIP ставить паузу з телефона кнопкою в шапці й знімає її
      await vip.click('[data-testid=phone-pause]');
      await host.waitForSelector('[data-testid=pause-overlay]');
      await vip.click('[data-testid=resume]');
      await host.waitForSelector('[data-testid=pause-overlay]', { state: 'detached' });
    }

    // Гравці відповідають (у вікторині — навмання), а ведучий тисне «Пропустити», коли етап затягується:
    // боти й люди встигають походити, тож у вечора будуть переможці й номінації
    const phases = new Set();
    const end = Date.now() + 300_000;
    let last = '';
    let since = Date.now();
    while ((await g())?.phase !== 'final') {
      if (Date.now() > end) throw new Error(`${id}: не дійшли до фіналу (${[...phases].join(',')})`);
      const cur = await g();
      const key = `${cur?.phase}|${cur?.question?.index ?? cur?.round?.number ?? ''}`;
      phases.add(cur?.phase);
      if (key !== last) {
        last = key;
        since = Date.now();
        if (id === 'quiz' && cur?.phase === 'question') {
          for (const p of phones) await p.locator('button.sticker').nth(Math.floor(Math.random() * 4)).click({ timeout: 800 }).catch(() => {});
        }
      } else if (Date.now() - since > 2500) {
        await host.click('[data-testid=skip]').catch(() => {});
        since = Date.now();
      }
      await host.waitForTimeout(300);
    }
    console.log(`${id}: фази ${[...phases].join(' → ')} → final`);
    await host.waitForTimeout(2600);
    if (gi === GAMES.length - 1) {
      await host.screenshot({ path: `${S}/evening-05-final.png` });
      await host.click('[data-testid=final-evening]');
    } else {
      await host.click('text=Інша гра');
      await host.waitForSelector('[data-testid=evening-strip]');
      await host.waitForTimeout(500);
      if (gi === 0) {
        await host.screenshot({ path: `${S}/evening-04-lobby-strip.png` });
        await vip.screenshot({ path: `${S}/evening-04-lobby-strip-vip.png` });
      }
    }
  }

  // Церемонія
  await host.waitForSelector('[data-testid=evening-host]');
  await vip.waitForSelector('[data-testid=evening-phone]');
  const t0 = Date.now();
  const at = async (ms, name) => {
    const left = ms - (Date.now() - t0);
    if (left > 0) await host.waitForTimeout(left);
    await host.screenshot({ path: `${S}/${name}.png` });
  };
  await at(1600, 'evening-06-intro');
  await other.screenshot({ path: `${S}/evening-07-phone-wait.png` });
  await at(2600 + 1800, 'evening-08-nomination');
  const noms = await host.evaluate(() => [...document.querySelectorAll('[data-testid^=nom-]')].map((e) => e.dataset.testid));
  console.log('на сцені:', noms.join(', ') || '—');
  if (!(await host.locator('text=Кубковий залік').count()) && !(await host.locator('[data-testid=nom-star]').count()) && !(await host.locator('text=І зірка вечора').count())) {
    // ще йдуть інші номінації
    await host.waitForSelector('text=І зірка вечора', { timeout: 30000 }).catch(() => {});
  }
  // Барабанний дріб і зірка вечора (якщо хтось узагалі перемагав)
  if (await host.locator('text=І зірка вечора').count()) {
    await host.waitForTimeout(800);
    await host.screenshot({ path: `${S}/evening-09-drumroll.png` });
  }
  if (await host.locator('[data-testid=nom-star]').count().then((n) => n > 0).catch(() => false) || (await host.locator('text=І зірка вечора').count())) {
    await host.waitForSelector('[data-testid=nom-star]', { timeout: 10000 });
    await host.waitForTimeout(1800);
    await host.screenshot({ path: `${S}/evening-10-star.png` });
  }
  await host.waitForSelector('[data-testid=evening-table]', { timeout: 10000 });
  await host.waitForTimeout(2200);
  await host.screenshot({ path: `${S}/evening-11-all.png` });
  await vip.waitForSelector('text=Твоє місце', { timeout: 10000 });
  await vip.waitForTimeout(600);
  await vip.screenshot({ path: `${S}/evening-12-phone-vip.png` });
  await other.screenshot({ path: `${S}/evening-13-phone.png` });
  const spoken = await host.evaluate(() => window.__spoken ?? []);
  console.log('ведучий:', spoken.filter((t) => /вечора|Номінація/.test(t)).slice(0, 6).join(' | '));
  // VIP закриває підсумки
  await vip.click('text=Повернутися до ігор');
  await host.waitForSelector('[data-testid=evening-host]', { state: 'detached' });
  if (errors.length) throw new Error(errors.join('; '));
  console.log('✅ evening');
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
