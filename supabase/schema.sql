-- 띵킹플래닛 DB 스키마 (설계서 2장 기준)
create extension if not exists "pgcrypto";

do $$ begin
  create type planet_period as enum ('day', 'month', 'year');
exception when duplicate_object then null; end $$;

-- 프로필 (auth.users 와 1:1)
create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  nickname text not null,
  created_at timestamptz not null default now()
);

-- 생각(게시글)
create table if not exists public.thoughts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  content text not null check (char_length(content) between 1 and 2000),
  written_on date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- 행성 (기간 단위 집계)
create table if not exists public.planets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  period_type planet_period not null,
  period_key text not null,
  thought_count int not null default 0,
  char_total int not null default 0,
  color_seed int not null default 0,
  unique (user_id, period_type, period_key)
);

-- 행성-생각 연결 (한 생각은 일·월·년 행성 3개에 속함)
create table if not exists public.planet_thoughts (
  planet_id uuid not null references public.planets(id) on delete cascade,
  thought_id uuid not null references public.thoughts(id) on delete cascade,
  primary key (planet_id, thought_id)
);

-- 탈퇴 기록 (선택한 처리 방식)
create table if not exists public.account_deletions (
  id uuid primary key default gen_random_uuid(),
  user_hash text not null,
  mode text not null check (mode in ('purge', 'retain')),
  requested_at timestamptz not null default now()
);

-- 생각이 바뀔 때 행성 3개(년/월/일)를 맞추는 트리거
create or replace function public.sync_planets() returns trigger language plpgsql as $$
declare
  pid uuid;
  keys text[];
  ptypes planet_period[];
begin
  if (tg_op in ('UPDATE','DELETE')) then
    delete from public.planet_thoughts where thought_id = old.id;
  end if;
  if (tg_op = 'DELETE') or new.deleted_at is not null then
    return old;
  end if;
  ptypes := array['year','month','day']::planet_period[];
  keys := array[to_char(new.written_on,'YYYY'), to_char(new.written_on,'YYYY-MM'), to_char(new.written_on,'YYYY-MM-DD')];
  for i in 1..3 loop
    insert into public.planets (user_id, period_type, period_key)
    values (new.user_id, ptypes[i], keys[i])
    on conflict (user_id, period_type, period_key) do nothing;
    select id into pid from public.planets
      where user_id = new.user_id and period_type = ptypes[i] and period_key = keys[i];
    insert into public.planet_thoughts (planet_id, thought_id) values (pid, new.id)
      on conflict do nothing;
  end loop;
  return new;
end $$;

drop trigger if exists trg_sync_planets on public.thoughts;
create trigger trg_sync_planets after insert or update on public.thoughts
  for each row execute function public.sync_planets();

-- RLS: 본인 데이터만 접근
alter table public.users enable row level security;
alter table public.thoughts enable row level security;
alter table public.planets enable row level security;
alter table public.planet_thoughts enable row level security;
alter table public.account_deletions enable row level security;

create policy "own profile" on public.users for all using (auth.uid() = id) with check (auth.uid() = id);
create policy "own thoughts" on public.thoughts for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own planets" on public.planets for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own planet_thoughts" on public.planet_thoughts for all
  using (exists (select 1 from public.planets p where p.id = planet_id and p.user_id = auth.uid()));
