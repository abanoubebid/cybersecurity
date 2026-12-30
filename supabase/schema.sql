-- Run this SQL once in your free Supabase project's SQL Editor.
-- It creates the 3 tables and strict Row Level Security (RLS) policies
-- so each signed-in user can only read and write their own data.

create table if not exists public.rooms (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  section text not null,
  summary text not null,
  links jsonb not null default '[]'::jsonb,
  questions jsonb not null default '[]'::jsonb,
  schedule jsonb not null,
  previous_version jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists rooms_user_id_idx on public.rooms(user_id);

alter table public.rooms enable row level security;

drop policy if exists "Users manage own rooms" on public.rooms;
create policy "Users manage own rooms"
  on public.rooms
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create table if not exists public.review_history (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  room_id text not null,
  room_name text not null,
  reviewed_at timestamptz not null default now(),
  reviewed_date text not null,
  total_questions integer not null,
  correct_first_attempts integer not null,
  score_percent integer not null
);

create index if not exists review_history_user_id_idx on public.review_history(user_id);

alter table public.review_history enable row level security;

drop policy if exists "Users manage own review history" on public.review_history;
create policy "Users manage own review history"
  on public.review_history
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'User',
  updated_at timestamptz not null default now()
);

alter table public.user_settings enable row level security;

drop policy if exists "Users manage own settings" on public.user_settings;
create policy "Users manage own settings"
  on public.user_settings
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
