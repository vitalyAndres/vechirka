// «Абсурдна реклама»: ТВ + телефони (PLAYERS, типово 4). Три раунди: естафета, замовники, битва жанрів.
// Боти міняють товар, пишуть кадри, правлять чуже слово, кидають купюри під час ефіру й на розпродажі.
// Останній телефон першого кадру не пише — біду дописує гра.
// Сервер краще запускати з GAME_SPEED=2 (INTRO_HOLD=off — не чекати диктора).
// THEME=paper, VIEW=1280x720, PHONE=360x640 — тема й розміри екранів.
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const N = Number(process.env.PLAYERS ?? 4);
const [VW, VH] = (process.env.VIEW ?? '1440x900').split('x').map(Number);
const PHONE = process.env.PHONE?.split('x').map(Number);
const phoneCtx = PHONE ? { ...devices['iPhone 13'], viewport: { width: PHONE[0], height: PHONE[1] } } : devices['iPhone 13'];
const PRODUCTS = ['Подушка-будильник із перфоратором', 'Дистанційний борщ', 'Кактус для обіймів', 'Вуса напрокат', 'Тиша в банці', 'Капці з навігатором', 'Самовар на батарейках', 'Невидимий паркан'];
const PROBLEMS = ['Риба знову промокла до нитки?', 'Сусід співає о третій ночі, а ви не знаєте слів?', 'Теща приїхала на вихідні. У 2019-му', 'Ваш холодильник вас осуджує?'];
const SLOGANS = ['Зуби — це вчорашній день!', 'Бо мама не дізнається, а бабуся не розкаже', 'Смак, від якого плачуть навіть сусіди з третього поверху', 'Купуй, поки податкова спить', 'Відчуй себе бегемотом уже сьогодні', 'Нарешті щось, чого ніхто не просив'];
const FINE = ['Не їсти. Взагалі.', 'Може містити бетон і сліди совісті', 'Виробник не відповідає за наслідки', 'Повернення лише разом із тещею'];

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
  const names = ['Оля', 'Петро', 'Марта', 'Тарас', 'Іра', 'Богдан', 'Леся', 'Назар'].slice(0, N);
  const phones = [];
  for (const n of names) {
    const ctx = await browser.newContext(phoneCtx);
    if (process.env.THEME) await ctx.addInitScript((t) => localStorage.setItem('vk.theme', t), process.env.THEME);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(n + ': ' + e.message));
    p.setDefaultTimeout(2500);
    await p.goto(`${BASE}/?code=${code}`);
    await p.fill('input[autocomplete=nickname]', n);
    await p.click('text=Погнали!');
    await p.waitForSelector('text=Ти в грі!');
    phones.push(p);
  }
  await phones[0].click('text=Абсурдна реклама');
  await phones[0].click('text=Всі в зборі');

  const stats = { rerolled: false, wrote: 0, edits: 0, pays: 0, shows: 0, tall: new Set() };
  const shots = new Set();
  async function shot(name, page = host, delay = 0) {
    if (shots.has(name)) return;
    shots.add(name);
    if (delay) await page.waitForTimeout(delay);
    const over = await page.evaluate(() => [document.documentElement.scrollHeight - innerHeight, document.documentElement.scrollWidth - innerWidth]).catch(() => [0, 0]);
    if (over[0] > 2 || over[1] > 2) stats.tall.add(`${name} +${over[0]}px${over[1] > 2 ? ` вшир +${over[1]}px` : ''}`);
    await page.screenshot({ path: `${S}/ad-${name}.png`, fullPage: page !== host });
  }
  /** Дія на телефоні; фаза могла вже минути — це не помилка гри */
  const attempt = async (fn) => {
    try {
      await fn();
      return true;
    } catch {
      return false;
    }
  };
  const quick = { timeout: 1500 };

  const done = new Set();
  const once = (key) => !done.has(key) && done.add(key);
  const started = Date.now();
  const deadline = started + 540_000;
  while (Date.now() < deadline) {
    const g = await host.evaluate(() => window.__gamePublic).catch(() => null);
    if (g?.phase === 'final') break;
    if (g?.phase === 'intro' && once('intro')) await shot('01-intro', host, 3800);
    if (g?.phase === 'roundIntro' && once('ri' + g.round)) await shot(`02-round-${g.round}`, host, 700);

    if (g?.phase === 'relay' && once(`relay${g.step}`)) {
      const field = ['problem', 'slogan', 'fine'][g.step];
      await Promise.all(
        phones.map(async (p, i) => {
          if (i === N - 1 && g.step === 0) return;
          if (i === 0) await shot(`03-phone-relay-${g.step}`, p, 300);
          if (i === 1 && g.step === 0) {
            const before = await p.locator('[data-testid=ad-brief]').innerText();
            await attempt(() => p.click('[data-testid=ad-reroll]', quick));
            await p.waitForTimeout(400);
            stats.rerolled = before !== (await p.locator('[data-testid=ad-brief]').innerText());
          }
          const ok = await attempt(async () => {
            if (i === 2) await p.locator('[data-idea]').first().click(quick);
            else await p.fill(`[data-testid=ad-${field}]`, [PROBLEMS, SLOGANS, FINE][g.step][i % 4], quick);
            if (g.step === 2) await p.locator('[data-actor]').nth((i * 3 + 1) % 8).click(quick);
            await p.click('[data-testid=ad-ok]', quick);
          });
          if (ok) stats.wrote++;
          else errors.push(`${names[i]}: не вдалося здати крок ${g.step}`);
        }),
      );
      await shot(`04-relay-${g.step}`, host, 300);
      if (g.step === 0) await shot('04-phone-sent', phones[0]);
    }
    if (g?.phase === 'invent' && once('invent')) {
      await shot('05-phone-invent', phones[1]);
      await shot('05-invent');
      await Promise.all(
        phones.map((p, i) =>
          attempt(async () => {
            await p.fill('[data-testid=ad-invent]', PRODUCTS[i], quick);
            await p.click('[data-testid=ad-invent-ok]', quick);
          }),
        ),
      );
    }
    if (g?.phase === 'write' && once('w' + g.round)) {
      await Promise.all(
        phones.map(async (p, i) => {
          await p.waitForSelector('[data-testid=ad-slogan]').catch(() => {});
          if (i === 0) await shot(`06-phone-write-${g.round}`, p, 200);
          const ok = await attempt(async () => {
            if (g.round === 2) await p.locator('[data-idea]').nth(i % 3).click(quick);
            else await p.locator('[data-genre]').nth(i % 2).click(quick);
            await p.fill('[data-testid=ad-slogan]', SLOGANS[(i + g.round) % SLOGANS.length], quick);
            if (i % 2) await p.fill('[data-testid=ad-fine]', FINE[i % 4], quick);
            await p.locator('[data-actor]').nth((i * 5 + g.round) % 8).click(quick);
            if (g.round === 2) await p.locator('[data-testid^=ad-music-]').nth((i * 3) % 8).click(quick);
            await p.click('[data-testid=ad-ok]', quick);
          });
          if (ok) stats.wrote++;
          else errors.push(`${names[i]}: не вдалося здати ролик раунду ${g.round}`);
        }),
      );
      await shot(`07-write-${g.round}`);
    }
    if (g?.phase === 'edit' && once('edit')) {
      await Promise.all(
        phones.map(async (p, i) => {
          const ok = await attempt(async () => {
            if (i === 1) return p.click('text=Хай буде як є', quick);
            const words = p.locator('[data-word]');
            await words.nth((await words.count()) - 1).click(quick);
            await p.fill('[data-testid=ad-edit]', ['борщ', '', 'перфоратор', 'гусак'][i % 4] || 'теща', quick);
            if (i === 0) await shot('08-phone-edit', p);
            await p.click('[data-testid=ad-edit-ok]', quick);
          });
          if (ok) stats.edits++;
        }),
      );
      await shot('08-edit');
    }
    if (g?.phase === 'show' && g.plan && once(`s${g.round}-${g.showIndex}`)) {
      stats.shows++;
      const began = Date.now() - (g.timer.duration - (g.timer.endsAt - g.serverNow));
      const wait = (ms) => host.waitForTimeout(Math.max(0, ms - (Date.now() - began)));
      const pics = g.showIndex < 2;
      const name = `09-r${g.round}-${g.showIndex}`;
      if (pics) {
        await wait((g.plan.speechAt + g.plan.productAt) / 2 + 400);
        await shot(`${name}a`);
        await wait((g.plan.productAt + g.plan.sloganAt) / 2);
        await shot(`${name}b`);
      }
      await Promise.all(
        phones.map(async (p, i) => {
          const pay = p.locator('[data-testid=ad-pay]:not([disabled])');
          if (i === 0 && g.showIndex === 0) await shot(`10-phone-pay-${g.round}`, p);
          // У великій компанії платять рідше — щоб дійшло до розпродажу
          const bills = N > 5 ? +((i + g.showIndex) % 4 === 0) : (i + g.showIndex) % 3;
          for (let k = 0; k < bills; k++) if (await attempt(() => pay.click({ timeout: 300 }))) stats.pays++;
        }),
      );
      if (pics) {
        await wait(g.plan.sloganAt + (g.plan.fineAt - g.plan.sloganAt) * 0.8);
        await shot(`${name}c`);
        await wait(g.plan.outroAt + 900);
        await shot(`${name}d`);
      }
    }
    if (g?.phase === 'sale' && once('sale' + g.round)) {
      await shot(`11-sale-${g.round}`, host, 300);
      await shot(`11-phone-sale-${g.round}`, phones[1]);
      await Promise.all(
        phones.map(async (p, i) => {
          if (i % 2 && (await attempt(() => p.click('[data-testid=ad-leave]', quick)))) return;
          for (let k = 0; k < 5; k++) if (await attempt(() => p.locator('[data-ad]:not([disabled])').first().click({ timeout: 400 }))) stats.pays++;
        }),
      );
    }
    if (g?.phase === 'result' && once('res' + g.round)) {
      await shot(`12-result-${g.round}`, host, 1900);
      await shot(`12-phone-result-${g.round}`, phones[0]);
    }
    await host.waitForTimeout(120);
  }
  const took = Math.round((Date.now() - started) / 1000);
  await host.waitForTimeout(3500);
  await shot('13-final');
  const finished = (await host.locator('text=Ще раз!').count()) > 0;
  const jingles = await host.evaluate(() => window.__jingles ?? []);
  const cut = await host.evaluate(() => window.__cut ?? []);
  console.log(`гравців: ${N} | здано: ${stats.wrote} | правок: ${stats.edits} | показів: ${stats.shows} | джинглів: ${jingles.length} | купюр: ${stats.pays} | інший товар: ${stats.rerolled ? 'так' : 'НІ'} | фінал: ${finished ? 'так' : 'НІ'} | ${took} с`);
  console.log(`обірвано фраз: ${cut.length} | вилазить за екран: ${[...stats.tall].join(', ') || 'нічого'}`);
  console.log('errors:', errors.length ? errors.join('\n') : 'none');
  await browser.close();
  process.exit(errors.length || !finished || !stats.rerolled || !stats.pays || jingles.length < stats.shows ? 1 : 0);
})();
