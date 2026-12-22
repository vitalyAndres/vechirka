// «Міні-гольф»: ТВ + телефони. Боти на телефонах одночасно тягнуть рогатку в бік лунки.
// Кількість гравців: PLAYERS (типово 3), режим: MODE=mix|classic|crazy|sprint, тема: THEME, екран ТВ: TV=1280x720.
// Сервер краще запускати з GAME_SPEED=2; усі фішечки — GOLF_TWISTS=ice,mirror,bigHole,wind,weak,magnet,swap,tinyHole,bouncy,dark,shuffle,moved,
// потрібні поля — GOLF_HOLES=sumo,vault,siege.
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const { padShoot, hostState } = require('./padBot.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const N = Number(process.env.PLAYERS ?? 3);
const [TW, TH] = (process.env.TV ?? '1440x900').split('x').map(Number);

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const hostCtx = await browser.newContext({ viewport: { width: TW, height: TH } });
  await mockVoice(hostCtx);
  const host = await hostCtx.newPage();
  host.on('pageerror', (e) => errors.push('host: ' + e.message));
  await host.goto(`${BASE}/host`);
  await host.waitForSelector('text=Заходьте з телефонів');
  const code = await host.locator('[data-testid=room-code]').getAttribute('data-code');

  const names = ['Оля', 'Петро', 'Марта', 'Іван', 'Соня', 'Тарас', 'Ліна', 'Богдан'].slice(0, N);
  const phones = [];
  for (const n of names) {
    const ctx = await browser.newContext({ ...devices['iPhone 13'], ...(phones.length === 1 ? { viewport: { width: 360, height: 640 } } : {}) });
    if (process.env.THEME) await ctx.addInitScript((t) => localStorage.setItem('vk.theme', t), process.env.THEME);
    const p = await ctx.newPage();
    p.setDefaultTimeout(5000);
    p.on('pageerror', (e) => errors.push(n + ': ' + e.message));
    await p.goto(`${BASE}/?code=${code}`);
    await p.fill('input[autocomplete=nickname]', n);
    await p.click('text=Погнали!');
    await p.waitForSelector('text=Ти в грі!');
    phones.push(p);
  }
  for (let i = 0; i < Number(process.env.BOTS ?? 0); i++) {
    await host.click('[data-testid=add-bot]');
    await host.waitForTimeout(250);
  }
  await phones[0].click('text=Міні-гольф');
  const title = { mix: 'Мішаний турнір', classic: 'Класика', crazy: 'Божевільня', sprint: 'Коротка партія' }[process.env.MODE];
  if (title) await phones[0].locator(`text=${title}`).first().click();
  await phones[0].click('text=Всі в зборі');
  await host.waitForSelector('text=Міні-гольф');
  await host.waitForTimeout(1200);
  await host.screenshot({ path: `${S}/golf-01-intro.png` });
  await host.waitForSelector('[data-testid=golf-hole-intro]', { timeout: 15000 });
  await host.waitForTimeout(800);
  await host.screenshot({ path: `${S}/golf-02-hole.png` });

  const shots = new Map();
  let total = 0;
  let aimShot = false;
  let rollShot = false;
  let resultShot = false;
  let holeEnds = 0;
  const seenIntro = new Set();
  const seenRoll = new Set();
  const courses = [];
  const twists = new Set();

  async function shoot(phone, idx, g) {
    const btn = phone.locator('[data-testid=shoot]');
    if (!(await btn.count())) return false;
    // Пульт неактивний (удар уже зроблено) — «Удар!» вимкнено доти, доки не потягнемо
    if (!(await phone.locator('[data-testid=aim-pad]').evaluate((el) => !el.parentElement.className.includes('opacity-50')))) return false;
    const me = await phone.locator('[data-player]').getAttribute('data-player');
    const ball = g.balls.find((b) => b.id === me);
    if (!ball || ball.done || ball.shot) return false;
    // Лунка (вона може їздити) — там, де її малює ТВ; в особливих раундах — центр поля
    const [hx, hy] = await host.evaluate(() => {
      const m = document.querySelector('[data-hole]')?.getAttribute('transform')?.match(/-?[\d.]+/g);
      return m ? m.map(Number) : [800, 500];
    });
    let dx = hx - ball.x;
    let dy = hy - ball.y;
    const d = Math.hypot(dx, dy);
    dx /= d;
    dy /= d;
    const n = (shots.get(idx) ?? 0) + 1;
    shots.set(idx, n);
    // Після кількох невдач — пробуємо щось інше
    const jitter = (Math.random() - 0.5) * (n % 3 === 0 ? 2.5 : 0.15);
    const flip = g.twist?.kind === 'mirror' && g.twist.player === me ? -1 : 1;
    const dir = { x: flip * (dx * Math.cos(jitter) - dy * Math.sin(jitter)), y: flip * (dx * Math.sin(jitter) + dy * Math.cos(jitter)) };
    const power = Math.min(1, (Math.sqrt(2 * 420 * d) / 1500) * (1 + Math.random() * 0.15));
    if (Math.random() < 0.25) await phone.locator('[data-testid=golf-tricks] button:enabled').first().click({ timeout: 500 }).catch(() => {});
    await padShoot(phone, dir, power, async () => {
      const b = await phone.locator('[data-testid=shoot]').boundingBox();
      const over = await phone.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (over > 1) errors.push(`телефон ${idx}: ширше за екран на ${over} px`);
      if (b && b.y + b.height > phone.viewportSize().height) errors.push(`телефон ${idx}: «Удар!» нижче екрана`);
      const hint = await phone.locator('[data-testid=golf-tricks] p').boundingBox();
      if (hint && hint.y + hint.height > phone.viewportSize().height + 1) errors.push(`телефон ${idx}: підказка прийому нижче екрана на ${Math.round(hint.y + hint.height - phone.viewportSize().height)} px`);
      if (aimShot || idx !== 0) return;
      aimShot = true;
      await host.waitForTimeout(300);
      await host.screenshot({ path: `${S}/golf-03-aim.png` });
      await phone.screenshot({ path: `${S}/golf-03-phone-aim.png` });
    });
    total++;
    return true;
  }

  // Усе має вміщатися на екран ТВ без прокрутки, а поле — бути справжнього розміру
  async function fits(where) {
    const m = await host.evaluate(() => ({ over: document.documentElement.scrollHeight - innerHeight, w: document.querySelector('[data-testid=golf-field]')?.getBoundingClientRect().width ?? 0 }));
    if (m.over > 2) errors.push(`${where}: сторінка вища за екран на ${m.over} px`);
    if (m.w < TW * 0.4) errors.push(`${where}: поле завширшки лише ${m.w} px`);
  }

  const deadline = Date.now() + 600_000;
  while (Date.now() < deadline) {
    if (await host.locator('text=Ще раз!').count()) break;
    if (await host.locator('[data-testid=golf-twist]').count()) {
      const title = (await host.locator('[data-testid=golf-twist-title]').innerText({ timeout: 150 }).catch(() => '')).trim();
      if (title && !twists.has(title)) {
        twists.add(title);
        await host.waitForTimeout(500);
        await host.screenshot({ path: `${S}/golf-tw-${twists.size}.png` });
        if (twists.size === 1) await phones[0].screenshot({ path: `${S}/golf-tw-phone.png` });
      }
    }
    if (await host.locator('[data-testid=golf-hole-end]').count()) {
      const ge = await hostState(host);
      if (holeEnds === 0 || ge?.hole?.final || ge?.hole?.rule) {
        await host.waitForTimeout(700);
        await host.screenshot({ path: `${S}/golf-06-hole-end-${holeEnds}.png` });
      }
      holeEnds++;
      await host.waitForSelector('[data-testid=golf-hole-end]', { state: 'detached', timeout: 15000 }).catch(() => {});
      continue;
    }
    if (!resultShot && (await host.locator('[data-testid=golf-result]').count())) {
      resultShot = true;
      await host.screenshot({ path: `${S}/golf-05-result.png` });
    }
    let any = false;
    const g = await hostState(host);
    // Кожна лунка: заставка з підказкою і момент польоту (млини крутяться)
    const hn = g?.hole?.number;
    if (g?.phase === 'holeIntro' && !seenIntro.has(hn)) {
      seenIntro.add(hn);
      await host.waitForTimeout(500);
      await fits('заставка ' + g.hole.course);
      await host.screenshot({ path: `${S}/golf-hole-${hn}-${g.hole.course}.png` });
    }
    if (g?.phase === 'rolling' && !seenRoll.has(hn)) {
      seenRoll.add(hn);
      await host.waitForTimeout(900);
      await host.screenshot({ path: `${S}/golf-roll-${hn}-${g.hole.course}.png` });
    }
    if (g?.hole && !courses.includes(g.hole.course)) courses.push(g.hole.course);
    if (g && g.phase === 'aim')
      for (const [i, p] of phones.entries()) any = (await shoot(p, i, g).catch((e) => (console.log('bot', e.message), false))) || any;
    if (any && !rollShot) {
      await host.waitForFunction(() => window.__gamePublic?.phase === 'rolling', null, { timeout: 40000 }).catch(() => {});
      await host.waitForTimeout(700);
      rollShot = true;
      await host.screenshot({ path: `${S}/golf-04-rolling.png` });
      await phones[1].screenshot({ path: `${S}/golf-04-phone-watch.png` });
    }
    await host.waitForTimeout(any ? 600 : 200);
  }
  await host.waitForTimeout(3500);
  await host.screenshot({ path: `${S}/golf-07-final.png` });
  await phones[0].screenshot({ path: `${S}/golf-07-phone-final.png` });
  const finished = (await host.locator('text=Ще раз!').count()) > 0;
  console.log(`гравців: ${N} | ударів: ${total} | лунок пройдено: ${holeEnds} | фінал: ${finished ? 'так' : 'НІ'} | фішечки: ${[...twists].join(', ') || '—'} | лунки: ${courses.join(', ')}`);
  console.log('errors:', errors.length ? errors.join('\n') : 'none');
  const spoken = await host.evaluate(() => window.__spoken);
  const cut = await host.evaluate(() => window.__cut);
  console.log(`обірвано фраз: ${cut.length}`);
  console.log(`озвучено реплік: ${spoken.length}`);
  for (const line of spoken.slice(0, 40)) console.log('  🗣️ ' + line);
  await browser.close();
  process.exit(errors.length || !finished ? 1 : 0);
})();
