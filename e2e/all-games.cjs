// «Усі ігри»: картка перед полицею відкриває перелік на весь екран; усе видно без прокрутки, миша й клавіші, розділи, «Навмання», вибір із телефона.
// THEME=…, SIZE=1280x720, PLAYERS=3, CALM=1
const { chromium } = require('playwright');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const TAG = process.env.TAG ?? 'all';
const ok = (c, text) => { if (!c) throw new Error(text); console.log('✓', text); };
(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const [width, height] = (process.env.SIZE ?? '1280x720').split('x').map(Number);
  const ctx = await browser.newContext({ viewport: { width, height }, ...(process.env.CALM ? { reducedMotion: 'reduce' } : {}) });
  if (process.env.THEME) await ctx.addInitScript((t) => localStorage.setItem('vk.theme', t), process.env.THEME);
  const host = await ctx.newPage();
  host.on('pageerror', (e) => errors.push('host: ' + e.message));
  await host.goto(`${BASE}/host`);
  const code = await host.locator('[data-testid=room-code]').getAttribute('data-code');
  const phones = [];
  for (const n of ['Оля', 'Петро', 'Марта', 'Ярема'].slice(0, Number(process.env.PLAYERS ?? 3))) {
    const p = await (await browser.newContext({ viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true })).newPage();
    p.on('pageerror', (e) => errors.push(n + ': ' + e.message));
    await p.goto(`${BASE}/?code=${code}`);
    await p.fill('input[autocomplete=nickname]', n);
    await p.click('text=Погнали!');
    await p.waitForSelector('text=Ти в грі!');
    phones.push(p);
  }
  const shot = (k) => host.screenshot({ path: `${S}/${TAG}-${k}.png` });
  const screen = host.locator('[data-testid=all-games-screen]');
  const tiles = screen.locator('[data-game]');
  const open = async () => { await host.click('[data-testid=all-games]'); await screen.waitFor(); await host.waitForTimeout(400); };
  const gone = () => screen.waitFor({ state: 'detached', timeout: 9000 });
  const picked = () => host.locator('[data-testid=selected-bill]').getAttribute('data-hero');
  const focused = () => host.evaluate(() => document.activeElement?.dataset.game ?? document.activeElement?.dataset.testid);
  const fits = () => screen.evaluate((r) => {
    const out = [];
    for (const b of r.querySelectorAll('[data-game], [data-testid^=head-]')) {
      const q = b.getBoundingClientRect();
      if (q.left < 0 || q.top < 0 || q.right > innerWidth || q.bottom > innerHeight) out.push(b.dataset.game ?? b.dataset.testid);
      for (const t of b.querySelectorAll('.font-display')) if (t.scrollWidth > t.clientWidth + 1 && t.clientWidth) out.push('назва ' + b.dataset.game);
      const t = b.querySelector('.font-display').getBoundingClientRect();
      if (t.right > q.right + 1 || t.top < q.top || t.bottom > q.bottom) out.push('текст ' + (b.dataset.game ?? b.dataset.testid));
    }
    return out;
  });

  await host.waitForTimeout(700);
  await shot('0-lobby');
  const shelf = await host.locator('[data-testid=shelf] [data-game]').count();
  await open();
  await shot('1-open');
  ok((await tiles.count()) === shelf, `у переліку всі ігри з полиці: ${shelf}`);
  if (width >= 1200) ok((await fits()).length === 0, `усе вміщається без прокрутки ${await fits()}`);
  const first = await focused();
  await host.keyboard.press('ArrowRight');
  const second = await focused();
  await host.keyboard.press('ArrowDown');
  const third = await focused();
  await host.keyboard.press('ArrowUp');
  ok(first !== second && third !== second && (await focused()) === second, `стрілки: ${first} → ${second} ↓ ${third} ↑ ${second}`);
  await host.keyboard.press('Enter');
  await gone();
  ok((await picked()) === second, 'Enter обирає гру й повертає в лобі');
  await host.waitForTimeout(500);
  await shot('2-picked');
  await open();
  ok((await focused()) === second, 'знову відкрито: фокус на обраній грі');
  await host.keyboard.press('Escape');
  await gone();
  ok((await focused()) === 'all-games' && (await picked()) === second, 'Esc закриває, вибір лишається');
  await open();
  await screen.locator('[data-testid=tab-joystick]').click();
  await host.waitForTimeout(300);
  ok((await screen.locator('[data-testid^=head-]').count()) === 0, 'у розділі немає чужих заголовків');
  ok((await fits()).length === 0 || width < 1200, `розділ вміщається: ${await tiles.count()}`);
  await tiles.nth(3).hover();
  await host.waitForTimeout(300);
  await shot('3-joystick');
  const id = await tiles.nth(3).getAttribute('data-game');
  await tiles.nth(3).click();
  await gone();
  ok((await picked()) === id, `миша обирає: ${id}`);
  await open();
  if (await screen.getByText('18+ вимкнено').count()) {
    await screen.getByText('18+ вимкнено').click();
    await host.waitForTimeout(500);
    ok(width < 1200 || (await fits()).length === 0, `із 18+ теж вміщається: ${await tiles.count()} ${await fits()}`);
    await shot('5-adult');
  }
  await screen.locator('[data-testid=random-game]').click();
  await host.waitForTimeout(500);
  await shot('4-random');
  await gone();
  ok(true, `«Навмання» закриває перелік: ${await picked()}`);
  if (phones.length) {
    await open();
    await phones[0].click('[data-testid=tab-quiz]');
    await phones[0].locator('[data-game=quiz]').click();
    await gone();
    ok((await picked()) === 'quiz', 'VIP обрав із телефона: перелік закрився');
  }
  await browser.close();
  if (errors.length) throw new Error(errors.join('; '));
  console.log('без помилок');
})().catch((e) => { console.error('ПОМИЛКА', e.message); process.exit(1); });
