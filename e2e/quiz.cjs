// «Бліц-квіз»: ТВ + телефони, повна гра. Сервер: GAME_SPEED=2, INTRO_HOLD=off, бажано QUIZ_TWISTS=runaway,fog,shuffle,memory,leader,golden,theft,bet.
// Телефони відповідають навмання; у пастках перший поспішає, решта читає ТВ; зміїв змотують по черзі, останній — ніколи.
// Змінні — в e2e/textgame.cjs.
const { play } = require('./textgame.cjs');

let lastQ = '', lastTrap = 0;
play({
  tag: 'quiz',
  title: 'Бліц-квіз',
  async tick({ g, host, phones, shot, sleep }) {
    if (g.phase === 'intro') { await host.locator('[data-testid=quiz] .qz-sign').nth(3).waitFor().catch(() => {}); await sleep(2600); await shot('01-intro'); await shot('01-intro', phones[0], phones[1]); }
    if (g.phase === 'roundIntro') { await sleep(900); await shot(`02-round-${g.round.kind}`); await shot(`02-round-${g.round.kind}`, phones[1]); }
    if (g.phase === 'twist') { await sleep(500); await shot(`03-twist-${g.twist}`); await shot('03-twist', phones[1]); }
    if (g.phase === 'bet') {
      await shot('04-bet');
      await shot('04-bet', phones[1]);
      for (const [i, p] of phones.entries()) await p.click(`text=${['Обережно', 'Ризик', 'Ва-банк'][i % 3]}`, { timeout: 800 }).catch(() => {});
      await sleep(300);
    }
    if (g.phase === 'question' && g.question.text !== lastQ) {
      lastQ = g.question.text;
      const kind = g.question.crowd ? 'crowd' : (g.question.twist ?? 'plain');
      await sleep(kind === 'fog' ? 300 : 700);
      await shot(`05-q-${kind}`, phones[0], phones[1]);
      for (const [i, p] of phones.entries()) {
        const run = p.locator('[data-testid=runaway] button');
        if (await run.count()) await run.nth(i % 4).dispatchEvent('pointerdown').catch(() => {});
        else await p.locator('[data-testid=quiz-answer]').nth(kind === 'crowd' ? i % 2 : i % 4).click({ timeout: 800 }).catch(() => {});
        if (i === 0) { await sleep(150); await shot(`05-q-${kind}`); await shot('06-answered', p); }
      }
    }
    if (g.phase === 'reveal') {
      const kind = g.question.crowd ? 'crowd' : 'plain';
      await sleep(1450);
      await shot(`07-strike-${kind}`);
      await sleep(900);
      await shot(`08-reveal-${kind}`);
      await shot(`08-reveal-${kind}`, phones[0], phones[1]);
      if (Object.keys(g.reveal.picks).length > 4) await shot('08-reveal-many');
    }
    if (g.phase === 'trap' && g.trap.startAt !== lastTrap) {
      lastTrap = g.trap.startAt;
      const press = (p) => p.locator('[data-testid=quiz-press]').dispatchEvent('pointerdown', {}, { timeout: 800 }).catch(() => {});
      if (g.trap.kind === 'flash') {
        await shot('09-flash', phones[1]);
        const moon = host.locator('[data-target]');
        let hurried = false;
        for (const until = Date.now() + 9000; Date.now() < until && (await moon.count()); ) {
          const item = await moon.getAttribute('data-item', { timeout: 200 }).catch(() => null);
          if (item) await shot('09-flash');
          if (item && item !== g.trap.target && !hurried) { hurried = true; await press(phones[0]); }
          if (item === g.trap.target) { await shot('09-flash-target'); for (const p of phones.slice(1)) await press(p); break; }
          await sleep(25);
        }
      } else if (g.trap.kind === 'stroop') {
        await host.locator('[data-ink]').waitFor({ timeout: 3000 }).catch(() => {});
        await shot('10-stroop');
        await shot('10-stroop', phones[1]);
        const labels = { red: 'ЧЕРВОНИЙ', blue: 'СИНІЙ', green: 'ЗЕЛЕНИЙ', yellow: 'ЖОВТИЙ' };
        for (const [i, p] of phones.entries()) await p.locator(`[aria-label="${labels[i ? g.trap.ink : g.trap.word]}"]`).dispatchEvent('pointerdown').catch(() => {});
      } else {
        await shot('11-kite', phones[1]);
        for (const [i, p] of phones.slice(0, -1).entries()) { await sleep(i ? 500 : 900 + 700); await press(p); await shot(`11-kite-${i}`); }
        await shot('11-kite-done', phones[0]);
      }
    }
    if (g.phase === 'trapReveal') { await sleep(1000); await shot(`12-trap-${g.trap.kind}`); await shot(`12-trap-${g.trap.kind}`, phones[0], phones[phones.length - 1]); }
    if (g.phase === 'scores') { await sleep(1600); await shot('13-scores'); await shot('13-scores', phones[1]); }
  },
}).then((r) => process.exit(r.ended && !r.errors.length ? 0 : 1), (e) => { console.error(e); process.exit(1); });
