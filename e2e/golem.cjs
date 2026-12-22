// «Хто це зліпив?»: ТВ + телефони, що малюють пальцем голову, тулуб і ноги, голосують, що відпаде, й кому корона.
// Перевіряємо: смужка попередньої частини на місці, малюнок доходить до ТВ, шов рахується, за своє не проголосуєш,
// телефон не видає вироку раніше за ТВ, кнопки в межах екрана, чернетка переживає перезавантаження.
// MODE=order|mix|crooked, PHONES=3, BOTS=0, THEME=paper…, W/H — розмір ТВ, CYCLES=1 (скільки кіл дивитися)
// Сервер: GAME_SPEED=2, GOLEM_CYCLES=1, GOLEM_CHALLENGE=mirror (підступ щоразу)
const { chromium, devices } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const N = Number(process.env.PHONES ?? 3);
const TITLE = { order: 'На замовлення', mix: 'Мішанина', crooked: 'Криві руки' }[process.env.MODE ?? 'order'];
const NAMES = ['Оля', 'Петро', 'Марта', 'Іван', 'Зоряна', 'Максиміліан', 'Юля', 'Тарас'].slice(0, N);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ring = (x, y, rx, ry = rx, a = 0, b = 1) => Array.from({ length: 15 }, (_, i) => [x + Math.cos((a + ((b - a) * i) / 14) * 6.283) * rx, y + Math.sin((a + ((b - a) * i) / 14) * 6.283) * ry]);
/** Лінії частин у частках аркуша; off — зсув художника-халтурника */
const ART = [
  (r) => [ring(0.5, 0.42, 0.2 + r * 0.05, 0.36, 0.3, 1.2), ring(0.43, 0.36, 0.03), ring(0.58, 0.36, 0.05), ring(0.5, 0.55, 0.08, 0.07, 0.05, 0.45), [[0.44, 0.74], [0.43, 0.995]], [[0.56, 0.74], [0.57, 0.995]], [[0.4, 0.1], [0.33, 0.01]], [[0.6, 0.1], [0.67, 0.01]]],
  (r, off) => [[[0.43 + off, 0.005], [0.43 + off, 0.12], [0.3, 0.2], [0.38, 0.995]], [[0.57 + off, 0.005], [0.57 + off, 0.12], [0.7, 0.2], [0.62, 0.995]], [[0.3, 0.22], [0.12, 0.45], [0.08, 0.2 + r * 0.5]], [[0.7, 0.22], [0.9, 0.5], [0.95, 0.8 - r * 0.5]], [[0.5, 0.3], [0.5, 0.85]]],
  (r, off) => [[[0.38 + off, 0.005], [0.36, 0.85], [0.22, 0.85]], [[0.62 + off, 0.005], [0.66, 0.85], [0.8, 0.85]], [[0.36, 0.85], [0.46, 0.85], [0.5, 0.2], [0.56, 0.85], [0.66, 0.85]]],
];

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const hostCtx = await browser.newContext({ viewport: { width: Number(process.env.W ?? 1440), height: Number(process.env.H ?? 900) } });
  await mockVoice(hostCtx);
  const host = await hostCtx.newPage();
  host.on('pageerror', (e) => errors.push('host: ' + e.message));
  await host.goto(`${BASE}/host`);
  await host.waitForSelector('text=Заходьте з телефонів');
  const code = await host.locator('[data-testid=room-code]').getAttribute('data-code');
  const phones = await Promise.all(
    NAMES.map(async (n, i) => {
      const dev = i === 1 ? { ...devices['iPhone 13'], viewport: { width: 360, height: 640 } } : devices['iPhone 13'];
      const ctx = await browser.newContext({ ...dev });
      if (process.env.THEME) await ctx.addInitScript((t) => localStorage.setItem('vk.theme', t), process.env.THEME);
      const p = await ctx.newPage();
      p.setDefaultTimeout(5000);
      p.on('pageerror', (e) => errors.push(n + ': ' + e.message));
      await sleep(i * 250);
      await p.goto(`${BASE}/?code=${code}`);
      await p.fill('input[autocomplete=nickname]', n);
      await p.click('text=Погнали!');
      await p.waitForSelector('text=Ти в грі!');
      return p;
    }),
  );
  for (let i = 0; i < Number(process.env.BOTS ?? 0); i++) await host.click('[data-testid=add-bot]').then(() => sleep(250));
  let vip = phones[0];
  for (const p of phones) if (await p.locator('text=Ти VIP').count()) vip = p;
  await vip.click('text=Хто це зліпив?');
  await vip.locator(`text=${TITLE}`).first().click();
  await vip.click('text=Всі в зборі');
  const over = async (what) => {
    const o = await host.evaluate(() => [document.documentElement.scrollHeight - innerHeight, document.documentElement.scrollWidth - innerWidth]);
    if (o[0] > 1 || o[1] > 1) errors.push(`${what}: ТВ прокручується на ${o}`);
  };
  const inside = async (p, sel, what) => {
    const b = await p.locator(sel).last().boundingBox();
    if (!b || b.y + b.height > p.viewportSize().height + 1) errors.push(`${what}: нижче екрана (${b && Math.round(b.y + b.height)} з ${p.viewportSize().height})`);
  };
  await host.waitForSelector('[data-testid=golem-intro]');
  await sleep(2600);
  await host.screenshot({ path: `${S}/golem-intro.png` });

  for (let cycle = 1; cycle <= Number(process.env.CYCLES ?? 1); cycle++) {
    for (let step = 0; step < 3; step++) {
      await host.waitForSelector(`[data-testid=golem-draw][data-step="${step}"]`, { timeout: 60000 });
      await sleep(400);
      await host.screenshot({ path: `${S}/golem-draw${step}.png` });
      await over(`малювання ${step}`);
      await Promise.all(
        phones.map(async (p, i) => {
          await p.waitForSelector('[data-testid=sketchpad]');
          if (step && !(await p.locator('[data-testid=golem-strip]').count())) errors.push(`${NAMES[i]}, крок ${step}: смужки немає`);
          const t0 = Date.now();
          const draw = async (lines) => {
            const b = await p.locator('[data-testid=sketchpad]').boundingBox();
            for (const l of lines) {
              await p.mouse.move(b.x + l[0][0] * b.width, b.y + l[0][1] * b.height);
              await p.mouse.down();
              for (const [x, y] of l.slice(1)) await p.mouse.move(b.x + x * b.width, b.y + Math.min(0.995, y) * b.height, { steps: 3 });
              await p.mouse.up();
            }
          };
          await p.click(`[aria-label="Колір ${1 + ((i * 3 + step) % 8)}"]`, { timeout: 600 }).catch(() => {});
          const before = await p.locator('[data-testid=sketchpad]').boundingBox();
          if (before.width < 250) errors.push(`${NAMES[i]}, крок ${step}: аркуш завузький (${Math.round(before.width)} px)`);
          const lines = ART[step](Math.random(), i % 3 === 2 ? 0.16 : 0);
          await draw(lines.slice(0, 1));
          await p.click('[aria-label="Колір 1"]', { timeout: 600 }).catch(() => {});
          if (i === 0 && step === 0) {
            // Телефон перезавантажили посеред малюнка — штрихи мають лишитися
            await sleep(300);
            await p.reload();
            await p.waitForSelector('[data-testid=sketchpad]', { timeout: 15000 });
            const dark = await p.evaluate(() => {
              const c = document.querySelector('[data-testid=sketchpad]');
              const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
              let n = 0;
              for (let k = 0; k < d.length; k += 4) if (d[k] < 200 || d[k + 1] < 200 || d[k + 2] < 200) n++;
              return n;
            });
            if (dark < 100) errors.push('після перезавантаження малюнок зник');
          }
          await draw(lines.slice(1));
          const after = await p.locator('[data-testid=sketchpad]').boundingBox();
          if (Math.abs(after.y - before.y) > 0.5) errors.push(`${NAMES[i]}, крок ${step}: аркуш з'їхав на ${Math.round(after.y - before.y)} px`);
          await sleep(150);
          await inside(p, '[data-testid=golem-send]', `${NAMES[i]}, крок ${step}, кнопка`);
          if (i < 2) await p.screenshot({ path: `${S}/golem-draw${step}-p${i}.png` });
          await p.click('[data-testid=golem-send]').catch(async () => {
            // Крок скінчився, доки скрипт малював? Тоді це повільна машина, а не гра
            const now = await host.locator('[data-testid=golem-draw]').getAttribute('data-step').catch(() => 'інша фаза');
            errors.push(`${NAMES[i]}, крок ${step}: «Готово» не натискається (на ТВ крок ${now}, скрипт малює ${Date.now() - t0} мс, підступ ${await host.evaluate(() => window.__gamePublic.challenge)})`);
            await p.screenshot({ path: `${S}/golem-stuck.png` });
          });
        }),
      );
    }
    let k = 0;
    for (;;) {
      await host.waitForSelector('[data-testid=golem-show][data-phase=sew], [data-testid=golem-parade]', { timeout: 60000 });
      if (await host.locator('[data-testid=golem-parade]').count()) break;
      k++;
      if (k === 1) {
        await sleep(1500);
        await host.screenshot({ path: `${S}/golem-1-sew.png` });
        await sleep(1150);
        await host.screenshot({ path: `${S}/golem-1-seam.png` });
      }
      await host.waitForSelector('[data-testid=golem-show][data-phase=vote]', { timeout: 30000 });
      const b = await host.evaluate(() => window.__gamePublic.beast);
      if ((await host.locator('[data-testid=golem-puppet]').getAttribute('data-ready')) !== '1') errors.push(`потвора ${k}: малюнки не доїхали`);
      await sleep(500);
      if (k < 4) await host.screenshot({ path: `${S}/golem-${k}-vote.png` });
      await over(`голосування ${k}`);
      await Promise.all(
        phones.map(async (p, i) => {
          await p.waitForSelector('[data-testid=golem-vote]');
          await sleep(200);
          const off = await p.locator('[data-testid=golem-vote][disabled]').count();
          if (off > 1) errors.push(`${NAMES[i]}: заблоковано кнопок ${off}`);
          await inside(p, '[data-testid=golem-vote]', `${NAMES[i]}, голосування`);
          if (i < 2 && k === 1) await p.screenshot({ path: `${S}/golem-vote-p${i}.png` });
          const can = p.locator('[data-testid=golem-vote]:not([disabled])');
          await can.nth((i + k) % (await can.count())).click();
        }),
      );
      await host.waitForSelector('[data-testid=golem-show][data-phase=verdict]', { timeout: 30000 });
      const told = () => host.locator('[data-testid=golem-show]').getAttribute('data-told');
      while ((await told()) === '0') {
        if ((await phones[0].locator('[data-testid=golem-verdict]').count()) && (await told()) === '0') {
          errors.push(`потвора ${k}: телефон знає вирок раніше за ТВ`);
          break;
        }
        await sleep(50);
      }
      await sleep(700);
      if (k < 4) await host.screenshot({ path: `${S}/golem-${k}-verdict.png` });
      if (k === 1) await phones[0].screenshot({ path: `${S}/golem-verdict-p0.png` });
      const v = await host.evaluate(() => window.__gamePublic.verdict);
      console.log(k, b.title, '| шви', b.seams.join('/'), '| голоси', v.votes.join('/'), '| відпало', v.fallen);
      await host.waitForSelector('[data-testid=golem-show][data-phase=verdict]', { state: 'detached', timeout: 30000 });
    }
    await sleep(1200);
    await host.screenshot({ path: `${S}/golem-parade.png` });
    await over('парад');
    for (const [i, p] of phones.entries()) {
      await p.waitForSelector('[data-testid=golem-vote]');
      await inside(p, '[data-testid=golem-vote]', `${NAMES[i]}, парад`);
      const can = p.locator('[data-testid=golem-vote]:not([disabled])');
      await can.nth(i % (await can.count())).click();
      if (i < 2) await p.screenshot({ path: `${S}/golem-parade-p${i}.png` });
    }
    await host.waitForSelector('[data-testid=golem-crown][data-told="1"]', { timeout: 40000 });
    await sleep(900);
    await host.screenshot({ path: `${S}/golem-crown.png` });
    await over('корона');
  }
  if (process.env.FINAL) {
    await host.waitForSelector('text=Ще раз', { timeout: 30000 }).catch(() => errors.push('фіналу немає'));
    await sleep(2500);
    await host.screenshot({ path: `${S}/golem-final.png` });
  }
  console.log('Сказано:', (await host.evaluate(() => window.__spoken)).join(' | '));
  console.log(errors.length ? 'ПОМИЛКИ:\n' + errors.join('\n') : 'без помилок');
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
