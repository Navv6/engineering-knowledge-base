// 30초 설명 피드백 프롬프트. 학습 페이지(app.js)와 피드백 전용 아티팩트(feedback.js)가 같은 문장을 쓴다.
// a: { title, objectives[], summaryText }  text: 학습자 설명

export const EXPLAIN_MIN = 20;
export const EXPLAIN_MAX = 2000;

export function feedbackPrompt(a, text) {
  return `너는 공학 개념 설명을 평가하는 튜터다. 학습자가 "${a.title}"을(를) 30초 안에 설명하려고 쓴 글을 평가하라.\n\n[학습 목표]\n${a.objectives.map((o) => `- ${o}`).join('\n')}\n\n[설명집 핵심 요약]\n${a.summaryText}\n\n[학습자 설명]\n${text}\n\n한국어로, 다음 형식으로만 답하라.\n1) 잘 설명한 점: 1~2줄\n2) 빠졌거나 부정확한 점: 최대 3개, 각 1줄. 왜 그런지 근거를 붙인다.\n3) 고쳐 쓴 한두 문장 예시\n위 학습 목표와 요약에 근거해 판단하고, 근거가 없는 사실은 지어내지 마라. 확실하지 않으면 그렇다고 말하라. 전체 400자 이내.`;
}

export function feedbackError(e) {
  return e?.code === 'not_granted' ? 'Claude 호출이 허용되지 않아 피드백을 받을 수 없습니다.'
    : e?.code === 'rate_limited' ? '잠시 뒤 다시 시도하세요(사용량 제한).'
      : '피드백을 받지 못했습니다. 잠시 뒤 다시 시도하세요.';
}
