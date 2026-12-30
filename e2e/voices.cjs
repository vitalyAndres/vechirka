// Голоси з сервера гри: ведучий говорить через /api/tts (Google або Piper), а не браузерний синтез.
// ENGINE — google | piper | edge (типово google). node e2e/voices.cjs
const { chromium, devices } = require('playwright');
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const ENGINE = process.env.ENGINE ?? 'google';
const OUT = process.env.OUT ?? '.';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const errors = [];
  const hostCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  // Браузерних голосів нема зовсім — лишаються тільки серверні
  await hostCtx.addInitScript((engine) => {
    localStorage.setItem('vk.voice', JSON.stringify({ on: true, engine, rate: 1.4, captions: true }));
    // Титри з'являються лише тоді, коли репліка справді зазвучала
    window.__played = [];
    window.__open = 0;
    setInterval(() => {
      const t = document.querySelector('[data-testid=captions]')?.textContent;
      if (t && t !== window.__played.at(-1)) window.__played.push(t);
      for (const el of document.querySelectorAll('[data-mouth]')) window.__open = Math.max(window.__open, Number(/[\d.]+/.exec(el.style.transform)?.[0] ?? 0));
    }, 60);
  }, ENGINE);
  const host = await hostCtx.newPage();
  const tts = [];
  host.on('response', (r) => {
    if (r.url().includes('/api/tts?')) tts.push(`${r.status()} ${r.headers()['content-type']}`);
  });
  host.on('pageerror', (e) => errors.push('host: ' + e.message));
  await host.goto(`${BASE}/host`);
  await host.waitForSelector('text=Заходьте з телефонів');
  const code = await host.locator('[data-testid=room-code]').getAttribute('data-code');
  const phones = [];
  for (const n of ['Оля', 'Петро', 'Марта']) {
    const p = await (await browser.newContext({ ...devices['Pixel 7'] })).newPage();
    await p.goto(`${BASE}/?code=${code}`);
    await p.fill('input[autocomplete=nickname]', n);
    await p.click('text=Погнали!');
    await p.waitForSelector('text=Ти в грі!');
    phones.push(p);
  }
  await phones[0].click('text=Бліц-квіз');
  await phones[0].click('text=Всі в зборі');
  await sleep(9000);
  await host.screenshot({ path: `${OUT}/voices-game-${ENGINE}.png` });
  await sleep(6000);
  await host.click('button:has-text("Голос")');
  await sleep(800);
  await host.screenshot({ path: `${OUT}/voices-menu-${ENGINE}.png` });
  const played = await host.evaluate(() => window.__played);
  console.log('engine:', ENGINE);
  console.log('tts responses:', tts.length, [...new Set(tts)].join(', '));
  console.log('played:', played.length);
  for (const t of played.slice(0, 6)) console.log('  ·', t);
  console.log('рот персонажа, найширше:', await host.evaluate(() => window.__open), '·', await host.locator('[data-testid=voice-role]').textContent());
  console.log('errors:', errors.length ? errors : 'none');
  await browser.close();
  // В «Авто» Edge може відмовити (нема інтернету) — тоді досить, що далі заговорив інший рушій
  process.exit(played.length && tts.some((t) => t.startsWith('200')) ? 0 : 1);
})();
