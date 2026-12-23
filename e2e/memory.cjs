// Пам'ять про зігране: партія → лобі рахує нове → перезапуск сервера → «Забути зігране».
// STEP=play — зіграти початок «Данеток» і зупинити; STEP=heroes — чи вміщаються афіші всіх ігор; STEP=check — після перезапуску пам'ять на місці, тоді забути.
const { chromium } = require('playwright');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const STEP = process.env.STEP ?? 'play';
const GAME = process.env.GAME ?? 'danetki';
const [W, H] = (process.env.SIZE ?? '1280x720').split('x').map(Number);
(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const open = async (viewport, theme) => {
    const p = await (await browser.newContext({ viewport, deviceScaleFactor: Number(process.env.DPR ?? 1) })).newPage();
    p.on('pageerror', e => errors.push(e.message));
    p.on('dialog', d => d.accept());
    return p;
  };
  const host = await open({ width: W, height: H });
  await host.goto(`${BASE}/host`);
  await host.waitForSelector('[data-testid=room-code]');
  const code = await host.locator('[data-testid=room-code]').getAttribute('data-code');
  const phones = [];
  for (const n of ['Оля', 'Петро', 'Марта']) {
    const p = await open({ width: 360, height: 640 });
    await p.goto(`${BASE}/?code=${code}`);
    await p.fill('input[autocomplete=nickname]', n);
    await p.click('text=Погнали!');
    await p.waitForSelector('text=Ти в грі!');
    phones.push(p);
  }
  if (process.env.THEME) await phones[0].click(`[data-testid=theme-${process.env.THEME}]`);
  const vip = phones[0];
  const choose = id => host.locator(`[data-testid=shelf] [data-game=${id}]`).click();
  const shown = async p => ((await p.locator('[data-testid=memory-count]').count()) ? p.locator('[data-testid=memory-count]').first().innerText() : 'мовчить');
  const snap = async name => {
    await host.waitForTimeout(700);
    await host.screenshot({ path: `${S}/mem-${name}.png` });
    await vip.screenshot({ path: `${S}/mem-${name}-p.png` });
    // Кнопка старту має лишатися видимою
    const b = await host.locator('[data-testid=selected-bill] .btn-primary').boundingBox();
    const hero = await host.locator('.hero').boundingBox();
    if (b.y + b.height > hero.y + hero.height + 1) errors.push(`${name}: кнопка старту за краєм афіші`);
    const top = await host.locator('[data-testid=selected-bill] > *').first().boundingBox();
    if (top.y < hero.y - 1) errors.push(`${name}: верх афіші обрізано`);
  };
  if (STEP === 'heroes') {
    // Афіша кожної гри: кнопка старту й верхній рядок мають вміститись
    const ids = await host.locator('[data-testid=shelf] [data-game]').evaluateAll(l => l.map(e => e.dataset.game));
    for (const id of ids) {
      await host.locator(`[data-testid=shelf] [data-game=${id}]`).evaluate(e => e.click());
      await host.waitForSelector(`[data-testid=selected-bill][data-hero=${id}]`);
      await host.waitForTimeout(650);
      const over = await host.evaluate(() => {
        const h = document.querySelector('.hero').getBoundingClientRect();
        const kids = [...document.querySelector('[data-testid=selected-bill]').children].map(e => e.getBoundingClientRect()).filter(r => r.height);
        return Math.round(Math.max(h.top - Math.min(...kids.map(r => r.top)), Math.max(...kids.map(r => r.bottom)) - h.bottom));
      });
      if (over > -3) errors.push(`${id}: ${over}`);
      if ((process.env.SHOW ?? '').split(',').includes(id)) await host.screenshot({ path: `${S}/hero-${id}.png` });
    }
    console.log('афіш:', ids.length, errors.length ? 'НЕ ВМІСТИЛИСЬ: ' + errors.join('; ') : 'усі вмістились');
    await browser.close();
    process.exit(errors.length ? 1 : 0);
  }
  await choose(GAME);
  await host.waitForTimeout(400);
  console.log('спершу:', await shown(host));
  if (STEP === 'play') await snap('none');
  if (STEP === 'play') {
    await host.click('text=Почати гру', { force: true });
    await host.waitForSelector('text=Історія 1 з', { timeout: 60000 });
    await host.waitForTimeout(500);
    await host.click('text=Зупинити');
    await host.waitForSelector('[data-testid=memory-count]', { timeout: 8000 });
    console.log('після першої історії:', await shown(host), '| телефон:', await shown(vip));
    await snap('after');
  } else {
    await snap('kept');
    await host.click('[data-testid=forget]');
    await vip.click('[data-testid=forget]');
    await snap('ask');
    await (process.env.WHAT === 'all' ? vip : host).click(`[data-testid=forget-${process.env.WHAT ?? 'game'}]`);
    await host.waitForTimeout(500);
    console.log('після «забути»:', await shown(host), '| телефон:', await shown(vip));
  }
  console.log(errors.length ? 'ПОМИЛКИ: ' + errors.join('; ') : 'без помилок');
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
