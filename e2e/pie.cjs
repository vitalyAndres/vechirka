// «Пиріг із сюрпризом»: ТВ + 3 телефони + бот. Люди грають усі карти, що є, цуплять, кажуть «Відмовка»,
// ховають петарду, а після вибуху ставлять і лякають привидами. MODE=quick|classic|hot, THEME=<тема>.
// Сервер краще запускати з GAME_SPEED=2.
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const MODE = process.env.MODE ?? 'quick';
const BOTS = Number(process.env.BOTS ?? 1);

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const hostCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await mockVoice(hostCtx);
  if (process.env.THEME) await hostCtx.addInitScript((t) => localStorage.setItem('vk.theme', t), process.env.THEME);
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
  for (let i = 0; i < BOTS; i++) await host.click('[data-testid=add-bot]');
  await host.click('[data-game=pie]');
  await host.click(`[data-testid=mode-${MODE}]`);
  await host.waitForTimeout(500);
  await host.locator('text=Почати гру').click({ force: true });
  await host.waitForFunction(() => window.__gamePublic?.phase === 'intro', null, { timeout: 15_000 });
  await host.waitForTimeout(5000);
  await host.screenshot({ path: `${S}/pie-${MODE}-01-intro.png` });

  const stats = { bites: 0, cards: {}, nopes: 0, hides: 0, bets: 0, boos: 0 };
  const done = new Set();
  const shot = async (key, page, delay = 0) => {
    if (done.has(key)) return;
    done.add(key);
    if (delay) await host.waitForTimeout(delay);
    await page.screenshot({ path: `${S}/pie-${MODE}-${key}.png` });
  };
  // Кнопка може зникнути між перевіркою й дотиком (фаза змінилася) — це не помилка
  const tap = async (loc) => {
    try {
      await loc.click({ timeout: 700 });
      return true;
    } catch {
      return false;
    }
  };

  const overlaps = [];
  const deadline = Date.now() + 600_000;
  let lastPhase = '';
  while (Date.now() < deadline) {
    const g = await host.evaluate(() => window.__gamePublic).catch(() => null);
    if (!g) {
      await host.waitForTimeout(100);
      continue;
    }
    if (g.phase === 'final') break;
    const step = `${g.phase}-${g.timer?.endsAt}`;
    if (step !== lastPhase) {
      lastPhase = step;
      if (g.phase === 'deal') {
        await shot('02-deal', host, 900);
        await shot('03-phone-hand', phones[0]);
      }
      if (g.phase === 'react') await shot(g.play.nopes.length ? '05-nope' : '04-card', host, 600);
      if (g.phase === 'act' && g.play.nopes.length % 2) await shot('06-cancelled', host, 400);
      if (g.phase === 'eat') await shot('07-eat', host, 500);
      if (g.phase === 'slice') await shot(g.bite.what === 'cherry' ? '08-cherry' : '08-got-card', host, 350);
      if (g.phase === 'defuse') await shot('09-defuse', host, 500);
      if (g.phase === 'boom') await shot('10-boom', host, 500);
      if (g.phase === 'turn' && g.out.length) await shot('11-turn-ghosts', host, 700);
      if (g.phase === 'roundEnd') await shot('12-round-end', host, 1200);
    }
    for (const p of phones) {
      if (await p.locator('[data-testid=pie-nope]').count()) {
        if (await tap(p.locator('[data-testid=pie-nope]'))) stats.nopes++;
        continue;
      }
      if (await p.locator('[data-testid=pie-hide-ok]').count()) {
        await shot('13-phone-hide', p, 200);
        await p.locator('[data-testid=pie-hide] input[type=range]').fill('1').catch(() => {});
        if (await tap(p.locator('[data-testid=pie-hide-ok]'))) stats.hides++;
        continue;
      }
      if (await p.locator('[data-testid=pie-ghost]').count()) {
        if (await p.locator('[data-bet][aria-pressed=true]').count()) continue;
        if (g.phase !== 'turn') continue;
        if (await tap(p.locator(`[data-bet=${g.crackers / g.left > 0.25 ? 'boom' : 'safe'}]`))) stats.bets++;
        await shot('14-phone-ghost', p, 200);
        const boo = p.locator('[data-testid=pie-boo]:not([disabled])');
        if ((await boo.count()) && (await tap(boo))) stats.boos++;
        continue;
      }
      if (await p.locator('[data-my-turn]').count()) {
        // Карта, якої ще не грали, інакше — кусаємо
        const ids = await p.locator('[data-testid=pie-hand] [data-card]').evaluateAll((els) => els.map((e) => e.dataset.card));
        await shot('15-phone-turn', p, 200);
        const fresh = ids.find((c) => !['ext', 'nope'].includes(c) && (stats.cards[c] ?? 0) < 2);
        const hot = await p.locator('text=Рот горить').count();
        if (fresh && !hot && (await tap(p.locator(`[data-card=${fresh}]`).first()))) {
          await p.waitForTimeout(150);
          if (fresh === 'steal') await shot('16-phone-steal', p, 150);
          const go = fresh === 'steal' ? p.locator('[data-victim]').first() : p.locator('[data-testid=pie-play-card]');
          if ((await go.count()) && (await tap(go))) {
            stats.cards[fresh] = (stats.cards[fresh] ?? 0) + 1;
            continue;
          }
        }
        if (await p.locator('[data-testid=pie-known]').count()) await shot('17-phone-known', p);
        if (await tap(p.locator('[data-testid=pie-bite]'))) stats.bites++;
      }
    }
    // Ніщо на телефоні не вилазить за екран
    for (const p of phones) {
      const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth).catch(() => 0);
      if (over > 1) overlaps.push(`${g.phase}: +${over}px`);
    }
    await host.waitForTimeout(80);
  }
  await host.waitForTimeout(3500);
  await host.screenshot({ path: `${S}/pie-${MODE}-18-final.png` });
  const finished = (await host.locator('text=Ще раз!').count()) > 0;
  const spoken = await host.evaluate(() => window.__spoken);
  console.log(`режим: ${MODE} | фінал: ${finished ? 'так' : 'НІ'} | ${JSON.stringify(stats)}`);
  for (const line of spoken.slice(0, 40)) console.log('  🗣️ ' + line.slice(0, 160));
  if (overlaps.length) errors.push('ширше за екран: ' + [...new Set(overlaps)].join(', '));
  console.log('errors:', errors.length ? errors.join('\n') : 'none');
  await browser.close();
  process.exit(errors.length || !finished ? 1 : 0);
})();
