// «Хто смішніше?»: ТВ + телефони, повна гра: дуелі, німе кіно, умови, останній вихід. Сервер: GAME_SPEED=3, INTRO_HOLD=off.
// Один телефон бере гусаче слово, один кидає соняшник, дуелянти танцюють у мішках. Змінні — в e2e/textgame.cjs.
const { play } = require('./textgame.cjs');

const JOKES = ['Борщ з ананасом', 'Дід купив трактор і сумує', 'Кум винен', 'Не чіпай, воно саме', 'Двадцять сім гусей у маршрутці без квитка й совісті', 'Холодець', 'Поклич головну бухгалтерку', 'Суп із сокири'];
/** Відповідь під умову на картці */
const ruled = (rule, s) => {
  if (!rule) return s;
  if (rule.includes('двох')) return s.split(' ').slice(0, 2).join(' ');
  if (rule.includes('шість')) return `${s}, а потім усі пішли додому пішки`.slice(0, 60);
  if (rule.includes('запитання')) return `${s.slice(0, 55)}?`;
  if (rule.includes('літери')) return s.replace(/[оo]/gi, 'а');
  if (rule.includes('цифра')) return `${s.slice(0, 55)} 77`;
  return s.toLocaleUpperCase('uk');
};
let wrote = '', voted = '';
play({
  tag: 'duel',
  title: 'Хто смішніше?',
  async tick({ g, host, phones, shot, sleep }) {
    const film = g.matchup?.scene ? 'film' : 'text';
    if (g.phase === 'intro') { await host.locator('[data-testid=duel-rule-card]').nth(2).waitFor().catch(() => {}); await sleep(4200); await shot('01-intro'); }
    if (g.phase === 'roundIntro') { await sleep(900); await shot(`02-round-${g.round}`); await shot(`02-round-${g.round}`, phones[1]); }
    if ((g.phase === 'write' || g.phase === 'showdownWrite') && wrote !== `${g.phase}${g.round}`) {
      wrote = `${g.phase}${g.round}`;
      await sleep(300);
      await shot(`03-${wrote}-a`);
      for (let k = 0; k < (g.phase === 'write' ? 2 : 1); k++) {
        await shot(`03-${wrote}-${k}`, phones[0], phones[1]);
        for (const [i, p] of phones.entries()) {
          if (!k && !i) await p.click('[data-testid=duel-word]', { timeout: 800 }).catch(() => {});
          const rule = await p.locator('[data-testid=duel-rule]').textContent({ timeout: 100 }).catch(() => null);
          await p.fill('.tz-input', ruled(rule, JOKES[(i + k * 3 + g.round) % JOKES.length]), { timeout: 1500 }).catch(() => {});
          if (!i) await shot(`04-${wrote}-${k}-typed`, p);
          if (k && i === phones.length - 1) { await sleep(500); await shot(`05-${wrote}-half`); }
          await p.locator('form button').first().click({ timeout: 1000 }).catch(() => {});
        }
        await sleep(250);
      }
      await shot('06-ready', phones[1]);
    }
    if (g.phase === 'vote' && voted !== `${g.round}-${g.matchup.index}`) {
      voted = `${g.round}-${g.matchup.index}`;
      await sleep(1100);
      const out = [];
      for (const p of phones) if (await p.locator('[data-testid=duel-antic-jump]').count()) out.push(p);
      const inn = phones.filter((p) => !out.includes(p));
      for (const [i, p] of out.entries()) await p.click(`[data-testid=duel-antic-${['jump', 'wave'][i]}]`, { timeout: 500 }).catch(() => {});
      await sleep(180);
      await shot(`07-vote-${film}-${g.matchup.rule ?? ''}`);
      if (out[0]) await shot('07-dance', out[0]);
      if (inn[0]) await shot(`07-vote-${film}`, inn[0]);
      if (voted === '1-2' && inn[0]) await inn[0].click('[data-testid=duel-super]', { timeout: 500 }).catch(() => {});
      for (const [i, p] of inn.entries()) {
        const s = g.matchup.index % 3 === 0 ? i % 2 : g.matchup.index % 2;
        await p.click(`[data-testid=duel-vote-${s}]`, { timeout: 800 }).catch(() => {});
        if (!i) { await sleep(250); await shot(`08-voted-${film}`); }
      }
    }
    if (g.phase === 'result') {
      const r = g.matchup.result;
      const kind = r.forfeit ? 'forfeit' : r.winner === null ? 'tie' : r.knockout ? 'rout' : 'win';
      await host.locator('[data-testid=duel-author]').first().waitFor({ timeout: 2500 }).catch(() => {});
      if (!(await host.locator('[data-testid=duel-author]').count())) return;
      await sleep(950);
      await shot(`09-${kind}-${film}`);
      await shot(`09-${kind}`, phones[0], phones[1]);
      if (kind === 'rout') { await sleep(700); await shot('09-rout-fall'); }
    }
    if (g.phase === 'showdownVote' && voted !== 'last') {
      voted = 'last';
      await sleep(600);
      await shot(`10-notes-${g.showdown.options.length}`);
      await shot('10-notes', phones[0], phones[1]);
      for (const [i, p] of phones.entries()) await p.locator('[data-testid=duel-pick]:not(:disabled)').nth(i % 2).click({ timeout: 800 }).catch(() => {});
    }
    if (g.phase === 'showdownReveal') {
      const s = g.showdown.reveal.steps[g.showdown.reveal.current];
      await sleep(1100);
      await shot(`11-bow-${s.winner ? 'champ' : s.voters.length ? 'some' : 'zero'}`);
      await shot(`11-bow-${g.showdown.reveal.current}`, phones[0]);
    }
    if (g.phase === 'scores') { await sleep(1900); await shot(`12-bill-${g.round}`); await shot('12-bill', phones[1]); }
  },
}).then((r) => process.exit(r.ended && !r.errors.length ? 0 : 1), (e) => { console.error(e); process.exit(1); });
