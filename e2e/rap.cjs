// «Енімем»: ТВ + телефони. Псевдоніми й досьє (останній гравець мовчить), слова наосліп із фітом,
// сайфер, батл із дисом і відповіддю; глядачі плескають у долю, кричать «Ого!» і голосують.
//   PLAYERS=3…8  BOTS=n  VW/VH — розмір ТВ  THEME=paper  ADULT=1  PAUSE=1 (пауза посеред виступу)
//   LAZY=1 — останній гравець нічого не пише, гра дописує за нього
//   VOICE=supertonic — справжній голос (рушій має бути встановлений)
//   VOICE=server — підставний голос із сервера: перевіряємо, як рядки лягають на біт
// Сервер краще запускати з GAME_SPEED=3 INTRO_HOLD=off.
const { chromium } = require('playwright');
const { mockVoice } = require('./voiceMock.cjs');
const S = process.argv[2] ?? require('os').tmpdir();
const BASE = process.env.BASE_URL ?? 'http://localhost:2567';
const N = Number(process.env.PLAYERS ?? 4);
const BOTS = Number(process.env.BOTS ?? 0);
const VW = Number(process.env.VW ?? 1280);
const VH = Number(process.env.VH ?? 720);

const busy = process.env.LAZY ? N - 1 : N;
const WORDS = ['холодцем', 'бегемот', 'шпаклівку', 'гикавка', 'танцювати', 'пельмень', 'ополоником', 'сорок', 'кактуси'];
const FACTS = ['голубів на балконі', 'купую рибальські снасті', 'співаю у ванній до ранку'];

/** Тиша — «голос» (~60 мс на літеру) — тиша, як в озвучки з сервера */
function wav(chars, rate = 1) {
  const sr = 16000;
  const pad = 0.25;
  const voice = (chars * 0.06) / rate;
  const n = Math.round((voice + pad * 2) * sr);
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = Math.round(pad * sr); i < Math.round((pad + voice) * sr); i++) b.writeInt16LE(Math.round(Math.sin(i / 9) * 9000), 44 + i * 2);
  return b;
}

(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const errors = [];
  const tall = new Set();
  const hostCtx = await browser.newContext({ viewport: { width: VW, height: VH } });
  await mockVoice(hostCtx);
  if (process.env.VOICE === 'server') {
    // Тут голос справді «з сервера», хоч і підставний
    await hostCtx.unroute('**/api/tts/engines');
    await hostCtx.addInitScript(() => localStorage.setItem('vk.voice', JSON.stringify({ on: true, engine: 'edge' })));
    await hostCtx.route('**/api/tts?*', (r) => {
      const q = new URL(r.request().url()).searchParams;
      return r.fulfill({ contentType: 'audio/wav', body: wav((q.get('text') ?? '').length, 1.05) });
    });
  }
  if (process.env.VOICE === 'supertonic') {
    await hostCtx.unroute('**/api/tts/engines');
    await hostCtx.addInitScript(() => localStorage.setItem('vk.voice', JSON.stringify({ on: true, engine: 'supertonic' })));
  }
  const host = await hostCtx.newPage();
  host.on('pageerror', (e) => errors.push('host: ' + e.message));
  await host.goto(`${BASE}/host`);
  await host.waitForSelector('text=Заходьте з телефонів');
  const code = await host.locator('[data-testid=room-code]').getAttribute('data-code');

  const names = ['Оля', 'Петро', 'Марта', 'Тарас', 'Іра', 'Богдан', 'Софія', 'Макс'].slice(0, N);
  const join = async (n) => {
    const c = await browser.newContext({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true });
    if (process.env.THEME) await c.addInitScript((t) => localStorage.setItem('vk.theme', t), process.env.THEME);
    const p = await c.newPage();
    p.setDefaultTimeout(4000);
    p.on('pageerror', (e) => errors.push(n + ': ' + e.message));
    await p.goto(`${BASE}/?code=${code}`);
    await p.fill('input[autocomplete=nickname]', n);
    await p.click('text=Погнали!');
    await p.waitForSelector('text=Ти в грі!', { timeout: 15000 });
    return p;
  };
  // Перший — господар кімнати, решта заходять гуртом
  const phones = [await join(names[0])];
  phones.push(...(await Promise.all(names.slice(1).map(join))));
  for (let i = 0; i < BOTS; i++) {
    await host.click('[data-testid=add-bot]');
    await host.waitForTimeout(200);
  }
  const vip = phones[0];
  if (process.env.ADULT) await vip.locator('text=/Режим 18/').first().click();
  await vip.locator('text=Енімем').first().click();
  await vip.click('text=Всі в зборі');

  const shots = new Set();
  /** Знімок один раз; заразом дивимось, чи вміщається екран */
  const shot = async (page, name) => {
    if (shots.has(name)) return;
    shots.add(name);
    const over = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    if (over > 2) tall.add(`${name} +${over}px`);
    await page.screenshot({ path: `${S}/${name}.png` });
  };
  const state = () => host.evaluate(() => window.__gamePublic).catch(() => null);
  const quiet = (f) => f.catch(() => {});
  /** Плескати рівно в долю: щойно кільце на телефоні стиснулось */
  const clap = (p) =>
    p.evaluate(() => {
      clearInterval(window.__clap);
      let last = 9;
      window.__clap = setInterval(() => {
        const ring = document.querySelector('.mc-ring');
        if (!ring) return;
        const s = parseFloat((ring.style.transform.match(/[\d.]+/) ?? [9])[0]);
        if (s > last + 0.3) document.querySelector('[data-testid=groove]')?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
        last = s;
      }, 12);
    });

  let last = '';
  let acts = 0;
  let votes = 0;
  let ohos = 0;
  let paused = false;
  let verdicts = 0;
  let hype = 0;
  const deadline = Date.now() + Number(process.env.LIMIT ?? 520) * 1000;
  while (Date.now() < deadline) {
    if (await host.locator('text=Ще раз!').count()) break;
    const g = await state();
    if (!g) {
      await host.waitForTimeout(200);
      continue;
    }
    if (g.performance) hype = Math.max(hype, g.performance.hype);
    const key = `${g.phase}-${g.round}-${g.step}-${g.performance?.index ?? ''}-${g.ballot[0]?.id ?? ''}${g.opener ?? ''}`;
    if (key === last) {
      await host.waitForTimeout(100);
      continue;
    }
    last = key;
    const r = g.round;
    if (g.phase === 'intro') {
      await host.waitForTimeout(1500);
      await shot(host, 'rap-01-intro');
    }
    if (g.phase === 'nick') {
      await phones[0].waitForSelector('[data-testid=nick-ok]');
      await shot(phones[0], 'rap-02-phone-nick');
      await Promise.all(
        phones.slice(0, busy).map(async (p, i) => {
          if (i === 1) {
            await p.click('[aria-label="Інші варіанти"]');
            await p.waitForTimeout(300);
          }
          const suffixes = p.locator('[data-testid^=suffix-]');
          await suffixes.nth((i * 3) % (await suffixes.count())).click();
          await p.locator('[data-testid^=prefix-]').nth(i % 6).click();
          await p.click('[data-testid=nick-ok]');
          await p.waitForSelector('[data-testid=facts-ok]');
          if (i !== 1) for (const k of [0, 1]) await p.fill(`[data-testid=fact-${k}]`, FACTS[(i + k) % FACTS.length]);
          if (i === 0) await shot(p, 'rap-02-phone-facts');
          await p.click('[data-testid=facts-ok]');
        }),
      );
      await host.waitForTimeout(300);
      await shot(host, 'rap-02-nicks');
    }
    if (g.phase === 'roundIntro') {
      await host.waitForTimeout(700);
      await shot(host, `rap-03-round${r}`);
    }
    if (g.phase === 'write' && r === 1) {
      await Promise.all(
        phones.slice(0, busy).map(async (p, i) => {
          await p.waitForSelector('[data-testid=blank-0]');
          const n = Number(await p.getAttribute('[data-testid=blank-0]', 'data-total'));
          for (let k = 0; k < n; k++) {
            await p.fill(`[data-testid=blank-${k}]`, WORDS[(k + i * 2) % WORDS.length]);
            if (i === 0 && k === 1) await shot(p, 'rap-04-phone-words');
            if (k < n - 1) await p.click('[data-testid=words-next]');
          }
          await p.click('[data-testid=words-ok]');
          await p.waitForSelector('[data-testid=feat-input]');
          if (i < 2) {
            await p.fill('[data-testid=feat-input]', WORDS[(i + 5) % WORDS.length]);
            if (i === 0) await shot(p, 'rap-04-phone-feat');
            await p.click('[data-testid=feat-ok]');
          } else await p.click('[data-testid=feat-skip]');
          await p.waitForSelector('[data-testid=verse]');
          if (i === 0) await p.click('[data-testid=beat-troisti]');
          if (i === 0) await shot(p, 'rap-04-phone-mode');
          await p.click(`[data-testid=mode-${i === 0 ? 'self' : 'tts'}]`);
        }),
      );
      await shot(host, 'rap-04-write');
    } else if (g.phase === 'write') {
      await shot(host, `rap-04-write-${r}-${g.step}`);
      await Promise.all(
        phones.slice(0, busy).map(async (p, i) => {
          await p.waitForSelector('[data-testid=line-0]');
          const n = await p.locator('[data-testid^=line-]').count();
          if (r === 3) await quiet(p.click(`[data-testid=opener-0-${i % 3}]`));
          for (let k = 0; k < n; k++) {
            await p.fill(`[data-testid=line-${k}]`, ['Ось і маєш, дорогий, такий', 'А в мене вдома на полиці', 'Не чекай пощади, це'][(i + k) % 3]);
            // Слово-підказка дає риму (i=2 лишається без рими)
            if (i !== 2) await p.locator(`[data-testid=rhyme-${k}] ~ button`).nth(i % 3).click();
            const ok = await p.getAttribute(`[data-testid=rhyme-${k}]`, 'data-ok');
            if ((ok === 'true') !== (i !== 2)) errors.push(`рима ${i}/${k}: ${ok}`);
          }
          if (r === 3 && g.step === 1 && i === 0) await p.click('[data-testid=mode-self]');
          if (i === 0) await shot(p, `rap-05-phone-lines-${r}-${g.step}`);
          await p.click('[data-testid=lines-ok]');
          await p.waitForSelector('[data-testid=lines-edit]');
          if (i === 0) await shot(p, `rap-05-phone-sent-${r}-${g.step}`);
        }),
      );
    }
    if (g.phase === 'stage') {
      await host.waitForTimeout(400);
      await shot(host, `rap-06-stage-${r}`);
    }
    if (g.phase === 'perform') {
      acts++;
      const p = g.performance;
      const names2 = await Promise.all(phones.map((x) => x.locator('[data-testid=groove]').count()));
      await Promise.all(phones.map((x, i) => names2[i] && i !== 1 && quiet(clap(x))));
      const at = (await host.evaluate(() => document.querySelector('[data-testid=rap-now]') !== null)) ? 0 : p.bars[0].at;
      await host.waitForTimeout(Math.max(0, at + p.bars[1].at - p.bars[0].at + p.bars[1].ms * 0.7));
      if (process.env.PAUSE && !paused) {
        paused = true;
        const text = () => host.locator('[data-testid=rap-now]').innerText();
        await quiet(host.click('text=Пауза'));
        await host.waitForTimeout(400);
        const a = await text();
        const steps = await host.evaluate(() => window.__rapBeat.steps);
        await host.waitForTimeout(3000);
        const b = await text();
        const steps2 = await host.evaluate(() => window.__rapBeat.steps);
        await shot(host, 'rap-07-paused');
        if (a !== b || steps !== steps2) errors.push(`пауза не тримає: «${a}» → «${b}», біт ${steps} → ${steps2}`);
        await host.locator('button:has-text("Продовжити")').first().click();
        console.log('пауза: рядок і біт стоять —', a === b && steps === steps2);
      }
      if (p.kind === 'battle')
        for (const x of phones)
          for (let k = 0; k < 2; k++) {
            const b = x.locator('[data-testid=oho]:not([disabled])');
            if (await b.count()) await quiet(b.click({ timeout: 500 }).then(() => ohos++));
          }
      await shot(host, `rap-07-perform-${r}${p.performers.length > 2 ? '-trio' : ''}`);
      const pad = names2.findIndex((n) => n);
      if (pad >= 0) await shot(phones[pad], `rap-07-phone-pad-${r}`);
      for (const x of phones) if (await x.locator('[data-testid=prompter]').count()) await shot(x, `rap-07-phone-prompter-${r}`);
      if (p.bars.length > 3) {
        const now = await host.evaluate(() => performance.now());
        await host.waitForTimeout(Math.min(4000, p.bars[3].at - p.bars[1].at) + 0 * now);
        if ((await state())?.phase === 'perform') await shot(host, `rap-08-later-${r}`);
      }
    }
    if (g.phase === 'vote') {
      await host.waitForTimeout(700);
      await shot(host, `rap-09-vote-${r}${g.ballot.length > 2 ? '-many' : ''}`);
      await Promise.all(
        phones.map(async (p, i) => {
          const cards = p.locator('[data-vote]');
          const n = await cards.count();
          if (n && i < 2) await shot(p, `rap-09-phone-vote-${r}`);
          for (let k = 0; k < Math.min(g.votesEach, n); k++) {
            await quiet(cards.nth((i === N - 1 ? n - 1 : 0) + (i === N - 1 ? -k : k)).click());
            votes++;
            await p.waitForTimeout(100);
          }
        }),
      );
    }
    if (g.phase === 'result') {
      verdicts++;
      await host.waitForTimeout(1300);
      await shot(host, `rap-10-result-${r}`);
      await shot(phones[0], `rap-10-phone-result-${r}`);
    }
  }
  await host.waitForTimeout(2500);
  await shot(host, 'rap-11-final');
  const finished = (await host.locator('text=Ще раз!').count()) > 0;
  const flow = (await host.evaluate(() => window.__flow)) ?? [];
  const cut = await host.evaluate(() => window.__cut);
  const spoken = await host.evaluate(() => window.__spoken);
  console.log(`гравців: ${N}+${BOTS} | виступів: ${acts} | голосів: ${votes} | вердиктів: ${verdicts} | «Ого!»: ${ohos} | найкращий ритм залу: ${hype}% | фінал: ${finished ? 'так' : 'НІ'}`);
  const cues = flow.filter((f) => f.how === 'cue');
  const late = flow.map((f) => f.late).sort((a, b) => a - b);
  console.log(`рядків голосом: ${flow.length}, з них завантажених: ${cues.length}; запізнення мс: середина ${late[late.length >> 1]}, найгірше ${late.at(-1)}; швидкість ${Math.min(...cues.map((c) => c.rate))}…${Math.max(...cues.map((c) => c.rate))}`);
  console.log('не вміщається:', tall.size ? [...tall].join(' | ') : 'усе вміщається');
  console.log(`обірвано фраз: ${cut.length}${cut.length ? ' — ' + cut.slice(0, 5).join(' | ') : ''}; сказано: ${spoken.length}`);
  console.log('errors:', errors.length ? errors.join('\n') : 'none');
  await browser.close();
  process.exit(errors.length || !finished ? 1 : 0);
})();
