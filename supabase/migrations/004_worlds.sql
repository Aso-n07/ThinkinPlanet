-- 세계관(여러 행성 묶음) 기능 (Supabase SQL Editor 에서 1회 실행)
-- world_id 가 null 인 생각은 '기본 세계관'에 속합니다.
create table if not exists public.worlds (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 30),
  created_at timestamptz not null default now()
);
alter table public.worlds enable row level security;
drop policy if exists "own worlds" on public.worlds;
create policy "own worlds" on public.worlds for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

alter table public.thoughts add column if not exists world_id uuid references public.worlds(id) on delete set null;
