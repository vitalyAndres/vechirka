// «Паверпоінтер»: ТВ + телефони (PLAYERS, типово 4). Боти пишуть заголовки, спікер гортає слайди,
// асистент обирає наступні, зал тисне «вгору» (у другому виступі — дружно, щоб почався ажіотаж) і «вниз».
// Сервер краще запускати з GAME_SPEED=2.
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const N = Number(process.env.PLAYERS ?? 4);
const rnd = (n) => Math.floor(Math.random() * n);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const FILLS = ['купити лебедя', 'вареники з полуницею', 'мій сусід Петро', 'квантовий борщ', 'тиха паніка', 'дві шкарпетки', 'кіт у костюмі', 'сила думки', 'бабусин рецепт', 'гараж мрії', 'танці на роботі', 'сто гривень', 'холодець', 'нічна маршрутка', 'тренажер для вух', 'старий тостер', 'капуста', 'сон до обіду', 'смішний гусак', 'ремонт без кінця', 'пиріжки', 'сміливий їжак', 'горщик з кактусом', 'кава з сіллю'];
const COMMENTS = ['Графік змінив моє життя', 'Хочу ще!', 'Нічого не зрозуміла, але дуже цікаво', 'Де купити квиток на наступну лекцію?', 'Слайд з качкою — шедевр', 'Сильно, глибоко, незрозуміло'];
const AWARDS = ['Голос року', 'Король графіків', 'Найсміливіший спікер', 'Майстер пауз', 'Асистент мрії', 'Оплески стоячи', 'Золотий слайд', 'Філософ вечора'];

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const hostCtx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: Number(process.env.DSF ?? 1) });
  await mockVoice(hostCtx);
  const host = await hostCtx.newPage();
  host.on('pageerror', (e) => errors.push('host: ' + e.message));
  await host.goto(`${BASE}/host`);
  await host.waitForSelector('text=Заходьте з телефонів');
  const code = await host.locator('[data-testid=room-code]').getAttribute('data-code');
  const names = ['Оля', 'Петро', 'Марта', 'Тарас', 'Іра', 'Богдан', 'Леся', 'Назар'].slice(0, N);
  const phones = [];
  for (const n of names) {
    const p = await (await browser.newContext({ ...devices['iPhone 13'] })).newPage();
    p.on('pageerror', (e) => errors.push(n + ': ' + e.message));
    p.setDefaultTimeout(2500);
    await p.goto(`${BASE}/?code=${code}`);
    await p.fill('input[autocomplete=nickname]', n);
    await p.click('text=Погнали!');
    await p.waitForSelector('text=Ти в грі!');
    phones.push(p);
  }
  await phones[0].click('text=Паверпоінтер');
  await phones[0].click('text=Всі в зборі');
  await host.waitForSelector('text=Паверпоінтер', { timeout: 10000 });
  await host.waitForTimeout(3000);
  await host.screenshot({ path: `${S}/pp-01-intro.png` });

  const shots = new Set();
  async function shot(name, page = host, delay = 0) {
    if (shots.has(name)) return;
    shots.add(name);
    if (delay) await page.waitForTimeout(delay).catch(() => {});
    await page.screenshot({ path: `${S}/pp-${name}.png` }).catch(() => {});
  }
  const stats = { talks: 0, slides: 0, ups: 0, downs: 0, boosts: 0, comments: 0, awards: 0, kinds: {}, photos: [], photosLoaded: 0 };
  let f = 0;

  async function play(p, i, g) {
    const has = async (sel) => (await p.locator(sel).count()) > 0;
    if (g.phase === 'titles' && (await has('[data-testid=fill-input]'))) {
      await sleep(200 + rnd(800));
      if (i === 0 && !shots.has('phone-fill')) await shot('phone-fill', p);
      await p.fill('[data-testid=fill-input]', FILLS[f++ % FILLS.length]).catch(() => {});
      await p.click('[data-testid=fill-ok]').catch(() => {});
      return;
    }
    if (g.phase === 'pick' && (await has('[data-testid=title-option]'))) {
      await shot('phone-pick', p, 300);
      await sleep(500 + rnd(1000));
      const o = p.locator('[data-testid=title-option]');
      await o.nth(rnd(await o.count())).click().catch(() => {});
      return;
    }
    if (g.phase === 'present') {
      if (await has('[data-testid=slide-option]')) {
        const o = p.locator('[data-testid=slide-option]');
        if (g.slideIndex === 3) await shot('phone-assistant', p, 1500);
        if (!g.nextReady) {
          await sleep(300 + rnd(900));
          await o.nth(rnd(await o.count())).click().catch(() => {});
        }
        return;
      }
      if (await has('[data-testid=next-slide]:not([disabled])')) {
        if (g.slide?.kind === 'text') await shot('phone-speaker', p, 100);
        await sleep(800 + rnd(1500));
        await p.click('[data-testid=next-slide]').catch(() => {});
        stats.slides++;
        return;
      }
      if (await has('[data-testid=react-up]')) {
        if (!shots.has('phone-audience')) await shot('phone-audience', p, 100);
        // Другий виступ — зал дружно в захваті; інакше — як вийде
        const hype = g.talk === 2;
        const presses = hype ? 6 : 1 + rnd(3);
        for (let k = 0; k < presses; k++) {
          const up = hype || Math.random() < 0.75;
          await p.locator(up ? '[data-testid=react-up]' : '[data-testid=react-down]').dispatchEvent('pointerdown').catch(() => {});
          up ? stats.ups++ : stats.downs++;
          await sleep(hype ? 230 : 400 + rnd(800));
        }
        return;
      }
    }
    if (g.phase === 'comments' && (await has('[data-testid=comment-input]'))) {
      await sleep(400 + rnd(1500));
      if (!shots.has('phone-comment')) await shot('phone-comment', p);
      await p.fill('[data-testid=comment-input]', COMMENTS[rnd(COMMENTS.length)]).catch(() => {});
      await p.click('[data-testid=comment-ok]').catch(() => {});
      stats.comments++;
      return;
    }
    if (g.phase === 'awardsWrite' && (await has('[data-testid=award-input]'))) {
      await sleep(300 + rnd(1500));
      await p.fill('[data-testid=award-input]', AWARDS[(i + rnd(3)) % AWARDS.length]).catch(() => {});
      const t = p.locator('[data-testid=award-to]');
      await t.nth(rnd(await t.count())).click().catch(() => {});
      if (i === 0) await shot('phone-award', p, 100);
      await p.click('[data-testid=award-ok]').catch(() => {});
      stats.awards++;
    }
  }

  const busy = new Set();
  const deadline = Date.now() + 900_000;
  let last = '';
  let lastSlide = '';
  while (Date.now() < deadline) {
    if (await host.locator('text=Ще раз!').count()) break;
    const g = await host.evaluate(() => window.__gamePublic).catch(() => null);
    if (g) {
      const key = `${g.phase}-${g.talk}`;
      if (key !== last) {
        last = key;
        console.log(`${g.phase} виступ ${g.talk}/${g.totalTalks}${g.title ? ' «' + g.title + '»' : ''}`);
        if (g.phase === 'titles') shot('02-titles', host, 1200);
        if (g.phase === 'pick') shot('03-pick', host, 1200);
        if (g.phase === 'ready') shot('04-ready', host, 1500);
        if (g.phase === 'present') stats.talks++;
        if (g.phase === 'comments') shot('08-comments', host, 1500);
        if (g.phase === 'review') shot(`09-review-${g.talk}`, host, 4500);
        if (g.phase === 'awardsWrite') shot('10-awards-write', host, 1200);
        if (g.phase === 'awardsShow') shot('11-awards-show', host, 4000);
        if (g.phase === 'final') shot('12-final', host, 3500);
      }
      if (g.phase === 'present') {
        const sk = `${g.talk}-${g.slideIndex}`;
        if (sk !== lastSlide) {
          lastSlide = sk;
          stats.kinds[g.slide?.kind] = (stats.kinds[g.slide?.kind] ?? 0) + 1;
          if (g.slide?.kind === 'picture') {
            const pic = g.slide.picture;
            stats.photos.push(pic?.id);
            if (pic?.type !== 'photo' || !pic.credit) errors.push(`слайд-картинка без фото: ${JSON.stringify(pic)}`);
            // Фото справді завантажилося на ТВ?
            host
              .waitForFunction((id) => [...document.images].some((im) => im.src.includes(id) && im.complete && im.naturalWidth > 0), pic.id, { timeout: 8000 })
              .then(() => stats.photosLoaded++)
              .catch(() => errors.push(`фото ${pic.id} не завантажилося на ТВ`));
            if (stats.photos.length <= 4) shot(`05-picture-${stats.photos.length}`, host, 1500);
          }
          if (g.slide?.kind === 'text') shot('06-text', host, 900);
        }
        if (g.boost) {
          if (!shots.has('07-boost')) stats.boosts++;
          shot('07-boost', host, 300);
        }
      }
      phones.forEach((p, i) => {
        if (busy.has(i)) return;
        busy.add(i);
        play(p, i, g)
          .catch((e) => errors.push(`бот ${i}: ${e.message}`))
          .finally(() => busy.delete(i));
      });
    }
    await sleep(250);
  }
  await sleep(1500);
  const finished = await host.locator('text=Ще раз!').count();
  const spoken = await host.evaluate(() => window.__spoken.length);
  const cut = await host.evaluate(() => window.__cut.length);
  const scores = await host.evaluate(() => window.__gamePublic?.results?.map((r) => `${r.total}/${r.assistantPoints} пік ${r.peak}`));
  stats.uniquePhotos = new Set(stats.photos).size;
  stats.photos = stats.photos.length;
  console.log('STATS', JSON.stringify(stats));
  console.log('RESULTS', JSON.stringify(scores));
  console.log('SPOKEN', spoken, 'CUT', cut);
  console.log('FINISHED', finished > 0);
  console.log('ERRORS', errors.length);
  for (const e of errors.slice(0, 15)) console.log(' ', e);
  await browser.close();
  console.log('EXIT', finished && !errors.length ? 0 : 1);
  process.exit(finished && !errors.length ? 0 : 1);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
