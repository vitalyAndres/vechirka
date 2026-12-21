// «Перегони слів»: ТВ + телефони (PLAYERS, типово 2). Боти розв'язують сітку тим самим словником,
// що й сервер, і водять пальцем по літерах (іноді — тицяють і тиснуть «Ок»). Інколи пробують
// неіснуюче слово або те, що вже забрали. Сервер краще запускати з GAME_SPEED=2.
const { chromium, devices } = require('playwright');
const fs = require('fs');
const path = require('path');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const N = Number(process.env.PLAYERS ?? 2);

// Той самий словник, що на сервері
const dicDir = path.dirname(require.resolve('dictionary-uk', { paths: [path.join(__dirname, '../apps/server')] }));
const WORDS = new Set();
for (const line of fs.readFileSync(path.join(dicDir, 'index.dic'), 'utf8').split('\n')) {
  const w = line.split('/')[0].trim();
  if (/^[а-щьюяєіїґ]{3,9}$/.test(w) && /[аеиіоуяюєї]/.test(w)) WORDS.add(w);
}
const PREFIX = new Set();
for (const w of WORDS) for (let i = 1; i <= w.length; i++) PREFIX.add(w.slice(0, i));
const adj = (a, b) => a !== b && Math.abs((a % 5) - (b % 5)) <= 1 && Math.abs(Math.floor(a / 5) - Math.floor(b / 5)) <= 1;
function solve(grid) {
  const out = new Map();
  const dfs = (path, s) => {
    if (!PREFIX.has(s)) return;
    if (s.length >= 3 && WORDS.has(s) && !out.has(s)) out.set(s, [...path]);
    if (s.length >= 7) return;
    for (let j = 0; j < 25; j++) if (!path.includes(j) && adj(path.at(-1), j)) dfs([...path, j], s + grid[j].toLowerCase());
  };
  for (let i = 0; i < 25; i++) dfs([i], grid[i].toLowerCase());
  return out;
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
  const names = ['Оля', 'Петро', 'Марта', 'Тарас', 'Іра', 'Богдан'].slice(0, N);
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
  await phones[0].click('text=Перегони слів');
  await phones[0].click('text=Всі в зборі');
  await host.waitForSelector('text=Хто перший знайшов слово', { timeout: 10000 });
  await host.waitForTimeout(2500);
  await host.screenshot({ path: `${S}/words-01-intro.png` });

  /** Провести пальцем по клітинках (або тицяти й натиснути «Ок») */
  async function trace(phone, cells, tap) {
    const boxes = [];
    for (const c of cells) boxes.push(await phone.locator(`[data-cell="${c}"]`).boundingBox());
    const pt = (b) => [b.x + b.width / 2, b.y + b.height / 2];
    if (tap) {
      for (const b of boxes) {
        const [x, y] = pt(b);
        await phone.mouse.click(x, y);
      }
      await phone.click('[data-testid=word-ok]');
      return;
    }
    let [x, y] = pt(boxes[0]);
    await phone.mouse.move(x, y);
    await phone.mouse.down();
    for (const b of boxes.slice(1)) {
      const [nx, ny] = pt(b);
      await phone.mouse.move(nx, ny, { steps: 4 });
      [x, y] = [nx, ny];
    }
    await phone.mouse.up();
  }

  const stats = { sent: 0, ok: 0, taken: 0, unknown: 0, rounds: 0 };
  let shotPlay = false, shotEnd = 0;
  const deadline = Date.now() + 400_000;
  let round = 0, sols = [];
  while (Date.now() < deadline) {
    if (await host.locator('text=Ще раз!').count()) break;
    const g = await host.evaluate(() => window.__gamePublic).catch(() => null);
    if (!g) {
      await host.waitForTimeout(200);
      continue;
    }
    if (g.phase === 'play') {
      if (g.round !== round) {
        round = g.round;
        stats.rounds++;
        sols = [...solve(g.grid)].sort(() => Math.random() - 0.5);
        console.log(`раунд ${round}: сітка ${g.grid.join('')}, слів за ботом ${sols.length}, за сервером ${g.total}`);
      }
      // Кожен бот пробує слово: здебільшого справжнє, іноді — вигадане чи вже забране
      await Promise.all(
        phones.map(async (p, i) => {
          if (!(await p.locator('[data-testid=words-grid]').count())) return;
          const r = Math.random();
          let cells;
          if (r < 0.1) cells = [0, 1, 2, 3];
          else if (r < 0.2 && g.found.length) cells = g.found[0].cells;
          else {
            const pick = sols.find(([w]) => !g.found.some((f) => f.word === w.toUpperCase()) && (w.length % N === i || Math.random() < 0.3));
            if (!pick) return;
            cells = pick[1];
          }
          await trace(p, cells, Math.random() < 0.25).catch((e) => console.log('bot', e.message));
          stats.sent++;
          const t = await p.locator('[data-testid=toast]').innerText({ timeout: 1500 }).catch(() => '');
          if (t.startsWith('✅')) stats.ok++;
          else if (t.includes('забрано')) stats.taken++;
          else if (t.includes('словнику')) stats.unknown++;
        }),
      );
      if (!shotPlay && g.found.length >= 8) {
        shotPlay = true;
        await host.screenshot({ path: `${S}/words-02-play.png` });
        // Телефон посеред руху пальцем
        const sol = sols.find(([w]) => w.length >= 5) ?? sols[0];
        const ph = phones[0];
        const boxes = [];
        for (const c of sol[1]) boxes.push(await ph.locator(`[data-cell="${c}"]`).boundingBox());
        const pt = (b) => [b.x + b.width / 2, b.y + b.height / 2];
        await ph.mouse.move(...pt(boxes[0]));
        await ph.mouse.down();
        for (const b of boxes.slice(1, -1)) await ph.mouse.move(...pt(b), { steps: 4 });
        await ph.screenshot({ path: `${S}/words-03-phone-drag.png` });
        await ph.mouse.move(...pt(boxes.at(-1)), { steps: 4 });
        await ph.mouse.up();
        await ph.waitForTimeout(500);
        await ph.screenshot({ path: `${S}/words-04-phone-after.png` });
      }
      await host.waitForTimeout(300);
    } else if (g.phase === 'roundEnd' && shotEnd < g.round) {
      shotEnd = g.round;
      await host.waitForTimeout(2500);
      await host.screenshot({ path: `${S}/words-05-round-end-${g.round}.png` });
    } else await host.waitForTimeout(300);
  }
  await host.waitForTimeout(3500);
  await host.screenshot({ path: `${S}/words-06-final.png` });
  await phones[0].screenshot({ path: `${S}/words-06-phone-final.png` });
  const spoken = await host.evaluate(() => window.__spoken);
  const cut = await host.evaluate(() => window.__cut);
  const finished = (await host.locator('text=Ще раз!').count()) > 0;
  console.log(spoken.map((s) => '  🗣️ ' + s).join('\n'));
  console.log(
    `гравців: ${N} | раундів: ${stats.rounds} | спроб: ${stats.sent} | прийнято: ${stats.ok} | забрано: ${stats.taken} | немає в словнику: ${stats.unknown} | обірвано фраз: ${cut.length} | фінал: ${finished ? 'так' : 'НІ'}`,
  );
  console.log('помилки:', errors.length ? errors : 'немає');
  await browser.close();
  process.exit(errors.length || !finished ? 1 : 0);
})();
