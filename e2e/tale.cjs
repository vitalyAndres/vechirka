// «Склади казку»: ТВ + N телефонів. Боти дописують речення (хтось на одному ході мовчить — допише гра),
// ведучий читає казки, всі голосують не за себе. Сервер краще запускати з GAME_SPEED=2 (і TALE_TURNS=3 для швидкості).
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const N = Number(process.env.PLAYERS ?? 4);
const LINES = [
  'Але тут прилетів голуб і забрав усі гроші на маршрутку',
  'Тоді всі пішли до бабусі, бо в неї завжди є борщ',
  'Несподівано з-під землі виліз кріт із податковою декларацією',
  'Довго сперечалися, аж поки не втрутився сусід із перфоратором',
  'І тоді вирішили влаштувати конкурс на найгучніше чхання',
  'Наступного ранку всі прокинулися в іншому царстві без штанів',
  'Але найгірше було те, що холодильник почав співати гімн',
  'Мораль: не довіряй курці, яка знає пароль від вайфаю',
];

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
  const names = ['Оля', 'Петро', 'Марта', 'Тарас', 'Іра', 'Богдан', 'Леся', 'Юрко'].slice(0, N);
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
  await phones[0].click('text=Склади казку');
  await phones[0].click('text=Всі в зборі');
  await host.waitForTimeout(3500);
  await host.screenshot({ path: `${S}/tale-01-intro.png` });

  let lines = 0, votes = 0, n = 0, reads = 0;
  const done = new Set();
  const deadline = Date.now() + 600_000;
  while (Date.now() < deadline) {
    const g = await host.evaluate(() => window.__gamePublic).catch(() => null);
    if (g?.phase === 'final') break;
    if (g?.phase === 'roundIntro' && !done.has('ri' + g.round)) {
      done.add('ri' + g.round);
      await host.waitForTimeout(1200);
      if (g.round === 1) await host.screenshot({ path: `${S}/tale-02-round.png` });
    }
    if (g?.phase === 'write' && !done.has(`w${g.round}-${g.turn}`)) {
      done.add(`w${g.round}-${g.turn}`);
      await host.waitForTimeout(600);
      for (let i = 0; i < phones.length; i++) {
        const p = phones[i];
        if (g.round === 1 && g.turn === 1 && i === phones.length - 1) continue; // мовчить — допише гра
        if (!(await p.locator('[data-testid=tale-input]').count())) continue;
        if (g.round === 1 && g.turn === 1 && i === 0) await p.screenshot({ path: `${S}/tale-03-phone-write.png` });
        // Іноді беремо підказку-поворот і дописуємо після неї
        const hint = p.locator('[data-testid=tale-hint]');
        if ((i + g.turn) % 2 === 0 && (await hint.count())) {
          await hint.click();
          await p.locator('[data-testid=tale-input]').press('End');
          await p.locator('[data-testid=tale-input]').pressSequentially('прийшов дід Панас і все зіпсував', { delay: 2 });
        } else await p.fill('[data-testid=tale-input]', LINES[n++ % LINES.length]);
        await p.click('[data-testid=tale-ok]');
        lines++;
      }
      if (g.round === 1 && g.turn === 1) await host.screenshot({ path: `${S}/tale-04-write.png` });
    }
    if (g?.phase === 'read' && !done.has(`r${g.round}-${g.readIndex}`)) {
      done.add(`r${g.round}-${g.readIndex}`);
      reads++;
      if (g.round === 1 && g.readIndex === 0) {
        await host.waitForTimeout(Math.min(9000, (g.lineAt[g.lineAt.length - 1] ?? 4000) + 500));
        await host.screenshot({ path: `${S}/tale-05-read.png` });
        await phones[1].screenshot({ path: `${S}/tale-05-phone-read.png` });
      }
    }
    if (g?.phase === 'vote' && !done.has('v' + g.round)) {
      done.add('v' + g.round);
      await host.waitForTimeout(800);
      if (g.round === 1) {
        await host.screenshot({ path: `${S}/tale-06-vote.png` });
        await phones[1].screenshot({ path: `${S}/tale-06-phone-vote.png`, fullPage: true });
      }
      for (let i = 0; i < phones.length; i++) {
        const cards = phones[i].locator('[data-line]:not([disabled])');
        const c = await cards.count();
        for (let k = 0; k < Math.min(g.votesEach, c); k++) {
          await cards.nth(i % 2 ? c - 1 - k : k).click();
          votes++;
          await phones[i].waitForTimeout(150);
        }
      }
    }
    if (g?.phase === 'result' && !done.has('res' + g.round)) {
      done.add('res' + g.round);
      await host.waitForTimeout(3000);
      await host.screenshot({ path: `${S}/tale-07-result-r${g.round}.png` });
      if (g.round === 1) await phones[0].screenshot({ path: `${S}/tale-07-phone-result.png` });
    }
    await host.waitForTimeout(150);
  }
  await host.waitForTimeout(4000);
  await host.screenshot({ path: `${S}/tale-08-final.png` });
  const finished = (await host.locator('text=Ще раз!').count()) > 0;
  const spoken = await host.evaluate(() => window.__spoken);
  const cut = await host.evaluate(() => window.__cut);
  console.log(`гравців: ${N} | речень: ${lines} | прочитано казок: ${reads} | голосів: ${votes} | фінал: ${finished ? 'так' : 'НІ'}`);
  console.log(`обірвано фраз: ${cut.length}`);
  for (const line of spoken.slice(0, 12)) console.log('  🗣️ ' + line.slice(0, 160));
  console.log('errors:', errors.length ? errors.join('\n') : 'none');
  await browser.close();
  process.exit(errors.length || !finished ? 1 : 0);
})();
