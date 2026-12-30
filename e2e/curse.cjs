// «Матюкальна дуель»: ТВ + телефони в кімнаті 18+. Телефони здають компромат, підкидають слово, пишуть прокляття,
// тримають капелюх, дмухають, відгавкуються, шепочуть, малюють руни, кидають динаміт і голосують.
// Перевіряє, що нічого не вилазить за край, що все прозвучало і що всі доходять до фіналу.
// PLAYERS=3..8, MODE=three|quick|bomb|magic, THEME=…, CALM=1, SIZE=1920x1080, SHOTS=1, LAZY=1 — один телефон мовчить, LONG=1 — найдовші тексти,
// SPOKEN=1 — що сказав ведучий. Сервер: GAME_SPEED=3.
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const PLAYERS = Number(process.env.PLAYERS) || 3;
const TAG = process.env.TAG ?? 'curse';
const TITLE = 'Матюкальна дуель';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const spill = (page) => page.evaluate(() => {
  const out = [];
  const { innerWidth: W, innerHeight: H } = window;
  const tv = !!document.querySelector('[data-testid=curse]');
  if (tv && document.documentElement.scrollHeight > H + 1) out.push(`сторінка вища на ${document.documentElement.scrollHeight - H}px`);
  if (document.documentElement.scrollWidth > W + 1) out.push(`сторінка ширша на ${document.documentElement.scrollWidth - W}px`);
  const box = document.querySelector('[data-testid=curse]')?.getBoundingClientRect();
  for (const e of document.querySelectorAll('.cu *')) {
    if (e.closest('svg') || e.children.length || !e.textContent.trim()) continue;
    const r = e.getBoundingClientRect();
    if (!r.width) continue;
    if (r.right > W + 2 || r.left < -2 || (box && r.bottom > box.bottom - 4)) out.push(`«${e.textContent.trim().slice(0, 30)}» до ${Math.round(r.right)},${Math.round(r.bottom)}`);
  }
  // Картки не налазять на дуелянтів і не ховаються під край сцени
  for (const e of document.querySelectorAll('[data-testid=curse] .cu-card, [data-testid=curse] .cu-title')) {
    const r = e.getBoundingClientRect();
    if (box && (r.bottom > box.bottom + 1 || r.top < box.top - 1)) out.push(`картка за краєм сцени: «${e.textContent.trim().slice(0, 30)}» ${Math.round(r.top)}–${Math.round(r.bottom)}`);
  }
  return [...new Set(out)].slice(0, 4);
}).catch(() => []);

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const init = (t) => localStorage.setItem('vk.theme', t);
  const calm = process.env.CALM ? { reducedMotion: 'reduce' } : {};
  const [width, height] = (process.env.SIZE ?? '1280x720').split('x').map(Number);
  const hostCtx = await browser.newContext({ viewport: { width, height }, ...calm });
  if (process.env.THEME) await hostCtx.addInitScript(init, process.env.THEME);
  await mockVoice(hostCtx);
  const host = await hostCtx.newPage();
  // Причину React ховає в cause
  await host.addInitScript(() => addEventListener('error', (e) => e.error?.cause && console.error('cause: ' + e.error.cause.stack?.slice(0, 700))));
  host.on('console', (m) => m.text().startsWith('cause') && console.log(m.text()));
  host.on('pageerror', (e) => errors.push('host: ' + e.message));
  await host.goto(`${BASE}/host`);
  await host.waitForSelector('text=Заходьте з телефонів');
  const code = await host.locator('[data-testid=room-code]').getAttribute('data-code');
  const join = async (n, i) => {
    const small = i % 2 ? { viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : devices['iPhone 13'];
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
  const names = ['Оля', 'Петро', 'Марта', 'Ярема', 'Бабуся Галя', 'Зорян', 'Квітка', 'Довгоіменний Ко'].slice(0, PLAYERS);
  const phones = [await join(names[0], 0)];
  phones.push(...(await Promise.all(names.slice(1).map((n, i) => join(n, i + 1)))));
  const vip = phones[0];
  const inLobby = async (p) => p.locator(`text=${TITLE}`).count();
  const adult = vip.locator('text=/Режим 18/').first();
  await adult.click();
  await vip.locator(`text=${TITLE}`).first().click();
  await vip.click(`[data-testid=mode-${process.env.MODE ?? 'three'}]`);
  await vip.click('text=Всі в зборі');

  const pub = () => host.evaluate(() => window.__gamePublic).catch(() => null);
  const log = {};
  const bump = (k) => (log[k] = (log[k] ?? 0) + 1);
  let done = false;
  const MODE = process.env.MODE ?? 'three';
  const LONG = !!process.env.LONG;
  // На кожну літеру динаміту
  const BARK = { б: 'борсук', в: 'виродок', г: 'гузно', д: 'дупа', ж: 'жлоб', з: 'зараза', к: 'корито', л: 'лантух', м: 'мурло', н: 'наволоч', о: 'одоробло', п: 'пердун', р: 'рило', с: 'сволота', т: 'тарган', у: 'упир', х: 'хамло', ц: 'цап', ч: 'чудило', ш: 'шмаркач' };
  const TAIL = ['смердючий', 'з третього поверху', 'у бабусиних рейтузах', 'без печатки', 'облізлий', 'на підборах', 'під майонезом'];
  const WHO = ['старе корито з-під учорашнього борщу', 'гузно на батарейках', 'лантух із претензіями', 'опудало в краватці'];
  const WISH = ['тобі сусід свердлив до сьомого коліна й підспівував', 'твоя капуста кисла швидше за тебе', 'тебе гуси проводжали до самої маршрутки', 'тобі шкарпетки мокли в суху погоду'];
  const DIRT = ['хропе так, що просинаються сусіди', 'колекція чужих ложок', 'співає в душі фальцетом', 'позичає і не вертає'];
  const full = (t, n) => (LONG ? (t + ' ' + 'і ще отак по саму маківку з присвистом та приспівом до ранку').slice(0, n) : t);
  let barks = 0;
  const drivers = phones.map(async (p, i) => {
    const quiet = { timeout: 500 };
    const has = (id) => p.locator(`[data-testid=${id}]`).count();
    const lazy = process.env.LAZY && i === 1;
    const shot = async (k) => {
      if (!process.env.SHOTS || log[`shot-${k}-${i % 2}`]) return;
      log[`shot-${k}-${i % 2}`] = 1;
      await p.screenshot({ path: `${S}/${TAG}-ph${i % 2}-${k}.png`, fullPage: true });
    };
    while (!done) {
      try {
        if (lazy) await sleep(500);
        else if (await has('curse-dirt')) {
          for (let k = 0; k < 2; k++) await p.locator('[data-testid=dirt-input]').nth(k).fill(full(DIRT[(i + k) % 4], 60), quiet);
          await shot('dirt');
          await p.click('[data-testid=dirt-done]', quiet);
          bump('dirt');
        } else if (await has('poison-input')) {
          await p.fill('[data-testid=poison-input]', ['кабачок', 'теща', 'вантуз', 'пельмень'][i % 4], quiet);
          await shot('poison');
          await p.click('[data-testid=poison-go]', quiet);
          bump('poison');
        } else if (await has('curse-write')) {
          await shot('empty');
          const must = await p.locator('.cu-check').first().textContent(quiet);
          const word = must.match(/слово «(.+)»/)?.[1] ?? '';
          if (await has('curse-spell')) await p.fill('[data-testid=curse-spell]', 'квакус максимус', quiet);
          if (i % 4 === 3) await p.click('[data-testid=spark-who]', quiet);
          else await p.fill('[data-testid=curse-who]', full(WHO[i % 4], 70 - word.length - 4) + (word && i % 2 ? ` і ${word}` : ''), quiet);
          await p.fill('[data-testid=curse-wish]', full(WISH[i % 4], 90 - word.length - 4) + (word && !(i % 2 && i % 4 !== 3) ? ` і ${word}` : ''), quiet);
          await p.locator('.cu-ph .cu-word').nth(i % 4).click(quiet);
          await shot('write');
          await p.click('[data-testid=curse-go]', quiet);
          await p.waitForSelector('[data-testid=curse-ready]', { timeout: 2000 });
          bump('curse');
        } else if (await has('curse-blow')) {
          await shot('blow');
          if (await p.locator('[data-testid=curse-gust]:enabled').count()) { await p.locator('[data-testid=curse-gust]').click(quiet); bump('gust'); }
        } else if (await has('curse-keep')) {
          await shot('keep');
          if (await p.locator('[data-testid=curse-hat][data-lost=true]').count()) { if (!log[`hat-${i}`]) { log[`hat-${i}`] = 1; bump('hat'); } }
        } else if (await has('snap-input')) {
          if (process.env.SHOTS && !log[`shot-snap-${i % 2}`]) await sleep(1800);
          if (await p.locator('[data-testid=take-whisper]').count()) { await p.locator('[data-testid=take-whisper]').first().click(quiet); bump('taken'); }
          else await p.fill('[data-testid=snap-input]', full('Гарно сказано. Хто тобі писав, холодильник?', 90), quiet);
          await sleep(500);
          await shot('snap');
          await p.click('[data-testid=snap-go]', quiet);
          bump('snap');
        } else if (await has('whisper-input')) {
          await p.fill('[data-testid=whisper-input]', full('Мій вантуз переконливіший', 60), quiet);
          await shot('whisper');
          await p.click('[data-testid=whisper-go]', quiet);
          bump('whisper');
        } else if (await has('curse-rune')) {
          await shot('rune');
          const pad = p.locator('[data-testid=curse-rune]');
          const box = await pad.boundingBox(quiet);
          const path = (await pad.locator('path').first().getAttribute('d', quiet)).match(/[\d.]+ [\d.]+/g).map((x) => x.split(' ').map(Number));
          const at = ([x, y]) => [box.x + (x / 100) * box.width, box.y + (y / 100) * box.height];
          await p.mouse.move(...at(path[0]));
          await p.mouse.down();
          for (const q of path.slice(1)) await p.mouse.move(...at(q), { steps: 2 });
          await p.mouse.up();
          bump('rune');
        } else if (await has('cheer')) {
          await shot('cheer');
          await p.locator('[data-testid=cheer]').nth(i % 2).click(quiet);
          bump('cheer');
        } else if (await has('curse-bomb')) {
          if (await p.locator('[data-testid=curse-bomb][data-mine=true]').count()) {
            await sleep(process.env.SHOTS ? 900 : 300);
            const l = await p.locator('[data-testid=curse-letter]').getAttribute('data-letter', quiet);
            // Слово не повторюється: кожна лайка має свій хвіст, а основа — номер кола
            const n = (await pub())?.bomb?.lines.length ?? 0;
            const w = BARK[l] + (n > 12 ? 'яка' : '');
            await p.fill('[data-testid=bomb-input]', full(`${w} ${TAIL[barks++ % TAIL.length]}`, 50), quiet);
            await shot('bomb');
            await p.click('[data-testid=bomb-go]', quiet);
            bump('bark');
            await sleep(400);
            if (await p.locator('[data-testid=curse-bomb][data-mine=true]').count()) { await p.click('[data-testid=bomb-letter]', quiet); bump('letter'); }
          } else await shot('bomb-wait');
        } else if (await has('curse-crowd')) {
          if (await p.locator('[data-testid=react-good]:enabled').count()) {
            await shot('crowd');
            if (Math.random() < 0.85) { await p.locator('[data-testid=react-good]:enabled').first().click(quiet); bump('good'); }
            else { await p.locator('[data-testid=react-bad]:enabled').first().click(quiet); bump('bad'); }
          } else if (Math.random() < 0.05) { await p.locator('[data-testid=curse-gas]:enabled').click(quiet); bump('gas'); }
        } else if ((await has('curse-pick')) && !(await p.locator('[data-testid=curse-pick][data-on=true]').count())) {
          if (process.env.SHOTS) await sleep(700);
          await p.locator('[data-testid=curse-pick]').nth(Math.floor(Math.random() * 2)).click(quiet);
          await shot('vote');
          bump('vote');
        } else if (await p.locator('[data-testid=hall-laugh]:enabled').count()) { await p.locator('[data-testid=hall-laugh]').click(quiet); bump('laugh'); }
      } catch { /* фаза змінилась під пальцем */ }
      await sleep(200);
    }
  });
  const seen = new Set();
  const deadline = Date.now() + (Number(process.env.LIMIT) || 400) * 1000;
  let last = null;
  while (Date.now() < deadline) {
    const g = await pub();
    if (!g) { await sleep(150); continue; }
    last = g;
    const key = `${g.round}-${g.phase}-${['fight', 'snap', 'echo', 'clash', 'bomb', 'vote', 'fall'].includes(g.phase) ? g.duel : ''}${['fight', 'clash', 'bomb', 'echo'].includes(g.phase) ? '-' + Math.floor((Date.now() / 2500) % 100) : ''}`;
    if (!seen.has(key)) {
      seen.add(key);
      await sleep(g.phase === 'intro' ? 5200 / (Number(process.env.SPEED) || 1) + 2200 : 900);
      if ((await pub())?.phase === g.phase) {
        const n = String(seen.size).padStart(2, '0');
        if (process.env.SHOTS) await Promise.all([host.screenshot({ path: `${S}/${TAG}-${n}-${g.phase}.png` }), phones[1].screenshot({ path: `${S}/${TAG}-${n}-${g.phase}-q.png` })]);
        if (g.phase !== 'final') for (const [who, page] of [['ТВ', host], ['тел 1', phones[0]], ['тел 2', phones[1]]]) for (const s of (await spill(page)).length ? (await sleep(500), (await pub())?.phase === g.phase ? await spill(page) : []) : []) errors.push(`${who}, ${key}: ${s}`);
      }
    }
    if (g.phase === 'final') break;
    await sleep(100);
  }
  done = true;
  await Promise.all(drivers);
  const spoken = await host.evaluate(() => window.__spoken).catch(() => []);
  console.log(TAG, JSON.stringify(Object.fromEntries(Object.entries(log).filter(([k]) => !/^(shot|hat-)/.test(k)))), '| нагороди:', last?.awards?.map((a) => a.title).join(', '));
  if (process.env.SPOKEN) for (const l of spoken) console.log('  ', l);
  if (last?.phase !== 'final') errors.push('гра не дійшла до фіналу');
  const must = MODE === 'bomb' ? ['bark', 'good'] : MODE === 'magic' ? ['dirt', 'curse', 'poison', 'rune', 'vote', 'bark'] : MODE === 'quick' ? ['dirt', 'curse', 'poison', 'snap', 'vote', 'bark'] : ['dirt', 'curse', 'poison', 'snap', 'whisper', 'vote', 'bark'];
  for (const k of must) if (!log[k]) errors.push(`телефони не робили: ${k}`);
  console.log('Помилки:', errors.length ? errors : 'немає');
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
