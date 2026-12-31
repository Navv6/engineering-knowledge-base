# 배너 그림 도구

홈 '오늘의 읽기' 배너 오른쪽에 놓는, 글마다 하나씩 있는 그림을 만든다.

- `scenes.js`: 글별 장면(글 하나 = 장면 하나)과 재질·카메라. 판화처럼 어두운 쪽 선이 굵어지는 3D 그림이다.
- `render.cjs`: 장면을 화면 없이 그려 `public/art/<글ID>.webp`(투명 배경, 최대 880×660)로 저장한다. 사이트에는 이 파일만 들어간다.

```bash
node tools/article-art/render.cjs              # 아직 그림이 없는 글만
node tools/article-art/render.cjs AI-RAG-001   # 고른 글만
node tools/article-art/render.cjs --all        # 전부 다시(약 1분)
```

## 새 글의 그림을 더할 때

1. 글의 제목과 첫 학습 목표를 읽고, 분야가 아니라 **그 글의 핵심 내용**을 물체로 옮긴다.
2. 주황(`accent`)은 핵심 하나에만 쓴다. 나머지는 `blue`, `pale`, `white`, `navy`.
3. `Object.assign(S,{ '글ID|한 줄 설명'(g){ … } })` 형식으로 더하고, 그린 그림을 눈으로 확인한다. 글자는 넣지 않는다.

그림이 없는 글은 배너가 지금처럼 목차를 보여 주므로, 그림이 늦어져도 화면은 깨지지 않는다.
