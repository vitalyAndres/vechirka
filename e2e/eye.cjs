// «На око»: ТВ + кілька телефонів. Перший ріже, другий (360×640) підправляє розріз, третій б'ється об заклад.
// Перевіряємо: лінія там, де палець; кнопки в межах екрана; телефон не видає відсотків раніше за ТВ; ТВ не прокручується.
// MODE=mix|knife|wild, PHONES=3, BOTS=0, ROUNDS=8, THEME=paper…, W/H — розмір ТВ
// Сервер: EYE_KINDS=cut,pour,split,rope,guess EYE_TWISTS=dark,shaky,spin,tiny,rush GAME_SPEED=2 — щоб побачити все.
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const N = Number(process.env.PHONES ?? 3);
const ROUNDS = Number(process.env.ROUNDS ?? 8);
const TITLE = { mix: 'Повний стіл', knife: 'Тільки ніж', wild: 'Кухня в диму' }[process.env.MODE ?? 'mix'];
const NAMES = ['Оля', 'Петро', 'Марта', 'Іван', 'Зоряна', 'Максиміліан', 'Юля', 'Тарас'].slice(0, N);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Провести пальцем: справжні події дотику через CDP */
async function swipe(p, pts, hold = 0) {
  const cdp = (p.__cdp ??= await p.context().newCDPSession(p));
  const at = ([x, y]) => [{ x, y }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(pts[0]) });
  for (let i = 1; i < pts.length; i++)
    for (let k = 1; k <= 6; k++) {
      const [a, b] = [pts[i - 1], pts[i]];
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at([a[0] + ((b[0] - a[0]) * k) / 6, a[1] + ((b[1] - a[1]) * k) / 6]) });
    }
  if (hold) await sleep(hold);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const hostCtx = await browser.newContext({ viewport: { width: Number(process.env.W ?? 1440), height: Number(process.env.H ?? 900) } });
  await mockVoice(hostCtx);
  const host = await hostCtx.newPage();
  host.on('pageerror', (e) => errors.push('host: ' + e.message));
  await host.goto(`${BASE}/host`);
  await host.waitForSelector('text=Заходьте з телефонів');
  const code = await host.locator('[data-testid=room-code]').getAttribute('data-code');
  const phones = await Promise.all(
    NAMES.map(async (n, i) => {
      const dev = i === 1 ? { ...devices['iPhone 13'], viewport: { width: 360, height: 640 } } : devices['iPhone 13'];
      const ctx = await browser.newContext({ ...dev });
      if (process.env.THEME) await ctx.addInitScript((t) => localStorage.setItem('vk.theme', t), process.env.THEME);
      const p = await ctx.newPage();
      p.setDefaultTimeout(5000);
      p.on('pageerror', (e) => errors.push(n + ': ' + e.message));
      await sleep(i * 250);
      await p.goto(`${BASE}/?code=${code}`);
      await p.fill('input[autocomplete=nickname]', n);
      await p.click('text=Погнали!');
      await p.waitForSelector('text=Ти в грі!');
      return p;
    }),
  );
  for (let i = 0; i < Number(process.env.BOTS ?? 0); i++) await host.click('[data-testid=add-bot]').then(() => sleep(250));
  let vip = phones[0];
  for (const p of phones) if (await p.locator('text=Ти VIP').count()) vip = p;
  await vip.click('text=На око');
  await vip.locator(`text=${TITLE}`).first().click();
  await vip.click('text=Всі в зборі');
  await host.waitForSelector('[data-testid=eye-intro]');
  await sleep(2600);
  await host.screenshot({ path: `${S}/eye-intro.png` });

  const over = async (what) => {
    const cut = await host.evaluate(() => { const t = document.querySelector('[data-testid=eye-title]'); return t ? t.scrollWidth - t.clientWidth : 0; });
    if (cut > 1) errors.push(`${what}: назва завдання ширша за місце на ${cut} px`);
    const o = await host.evaluate(() => [document.documentElement.scrollHeight - innerHeight, document.documentElement.scrollWidth - innerWidth]);
    if (o[0] > 1 || o[1] > 1) errors.push(`${what}: ТВ прокручується на ${o}`);
  };
  for (let round = 1; round <= ROUNDS; round++) {
    await host.waitForSelector('[data-testid=eye-work]', { timeout: 60000 });
    const g = await host.evaluate(() => window.__gamePublic);
    await sleep(350);
    await host.screenshot({ path: `${S}/eye-${round}-ask.png` });
    await over(`раунд ${round}, завдання`);
    await Promise.all(
      phones.map(async (p, i) => {
        await p.waitForSelector('[data-testid=eye-board]');
        const b = await p.locator('[data-testid=eye-board]').boundingBox();
        const at = (x, y) => [b.x + b.width * x, b.y + b.height * y];
        const j = () => (Math.random() - 0.5) * 0.12;
        const kind = g.task.kind;
        if (kind === 'cut') {
          await swipe(p, [at(0.2, 0.36 + j()), at(0.8, 0.5 + j())]);
          if (i === 1 && !g.twist) {
            // Ручку лінії хапаємо там, де вона намальована, й ведемо далі: лінія має піти за пальцем
            const h = p.locator('[data-testid=eye-board] g > circle').last();
            const c = await h.boundingBox();
            const to = [c.x + c.width / 2, c.y + c.height / 2 - 40];
            await swipe(p, [[c.x + c.width / 2, c.y + c.height / 2], to]);
            const d = await p.evaluate(([x, y]) => {
              const cs = [...document.querySelectorAll('[data-testid=eye-board] g > circle')].slice(-2).map((e) => e.getBoundingClientRect());
              const [a, b] = cs.map((r) => [r.x + r.width / 2, r.y + r.height / 2]);
              return Math.abs((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / Math.hypot(b[0] - a[0], b[1] - a[1]);
            }, to);
            if (d > 4) errors.push(`раунд ${round}: лінія за ${d.toFixed(1)} px від пальця`);
          }
        } else if (kind === 'rope') await swipe(p, [at(0.25 + 0.2 * i, 0.4), at(0.4, 0.5)]);
        else if (kind === 'split') await swipe(p, [at(0.8, 0.6), at(0.75, 0.75 + j())]);
        else if (kind === 'pour') {
          const q = await p.locator('[data-testid=eye-pour]').boundingBox();
          await swipe(p, [[q.x + q.width / 2, q.y + q.height / 2]], ((g.task.target + (i === 2 ? 40 : i * 5 - 4)) / g.task.flow) * 1000);
        } else {
          for (let k = 0; k < 3 + i; k++) await p.click('[aria-label=Менше]');
        }
        if (i === 2) await p.locator('[data-testid=eye-bets] button').nth(1 + (round % 2)).click();
        await sleep(250);
        const lock = p.locator('[data-testid=eye-lock]');
        const lb = await lock.boundingBox();
        const vh = p.viewportSize().height;
        if (lb.y + lb.height > vh) errors.push(`раунд ${round}, ${NAMES[i]}: кнопка нижче екрана`);
        if (b.width < 180) errors.push(`раунд ${round}, ${NAMES[i]}: дошка лише ${Math.round(b.width)} px`);
        if (i < 2) await p.screenshot({ path: `${S}/eye-${round}-p${i}.png` });
        if (await lock.isDisabled()) errors.push(`раунд ${round} (${kind}), ${NAMES[i]}: фіксація недоступна`);
        else await lock.click();
      }),
    );
    if (g.twist === 'dark') {
      await sleep(4600);
      if (await host.locator('[data-testid=eye-work]').count()) await host.screenshot({ path: `${S}/eye-${round}-dark.png` });
    }
    await host.waitForSelector('[data-testid=eye-reveal]', { timeout: 60000 });
    const verdict = () => host.locator('[data-testid=eye-reveal]').getAttribute('data-verdict');
    while ((await verdict()) === '0') {
      if ((await phones[0].locator('[data-testid=eye-got]').count()) && (await verdict()) === '0') {
        errors.push(`раунд ${round}: телефон видав відсотки раніше за ТВ`);
        break;
      }
      await sleep(60);
    }
    await sleep(900);
    await host.screenshot({ path: `${S}/eye-${round}-end.png` });
    await over(`раунд ${round}, розкриття`);
    if (round < 3) await phones[0].screenshot({ path: `${S}/eye-${round}-p0-end.png` });
    const r = await host.evaluate(() => window.__gamePublic.reveal);
    console.log(round, g.twist ?? '-', g.task.title, '|', r.results.map((x) => `${x.got.join('/')} ±${x.err} → ${x.points}`).join('; '));
    await host.waitForSelector('[data-testid=eye-reveal]', { state: 'detached', timeout: 60000 });
  }
  if (ROUNDS >= 8) {
    await host.waitForSelector('text=Ще раз', { timeout: 30000 }).catch(() => errors.push('фіналу немає'));
    await sleep(2500);
    await host.screenshot({ path: `${S}/eye-final.png` });
  }
  console.log('Сказано:', (await host.evaluate(() => window.__spoken)).join(' | '));
  console.log(errors.length ? 'ПОМИЛКИ:\n' + errors.join('\n') : 'без помилок');
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
