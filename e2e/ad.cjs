// «Абсурдна реклама»: ТВ + N телефонів. Боти пишуть слогани, обирають голос, музику й талісман
// (один бере інший бриф, один не встигає — ролик гри), ТВ крутить рекламну паузу, всі голосують не за себе.
// Сервер краще запускати з GAME_SPEED=2.
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const N = Number(process.env.PLAYERS ?? 4);
const SLOGANS = [
  'Зуби — це вчорашній день!',
  'Бо мама не дізнається',
  'Смак, від якого плачуть навіть сусіди',
  'Купуй, поки податкова спить',
  'Відчуй себе бегемотом уже сьогодні',
  'Нарешті щось, чого ніхто не просив',
];
const FINE = ['Не їсти. Взагалі.', 'Може містити бетон і сліди совісті', '', 'Виробник не відповідає за наслідки'];
const VOICES = ['trailer', 'shop', 'chipmunk', 'macho', 'sleepy', 'robot', 'granny', 'sport'];
const MUSIC = ['metal', 'folk', 'tv90', 'drama', 'pop', 'jazz', 'techno', 'lullaby'];

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const hostCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await mockVoice(hostCtx);
  // Ловимо некоректні анімації: який елемент і які параметри
  await hostCtx.addInitScript(() => {
    const K = window.KeyframeEffect;
    window.__badAnim = [];
    window.KeyframeEffect = function (el, kf, opts) {
      if (opts && typeof opts === 'object' && opts.duration < 0) window.__badAnim.push({ el: (el?.outerHTML ?? '').slice(0, 160), kf: JSON.stringify(kf).slice(0, 120), opts: JSON.stringify(opts) });
      return new K(el, kf, opts);
    };
  });
  const host = await hostCtx.newPage();
  host.on('pageerror', (e) => errors.push('host: ' + e.message + ' @ ' + (e.stack ?? '').split('\n').slice(1, 4).join(' / ')));
  await host.goto(`${BASE}/host`);
  await host.waitForSelector('text=Заходьте з телефонів');
  const code = await host.locator('[data-testid=room-code]').getAttribute('data-code');
  const names = ['Оля', 'Петро', 'Марта', 'Тарас', 'Іра', 'Богдан'].slice(0, N);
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
  await phones[0].click('text=Абсурдна реклама');
  await phones[0].click('text=Всі в зборі');
  await host.waitForTimeout(3500);
  await host.screenshot({ path: `${S}/ad-01-intro.png` });

  let ads = 0, votes = 0, rerolled = false, shows = 0;
  const done = new Set();
  const deadline = Date.now() + 600_000;
  while (Date.now() < deadline) {
    const g = await host.evaluate(() => window.__gamePublic).catch(() => null);
    if (g?.phase === 'final') break;
    if (g?.phase === 'write' && !done.has('w' + g.round)) {
      done.add('w' + g.round);
      for (let i = 0; i < phones.length; i++) {
        const p = phones[i];
        if (g.round === 1 && i === phones.length - 1) continue; // не встигає — ролик гри
        await p.waitForSelector('[data-testid=ad-slogan]', { timeout: 5000 }).catch(() => {});
        if (i === 1 && g.round === 1) {
          const before = await p.locator('[data-testid=ad-brief]').innerText();
          await p.click('[data-testid=ad-reroll]');
          await p.waitForTimeout(400);
          rerolled = before !== (await p.locator('[data-testid=ad-brief]').innerText());
        }
        const k = i + g.round * 3;
        await p.fill('[data-testid=ad-slogan]', SLOGANS[k % SLOGANS.length]);
        if (FINE[k % FINE.length]) await p.fill('[data-testid=ad-fine]', FINE[k % FINE.length]);
        await p.click(`[data-testid=ad-voice-${VOICES[k % VOICES.length]}]`);
        await p.click(`[data-testid=ad-music-${MUSIC[k % MUSIC.length]}]`);
        if (i === 0 && g.round === 1) {
          await p.waitForTimeout(300);
          await p.screenshot({ path: `${S}/ad-02-phone-write.png`, fullPage: true });
        }
        await p.click('[data-testid=ad-ok]');
        ads++;
      }
      if (g.round === 1) await host.screenshot({ path: `${S}/ad-03-write.png` });
    }
    if (g?.phase === 'show' && !done.has(`s${g.round}-${g.showIndex}`)) {
      done.add(`s${g.round}-${g.showIndex}`);
      shows++;
      if (g.round === 1 && g.showIndex < 2) {
        // Посеред слогана і на фінальному джинглі
        await host.waitForTimeout(Math.max(0, (g.plan.speechAt + (g.plan.outroAt - g.plan.speechAt) * 0.6)) );
        await host.screenshot({ path: `${S}/ad-04-show-${g.showIndex}.png` });
        await host.waitForTimeout(Math.max(0, g.plan.outroAt - (g.plan.speechAt + (g.plan.outroAt - g.plan.speechAt) * 0.6) + 900));
        await host.screenshot({ path: `${S}/ad-05-outro-${g.showIndex}.png` });
        if (g.showIndex === 0) await phones[0].screenshot({ path: `${S}/ad-05-phone-show.png` });
      }
    }
    if (g?.phase === 'vote' && !done.has('v' + g.round)) {
      done.add('v' + g.round);
      await host.waitForTimeout(800);
      if (g.round === 1) {
        await host.screenshot({ path: `${S}/ad-06-vote.png` });
        await phones[1].screenshot({ path: `${S}/ad-06-phone-vote.png`, fullPage: true });
      }
      for (let i = 0; i < phones.length; i++) {
        const cards = phones[i].locator('[data-ad]:not([disabled])');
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
      await host.waitForTimeout(2500);
      await host.screenshot({ path: `${S}/ad-07-result-r${g.round}.png` });
    }
    await host.waitForTimeout(150);
  }
  await host.waitForTimeout(4000);
  await host.screenshot({ path: `${S}/ad-08-final.png` });
  const finished = (await host.locator('text=Ще раз!').count()) > 0;
  const meta = await host.evaluate(() => window.__spokenMeta ?? []);
  const jingles = await host.evaluate(() => window.__jingles ?? []);
  const cut = await host.evaluate(() => window.__cut);
  const styled = meta.filter((m) => Math.abs(m.pitch - 1) > 0.01);
  console.log(`гравців: ${N} | роликів здано: ${ads} | показів: ${shows} | джинглів: ${jingles.length} | голосів: ${votes} | інший бриф: ${rerolled ? 'так' : 'НІ'} | фінал: ${finished ? 'так' : 'НІ'}`);
  console.log(`фраз з особливим голосом: ${styled.length} | обірвано фраз: ${cut.length}`);
  for (const m of meta.slice(0, 14)) console.log(`  🗣️ [${m.pitch.toFixed(2)}/${m.rate.toFixed(2)}] ${m.text.slice(0, 140)}`);
  const bad = await host.evaluate(() => window.__badAnim);
  for (const b of bad.slice(0, 3)) console.log('  ⚠️ анімація:', JSON.stringify(b));
  console.log('errors:', errors.length ? errors.join('\n') : 'none');
  await browser.close();
  process.exit(errors.length || !finished || !rerolled || jingles.length < shows ? 1 : 0);
})();
