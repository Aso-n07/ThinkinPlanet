-- 생각별 행성 색상 (Supabase SQL Editor 에서 1회 실행)
-- 색은 생각(thoughts) 단위로 저장합니다. 같은 생각은 일/월/년 행성에 같은 색으로 들어갑니다.
-- null 이면 앱이 저장 순서 기준 기본 팔레트 색을 씁니다 (기존 글 호환).
alter table public.thoughts add column if not exists color text
  check (color is null or color ~ '^#[0-9A-Fa-f]{6}$');
