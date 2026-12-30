// «Склади казку»: телефони вигадують героїв, пишуть речення й кінці, підкидають речі, голосують і судять таємні бажання.
// MODE=main|blind|short, решта змінних — у pages.cjs. Сервер: GAME_SPEED=3 INTRO_HOLD=off.
const { run, sleep, any } = require('./pages.cjs');
const HEROES = [['кінь у пальті', 'це двоє козлів'], ['бухгалтер Степан', 'боїться гусей'], ['говорячий холодильник із Конотопу', 'мріє про море і таємно пише вірші про сир']];
const LINES = ['Раптом прилетів дракон і попросив зарядку.', 'Гусак украв борщ, сів у маршрутку і поїхав до моря.', 'Привид вийшов із шафи, випив чай і заплакав.', 'Тоді бабуся дістала лопату, а з городу виповз крокодил.', 'Усі побіглися, поцілувалися і втратили роботу.'];
const LONG = 'Раптом із холодильника вийшов дуже втомлений привид бухгалтера, сів на диван поруч із гусаком і тихо заплакав над чужою квитанцією за газ у';

run({
  title: 'Склади казку',
  tag: 'sk',
  need: (mode) => ['hero', 'line', 'vote', ...(mode === 'blind' ? ['toss'] : ['judge', 'goal'])],
  key: (g) => `${g.round}-${g.phase}-${['write', 'vote', 'result'].includes(g.phase) ? g.turn : 0}-${g.bookIndex}${g.phase === 'write' && g.done.length ? '-d' : ''}`,
  async drive({ p, i, mark, tap, has, long }) {
    if (await has('tale-hero')) {
      await sleep(600);
      const [name, secret] = HEROES[i % 3];
      await p.fill('[data-testid=tale-hero]', name);
      await p.fill('[data-testid=tale-secret]', secret);
      await tap('[data-testid=tale-hero-ok]:enabled');
      return mark('hero');
    }
    if (await has('tale-input')) {
      await sleep(700 + i * 250);
      if (await has('tale-goal')) mark('goal');
      if (Math.random() < 0.3 && (await has('tale-hint'))) await tap('[data-testid=tale-hint]').catch(() => {});
      await p.fill('[data-testid=tale-input]', long ? LONG : any(LINES));
      await sleep(250);
      await tap('[data-testid=tale-ok]:enabled');
      return mark('line');
    }
    if (await has('tale-toss')) {
      if (await p.locator('[data-testid=tale-toss] .bg-sun').count()) return sleep(300);
      await sleep(500);
      await tap('[data-testid=tale-toss] .grid button', any([0, 1, 2]));
      mark('toss');
      return sleep(400);
    }
    if (await p.locator('[data-line]').count()) {
      if (await p.locator('[data-line][aria-pressed=true]').count()) return sleep(300);
      await sleep(700);
      const list = p.locator('[data-line]:enabled');
      const n = await list.count();
      if (n) await list.nth(Math.floor(Math.random() * n)).click({ timeout: 700 }).then(() => mark('vote'));
      return sleep(300);
    }
    if (await has('tale-judge-row')) {
      const rows = p.locator('[data-testid=tale-judge-row]');
      for (let k = 0; k < (await rows.count()); k++) {
        if (await rows.nth(k).locator('[aria-pressed=true]').count()) continue;
        await sleep(200);
        await rows.nth(k).locator('button').nth(any([0, 1])).click({ timeout: 700 });
        mark('judge');
      }
      return sleep(300);
    }
    return sleep(150);
  },
}).catch((e) => {
  console.error(e);
  process.exit(1);
});
