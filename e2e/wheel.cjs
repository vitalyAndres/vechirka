// «Крути-верти»: ТВ + телефони (PLAYERS, типово 3). Скрипт цілить і крутить, ховає в сейф, готує літери на перехоплення,
// відкриває скриньку, називає гуртом, виконує завдання й голосує, а в супергрі відповідає.
// Коли відкрито понад 60% слова — бот називає слово цілком (знає відповідь за загадкою з вбудованого списку).
// Сервер: GAME_SPEED=2 WHEEL_SECTORS=300,rush,box,jackpot,bankrupt,lantern,thief,sport,double,bomb,blitz,art — щоб побачити всі сектори.
// THEME=paper, VIEW=1280x720, PHONE=360x640 — тема й розміри екранів.
const fs = require('fs');
const path = require('path');
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';

const [VW, VH] = (process.env.VIEW ?? '1440x900').split('x').map(Number);
const PHONE = process.env.PHONE?.split('x').map(Number);
const phoneCtx = PHONE ? { ...devices['iPhone 13'], viewport: { width: PHONE[0], height: PHONE[1] } } : devices['iPhone 13'];

const src = fs.readFileSync(path.join(__dirname, '../apps/server/src/games/wheel/content.ts'), 'utf8');
const answers = new Map();
for (const m of src.matchAll(/w\("wh\d+", "[^"]+", "([^"]+)", "([^"]+)"\)/g)) answers.set(m[2], m[1]);
const FREQ = [...'ОАНІИЕТРВСКЛДМПУЯЗЬГБЧЙХЖШЮЦЩЄФЇҐ'];

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const hostCtx = await browser.newContext({ viewport: { width: VW, height: VH } });
  if (process.env.THEME) await hostCtx.addInitScript((t) => localStorage.setItem('vk.theme', t), process.env.THEME);
  await mockVoice(hostCtx);
  const host = await hostCtx.newPage();
  host.on('pageerror', (e) => errors.push('host: ' + e.message));
  await host.goto(`${BASE}/host`);
  await host.waitForSelector('text=Заходьте з телефонів');
  const code = await host.locator('[data-testid=room-code]').getAttribute('data-code');

  const names = ['Оля', 'Петро', 'Марта', 'Тарас', 'Іра', 'Богдан', 'Леся', 'Назар'].slice(0, Number(process.env.PLAYERS ?? 3));
  const phones = [];
  for (const n of names) {
    const p = await (await browser.newContext(phoneCtx)).newPage();
    p.on('pageerror', (e) => errors.push(n + ': ' + e.message));
    await p.goto(`${BASE}/?code=${code}`);
    await p.fill('input[autocomplete=nickname]', n);
    await p.click('text=Погнали!');
    await p.waitForSelector('text=Ти в грі!');
    phones.push(p);
  }
  await phones[0].click('text=Крути-верти');
  await phones[0].click('text=Всі в зборі');
  await host.waitForSelector('text=Ціль і крути.', { timeout: 10000 });
  await host.waitForTimeout(2500);
  await host.screenshot({ path: `${S}/wheel-01-intro.png` });

  const shots = new Set();
  const shot = async (key, fn) => {
    if (shots.has(key)) return;
    shots.add(key);
    await fn();
  };
  const stats = { spins: 0, letters: 0, solves: 0, tasks: 0, unknown: 0, rounds: 0, own: 0, steals: 0, safe: 0, boxes: 0, rush: 0, supers: 0 };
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

    if (g.phase === 'twist') await shot('twist', () => host.screenshot({ path: `${S}/wheel-11-twist.png` }));
    if (g.phase === 'super') {
      const answer = answers.get(g.round?.clue);
      const open = g.board.filter(Boolean).length;
      if (open >= 3) {
        await shot('super', async () => {
          await host.screenshot({ path: `${S}/wheel-11-super.png` });
          await phones[0].fill('[data-testid=super-input]', 'нісенітниця');
          await phones[0].screenshot({ path: `${S}/wheel-11-phone-super.png` });
          await phones[0].click('[data-testid=super-send]');
        });
        if (answer && !g.super.solved.length) {
          await phones[1].fill('[data-testid=super-input]', answer.toLowerCase());
          await phones[1].click('[data-testid=super-send]');
          stats.supers++;
        }
      }
      await host.waitForTimeout(150);
      continue;
    }
    if (g.phase === 'superEnd') await shot('super-end', () => host.screenshot({ path: `${S}/wheel-11-super-end.png` }));
    if (g.phase === 'result' && g.last?.kind === 'steal')
      await shot(`steal-${g.wheel.spin}`, async () => {
        stats.steals++;
        await host.screenshot({ path: `${S}/wheel-04-steal.png` });
      });
    if (g.phase === 'result' && g.last?.kind === 'rush') await shot('rush-result', () => host.screenshot({ path: `${S}/wheel-05-rush-result.png` }));
    if (g.phase === 'box') {
      await shot(`box-${g.wheel.spin}`, async () => {
        for (const p of phones) if ((await p.locator('[data-testid=box-open]').count()) && !(await p.locator('text=Очки чи скринька').count())) await p.click('[data-testid=box-open]');
        await host.waitForTimeout(200);
        await host.screenshot({ path: `${S}/wheel-05-box.png` });
        for (const p of phones)
          if (await p.locator('text=Очки чи скринька').count()) {
            await p.screenshot({ path: `${S}/wheel-05-phone-box.png` });
            await p.click('[data-testid=box-open]');
            stats.boxes++;
          }
      });
    }
    // Усі, хто не крутить, готують свою літеру — кожен іншу
    if (['spinning', 'rush'].includes(g.phase)) {
      const free = FREQ.filter((l) => !g.used.includes(l));
      for (const [i, p] of phones.entries()) {
        const kb = p.locator('[data-testid=own-keyboard]');
        const key = `own-${g.phase}-${g.wheel.spin}-${i}`;
        if (shots.has(key) || !(await kb.count())) continue;
        shots.add(key);
        await kb.locator(`[data-letter="${free[(i + 1) % free.length]}"]`).click({ timeout: 600 }).catch(() => {});
        stats[g.phase === 'rush' ? 'rush' : 'own']++;
        await shot(`own-${g.phase}`, async () => {
          await p.screenshot({ path: `${S}/wheel-03-phone-own-${g.phase}.png` });
          await host.screenshot({ path: `${S}/wheel-03-${g.phase}-ready.png` });
        });
      }
      await host.waitForTimeout(100);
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
        } else if ((g.roundPts[g.turn] ?? 0) >= 1200) {
          await p.click('[data-testid=safe]');
          stats.safe++;
          await host.waitForTimeout(400);
          await shot('safe', () => host.screenshot({ path: `${S}/wheel-04-safe.png` }));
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
