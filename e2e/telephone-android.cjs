// «Зіпсований телефон» на Android-телефонах: чи видно полотно для малювання і чи малюється пальцем.
// node e2e/telephone-android.cjs <тека для скриншотів>
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const PHONES = (process.env.PHONES ?? 'Galaxy S5,Pixel 5,Galaxy S9+').split(',');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  // DARK=1 — як Android з «Затемнювати сайти» (Chrome) або темною темою Samsung Internet
  const browser = await chromium.launch(process.env.DARK ? { args: ['--blink-settings=forceDarkModeEnabled=true'] } : {});
  const errors = [];
  const hostCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await mockVoice(hostCtx);
  const host = await hostCtx.newPage();
  host.on('pageerror', (e) => errors.push('host: ' + e.message));
  await host.goto(`${BASE}/host`);
  await host.waitForSelector('text=Заходьте з телефонів');
  const code = await host.locator('[data-testid=room-code]').getAttribute('data-code');
  const phones = [];
  for (const [i, d] of PHONES.entries()) {
    const p = await (await browser.newContext({ ...devices[d] })).newPage();
    p.on('pageerror', (e) => errors.push(d + ': ' + e.message));
    p.setDefaultTimeout(4000);
    // Скільки разів обірвалося з'єднання з сервером гри
    p.drops = 0;
    p.ws = 0;
    p.on('websocket', (ws) => { p.ws++; ws.on('close', () => p.drops++); });
    // SLOW=6 — процесор у 6 разів повільніший, як на бюджетному Android
    if (process.env.SLOW) await (await p.context().newCDPSession(p)).send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.SLOW) });
    await p.goto(`${BASE}/?code=${code}`);
    await p.fill('input[autocomplete=nickname]', ['Оля', 'Петро', 'Марта', 'Іра'][i]);
    await p.click('text=Погнали!');
    await p.waitForSelector('text=Ти в грі!');
    phones.push(p);
  }
  await phones[0].click('text=Зіпсований телефон');
  await phones[0].click('text=Всі в зборі');
  // Фраза
  for (const p of phones) {
    const f = p.locator('[data-alb="text"]');
    await f.waitFor({ timeout: 30_000 });
    await f.fill('Кіт їде на велосипеді');
    await p.locator('form button:not([type=button])').last().click();
  }
  // Малювання
  let ok = true;
  // Малюють усі одночасно, як у справжній грі
  await Promise.all(phones.map(async (p, i) => {
    const pad = p.locator('[data-testid=sketchpad]');
    await pad.waitFor({ state: 'attached', timeout: 20_000 }).catch(() => {});
    await sleep(1500);
    if (!(await pad.count())) {
      console.log(`${PHONES[i]}: полотна немає — ${(await p.locator('main, #root').first().innerText()).replace(/\s+/g, ' ').slice(0, 80)}`);
      await p.screenshot({ path: `${S}/tel-android-${i}.png` });
      ok = false;
      return;
    }
    const box = await pad.boundingBox();
    const vp = p.viewportSize();
    const shown = box && box.height > 60 && box.width > 60 && box.y + box.height / 2 < vp.height;
    console.log(`${PHONES[i]} ${vp.width}×${vp.height}: полотно ${box ? `${Math.round(box.width)}×${Math.round(box.height)} @y${Math.round(box.y)}` : 'немає'} ${shown ? 'OK' : 'НЕ ВИДНО'}`);
    if (!shown) ok = false;
    if (box && shown) {
      await p.touchscreen.tap(box.x + box.width * 0.3, box.y + box.height * 0.4);
      // BIG=N — намалювати N довгих звивистих штрихів (великий малюнок, як справжній)
      const strokes = Number(process.env.BIG) || 1;
      for (let k = 0; k < strokes; k++) {
        const y0 = 0.1 + 0.8 * ((k * 0.37) % 1);
        await p.mouse.move(box.x + box.width * 0.05, box.y + box.height * y0);
        await p.mouse.down();
        for (let j = 1; j <= 30; j++)
          await p.mouse.move(box.x + box.width * (0.05 + 0.9 * (j / 30)), box.y + box.height * (y0 + 0.08 * Math.sin(j * 0.9 + k)));
        await p.mouse.up();
      }
      if (strokes > 1) await sleep(2500);
    }
    await p.screenshot({ path: `${S}/tel-android-${i}.png` });
  }));
  console.log('таймер на старті малювання:', await phones[0].locator('text=/⏱/').first().innerText().catch(() => '?'));
  // Нікому не тиснемо «Готово»: за хвилину малюнки мають здатися самі і почнеться опис
  if (process.env.WAIT) {
    const t = Date.now();
    await phones[0].locator('[data-alb="text"]').waitFor({ timeout: 80_000 }).catch(() => {});
    const desc = await phones[0].locator('[data-alb="text"]').count();
    console.log(desc ? `опис почався через ${Math.round((Date.now() - t) / 1000)} с` : 'ОПИС НЕ ПОЧАВСЯ');
    if (!desc) ok = false;
    await phones[0].screenshot({ path: `${S}/tel-android-describe.png` });
  }
  const drops = phones.map((p) => p.drops);
  console.log("обриви з'єднання:", drops.join(', '), '| відкрито:', phones.map((p) => p.ws).join(', '));
  if (drops.some((d) => d > 0)) ok = false;
  console.log(ok ? 'полотно видно всюди' : 'ПРОБЛЕМА', '| помилки:', errors.length ? errors : 'немає');
  await browser.close();
  process.exit(ok && !errors.length ? 0 : 1);
})();
