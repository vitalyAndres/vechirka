// Імітація API Pixabay для e2e (справжній pixabay.com потребує ключа й інтернету).
// Запуск: node e2e/fake-pixabay.cjs [порт=4599]; сервер гри — з PIXABAY_API=http://127.0.0.1:4599/api
// Ключ: test-key-0000000000. Картинки — фото з базового набору (assets/pp-images).
const http = require('http');
const fs = require('fs');
const path = require('path');
const PORT = Number(process.argv[2]) || 4599;
const KEY = 'test-key-0000000000';
const DIR = path.resolve(__dirname, '../apps/server/assets/pp-images');
const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.jpg'));

http
  .createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    const img = url.pathname.match(/^\/img\/(\d+)\.jpg$/);
    if (img) return void res.writeHead(200, { 'content-type': 'image/jpeg' }).end(fs.readFileSync(path.join(DIR, files[Number(img[1]) % files.length])));
    if (url.pathname !== '/api/') return void res.writeHead(404).end();
    if (url.searchParams.get('key') !== KEY) return void res.writeHead(400).end('[ERROR 400] Invalid or missing API key');
    const hit = (n) => ({
      id: 1000 + n,
      pageURL: `https://pixabay.com/photos/${1000 + n}/`,
      tags: `${url.searchParams.get('q') ?? 'photo'}, funny, ${n}`,
      webformatURL: `http://127.0.0.1:${PORT}/img/${n}.jpg`,
      imageWidth: 640,
      imageHeight: 480,
      user: ['Olena_Foto', 'kozak77', 'Pexel_fan', 'sunny-day'][n % 4],
    });
    const json = (o) => res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(o));
    const id = url.searchParams.get('id');
    if (id) return void json({ total: 1, totalHits: 1, hits: [hit(Number(id) - 1000)] });
    const page = Number(url.searchParams.get('page') || 1);
    const per = Number(url.searchParams.get('per_page') || 20);
    if (page > 3) return void res.writeHead(400).end('[ERROR 400] "page" is out of valid range.');
    json({ total: 60, totalHits: 60, hits: Array.from({ length: per }, (_, i) => hit((page - 1) * per + i)) });
  })
  .listen(PORT, '127.0.0.1', () => console.log(`fake pixabay on ${PORT}`));
