# ThinkinPlanet (띵킹플래닛)

생각을 적으면 일(日) / 월(月) / 년(年) 단위로 행성이 생기고, 3D 우주에서 기간별 생각을 돌아보는 서비스입니다.

## 구성
- `index.html` : 랜딩 (우주 테마, 스크롤/버튼/드래그로 시계 방향 회전), 로그인/가입, 햄버거 메뉴
- `app.html` : 게시판(생각 작성·수정·삭제) + 3D 행성 뷰(회전·줌·클릭 시 모달)
- `supabase/schema.sql` : 테이블, 행성 자동 생성 트리거, RLS 정책
- 설계서: `docs/thinkinplanet_design.md`

## 실행
정적 파일이라 별도 빌드 없이 열면 됩니다. 로컬 확인은 `python3 -m http.server 8080` 후 http://localhost:8080 접속.

현재 버전은 브라우저 localStorage 에 저장하는 MVP입니다. Supabase 연동 시 `js/store.js` 의 함수를 Supabase 호출로 바꾸고 `supabase/schema.sql` 을 실행하세요.

## 로드맵
설계서 4장 참고 (기반 → 인증 → 게시판 → 3D 뷰 → 랜딩 → 탈퇴 → 모바일/APK → 배포).
