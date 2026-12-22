// «Чапаєв»: ТВ + телефони. Бот на телефоні тягне свою шашку «від» найближчої чужої і відпускає.
// Кількість гравців: PLAYERS=2 (дуель) або 3–8. Сервер краще запускати з GAME_SPEED=2,
// а щоб побачити всі фішечки — з CHAPAEV_TWISTS=ice,mirror,bomb,wind,weak,golden,target.
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const { padShoot, hostState } = require('./padBot.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const N = Number(process.env.PLAYERS ?? 3);
const TAG = N === 2 ? 'duo' : 'ffa';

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

  const names = ['Оля', 'Петро', 'Марта', 'Іван', 'Соня', 'Тарас', 'Ліна', 'Богдан'].slice(0, N);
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
  await phones[0].click('text=Чапаєв');
  await phones[0].click('text=Всі в зборі');
  await host.waitForSelector('text=Чапаєв');
  await host.waitForTimeout(1200);
  await host.screenshot({ path: `${S}/chapaev-${TAG}-01-intro.png` });
  await phones[1].screenshot({ path: `${S}/chapaev-${TAG}-01-phone-intro.png` });
  await host.waitForSelector('text=Раунд 1', { timeout: 15000 });
  await host.waitForTimeout(700);
  await host.screenshot({ path: `${S}/chapaev-${TAG}-02-round.png` });

  let shots = 0;
  let shotsShown = false;
  let resultShown = false;
  let roundEnds = 0;
  let bonuses = 0;
  let volleys = 0;
  const twists = new Set();
  const deadline = Date.now() + 600_000;
  while (Date.now() < deadline) {
    if (await host.locator('text=Ще раз!').count()) break;
    if (!roundEnds && (await host.locator('text=/виграє раунд!|^Нічия$/').count())) {
      roundEnds++;
      await host.waitForTimeout(500);
      await host.screenshot({ path: `${S}/chapaev-${TAG}-06-round-end.png` });
    }
    if (!resultShown && (await host.locator('text=/збиває шашку|дуплет/').count())) {
      resultShown = true;
      await host.screenshot({ path: `${S}/chapaev-${TAG}-05-result.png` });
    }
    const card = host.locator('h2.text-sun');
    if ((await host.locator('text=/Підлянка!|Фішечка!/').count()) && (await card.count())) {
      const title = (await card.first().innerText({ timeout: 150 }).catch(() => '')).trim();
      if (title && !twists.has(title)) {
        twists.add(title);
        await host.waitForTimeout(900);
        await host.screenshot({ path: `${S}/chapaev-${TAG}-tw-${twists.size}.png` });
        if (twists.size === 1) await phones[0].screenshot({ path: `${S}/chapaev-${TAG}-tw-phone.png` });
      }
    }
    let shooter = null;
    for (const p of phones) if (await p.locator('[data-disc-btn]:not([disabled])').count()) shooter = p;
    const g = await hostState(host);
    const volley = g?.phase === 'volley';
    if (volley && !volleys++) {
      await host.waitForTimeout(300);
      await host.screenshot({ path: `${S}/chapaev-${TAG}-09-volley.png` });
      if (shooter) await shooter.screenshot({ path: `${S}/chapaev-${TAG}-09-phone-volley.png` });
    }
    if (!shooter || !g || (g.phase !== 'aim' && !volley)) {
      await host.waitForTimeout(150);
      continue;
    }
    if (g.bonus) {
      bonuses++;
      if (bonuses === 1) {
        await host.waitForTimeout(300);
        await host.screenshot({ path: `${S}/chapaev-${TAG}-08-bonus.png` });
        await shooter.screenshot({ path: `${S}/chapaev-${TAG}-08-phone-bonus.png` });
      }
    }
    const me = await shooter.locator('[data-player]').getAttribute('data-player');
    const mine = g.discs.filter((d) => d.alive && d.owner === me);
    const theirs = g.discs.filter((d) => d.alive && d.owner !== me);
    if (!mine.length || !theirs.length) {
      await host.waitForTimeout(150);
      continue;
    }
    let best = null;
    for (const m of mine)
      for (const t of theirs) {
        const d = Math.hypot(t.x - m.x, t.y - m.y);
        if (!best || d < best.d) best = { d, m, t };
      }
    await shooter.click(`[data-disc-btn="${best.m.id}"]`);
    await shooter.waitForTimeout(120);
    // «Задом наперед»: сервер розверне — цілимось навпаки
    const flip = g.twist?.kind === 'mirror' ? -1 : 1;
    const jitter = (Math.random() - 0.5) * 0.12;
    const dx = (flip * (best.t.x - best.m.x)) / best.d;
    const dy = (flip * (best.t.y - best.m.y)) / best.d;
    const dir = { x: dx * Math.cos(jitter) - dy * Math.sin(jitter), y: dx * Math.sin(jitter) + dy * Math.cos(jitter) };
    // WEAK=1: другий гравець б'є кволо й навмання — щоб відставати й отримати «Друге дихання»
    const weak = process.env.WEAK && shooter === phones[1] && !bonuses;
    if (weak) {
      const a = Math.random() * Math.PI * 2;
      dir.x = Math.cos(a);
      dir.y = Math.sin(a);
    }
    await padShoot(shooter, dir, weak ? 0.15 : 0.75 + Math.random() * 0.25, async () => {
      if (shotsShown) return;
      shotsShown = true;
      await host.waitForTimeout(300);
      await host.screenshot({ path: `${S}/chapaev-${TAG}-03-aim.png` });
      await shooter.screenshot({ path: `${S}/chapaev-${TAG}-03-phone-aim.png` });
    });
    shots++;
    if (shots === 1) {
      await host.waitForTimeout(350);
      await host.screenshot({ path: `${S}/chapaev-${TAG}-04-rolling.png` });
      await phones.find((p) => p !== shooter).screenshot({ path: `${S}/chapaev-${TAG}-04-phone-watch.png` });
    }
    await host.waitForTimeout(400);
  }
  await host.waitForTimeout(3500);
  await host.screenshot({ path: `${S}/chapaev-${TAG}-07-final.png` });
  await phones[0].screenshot({ path: `${S}/chapaev-${TAG}-07-phone-final.png` });
  const finished = (await host.locator('text=Ще раз!').count()) > 0;
  console.log(`гравців: ${N} | ударів: ${shots} | друге дихання: ${bonuses} | фінал: ${finished ? 'так' : 'НІ'} | фішечки: ${[...twists].join(', ') || '—'}`);
  console.log('errors:', errors.length ? errors.join('\n') : 'none');
  const spoken = await host.evaluate(() => window.__spoken);
  const cut = await host.evaluate(() => window.__cut);
  console.log(`обірвано фраз: ${cut.length}${cut.length ? ' — ' + cut.join(' | ') : ''}`);
  console.log('музика:', JSON.stringify(await host.evaluate(() => window.__music?.())));
  console.log(`озвучено реплік: ${spoken.length}`);
  for (const line of spoken.slice(0, 40)) console.log('  🗣️ ' + line);
  await browser.close();
  process.exit(errors.length || !finished ? 1 : 0);
})();
