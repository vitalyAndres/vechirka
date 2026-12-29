// «Паверпоінтер»: ТВ + телефони. Телефони пишуть теми й факти, виступають, підсовують слайди, малюють маркером, плескають,
// ловлять спікера на слові, пишуть відгуки й дипломи. Перевіряє верстку на кожному слайді.
// PLAYERS=2..6, BOTS=0..6 (разом 3–8), MODE=main|photos|short, ADULT=1, THEME=paper|graphite|…, CALM=1, W=1920 H=1080, SHOTS=1.
// Сервер: GAME_SPEED=2.5 INTRO_HOLD=off — швидка підготовка, самі доповіді не пришвидшуються.
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const PLAYERS = Number(process.env.PLAYERS) || 3;
const BOTS = Number(process.env.BOTS ?? 1);
const TAG = process.env.TAG ?? 'pp';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const T = { timeout: 700 };

const spill = (p) => p.evaluate(() => {
  const out = [];
  const { innerWidth: W, innerHeight: H } = window;
  if (document.documentElement.scrollHeight > H + 1) out.push(`сторінка вища на ${document.documentElement.scrollHeight - H}px`);
  for (const e of document.querySelectorAll('main *, [data-testid]')) {
    const r = e.getBoundingClientRect();
    if (!r.width || !r.height || getComputedStyle(e).position === 'fixed') continue;
    if (e.children.length || !e.textContent.trim()) { if (e.tagName !== 'BUTTON') continue; }
    if (r.right > W + 2 || r.left < -2 || r.bottom > H + 2) out.push(`«${e.textContent.trim().slice(0, 30)}» ${Math.round(r.left)},${Math.round(r.top)}–${Math.round(r.right)},${Math.round(r.bottom)}`);
  }
  // Вікно на полотні й сам слайд: текст не має вилазити за рамку
  for (const [box, inner] of [['.pw-win', '.pw-win > :last-child *'], ['.pw-paper', '.pw-center *, .pw-chart text']]) {
    for (const w of document.querySelectorAll(box)) {
      const b = w.getBoundingClientRect();
      const top = b.top + (w.querySelector('.pw-winbar')?.getBoundingClientRect().height ?? 0);
      if (getComputedStyle(w.closest('.pw-screen') ?? w).display === 'none' || b.width < 200) continue;
      for (const e of document.querySelectorAll(inner)) {
        if (!w.contains(e) || !e.textContent.trim() || (e.children.length && e.tagName !== 'text')) continue;
        const r = e.getBoundingClientRect();
        if (r.top < top - 2 || r.bottom > b.bottom + 2 || r.left < b.left - 2 || r.right > b.right + 2) out.push(`за рамкою: «${e.textContent.trim().slice(0, 40)}»`);
      }
    }
  }
  return [...new Set(out)].slice(0, 4);
}).catch(() => []);

const has = (p, id) => p.locator(`[data-testid=${id}]`).count().catch(() => 0);
const any = (list) => list[Math.floor(Math.random() * list.length)];
const FILLS = ['купити лебедя', 'холодна гречка', 'сором', 'дуже довгий подовжувач для дачі у селі', 'мій колишній кіт', 'нічого не чіпати', 'тітка Люба', 'мокрий светр'];
const COMMENTS = ['Дуже переконливо, продаю квартиру', 'Нічого не зрозуміло, але красиво. Прошу надіслати презентацію моїй бабусі', 'Спікер зник, а сором лишився', 'Дайте ще той слайд з діаграмою'];
const photo = `${__dirname}/../apps/server/assets/pp-images/`;
const PHOTOS = require('fs').readdirSync(photo).filter((f) => /\.jpe?g$/.test(f)).slice(0, 9).map((f) => photo + f);

/** Один крок телефона: що на екрані, те й тиснемо */
async function drive(p, log, i) {
  const tap = (id, n = 0) => p.locator(`[data-testid=${id}]:enabled`).nth(n).click(T).then(() => (log[id] = (log[id] ?? 0) + 1));
  if (await has(p, 'pp-photo-send')) {
    if (i === 2) return tap('pp-photo-done');
    await p.setInputFiles('[data-testid=where-file]', any(PHOTOS));
    await p.locator('[data-testid=pp-photo-send]:enabled').click({ timeout: 3000 }).then(() => (log['pp-photo-send'] = (log['pp-photo-send'] ?? 0) + 1));
    return sleep(600);
  }
  if (await has(p, 'pp-fill')) {
    await sleep(500);
    await p.fill('[data-testid=pp-fill]', any(FILLS), T);
    await p.click('text=Записати', T);
    return sleep(300);
  }
  if (await has(p, 'pp-topic')) return sleep(1500).then(() => tap('pp-topic', any([0, 1, 2])));
  if (await has(p, 'pp-next')) {
    // Спікер говорить кілька секунд, бере підказку й раз на виступ користується хитрощами
    await sleep(2600);
    if (Math.random() < 0.3) await tap('pp-cue').catch(() => {});
    if (Math.random() < 0.35) await tap(any(['pp-toss', 'pp-break'])).catch(() => {});
    await sleep(900);
    return tap('pp-next');
  }
  if (await has(p, 'pp-option')) return sleep(900).then(() => tap('pp-option', any([0, 1, 2])));
  if (await has(p, 'pp-marker')) {
    if (Math.random() < 0.5) await tap('pp-sound', any([0, 1, 2, 3, 4, 5])).catch(() => {});
    const b = await p.locator('[data-testid=pp-marker]').boundingBox(T);
    const [x, y, r] = [b.x + b.width * (0.3 + Math.random() * 0.4), b.y + b.height * 0.5, 22];
    await p.mouse.move(x + r, y);
    await p.mouse.down();
    for (let k = 1; k <= 14; k++) await p.mouse.move(x + r * Math.cos(k / 2.2), y + r * Math.sin(k / 2.2)), await sleep(25);
    await p.mouse.up();
    log.ink = (log.ink ?? 0) + 1;
    return sleep(900);
  }
  if (await has(p, 'pp-ask-input')) {
    await p.fill('[data-testid=pp-ask-input]', 'А хто за все це заплатить і чи можна вийти?', T);
    return tap('pp-ask-send');
  }
  if (await has(p, 'pp-up')) {
    const r = Math.random();
    if (r < 0.04) return tap('pp-ask').catch(() => {});
    if (r < 0.08) return tap('pp-heard-btn', any([0, 1, 2])).catch(() => {});
    if (r < 0.1) return tap('pp-stand').catch(() => {});
    await tap(Math.random() < 0.85 ? 'pp-up' : 'pp-down');
    return sleep(260);
  }
  if (await has(p, 'pp-hunch')) {
    if ((await p.locator('[data-testid=pp-hunch][aria-pressed=true]').count()) >= 3) return sleep(300);
    return tap('pp-hunch', Math.floor(Math.random() * 6));
  }
  if (await has(p, 'pp-protest')) return sleep(900).then(() => tap('pp-protest'));
  if (await has(p, 'pp-comment')) {
    await sleep(900);
    await p.fill('[data-testid=pp-comment]', any(COMMENTS), T);
    return p.click('text=Здати відгук', T).then(() => (log.comment = (log.comment ?? 0) + 1));
  }
  if (await has(p, 'pp-favourite')) return sleep(1800).then(() => tap('pp-favourite'));
  if (await has(p, 'pp-award-name')) {
    await sleep(900);
    await p.fill('[data-testid=pp-award-name]', any(['За впевненість без підстав', 'Найдовша пауза', 'Гран-прі за лебедя і його друзів у залі']), T);
    await p.locator('[data-testid=pp-award-to]').first().click(T);
    return tap('pp-award-send');
  }
  return sleep(150);
}

(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const errors = [];
  const init = (t) => localStorage.setItem('vk.theme', t);
  const calm = process.env.CALM ? { reducedMotion: 'reduce' } : {};
  const hostCtx = await browser.newContext({ viewport: { width: Number(process.env.W ?? 1280), height: Number(process.env.H ?? 720) }, deviceScaleFactor: 1, ...calm });
  if (process.env.THEME) await hostCtx.addInitScript(init, process.env.THEME);
  await mockVoice(hostCtx);
  const host = await hostCtx.newPage();
  host.on('pageerror', (e) => errors.push('host: ' + e.message));
  await host.goto(`${BASE}/host`);
  await host.waitForSelector('text=Заходьте з телефонів');
  await host.mouse.click(5, 5);
  const code = await host.locator('[data-testid=room-code]').getAttribute('data-code');
  const join = async (n, i) => {
    const small = i % 2 ? devices['iPhone 13'] : { viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
    const ctx = await browser.newContext({ ...small, ...calm });
    if (process.env.THEME) await ctx.addInitScript(init, process.env.THEME);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(n + ': ' + e.message));
    await p.goto(`${BASE}/?code=${code}`);
    await p.fill('input[autocomplete=nickname]', n);
    await p.click('text=Погнали!');
    await p.waitForSelector('text=Ти в грі!');
    return p;
  };
  const names = ['Оля', 'Бабуся Галя', 'Довгоіменний Ко', 'Ярема', 'Марта', 'Зорян'].slice(0, PLAYERS);
  const phones = [];
  for (const [i, n] of names.entries()) phones.push(await join(n, i));
  for (let i = 0; i < BOTS; i++) await host.click('[data-testid=add-bot]').then(() => sleep(200));
  if (process.env.SHOTS) await host.screenshot({ path: `${S}/${TAG}-00-лобі.png` });
  if (process.env.ADULT) await phones[0].locator('text=/Режим 18/').first().click().catch(() => errors.push('немає перемикача 18+'));
  await phones[0].locator('text=Паверпоінтер').first().click();
  await phones[0].click(`[data-testid=mode-${process.env.MODE ?? 'main'}]`);
  await phones[0].click('text=Всі в зборі');

  const pub = () => host.evaluate(() => window.__gamePublic).catch(() => null);
  while (!(await pub())?.order) await sleep(100);
  let done = false;
  const log = {};
  const drivers = phones.map(async (p, i) => {
    while (!done) await drive(p, log, i).catch(() => sleep(150));
  });
  const seen = new Set();
  const deadline = Date.now() + (Number(process.env.LIMIT) || 400) * 1000;
  while (Date.now() < deadline) {
    const g = await pub();
    if (!g) { await sleep(200); continue; }
    const live = g.phase === 'present' || g.phase === 'relay';
    const key = `${g.talk}-${g.phase}${live ? `-${g.slideIndex}-${g.slide?.kind}-${g.look}` : ''}${g.glitch ? '-glitch' : g.spot ? '-spot' : ''}`;
    if (!seen.has(key)) {
      seen.add(key);
      await sleep(live ? 1500 : g.phase === 'final' ? 4300 : g.phase === 'awardsShow' ? 800 : 1500);
      const n = String(seen.size).padStart(3, '0');
      if (process.env.SHOTS) {
        await host.screenshot({ path: `${S}/${TAG}-${n}-${key}.png` });
        await Promise.all(phones.slice(0, 3).map((p, i) => p.screenshot({ path: `${S}/${TAG}-${n}-${key}-p${i}.png` })));
      }
      if (g.phase === 'awardsShow' && process.env.SHOTS) {
        await sleep(((g.best ? 5500 : 0) + g.awards.length * 3500) / (Number(process.env.SPEED) || 1));
        await host.screenshot({ path: `${S}/${TAG}-${n}-${key}-all.png` });
      }
      // Звіряємо лише те, що стоїть: фаза могла змінитися, поки знімали
      for (const [who, page] of [['ТВ', host], ...(g.phase === 'final' ? [] : phones).slice(0, 4).map((p, i) => [`телефон ${i + 1}`, p])])
        for (const s of await spill(page)) if ((await pub())?.phase === g.phase) errors.push(`${who}, ${key}: ${s}`);
    }
    if (g.phase === 'final') break;
    await sleep(60);
  }
  done = true;
  await Promise.all(drivers);
  const last = await pub();
  if (last?.phase !== 'final') errors.push(`гра не дійшла до фіналу: ${last?.phase}`);
  console.log(TAG, last?.results?.map((r) => `${r.avg}/${r.peak}: ${r.total}`).join('; '), '|', JSON.stringify(log), '| нагороди:', last?.awards?.length);
  for (const k of ['pp-next', 'pp-option', 'ink', 'pp-up', 'comment', 'pp-award-send']) if (!log[k]) errors.push(`телефони жодного разу: ${k}`);
  console.log('Помилки:', errors.length ? [...new Set(errors)] : 'немає');
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
