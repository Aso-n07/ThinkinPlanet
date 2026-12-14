-- 글마다 공개 여부 + 남의 공개 행성 조회 (Supabase SQL Editor 에서 1회 실행)
-- 기본값은 비공개(false). 공개로 표시된 글만 다른 사용자가 읽을 수 있습니다.
alter table public.thoughts add column if not exists is_public boolean not null default false;

-- 닉네임만 전체 공개 (탈퇴/익명 처리된 경우에도 닉네임만 노출)
create policy "public nickname" on public.users for select using (true);

-- 공개 글은 누구나 읽기 (삭제되지 않은 것만)
create policy "public thoughts read" on public.thoughts for select
  using (is_public and deleted_at is null);

-- 공개 글이 하나라도 들어 있는 행성만 읽기
create policy "public planets read" on public.planets for select using (
  exists (select 1 from public.planet_thoughts pt join public.thoughts t on t.id = pt.thought_id
          where pt.planet_id = planets.id and t.is_public and t.deleted_at is null));

-- 공개 글과 연결된 행성-생각 연결만 읽기
create policy "public planet_thoughts read" on public.planet_thoughts for select using (
  exists (select 1 from public.thoughts t where t.id = thought_id and t.is_public and t.deleted_at is null));
