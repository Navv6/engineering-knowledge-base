// 배너 그림 만들기: 장면(scenes.js)을 화면 없이 그려 public/art/<글ID>.webp로 저장한다.
//   node tools/article-art/render.cjs            아직 그림이 없는 글만
//   node tools/article-art/render.cjs --all      전부 다시
//   node tools/article-art/render.cjs AI-RAG-001 고른 글만
// three는 이미 있는 개발 의존성을 쓰고, 사이트에는 완성된 그림 파일만 들어간다.
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '../..'), OUT = path.join(ROOT, 'public', 'art');
const args = process.argv.slice(2);
const server = http.createServer((q, r) => {
  const f = path.join(ROOT, path.normalize(decodeURIComponent(q.url.split('?')[0])));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : 'text/html' });
  fs.createReadStream(f).pipe(r);
});
server.listen(0, '127.0.0.1', async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  let failed = 0;
  try {
    const p = await b.newPage();
    p.on('pageerror', (e) => { failed++; console.error(e.message); });
    await p.goto(`http://127.0.0.1:${server.address().port}/tools/article-art/index.html`);
    await p.waitForFunction(() => window.ready, null, { timeout: 30000 });
    fs.mkdirSync(OUT, { recursive: true });
    const file = (k) => path.join(OUT, `${k.split('|')[0]}.webp`);
    const all = await p.evaluate(() => window.keys);
    const ids = args.filter((x) => !x.startsWith('--'));
    const keys = ids.length ? all.filter((k) => ids.includes(k.split('|')[0])) : args.includes('--all') ? all : all.filter((k) => !fs.existsSync(file(k)));
    let bytes = 0;
    for (const k of keys) {
      const buf = Buffer.from((await p.evaluate((x) => window.draw(x), k)).split(',')[1], 'base64');
      fs.writeFileSync(file(k), buf); bytes += buf.length;
    }
    console.log(`그림 ${keys.length}장 · ${(bytes / 1024).toFixed(0)} KB (장면 ${all.length}개)`);
  } catch (e) { failed++; console.error(e.message); }
  await b.close(); server.close(); process.exitCode = failed ? 1 : 0;
});
