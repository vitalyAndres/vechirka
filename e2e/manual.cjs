// «Абсурдна інструкція»: телефони підкидають слова, пишуть кроки, біди й ремонти, описують річ без назви та відгадують чужі.
// MODE=main|steps|secret, решта змінних — у pages.cjs. Сервер: GAME_SPEED=3 INTRO_HOLD=off.
const { run, sleep, any } = require('./pages.cjs');
const STEPS = ['Візьміть {w} і покладіть під подушку', 'Тричі обійдіть кухню, у руках {w}', 'З\'їжте все, крім того, що звуть {w}', 'Киньте шкарпетку в холодильник і тікайте', 'Стукайте по табуретці, поки не з\'явиться {w}'];
const FAULTS = ['Димить і просить їсти', 'Кіт сидить на приладі й не злазить', 'Погодуйте й накрийте рушником', 'Зателефонуйте бабусі та плачте', 'Гуде гімн, коли відчиняєш холодильник'];
const LONG = 'Раптом із холодильника вийшов дуже втомлений привид бухгалтера, сів на диван поруч із гусаком і заплакав';

/** Ім'я автора → назва його речі: телефон автора показує її на етапі опису */
const titles = new Map();
const NAMES = ['Оля', 'Бабуся Галя', 'Довгоіменний Ко', 'Ярема', 'Марта', 'Зорян'];

run({
  title: 'Абсурдна інструкція',
  tag: 'ab',
  need: (mode) => [...(mode === 'secret' ? [] : ['gift', 'step', 'vote']), ...(mode === 'main' ? ['fault'] : []), ...(mode === 'steps' ? [] : ['describe', 'miss', 'right'])],
  key: (g) => `${g.round}-${g.phase}-${g.secret?.index ?? 0}${g.phase === 'guess' ? `-${g.secret.steps.length}${g.secret.misses.length > 2 ? '-m' : ''}` : ''}`,
  async drive({ p, i, mark, tap, has, pub, long }) {
    if (await has('gift-word')) {
      if (await p.locator('[data-testid=gift-word].bg-sun').count()) return sleep(300);
      await sleep(500);
      if (i === 1 && !(await p.locator('text=Підкинуто:').count())) {
        await p.fill('[data-testid=gift-own]', 'двоюрідна капуста');
        await tap('button:has-text("Підкинути"):enabled');
      } else if (i !== 1) await tap('[data-testid=gift-word]', any([0, 1, 2]));
      mark('gift');
      return sleep(500);
    }
    if (await has('step-input')) {
      await sleep(700 + i * 250);
      const word = await p.locator('[data-testid=step-word] .ab-word').textContent({ timeout: 200 }).catch(() => null);
      await p.fill('[data-testid=step-input]', long ? LONG.slice(0, word ? 90 : 70) : word ? any(STEPS).replace('{w}', word) : any(FAULTS));
      await sleep(250);
      await tap('[data-testid=step-ok]:enabled');
      mark(word ? 'step' : 'fault');
      return sleep(250);
    }
    if (await has('secret-step')) {
      await sleep(500);
      titles.set(NAMES[i], await p.locator('[data-testid=secret-title] .text-xl').textContent({ timeout: 300 }));
      const texts = long ? [LONG.slice(0, 60), LONG.slice(22, 82), LONG.slice(43, 103)] : ['Візьміть у руки й не дивуйтесь', 'Покладіть поруч холодильник', 'Тепер біжіть до бабусі'];
      for (let k = 0; k < 3; k++) await p.locator('[data-testid=secret-step]').nth(k).fill(texts[k], { timeout: 700 });
      await tap('[data-testid=secret-ok]:enabled');
      mark('describe');
      return sleep(400);
    }
    if (await has('guess-input')) {
      const s = (await pub())?.secret;
      if (!s || s.answer) return sleep(200);
      await sleep(900 + i * 500);
      // Перший телефон бреше, другий і третій «відгадують» після другого кроку: назву запам'ятали з телефона автора
      const by = await p.locator('text=/^Опис склали:/').textContent({ timeout: 300 });
      const title = i ? titles.get(NAMES.find((n) => by.includes(n))) : null;
      const good = title && s.steps.length > 1;
      await p.fill('[data-testid=guess-input]', good ? title : any(['холодильник', 'дуже велика виделка для супу', 'теща', 'кіт']));
      await tap('[data-testid=guess-ok]:enabled');
      mark(good ? 'right' : 'miss');
      return sleep(700);
    }
    if (await p.locator('[data-step]').count()) {
      if (await p.locator('[data-step][aria-pressed=true]').count()) return sleep(300);
      await sleep(700);
      const list = p.locator('[data-step]:enabled');
      const n = await list.count();
      if (n) await list.nth(Math.floor(Math.random() * n)).click({ timeout: 700 }).then(() => mark('vote'));
      return sleep(300);
    }
    return sleep(150);
  },
}).catch((e) => {
  console.error(e);
  process.exit(1);
});
