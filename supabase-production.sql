-- Production Supabase schema for Himeco Quest.
-- Run in Supabase Dashboard > SQL Editor.
-- This schema requires Supabase Auth for writes and keeps per-user data private.

-- User account data / cloud progress summary.
create table if not exists public.user_data (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text,
  display_name text,
  username text,
  gems integer not null default 0,
  best_wave integer not null default 0,
  best_level integer not null default 0,
  total_kills integer not null default 0,
  save_data jsonb,
  updated_at timestamptz default now()
);

alter table public.user_data enable row level security;

drop policy if exists "Users can read own user data" on public.user_data;
create policy "Users can read own user data"
  on public.user_data for select
  using (auth.uid() = user_id);

drop policy if exists "Users can upsert own user data" on public.user_data;
create policy "Users can upsert own user data"
  on public.user_data for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own user data" on public.user_data;
create policy "Users can update own user data"
  on public.user_data for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Global chat. Public read; signed-in users can insert their own messages.
create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz default now(),
  username text not null,
  message text not null,
  room text default 'global'
);

alter table public.chat_messages
  add column if not exists user_id uuid references auth.users(id) on delete set null;

create index if not exists chat_messages_room_created_idx
  on public.chat_messages (room, created_at desc);

alter table public.chat_messages enable row level security;

drop policy if exists "Anyone can read chat" on public.chat_messages;
create policy "Anyone can read chat"
  on public.chat_messages for select
  using (true);

drop policy if exists "Signed-in users can insert own chat" on public.chat_messages;
create policy "Signed-in users can insert own chat"
  on public.chat_messages for insert
  with check (
    auth.uid() = user_id
    and char_length(message) between 1 and 180
    and char_length(username) between 2 and 16
    and coalesce(room, 'global') = 'global'
  );

-- Leaderboards. Public read; signed-in users can upsert only their own rows.
create table if not exists public.leaderboards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  username text not null,
  type text not null,
  value bigint not null,
  updated_at timestamptz default now(),
  unique (user_id, type)
);

alter table public.leaderboards
  add column if not exists user_id uuid references auth.users(id) on delete cascade;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'leaderboards_user_id_type_key'
      and conrelid = 'public.leaderboards'::regclass
  ) then
    alter table public.leaderboards
      add constraint leaderboards_user_id_type_key unique (user_id, type);
  end if;
end $$;

create index if not exists leaderboards_type_value_idx
  on public.leaderboards (type, value desc);

alter table public.leaderboards enable row level security;

drop policy if exists "Public read leaderboards" on public.leaderboards;
create policy "Public read leaderboards"
  on public.leaderboards for select
  using (true);

drop policy if exists "Users can insert own leaderboard rows" on public.leaderboards;
create policy "Users can insert own leaderboard rows"
  on public.leaderboards for insert
  with check (
    auth.uid() = user_id
    and type in ('wave', 'essence', 'prestige')
    and value >= 0
    and value <= case
      when type = 'wave' then 5000
      when type = 'essence' then 100000
      when type = 'prestige' then 500
      else 0
    end
  );

drop policy if exists "Users can update own leaderboard rows" on public.leaderboards;
create policy "Users can update own leaderboard rows"
  on public.leaderboards for update
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and type in ('wave', 'essence', 'prestige')
    and value >= 0
    and value <= case
      when type = 'wave' then 5000
      when type = 'essence' then 100000
      when type = 'prestige' then 500
      else 0
    end
  );

-- Per-user past runs.
create table if not exists public.past_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  username text not null,
  wave integer not null default 0,
  level integer not null default 0,
  kills integer not null default 0,
  survival_time integer not null default 0,
  player_class text default 'knight',
  created_at timestamptz default now()
);

create index if not exists past_runs_user_wave_idx
  on public.past_runs (user_id, wave desc, created_at desc);

alter table public.past_runs enable row level security;

drop policy if exists "Users can read own past runs" on public.past_runs;
create policy "Users can read own past runs"
  on public.past_runs for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own past runs" on public.past_runs;
create policy "Users can insert own past runs"
  on public.past_runs for insert
  with check (
    auth.uid() = user_id
    and wave between 0 and 10000
    and level between 0 and 100
    and kills between 0 and 999999
    and survival_time between 0 and 86400
  );

drop policy if exists "Users can delete own past runs" on public.past_runs;
create policy "Users can delete own past runs"
  on public.past_runs for delete
  using (auth.uid() = user_id);
