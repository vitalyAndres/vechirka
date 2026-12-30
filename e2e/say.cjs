// «Як тебе вимовляти?»: телефон ставить наголос, ТВ одразу каже ім'я новою вимовою, на екрані ім'я не міняється.
// Потрібен встановлений Supertonic. node e2e/say.cjs [тека для знімків]
const { chromium, devices } = require('playwright');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const THEME = process.env.THEME;
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const errors = [];
  const hc = await b.newContext({ viewport: { width: 1280, height: 720 } });
  await hc.addInitScript((t) => (localStorage.setItem('vk.voice', JSON.stringify({ on: true, engine: 'auto', captions: true })), t && localStorage.setItem('vk.theme', t)), THEME);
  await hc.addInitScript(() => {
    window.__caps = '';
    setInterval(() => (window.__caps += document.querySelector('[data-testid=captions]')?.textContent ?? ''), 80);
  });
  const host = await hc.newPage();
  host.on('pageerror', (e) => errors.push('host: ' + e.message));
  const asked = [];
  host.on('request', (r) => r.url().includes('/api/tts?') && asked.push(new URL(r.url()).searchParams.get('text')));
  await host.goto(`${BASE}/host`);
  await host.waitForSelector('text=Заходьте з телефонів');
  const code = await host.locator('[data-testid=room-code]').getAttribute('data-code');
  const pc = await b.newContext({ ...devices['Pixel 7'], viewport: { width: 360, height: 640 } });
  const p = await pc.newPage();
  p.on('pageerror', (e) => errors.push('phone: ' + e.message));
  const join = async () => {
    await p.goto(`${BASE}/?code=${code}`);
    await p.fill('input[autocomplete=nickname]', 'Oleh Максим');
    await p.click('text=Погнали!');
    await p.waitForSelector('text=Ти в грі!');
  };
  const until = async (what, fn) => {
    for (let i = 0; i < 60; i++) if (await fn()) return console.log('✓', what);
      else await host.waitForTimeout(150);
    errors.push('не дочекались: ' + what);
  };
  await join();
  await p.screenshot({ path: `${S}/say-1-closed.png` });
  await p.click('[data-testid=say-open]');
  await p.waitForSelector('[data-testid=say-2]');
  await p.screenshot({ path: `${S}/say-2-open.png` });
  await p.click('[data-testid=say-2]');
  await until('ТВ каже «Оле́г»', () => asked.some((t) => t.startsWith('Оле\u0301г')));
  await until('титри без знака', () => host.evaluate(() => window.__caps.includes('Oleh Максим')));
  await p.click('[data-testid=say-6]');
  await until('обидва слова з наголосом', () => asked.some((t) => t.startsWith('Оле\u0301г Макси\u0301м') || t.startsWith('Оле\u0301г Ма\u0301ксим')));
  await p.screenshot({ path: `${S}/say-3-set.png` });
  await p.fill('[data-testid=say-text]', 'Oleg');
  await p.screenshot({ path: `${S}/say-4-bad.png` });
  if (await p.locator('text=Сказати').isEnabled()) errors.push('латинку прийнято');
  await p.fill('[data-testid=say-text]', 'Великий Олежик');
  await p.click('text=Сказати');
  await until('записане вимовою', () => asked.some((t) => t.startsWith('Великий Олежик')));
  await p.fill('[data-testid=say-text]', 'Александронько');
  await p.click('text=Сказати');
  await p.waitForSelector('[data-testid=say-13]');
  await p.screenshot({ path: `${S}/say-6-long.png` });
  if (!(await host.locator('text=Oleh Максим').count())) errors.push('ім’я на екрані змінилося');
  await host.screenshot({ path: `${S}/say-5-tv.png` });
  const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  console.log('зайва ширина телефона', wide, '| запити:', asked.join(' / '));
  console.log('errors:', errors.length ? errors.join('; ') : 'none');
  await b.close();
})();
