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
let bytes = 0, files = 0;
const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else { bytes += fs.statSync(p).size; files++; } } };
walk(dist);
const idx = JSON.parse(fs.readFileSync(path.join(dist, 'data/index.json'), 'utf8'));
console.log(`빌드 완료: dist/ 파일 ${files}개 · ${(bytes / 1048576).toFixed(1)} MB · 책 ${idx.articles.length} · 문항 ${idx.questionCount}`);
