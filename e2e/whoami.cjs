// «Хто я?»: ТВ + 3 телефони + бот. Люди питають з колоди й своїми словами, беруть підказку, помиляються,
// вгадують і здаються; зал відповідає. MODE=stars|things|friends (у «Від друзів» люди ще й загадують).
// Сервер краще запускати з GAME_SPEED=2.
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const MODE = process.env.MODE ?? 'stars';
const WRITES = ['Гаррі Поттер', 'Наша вчителька фізики', 'Шрек'];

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
    p.on('dialog', (d) => d.accept());
    await p.goto(`${BASE}/?code=${code}`);
    await p.fill('input[autocomplete=nickname]', n);
    await p.click('text=Погнали!');
    await p.waitForSelector('text=Ти в грі!');
    phones.push(p);
  }
  await host.click('[data-testid=add-bot]');
  await host.click('[data-game=whoami]');
  await host.click(`[data-testid=mode-${MODE}]`);
  await host.waitForTimeout(500);
  await host.locator('text=Почати гру').click({ force: true });
  await host.waitForFunction(() => window.__gamePublic?.phase === 'intro', null, { timeout: 15_000 });
  await host.waitForTimeout(3500);
  await host.screenshot({ path: `${S}/who-${MODE}-01-intro.png` });

  const stats = { asked: 0, deck: 0, answers: 0, hints: 0, wrong: 0, right: 0, giveup: 0, accuse: 0, judged: 0, writes: 0 };
  const done = new Set();
  const shot = async (key, page, file, opts) => {
    if (done.has('shot-' + key)) return;
    done.add('shot-' + key);
    await page.screenshot({ path: `${S}/who-${MODE}-${file}.png`, ...opts });
  };
  const deadline = Date.now() + 900_000;
  let lastStep = '';
  while (Date.now() < deadline) {
    const g = await host.evaluate(() => window.__gamePublic).catch(() => null);
    if (!g) {
      await host.waitForTimeout(200);
      continue;
    }
    if (g.phase === 'final') break;
    const step = `${g.phase}-${g.turn}-${g.log.length}`;
    const fresh = step !== lastStep;
    lastStep = step;

    if (g.phase === 'write' && !done.has('write')) {
      done.add('write');
      await host.waitForTimeout(700);
      for (let i = 0; i < phones.length; i++) {
        const inp = phones[i].locator('[data-testid=whoami-write]');
        if (!(await inp.count())) continue;
        await inp.fill(WRITES[i]);
        if (i === 0) await shot('pw', phones[0], '02-phone-write');
        await phones[i].click('[data-testid=whoami-write-ok]');
        stats.writes++;
      }
      await host.waitForTimeout(400);
      await shot('hw', host, '02-write');
    }
    if (g.phase === 'turnIntro' && fresh) {
      await host.waitForTimeout(1500);
      await shot('ti' + (g.twist ? 'x' : ''), host, g.twist ? '03-turn-twist' : '03-turn');
    }
    if (g.phase === 'ask' && fresh) {
      await host.waitForTimeout(500);
      let me = -1;
      for (let i = 0; i < phones.length; i++) if (await phones[i].locator('[data-testid=whoami-ask]').count()) me = i;
      if (me >= 0) {
        const p = phones[me];
        const other = phones.find((_, i) => i !== me);
        const secret = (await other.locator('[data-testid=whoami-secret-name]').textContent().catch(() => '')) ?? '';
        const qs = g.log.filter((l) => l.type === 'q').length;
        if (g.turn === 0 && qs === 0) await shot('pask', p, '04-phone-ask');
        if (qs === 0) {
          await shot('hask', host, '04-ask');
          await p.locator('[data-deck]').first().click();
          stats.asked++;
          stats.deck++;
        } else if (qs === 1) {
          await p.fill('[data-testid=whoami-input]', 'я вмію літати');
          await p.click('[data-testid=whoami-send]');
          stats.asked++;
        } else if (g.twist?.id === 'liar' && !g.accused) {
          await p.click('[data-testid=whoami-mode-accuse]');
          await p.locator('[data-testid=whoami-ask] .grid button').first().click();
          stats.accuse++;
        } else if (qs === 2 && g.hints.length === 0 && g.turn % 2 === 0) {
          await p.click('[data-testid=whoami-hint]');
          stats.hints++;
          await host.waitForTimeout(300);
          await shot('hint', host, '05-hint');
          await p.locator('[data-deck]').nth(1).click();
          stats.asked++;
        } else if (qs >= 2 && !g.log.some((l) => l.type === 'guess') && me === 1) {
          await p.click('[data-testid=whoami-mode-guess]');
          await p.fill('[data-testid=whoami-input]', 'Пані Ніхто');
          await p.click('[data-testid=whoami-send]');
          stats.wrong++;
        } else if (me === 2 && g.turn > 0 && MODE !== 'friends') {
          await p.click('[data-testid=whoami-giveup]');
          stats.giveup++;
        } else {
          await p.click('[data-testid=whoami-mode-guess]');
          // Вигаданого другом персонажа називаємо своїми словами — тоді вирішує зал
          await p.fill('[data-testid=whoami-input]', /вчителька/.test(secret) ? 'фізичка з нашої школи' : `я ${secret}`);
          await p.click('[data-testid=whoami-send]');
          stats.right++;
        }
      }
    }
    if (g.phase === 'answer' && fresh) {
      await host.waitForTimeout(600);
      await shot('hq', host, '06-question');
      for (let i = 0; i < phones.length; i++) {
        const b = phones[i].locator(`[data-vote=${['yes', 'no', 'partly'][(i + g.log.length) % 3]}]`);
        if (!(await b.count())) continue;
        if (!done.has('shot-pans')) await shot('pans', phones[i], '06-phone-answer');
        await b.click();
        stats.answers++;
      }
    }
    if (g.phase === 'answered' && fresh) {
      await host.waitForTimeout(900);
      const qs = g.log.filter((l) => l.type === 'q').length;
      if (qs >= 2) await shot('hans', host, '07-answered');
    }
    if (g.phase === 'judge' && fresh) {
      await host.waitForTimeout(500);
      await shot('judge', host, '08-judge');
      for (const p of phones) {
        const b = p.locator('[data-judge=yes]');
        if (await b.count()) {
          await b.click();
          stats.judged++;
        }
      }
    }
    if (g.phase === 'reveal' && fresh) {
      await host.waitForTimeout(1800);
      await shot(g.reveal?.ok ? 'rok' : 'rno', host, g.reveal?.ok ? '09-reveal-ok' : '09-reveal-fail');
    }
    await host.waitForTimeout(150);
  }
  await host.waitForTimeout(4000);
  await host.screenshot({ path: `${S}/who-${MODE}-10-final.png` });
  const g = await host.evaluate(() => window.__gamePublic);
  const finished = (await host.locator('text=Ще раз!').count()) > 0;
  const spoken = await host.evaluate(() => window.__spoken);
  console.log(`режим: ${MODE} | фінал: ${finished ? 'так' : 'НІ'} | ${JSON.stringify(stats)}`);
  console.log('ходи:', g.history.map((h) => `${h.name} ${h.ok ? '✓' : '✗'}${h.questions}`).join(' | '));
  for (const line of spoken.slice(0, 16)) console.log('  🗣️ ' + line.slice(0, 160));
  console.log('errors:', errors.length ? errors.join('\n') : 'none');
  await browser.close();
  process.exit(errors.length || !finished ? 1 : 0);
})();
