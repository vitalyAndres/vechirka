// «Вигадай!»: ТВ + телефони, повна гра: факти, раунд дивних слів, фінал. Сервер: GAME_SPEED=3, INTRO_HOLD=off.
// Перший телефон позичає наживку, решта брешуть самі; один ковтає цілком; усі регочуть. Змінні — в e2e/textgame.cjs.
const { play } = require('./textgame.cjs');

const LIES = ['Бабусин холодець', 'Двадцять сім тракторів і один сумний гусак', 'Кум', 'Податкова', 'Суп', 'Величезний надувний єнот', 'Шкарпетка без пари', 'Нічого путнього'];
let wrote = 0, chose = 0;
play({
  tag: 'bluff',
  title: 'Вигадай!',
  async tick({ g, host, phones, shot, sleep }) {
    if (g.phase === 'intro') { await host.locator('.bf-plank').nth(2).waitFor().catch(() => {}); await sleep(4200); await shot('01-intro'); }
    if (g.phase === 'roundIntro') { await sleep(800); await shot(`02-round-${g.round}`); await shot('02-round', phones[1]); }
    if (g.phase === 'write' && wrote !== g.questionNumber) {
      wrote = g.questionNumber;
      const kind = g.question.word ? 'word' : 'fact';
      await shot(`03-write-${kind}`, phones[0], phones[1]);
      if (wrote === 1) { await phones[0].click('[data-testid=bluff-hint]'); await sleep(250); await shot('03-hint', phones[0]); await phones[0].click('text=Закинути'); }
      for (const [i, p] of phones.entries()) {
        if (i === 0 && wrote === 1) continue;
        await p.fill('.bf-input', wrote > 5 && i < 2 ? 'Однакова брехня' : LIES[(i + wrote) % LIES.length], { timeout: 1500 }).catch(() => {});
        if (i === phones.length - 1) { await sleep(700); await shot(`03-write-${kind}`); }
        await p.click('text=Закинути', { timeout: 1000 }).catch(() => {});
      }
      await sleep(150);
      await shot('04-thrown', phones[1]);
    }
    if (g.phase === 'choose' && chose !== g.questionNumber) {
      chose = g.questionNumber;
      await sleep(900);
      await shot(`05-choose-${g.options.length}`);
      await shot('05-choose', phones[0], phones[1]);
      if (chose === 2) await phones[1].click('[data-testid=bluff-sure]').catch(() => {});
      for (const [i, p] of phones.entries()) {
        // Перший питання всі клюють на той самий варіант, далі — хто куди
        const free = p.locator('[data-testid=bluff-choice]:not(:disabled)');
        await free.nth(chose % 2 ? 0 : i % 4).click({ timeout: 800 }).catch(() => {});
        await p.locator('.bf-ha:not(:disabled)').nth(1).click({ timeout: 800 }).catch(() => {});
      }
      await shot('06-bitten', phones[0], phones[1]);
      await shot('06-bitten');
    }
    if (g.phase === 'reveal') {
      const step = g.reveal.steps[g.reveal.current];
      const kind = step.isTruth ? 'truth' : !step.authors.length ? 'house' : step.choosers.length > 1 ? 'many' : step.choosers.length ? 'one' : 'laugh';
      if (g.questionNumber === 1 && g.reveal.current === 0) { await sleep(700); await shot('07-secret'); }
      await host.locator(`[data-step="${g.questionNumber}-${g.reveal.current}"]`).waitFor({ timeout: 2500 }).catch(() => {});
      if (!(await host.locator(`[data-step="${g.questionNumber}-${g.reveal.current}"]`).count())) return;
      await sleep(600);
      await shot(`08-${kind}${step.choosers.length}`);
      if (step.isTruth) { await sleep(300); await shot('09-result', phones[0], phones[1]); }
    }
    if (g.phase === 'scores') { await sleep(1500); await shot(`10-scores-${g.round}`); await shot('10-scores', phones[1]); }
  },
}).then((r) => process.exit(r.ended && !r.errors.length ? 0 : 1), (e) => { console.error(e); process.exit(1); });
