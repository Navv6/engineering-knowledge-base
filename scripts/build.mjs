// 빌드 마무리(ADR-009): Vite가 dist/를 만든 뒤 정적 호스팅용 표시 파일을 둔다.
//  .nojekyll    : GitHub Pages가 _로 시작하는 파일을 숨기지 않게
//  .assetsignore: Cloudflare Worker 정적 파일 업로드에서 제외할 파일(ADR-008)
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './lib.mjs';

const dist = path.join(ROOT, 'dist');
if (!fs.existsSync(path.join(dist, 'index.html'))) { console.error('dist/index.html이 없습니다. vite build가 먼저 실행되어야 합니다.'); process.exit(1); }
fs.writeFileSync(path.join(dist, '.nojekyll'), '');
fs.writeFileSync(path.join(dist, '.assetsignore'), '.nojekyll\n');
// 구형 글꼴(.woff·.ttf): 같은 이름의 .woff2가 있으면 뺀다. 이 사이트가 돌아가는 브라우저는 모두 앞에 적힌 .woff2를 고르므로 내려받지 않는 파일이다.
const assets = path.join(dist, 'assets');
const stem = (f) => f.replace(/-[\w-]{8}\.\w+$/, '');
const names = fs.readdirSync(assets);
const modern = new Set(names.filter((f) => f.endsWith('.woff2')).map(stem));
for (const f of names) if (/\.(woff|ttf)$/.test(f) && modern.has(stem(f))) fs.rmSync(path.join(assets, f));
let bytes = 0, files = 0;
const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else { bytes += fs.statSync(p).size; files++; } } };
walk(dist);
const idx = JSON.parse(fs.readFileSync(path.join(dist, 'data/index.json'), 'utf8'));
console.log(`빌드 완료: dist/ 파일 ${files}개 · ${(bytes / 1048576).toFixed(1)} MB · 책 ${idx.articles.length} · 문항 ${idx.questionCount}`);
