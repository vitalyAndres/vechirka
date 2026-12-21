// «Збудуй міст / вежу з мотлоху»: ТВ + PLAYERS телефонів (3 за замовчуванням).
// Боти будують через інтерфейс телефона: обирають деталь, тягнуть балку пальцем по полотну, тиснуть «Поставити».
// Перший міст навмисно плоский (тріщить) — на другій спробі боти додають підпори.
// Сервер: GAME_SPEED=2, JUNK_LEVELS=gap,safe,storm — які рівні (інакше випадкові; для невідомих планів боти нічого не будують).
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const N = Number(process.env.PLAYERS) || 3;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Плани: [рівень][спроба] — список деталей */
const PLANS = {
  gap: [
    [
      ['beam', [14, 8], [18, 8]],
      ['beam', [18, 8], [22, 8]],
    ],
    [
      ['beam', [14, 5], [18, 8]],
      ['beam', [22, 5], [18, 8]],
    ],
  ],
  safe: [
    [
      ['beam', [18, 2], [18, 6.6]],
      ['beam', [22, 2], [22, 6.6]],
      ['beam', [18, 6.6], [22, 6.6]],
      ['fan', [13.5, 4], null, 0],
      ['crate', [25.5, 2.6], null, 1],
      ['tyre', [14, 2.7]],
    ],
    [],
  ],
  canyon: [
    [
      ['beam', [12, 9], [17, 9]],
      ['beam', [17, 9], [21.5, 9]],
      ['beam', [21.5, 9], [26, 9]],
      ['beam', [18, 3.5], [17, 9]],
      ['beam', [20, 3.5], [21.5, 9]],
    ],
    [],
  ],
  quake: [
    [
      ['beam', [17, 2], [18, 6]],
      ['beam', [23, 2], [22, 6]],
      ['beam', [18, 6], [22, 6]],
      ['beam', [17, 2], [22, 6]],
      ['beam', [18, 6], [19, 8.6]],
      ['beam', [22, 6], [21, 8.6]],
      ['beam', [19, 8.6], [21, 8.6]],
      ['beam', [18, 6], [21, 8.6]],
    ],
    [],
  ],
  climb: [
    [
      ['beam', [13, 7], [17, 8]],
      ['beam', [17, 8], [21, 9]],
      ['beam', [21, 9], [25, 10]],
      ['beam', [13, 4], [17, 8]],
      ['beam', [25, 6.5], [21, 9]],
    ],
    [],
  ],
  gusty: [
    [
      ['beam', [17, 2], [17, 7.5]],
      ['beam', [23, 2], [23, 7.5]],
      ['beam', [17, 7.5], [23, 7.5]],
      ['beam', [20, 2], [17, 7.5]],
      ['beam', [20, 2], [23, 7.5]],
      ['beam', [17, 7.5], [17, 9.6]],
      ['beam', [23, 7.5], [23, 9.6]],
      ['beam', [17, 9.6], [23, 9.6]],
    ],
    [],
  ],
  abyss: [
    [
      ['beam', [11, 9], [15, 9]],
      ['beam', [15, 9], [20, 9]],
      ['beam', [20, 9], [25, 9]],
      ['beam', [25, 9], [29, 9]],
      ['beam', [11, 6], [15, 9]],
      ['beam', [29, 6], [25, 9]],
    ],
    [
      ['beam', [11, 3], [15, 9]],
      ['beam', [29, 3], [25, 9]],
    ],
  ],
  hole: [
    [
      ['beam', [13, 8], [16, 7]],
      ['beam', [16, 7], [19, 6]],
    ],
    [
      ['beam', [13, 5.5], [16, 7]],
      ['beam', [19, 4], [16, 7]],
    ],
  ],
  rocks: [
    [
      ['beam', [18, 2], [18, 5]],
      ['beam', [22, 2], [22, 5]],
      ['beam', [17.5, 5], [22.5, 5]],
      ['beam', [17, 2], [18, 5]],
      ['beam', [23, 2], [22, 5]],
    ],
    [],
  ],
  hoop: [
    [
      ['beam', [12, 10], [17, 8.4]],
      ['beam', [17, 8.4], [19.2, 7.7]],
      ['beam', [12, 7], [17, 8.4]],
      ['beam', [19, 4], [17, 8.4]],
    ],
    [],
  ],
  balcony: [
    [
      ['beam', [15, 12], [19.5, 12]],
      ['beam', [15, 9.5], [19.5, 12]],
      ['beam', [13, 12], [15, 12]],
      ['beam', [15, 7], [19.5, 12]],
    ],
    [],
  ],
  meteor: [
    [
      ['beam', [15, 2], [17, 6]],
      ['beam', [25, 2], [23, 6]],
      ['beam', [17, 2], [17, 6]],
      ['beam', [23, 2], [23, 6]],
      ['beam', [17, 6], [23, 6]],
      ['beam', [17, 6], [20, 8]],
      ['beam', [23, 6], [20, 8]],
      ['beam', [17, 6], [14, 6.6]],
      ['beam', [23, 6], [26, 6.6]],
    ],
    [],
  ],
  longshot: [
    [
      ['beam', [10, 11], [14, 10]],
      ['beam', [14, 10], [18, 9]],
      ['beam', [18, 9], [22, 8]],
      ['beam', [22, 8], [26, 7]],
      ['beam', [10, 8], [14, 10]],
      ['beam', [17, 4], [18, 9]],
      ['beam', [19, 4], [18, 9]],
      ['beam', [19, 4], [22, 8]],
      ['beam', [26, 4.5], [22, 8]],
      ['beam', [14, 10], [17, 4]],
    ],
    [],
  ],
  storm: [
    [
      ['beam', [16, 2], [18.5, 7]],
      ['beam', [24, 2], [21.5, 7]],
      ['beam', [18.5, 2], [18.5, 7]],
      ['beam', [21.5, 2], [21.5, 7]],
      ['beam', [18.5, 7], [21.5, 7]],
      ['beam', [18.5, 7], [18.5, 10]],
      ['beam', [21.5, 7], [21.5, 10]],
      ['beam', [18.5, 10], [21.5, 10]],
    ],
    [],
  ],
};

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const hostCtx = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 });
  await mockVoice(hostCtx);
  const host = await hostCtx.newPage();
  host.on('pageerror', (e) => errors.push('host: ' + e.message));
  await host.goto(`${BASE}/host`);
  await host.waitForSelector('text=Заходьте з телефонів');
  const code = await host.locator('[data-testid=room-code]').getAttribute('data-code');

  const names = ['Оля', 'Петро', 'Марта', 'Ярема', 'Даня', 'Ліна'].slice(0, N);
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
  await phones[0].click('text=Збудуй міст / вежу з мотлоху');
  await phones[0].click('text=Всі в зборі');
  await host.waitForSelector('text=Збудуй з мотлоху', { timeout: 10000 });
  await host.waitForTimeout(2500);
  await host.screenshot({ path: `${S}/jk-01-intro.png` });

  const pub = () => host.evaluate(() => window.__gamePublic);
  const shots = new Set();
  const shot = async (name, page = host) => {
    if (shots.has(name)) return;
    shots.add(name);
    await page.screenshot({ path: `${S}/${name}.png` });
  };

  /** Поставити деталь з телефона p; true — вийшло */
  async function placeVia(p, g, [kind, a, b, turns]) {
    const chip = p.locator(`[data-testid=jk-kind-${kind}]`);
    if (!(await chip.count())) return false;
    await chip.click();
    const box = await p.locator('[data-testid=jk-canvas]').boundingBox();
    const v = g.level.view;
    const s = box.width / (v[2] - v[0]);
    const px = ([x, y]) => [box.x + (x - v[0]) * s, box.y + (v[3] - y) * s];
    const [ax, ay] = px(a);
    await p.mouse.move(ax, ay);
    await p.mouse.down();
    if (b) {
      const [bx, by] = px(b);
      for (let k = 1; k <= 8; k++) {
        await p.mouse.move(ax + ((bx - ax) * k) / 8, ay + ((by - ay) * k) / 8);
        await sleep(20);
      }
    }
    await p.mouse.up();
    for (let k = 0; k < (turns ?? 0); k++) await p.click('text=↺');
    const before = (await pub()).items.length;
    const btn = p.locator('[data-testid=jk-place]');
    if (await btn.isDisabled()) {
      await p.click('text=✖');
      return false;
    }
    await btn.click();
    for (let k = 0; k < 20 && (await pub()).items.length === before; k++) await sleep(100);
    return (await pub()).items.length > before;
  }

  let lastKey = '';
  let placed = 0;
  let sims = 0;
  const outcomes = [];
  const deadline = Date.now() + 600_000;
  while (Date.now() < deadline) {
    const g = await pub();
    if (!g) {
      await sleep(200);
      continue;
    }
    const key = `${g.phase}-${g.round}-${g.attempt}`;
    if (key !== lastKey) {
      console.log(key, g.level.id, 'items', g.items.length, g.outcome ? JSON.stringify(g.outcome) : '');
      lastKey = key;
      if (g.phase === 'level') {
        await sleep(600);
        await shot(`jk-02-level-${g.round}-${g.attempt}`);
      }
      if (g.phase === 'build') {
        // Будуємо за планом: кожну деталь ставить перший бот, у кого вона є
        const plan = PLANS[g.level.id]?.[g.attempt - 1] ?? [];
        let i = 0;
        for (const step of plan) {
          let ok = false;
          for (let t = 0; t < phones.length && !ok; t++) {
            const p = phones[(i + t) % phones.length];
            ok = await placeVia(p, await pub(), step);
            if (ok && placed === 2) {
              // Чернетка наступної балки на телефоні — для скриншота
              const p0 = phones[0];
              if (await p0.locator('[data-testid=jk-kind-beam]').count()) {
                await p0.click('[data-testid=jk-kind-beam]');
                const box = await p0.locator('[data-testid=jk-canvas]').boundingBox();
                await p0.mouse.move(box.x + box.width * 0.25, box.y + box.height * 0.45);
                await p0.mouse.down();
                await p0.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.3, { steps: 6 });
                await p0.mouse.up();
                await shot('jk-03-phone-draft', p0);
                await p0.click('text=✖');
              }
            }
            if (ok) placed++;
          }
          if (!ok) console.log('  не вдалося поставити', JSON.stringify(step));
          i++;
        }
        await sleep(500);
        await shot(`jk-04-build-${g.round}-${g.attempt}`);
        if (g.round === 0) await shot('jk-05-phone-build', phones[1]);
        for (const p of phones) {
          const r = p.locator('[data-testid=jk-ready]');
          if ((await r.count()) && (await r.innerText()).includes('Готово')) await r.click();
          await sleep(150);
        }
      }
      if (g.phase === 'sim') sims++;
      if (g.phase === 'result') {
        outcomes.push(`${g.level.id}#${g.attempt}:${g.outcome?.ok ? 'ok' : g.outcome?.reason}`);
        await sleep(700);
        await shot(`jk-07-result-${g.round}-${g.attempt}`);
        if (g.round === 0 && g.attempt === 1) await shot('jk-08-phone-result', phones[0]);
      }
      if (g.phase === 'over') {
        await sleep(1500);
        await shot('jk-09-over');
      }
      if (g.phase === 'final') break;
    }
    if (g.phase === 'sim') {
      // Кадри фізики посеред перевірки
      const f = await host.evaluate(() => window.__junk);
      const t = `jk-06-sim-${g.round}-${g.attempt}`;
      if (f && !shots.has(t)) {
        await sleep(g.level.kind === 'bridge' ? 2600 : 3500);
        await shot(t);
      }
    }
    await sleep(120);
  }
  const g = await pub();
  await sleep(3000);
  await host.screenshot({ path: `${S}/jk-10-final.png` });
  console.log('phase', g?.phase, 'placed', placed, 'sims', sims, 'outcomes', outcomes.join(' '));
  console.log('awards', (g?.awards ?? []).map((a) => a.title).join(', '));
  console.log('errors', errors.length, errors.slice(0, 5));
  await browser.close();
  process.exit(g?.phase === 'final' && !errors.length ? 0 : 1);
})();
