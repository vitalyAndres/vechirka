// Альбатрос Западліст: ТВ + телефони, сервер з ALBATROSS=often (прилітає за 8 с і далі кожні 25 с).
// GAME=<ключ з TITLES нижче> — у якій грі чекати пакостей. Скриншоти кількох моментів кожної появи.
// node e2e/albatross.cjs <тека для скриншотів>
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const GAME = process.env.GAME ?? 'sea';
const TITLES = {
  ad: 'Абсурдна реклама', sea: 'Морський бій', quiz: 'Бліц-квіз', words: 'Перегони слів', pinball: 'Пінбол', hooks: 'Руки-гаки',
  bluff: 'Вигадай!', duel: 'Хто смішніше?', hockey: 'Аерохокей', chapaev: 'Чапаєв', alias: 'Австралійський еліас',
  closer: 'Ближче до правди', wisdom: 'Цитати мудрєців', golf: 'Міні-гольф', rap: 'Енімем', emoji: 'Емодзі-кіно',
  manual: 'Абсурдна інструкція', claw: 'Кран-машина', wagon: 'Останній вагон', powerpointer: 'Паверпоінтер', telephone: 'Зіпсований телефон', tanks: 'Танчики', ice: 'Останній на льодині',
  robots: 'Битва роботів', where: 'Де це?', eye: 'На око', blurry: 'Сліпошарий еліас', golem: 'Хто це зліпив?', mafia: 'Мафія', reverse: 'Реверс', danetki: 'Данетки', cities: 'Міста', cross: 'Кросворд-диверсія', slob: 'Розгільдяй', jars: 'Закрутки', sms: 'Повідомлення о третій ночі', curse: 'Матюкальна дуель', noise: 'Що це за звук?', review: 'Відгук на одну ніч', lototron: 'Лототрон', tote: 'Тоталізатор', gradus: 'Градус маразму', plut: 'Пальцеплут', move: 'Переїзд',
};
const COUNT = Number(process.env.COUNT ?? 2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const errors = [];
  const hostCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await mockVoice(hostCtx);
  const host = await hostCtx.newPage();
  host.on('pageerror', (e) => errors.push('host: ' + e.message));
  await host.goto(`${BASE}/host`);
  await host.waitForSelector('text=Заходьте з телефонів');
  const code = await host.locator('[data-testid=room-code]').getAttribute('data-code');
  const phones = [];
  const ids = [];
  for (const n of ['Оля', 'Петро', 'Марта']) {
    const p = await (await browser.newContext({ ...devices['iPhone 13'] })).newPage();
    p.on('pageerror', (e) => errors.push(n + ': ' + e.message));
    p.setDefaultTimeout(2500);
    await p.goto(`${BASE}/?code=${code}`);
    await p.fill('input[autocomplete=nickname]', n);
    await p.click('text=Погнали!');
    await p.waitForSelector('text=Ти в грі!');
    phones.push(p);
  }
  for (let i = 0; i < Number(process.env.BOTS ?? 0); i++) await host.click('[data-testid=add-bot]').then(() => sleep(250));
  if (['sms', 'curse', 'noise', 'review'].includes(GAME)) await phones[0].locator('text=/Режим 18/').click(); // гра лише для дорослих
  await phones[0].click(`text=${TITLES[GAME]}`);
  await phones[0].click('text=Всі в зборі');
  let seen = 0;
  let last = null;
  const t0 = Date.now();
  while (seen < COUNT && Date.now() - t0 < 240_000) {
    const a = await host.evaluate(() => window.__alb).catch(() => null);
    if (a && a.id !== last) {
      last = a.id;
      seen++;
      console.log(`альбатрос #${a.id}: ${a.kind} ${a.el ?? ''} ${a.phone ? 'телефон' : 'ТВ'} ${a.loot ?? ''} | ${a.say ?? ''}`);
      let page = host;
      // Телефон-жертва ставить __alb лише собі — трохи почекаємо на нього
      for (let k = 0; a.phone && page === host && k < 10; k++) {
        for (const p of phones) {
          const pa = await p.evaluate(() => window.__alb).catch(() => null);
          if (pa && pa.id === a.id) page = p;
        }
        if (page === host) await new Promise((r) => setTimeout(r, 30));
      }
      const shots = [900, 1530, 2000, 2600];
      console.log(`  затримка виявлення: ${Date.now() - (a.at ?? Date.now())} мс`);
      const start = a.at ?? Date.now(); // відлік від появи, а не від виявлення
      for (const ms of shots) {
        await sleep(Math.max(0, ms - (Date.now() - start)));
        await page.screenshot({ path: `${S}/alb-${GAME}-${a.id}-${ms}.png` });
      }
      if (a.phone) {
        await sleep(400);
        await host.screenshot({ path: `${S}/alb-${GAME}-${a.id}-tv-loot.png` });
      }
      await sleep(a.phone ? 5500 : 3000);
      await (a.phone ? page : host).screenshot({ path: `${S}/alb-${GAME}-${a.id}-after.png` });
    }
    // Щоб гра йшла: розставити флот / відповідати навмання
    for (const p of phones) {
      await p.locator('[data-ready]').click({ timeout: 80 }).catch(() => {});
    }
    // Щось вписати в поля, щоб Западлісту було що красти (не надсилаючи)
    for (const p of phones) {
      const fields = p.locator('[data-alb="text"]');
      const n = await fields.count().catch(() => 0);
      for (let i = 0; i < n; i++) {
        const f = fields.nth(i);
        if (!(await f.inputValue({ timeout: 200 }).catch(() => 'x'))) await f.fill('Велика червона панда', { timeout: 300 }).catch(() => {});
      }
      // SUBMIT=1 — ще й надсилати написане, щоб гра йшла далі (наприклад, до малювання)
      if (process.env.SUBMIT && n) await p.locator('form button:not([type=button])').last().click({ timeout: 300 }).catch(() => {});
      if (process.env.SUBMIT && (await p.locator('[data-testid=sketchpad]').count().catch(() => 0))) {
        const box = await p.locator('[data-testid=sketchpad]').boundingBox();
        await p.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.5);
        await p.mouse.down();
        await p.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.4, { steps: 5 });
        await p.mouse.up();
      }
      // «На око»: провести лінію, але не фіксувати
      if (GAME === 'eye') {
        const b = await p.locator('[data-testid=eye-board]').boundingBox({ timeout: 200 }).catch(() => null);
        if (b && !(await p.locator('[data-testid=eye-board] g > circle[r="27"]').count())) {
          await p.mouse.move(b.x + b.width * 0.15, b.y + b.height * 0.4);
          await p.mouse.down();
          await p.mouse.move(b.x + b.width * 0.85, b.y + b.height * 0.55, { steps: 5 });
          await p.mouse.up();
        }
      }
      // «Де це?»: поставити мітку, але не фіксувати
      if (GAME === 'where') {
        const b = await p.locator('[data-testid=where-map] canvas').boundingBox({ timeout: 200 }).catch(() => null);
        if (b && !p.__pinned) await p.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
        p.__pinned = !!b;
      }
      // «Ближче до правди»: набрати й надіслати число
      if (GAME === 'closer' && (await p.locator('[data-testid=keypad]').count().catch(() => 0))) {
        if (!(await p.locator('[data-testid=sent]').count())) {
          for (const d of ['1', '2']) await p.click(`[data-key="${d}"]`, { timeout: 300 }).catch(() => {});
          await p.click('[data-testid=send]', { timeout: 300 }).catch(() => {});
        }
      }
      // Енімем: обрати псевдонім і режим читання
      if (GAME === 'rap') {
        await p.click('[data-testid=nick-ok]', { timeout: 100 }).catch(() => {});
        await p.click('[data-testid=facts-ok]', { timeout: 100 }).catch(() => {});
        if (process.env.SUBMIT) await p.click('[data-testid=mode-tts]', { timeout: 100 }).catch(() => {});
      }
      // Емодзі: автор складає ребус
      if (GAME === 'emoji' && (await p.locator('[data-testid=palette] button').count().catch(() => 0))) {
        const draft = await p.locator('[data-testid=draft] button:not([aria-label="Порожньо"])').count();
        if (draft < 3) await p.locator('[data-testid=palette] button').nth(draft * 3).click({ timeout: 300 }).catch(() => {});
        else if (process.env.SUBMIT) await p.click('[data-testid=compose-ok]', { timeout: 300 }).catch(() => {});
      }
    }
    // «Руки-гаки»: щоб альбатросу було що клювати, речі тримають боти — BOTS=3 (HOOKS_LEVELS=piano,sofa)
    await sleep(250);
  }
  console.log('появ:', seen, '| помилки:', errors.length ? errors : 'немає');
  await browser.close();
})();
