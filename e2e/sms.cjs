// «Повідомлення о третій ночі»: ТВ + телефони в кімнаті 18+. Телефони пишуть, підставляють, голосують, вгадують.
// Перевіряє: без 18+ гри в лобі нема, перемикач її показує й ховає; автор не видає себе; нічого не вилазить за екран.
// PLAYERS=3..8, MODE=two|one, THEME=…, CALM=1, SIZE=1920x1080, SHOTS=1, LAZY=1 — один телефон завжди мовчить. Сервер: GAME_SPEED=3.
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const PLAYERS = Number(process.env.PLAYERS) || 3;
const TAG = process.env.TAG ?? 'sms';
const TITLE = 'Повідомлення о третій ночі';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const LINES = [
  'Я сиджу на кухні у вишиванці на голе тіло й чекаю, поки ви це розбачите. Не поспішайте, у мене ще пів пляшки кагору і тости',
  'Дружина прочитала вголос. Тепер вечеряємо мовчки.',
  'Гаразд.',
  'Надсилаю зустрічну пропозицію, але спершу поясніть, до чого там був пилосос і чому він такий радий на фото',
  'Кінь теж у цьому чаті, зважайте.',
  'Прийнято в роботу, відповідь надамо протягом тридцяти робочих днів',
  'Видаліть мій номер. Ні, стривайте. Спершу фото, потім номер.',
  'У вас усе гаразд? А в мене вже ні, і це, відверто кажучи, найкраще за рік',
];

const spill = (page) => page.evaluate(() => {
  const out = [];
  const { innerWidth: W, innerHeight: H } = window;
  const tv = !!document.querySelector('[data-testid=sms]');
  if (tv && document.documentElement.scrollHeight > H + 1) out.push(`сторінка вища на ${document.documentElement.scrollHeight - H}px`);
  if (document.documentElement.scrollWidth > W + 1) out.push(`сторінка ширша на ${document.documentElement.scrollWidth - W}px`);
  const box = document.querySelector('[data-testid=sms]')?.getBoundingClientRect();
  for (const e of document.querySelectorAll('.nc *')) {
    if (e.closest('.nc-phone') || e.closest('svg') || e.children.length || !e.textContent.trim()) continue;
    const r = e.getBoundingClientRect();
    if (!r.width) continue;
    if (r.right > W + 2 || r.left < -2 || (box && r.bottom > box.bottom + 2)) out.push(`«${e.textContent.trim().slice(0, 30)}» до ${Math.round(r.right)},${Math.round(r.bottom)}`);
  }
  // Сусідні блоки сцени не налазять один на одного
  for (const e of document.querySelectorAll('[data-testid=sms-drafts]')) if (e.scrollHeight > e.clientHeight + 2) out.push(`чернетки не вміщаються на ${e.scrollHeight - e.clientHeight}px`);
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
  if (await inLobby(vip)) errors.push('без 18+ гру видно на телефоні');
  await adult.click();
  await vip.locator(`text=${TITLE}`).first().click();
  await sleep(900);
  if (process.env.SHOTS) await Promise.all([host.screenshot({ path: `${S}/${TAG}-lobby.png` }), vip.screenshot({ path: `${S}/${TAG}-lobby-p.png` })]);
  if (!(await inLobby(host))) errors.push('з 18+ гри не видно на ТВ');
  // Вимкнули 18+ — обрана гра зникає; вмикаємо знову
  await vip.locator('text=/Режим 18/').first().click();
  await sleep(700);
  if ((await inLobby(vip)) || (await inLobby(host))) errors.push('18+ вимкнено, а гра лишилась у лобі');
  await vip.locator('text=/Режим 18/').first().click();
  await vip.locator(`text=${TITLE}`).first().click();
  await vip.click(`[data-testid=mode-${process.env.MODE ?? 'two'}]`);
  await vip.click('text=Всі в зборі');

  const pub = () => host.evaluate(() => window.__gamePublic).catch(() => null);
  const log = {};
  const bump = (k) => (log[k] = (log[k] ?? 0) + 1);
  let done = false;
  const drivers = phones.map(async (p, i) => {
    let frame = '';
    while (!done) {
      try {
        const quiet = { timeout: 500 };
        // Для знімків даємо екранам голосування й вгадування постояти
        if (process.env.SHOTS && i === 0 && (await p.locator('[data-testid=sms-pick], [data-testid=sms-guess]').count())) await sleep(1500);
        if (await p.locator('[data-testid=sms-input]').count()) {
          if (!(process.env.LAZY && i === 1)) {
            const g = await pub();
            await p.fill('[data-testid=sms-input]', LINES[(i + (g?.turn ?? 0)) % LINES.length], quiet);
            if (process.env.SHOTS && !log.draft) { bump('draft'); await p.screenshot({ path: `${S}/${TAG}-write-p.png` }); }
            await p.click('[data-testid=sms-send]', quiet);
            bump('text');
          }
        } else if (await p.locator('[data-testid=sms-frame]').count()) {
          const g = await pub();
          const key = `${g?.chat}-${g?.turn}`;
          if (frame !== key) { frame = key; await p.locator('[data-testid=sms-frame]').nth(i % (PLAYERS - 1)).click(quiet); bump('frame'); }
        } else if ((await p.locator('[data-testid=sms-pick]').count()) && !(await p.locator('[data-draft][data-on=true]').count())) {
          const b = p.locator('[data-draft]:enabled');
          await b.nth(Math.floor(Math.random() * (await b.count()))).click(quiet);
          bump('vote');
        } else if ((await p.locator('[data-testid=sms-suspect]').count()) && !(await p.locator('[data-testid=sms-suspect][data-on=true]').count())) {
          await p.locator('[data-testid=sms-suspect]').nth(Math.floor(Math.random() * (PLAYERS - 1))).click(quiet);
          bump('guess');
        } else if (await p.locator('[data-testid=hall-laugh]:enabled').count()) { await p.locator('[data-testid=hall-laugh]').click(quiet); bump('laugh'); }
      } catch { /* фаза змінилась під пальцем */ }
      await sleep(250);
    }
  });
  const seen = new Set();
  const deadline = Date.now() + (Number(process.env.LIMIT) || 400) * 1000;
  let last = null;
  while (Date.now() < deadline) {
    const g = await pub();
    if (!g) { await sleep(150); continue; }
    last = g;
    if (g.phase === 'guess' && JSON.stringify([g.messages, g.drafts, g.reveal]).match(/"author":"/)) {
      const open = g.messages.at(-1).author || g.drafts.some((d) => d.author);
      if (open) errors.push('автора видно до викриття');
    }
    const key = `${g.chat}-${g.phase}-${g.phase === 'read' ? Math.floor((Date.now() / 6000) % 100) : g.turn}`;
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
  console.log(TAG, JSON.stringify(log), '| нагороди:', last?.awards?.map((a) => a.title).join(', '));
  if (process.env.SPOKEN) for (const l of spoken) console.log('  ', l);
  if (last?.phase !== 'final') errors.push('гра не дійшла до фіналу');
  for (const k of ['text', 'vote', 'guess', 'frame']) if (!log[k]) errors.push(`телефони не робили: ${k}`);
  console.log('Помилки:', errors.length ? errors : 'немає');
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
