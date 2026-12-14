# Gemini API 예시

1. `cp .env.example .env` 후 `GEMINI_API_KEY` 에 키 입력
2. `npm start` 로 실행 (Node.js 20.6 이상)

키는 Google AI Studio 에서 발급합니다. 키는 채팅, 코드, 이슈에 올리지 마세요.
이 웹앱은 정적 사이트라 브라우저에 키를 넣으면 안 됩니다. 실제 호출은 Supabase Edge Function 에서 하고, 키는 `supabase secrets set GEMINI_API_KEY=...` 로 저장하세요.
