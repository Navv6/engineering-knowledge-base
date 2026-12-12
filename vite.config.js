// Vite 설정(ADR-009). 해시 라우터 + 상대 경로(base './')라 GitHub Pages 하위 경로와 Worker 루트 모두에서 그대로 동작한다.
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 900,
  },
});
