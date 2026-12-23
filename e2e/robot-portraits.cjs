// Портрети машин «Битви роботів» для телефонів: перемалювати після змін у apps/client/src/games/robots/models.ts.
// Спершу: pnpm --filter @vechirka/client dev. Потім: node e2e/robot-portraits.cjs [http://localhost:5173]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const BASE = process.argv[2] ?? 'http://localhost:5173';
const OUT = path.join(__dirname, '../apps/client/public/robots');

(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage();
  await page.goto(BASE);
  const all = await page.evaluate(async () => (await import('/src/games/robots/portrait.ts')).portraits());
  fs.mkdirSync(OUT, { recursive: true });
  let bytes = 0;
  for (const [name, data] of Object.entries(all)) {
    const buf = Buffer.from(data.split(',')[1], 'base64');
    bytes += buf.length;
    fs.writeFileSync(path.join(OUT, `${name}.webp`), buf);
  }
  console.log(`Портретів: ${Object.keys(all).length}, разом ${Math.round(bytes / 1024)} КБ`);
  await browser.close();
})();
