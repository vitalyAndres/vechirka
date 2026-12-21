// «Морський бій: спільне море»: ТВ + телефони (PLAYERS, типово 4). Боти перемішують флот,
// стріляють поруч із влучаннями або навмання, грають фішечки й падлянки.
// Сервер краще запускати з GAME_SPEED=2 і SEA_ROUNDS=8 (SEA_EVENTS=,,fog,kraken,… — події по раундах).
// MODE=last — боти голосують за «До талого» (гра триває, поки на плаву не лишиться один флот).
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const N = Number(process.env.PLAYERS ?? 4);
const MODE = process.env.MODE;
const rnd = (n) => Math.floor(Math.random() * n);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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
  const names = ['Оля', 'Петро', 'Марта', 'Тарас', 'Іра', 'Богдан', 'Леся', 'Назар'].slice(0, N);
  const phones = [];
  for (const n of names) {
    const p = await (await browser.newContext({ ...devices['iPhone 13'] })).newPage();
    p.on('pageerror', (e) => errors.push(n + ': ' + e.message));
    p.setDefaultTimeout(2500);
    await p.goto(`${BASE}/?code=${code}`);
    await p.fill('input[autocomplete=nickname]', n);
    await p.click('text=Погнали!');
    await p.waitForSelector('text=Ти в грі!');
    phones.push(p);
  }
  await phones[0].click('text=Морський бій');
  await phones[0].click('text=Всі в зборі');
  await host.waitForSelector('text=Одне море на всіх', { timeout: 10000 });
  await host.waitForTimeout(2500);
  await host.screenshot({ path: `${S}/sea-01-intro.png` });

  const stats = { shots: 0, cards: {}, rounds: 0, events: [] };
  const shots = new Set();
  async function shot(name, page = host, delay = 0) {
    if (shots.has(name)) return;
    shots.add(name);
    if (delay) await page.waitForTimeout(delay);
    await page.screenshot({ path: `${S}/sea-${name}.png` });
  }

  /** Куди стріляти: поруч із влучанням, інакше навмання серед невідомих */
  function pickCell(g) {
    const n = g.size;
    const unknown = g.cells.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
    const near = [];
    g.cells.forEach((v, i) => {
      if (v !== 'h') return;
      for (const d of [-1, 1, -n, n]) {
        const j = i + d;
        if (j >= 0 && j < n * n && !g.cells[j] && (Math.abs(d) === n || Math.floor(j / n) === Math.floor(i / n))) near.push(j);
      }
    });
    const pool = near.length && Math.random() < 0.8 ? near : unknown;
    return pool[rnd(pool.length)];
  }

  async function play(p, i, g) {
    if (g.phase === 'place') {
      if (!(await p.locator('[data-ready]').count())) return;
      // MODE=last|rounds — за який режим голосують боти (останній бот — проти, для наочності)
      if (MODE) await p.locator(`[data-mode=${i === N - 1 && N > 2 ? (MODE === 'last' ? 'rounds' : 'last') : MODE}]`).click().catch(() => {});
      await sleep(300 + rnd(1500));
      if (Math.random() < 0.5) await p.locator('text=Перемішати').click().catch(() => {});
      await sleep(300);
      await p.locator('[data-ready]').click().catch(() => {});
      return;
    }
    if (g.phase !== 'aim' || g.done.includes(Object.keys(g.colors)[i])) return;
    if (!(await p.locator('[data-fire]').count())) return;
    await sleep(300 + rnd(2500));
    const cards = p.locator('[data-card]');
    let card = null;
    if ((await cards.count()) && Math.random() < 0.6) {
      card = await cards.first().getAttribute('data-card');
      await cards.first().click();
      stats.cards[card] = (stats.cards[card] ?? 0) + 1;
      if (['ink', 'hook', 'whirl'].includes(card)) {
        const t = p.locator('[data-target]');
        await t.nth(rnd(await t.count())).click();
      }
    }
    await p.locator(`[data-sea="${pickCell(g)}"]`).click().catch(() => {});
    if (card === 'double') await p.locator(`[data-sea="${pickCell(g)}"]`).click().catch(() => {});
    if (card && !shots.has(`phone-card-${card}`)) await shot(`phone-card-${card}`, p);
    await p.locator('[data-fire]:not([disabled])').click().catch(() => {});
    stats.shots++;
    if (!shots.has('phone-aimed')) await shot('phone-aimed', p, 300);
  }

  const busy = new Set();
  const deadline = Date.now() + 600_000;
  let last = '';
  while (Date.now() < deadline) {
    if (await host.locator('text=Ще раз!').count()) break;
    const g = await host.evaluate(() => window.__gamePublic).catch(() => null);
    if (g) {
      const key = `${g.phase}-${g.round}`;
      if (key !== last) {
        last = key;
        const hits = g.cells.filter((v) => v === 'h' || v === 's').length;
        console.log(`${g.phase} раунд ${g.round}${g.event ? ' ' + g.event : ''} | влучань ${hits} | потоплено ${g.sunk.length}`);
        if (g.phase === 'aim') stats.rounds++;
        if (g.phase === 'event') {
          stats.events.push(g.event);
          shot(`03-event-${g.event}`, host, 1200);
        }
        if (g.phase === 'place') shot('02-place', host, 1500);
        if (g.phase === 'aim' && g.round >= 3) shot('04-aim', host, 2500);
        if (g.phase === 'resolve') {
          if (g.round === 2) shot('05-resolve-mid', host, 1500);
          if (g.round >= 5 && g.shots.some((s) => s.results.includes('sunk'))) shot('06-resolve-sunk', host, 900 * g.shots.length + 800);
          if (g.round === 4) shot('phone-resolve', phones[1], 1000);
        }
        if (g.phase === 'place') shot('phone-place', phones[0], 800);
        if (g.phase === 'event') shot(`phone-event-${g.event}`, phones[2], 800);
      }
      phones.forEach((p, i) => {
        if (busy.has(i)) return;
        busy.add(i);
        play(p, i, g)
          .catch((e) => console.log('bot', e.message))
          .finally(() => setTimeout(() => busy.delete(i), 200));
      });
    }
    await sleep(200);
  }
  await host.waitForTimeout(3500);
  await host.screenshot({ path: `${S}/sea-30-final.png` });
  const spoken = await host.evaluate(() => window.__spoken);
  const cut = await host.evaluate(() => window.__cut);
  const finished = (await host.locator('text=Ще раз!').count()) > 0;
  console.log(spoken.map((s) => '  🗣️ ' + s).join('\n'));
  console.log(
    `гравців: ${N} | раундів: ${stats.rounds} | пострілів: ${stats.shots} | фішечки: ${JSON.stringify(stats.cards)} | події: ${stats.events.join(',')} | обірвано фраз: ${cut.length} | фінал: ${finished ? 'так' : 'НІ'}`,
  );
  console.log('помилки:', errors.length ? errors : 'немає');
  await browser.close();
  process.exit(errors.length || !finished ? 1 : 0);
})();
