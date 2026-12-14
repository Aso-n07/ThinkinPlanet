// Gemini API 예시: 집계 결과를 한 문장짜리 회고로 요약
// 키는 코드에 쓰지 않고 환경 변수 GEMINI_API_KEY 에서만 읽습니다.
const API_KEY = process.env.GEMINI_API_KEY;
const MODEL = process.env.GEMINI_MODEL || 'gemini-1.5-flash';

export async function askGemini(prompt) {
  if (!API_KEY) throw new Error('GEMINI_API_KEY 가 없습니다. .env 파일을 확인하세요.');
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': API_KEY, // 키는 헤더로 전달 (URL에 넣지 않음)
    },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
    }),
  });
  if (!res.ok) throw new Error(`Gemini 호출 실패: ${res.status} ${await res.text()}`);
  const data = await res.json();
  return data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
}

// 실행 예시: node --env-file=.env gemini.mjs
if (process.argv[1] && process.argv[1].endsWith('gemini.mjs')) {
  const summary = {
    month: '2026-12',
    colors: [{ color: '#8BB8E8', count: 12 }, { color: '#E8C684', count: 4 }],
    weekdays: { 화: 6, 목: 5 },
  };
  const prompt = `다음 집계를 보고 한국어로 한 문장짜리 월간 회고를 써 주세요.\n${JSON.stringify(summary, null, 2)}`;
  askGemini(prompt).then(console.log).catch(console.error);
}
