// «Крути-верти»: ТВ + 3 телефони. Боти крутять барабан, називають часті літери, виконують завдання й голосують.
// Коли відкрито понад 60% слова — бот називає слово цілком (знає відповідь за загадкою з вбудованого списку).
// Сервер: GAME_SPEED=2 WHEEL_SECTORS=sport,300,bankrupt,lantern,thief,art,double,bomb,gift,blitz,zero — щоб побачити всі сектори.
const fs = require('fs');
const path = require('path');
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';

const src = fs.readFileSync(path.join(__dirname, '../apps/server/src/games/wheel/content.ts'), 'utf8');
const answers = new Map();
for (const m of src.matchAll(/w\("wh\d+", "[^"]+", "([^"]+)", "([^"]+)"\)/g)) answers.set(m[2], m[1]);
const FREQ = [...'ОАНІИЕТРВСКЛДМПУЯЗЬГБЧЙХЖШЮЦЩЄФЇҐ'];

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
  await phones[0].click('text=Крути-верти');
  await phones[0].click('text=Всі в зборі');
  await host.waitForSelector('text=Підлянки й покарання', { timeout: 10000 });
  await host.waitForTimeout(2500);
  await host.screenshot({ path: `${S}/wheel-01-intro.png` });

  const shots = new Set();
  const shot = async (key, fn) => {
    if (shots.has(key)) return;
    shots.add(key);
    await fn();
  };
  const stats = { spins: 0, letters: 0, solves: 0, tasks: 0, unknown: 0, rounds: 0 };
  const deadline = Date.now() + 600_000;
  while (Date.now() < deadline) {
    const g = await host.evaluate(() => window.__gamePublic);
    if (g && g.phase === 'final') break;
    if (!g) {
      await host.waitForTimeout(150);
      continue;
    }
    if (g.phase === 'roundIntro') await shot('round-' + g.round.number, () => host.screenshot({ path: `${S}/wheel-02-round-${g.round.number}.png` }));
    if (g.phase === 'event') {
      const kind = g.last && g.last.kind === 'sector' ? g.last.sector : 'x';
      await shot('event-' + kind, async () => {
        await host.waitForTimeout(700);
        await host.screenshot({ path: `${S}/wheel-05-event-${kind}.png` });
      });
    }
    if (g.phase === 'roundEnd') {
      await shot('end-' + g.round.number, async () => {
        stats.rounds++;
        await host.waitForTimeout(900);
        await host.screenshot({ path: `${S}/wheel-08-round-end-${g.round.number}.png` });
      });
    }
    if (g.phase === 'scores') await shot('scores-' + g.round.number, () => host.screenshot({ path: `${S}/wheel-09-scores.png` }));

    if (g.phase === 'task' && g.task) {
      // Виконавець тисне «Готово», решта голосує (Марта — суворий суддя)
      for (const [i, p] of phones.entries()) {
        if (await p.locator('[data-testid=task-done]:not([disabled])').count()) {
          await shot('task', async () => {
            await host.screenshot({ path: `${S}/wheel-06-task.png` });
            await p.screenshot({ path: `${S}/wheel-06-phone-task.png` });
          });
          await p.click('[data-testid=task-done]');
          stats.tasks++;
        } else if (await p.locator('[data-testid=vote-up]').count()) {
          const already = await p.locator('[data-testid=vote-up].bg-mint, [data-testid=vote-down].bg-buoy').count();
          if (!already) {
            await shot('task-vote', () => p.screenshot({ path: `${S}/wheel-06-phone-vote.png` }));
            await p.click(i === 2 && stats.tasks % 2 ? '[data-testid=vote-down]' : '[data-testid=vote-up]');
          }
        }
      }
      await host.waitForTimeout(300);
      continue;
    }

    for (const p of phones) {
      if (await p.locator('[data-testid=spin]:not([disabled])').count()) {
        const open = g.board.filter(Boolean).length;
        const answer = answers.get(g.round?.clue);
        if (!answer && g.round) stats.unknown++;
        if (answer && open > g.board.length * 0.6) {
          await p.click('[data-testid=solve]');
          await p.waitForSelector('[data-testid=solve-input]');
          await p.fill('[data-testid=solve-input]', answer.toLowerCase());
          await shot('solve', () => p.screenshot({ path: `${S}/wheel-07-phone-solve.png` }));
          await p.click('[data-testid=solve-send]');
          stats.solves++;
          await host.waitForTimeout(300);
          await shot('solve-tv', () => host.screenshot({ path: `${S}/wheel-07-solve.png` }));
        } else {
          await shot('spin-phone', () => p.screenshot({ path: `${S}/wheel-03-phone-spin.png` }));
          await p.click('[data-testid=spin]');
          stats.spins++;
          await host.waitForTimeout(1200);
          await shot('spinning', () => host.screenshot({ path: `${S}/wheel-03-spinning.png` }));
        }
        break;
      }
      if (await p.locator('[data-testid=keyboard]').count()) {
        const letter = FREQ.find((l) => !g.used.includes(l));
        await shot('keyboard', async () => {
          await host.screenshot({ path: `${S}/wheel-04-letter.png` });
          await p.screenshot({ path: `${S}/wheel-04-phone-keyboard.png` });
        });
        await p.locator(`[data-letter="${letter}"]`).click();
        stats.letters++;
        await host.waitForTimeout(500);
        await shot('result', () => host.screenshot({ path: `${S}/wheel-04-result.png` }));
        break;
      }
      const cell = p.locator('[data-cell]:not([disabled])');
      if (await cell.count()) {
        await shot('lantern', () => p.screenshot({ path: `${S}/wheel-05-phone-lantern.png` }));
        await cell.first().click();
        break;
      }
    }
    await host.waitForTimeout(200);
  }
  await host.waitForTimeout(3500);
  await host.screenshot({ path: `${S}/wheel-10-final.png` });
  await phones[0].screenshot({ path: `${S}/wheel-10-phone-final.png` });
  const finished = (await host.evaluate(() => window.__gamePublic?.phase)) === 'final';
  const spoken = await host.evaluate(() => window.__spoken);
  const cut = await host.evaluate(() => window.__cut);
  console.log(`обірвано фраз: ${cut.length}${cut.length ? ' — ' + cut.join(' | ') : ''}`);
  console.log(JSON.stringify(stats), `| фінал: ${finished ? 'так' : 'НІ'}`);
  console.log(`озвучено реплік: ${spoken.length}`);
  for (const line of spoken.slice(0, 30)) console.log('  🗣️ ' + line);
  console.log('errors:', errors.length ? errors.join('\n') : 'none');
  await browser.close();
  process.exit(errors.length || !finished || stats.unknown ? 1 : 0);
})();
