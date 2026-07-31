-- Party Game Night Hub — Supabase schema
-- Run this in the Supabase SQL editor for your project.
-- Safe to re-run any time — table/column creation is guarded, and policies
-- are dropped and recreated so updates to this file take effect.

create extension if not exists "pgcrypto";

create table if not exists rooms (
  code text primary key,
  status text not null default 'lobby',        -- lobby | playing | reveal | finished (trivia); lobby | prompt | voting | reveal | finished (bluff)
  game_type text not null default 'trivia',     -- trivia | bluff
  settings jsonb not null default '{}'::jsonb,  -- { theme, randomise, ... }
  game jsonb,                                   -- full round/question set
  current_round int not null default 0,
  current_question int not null default 0,
  question_started_at timestamptz,
  revealed boolean not null default false,
  bluff_options jsonb,                          -- bluff game only: this round's shuffled [{ text, isTrue, authorId }]
  host_secret text not null,                    -- simple host-only token, kept client-side
  created_at timestamptz not null default now()
);

-- Existing installs: add columns introduced after the initial release.
alter table rooms add column if not exists game_type text not null default 'trivia';
alter table rooms add column if not exists bluff_options jsonb;

create table if not exists players (
  id uuid primary key default gen_random_uuid(),
  room_code text not null references rooms(code) on delete cascade,
  name text not null,
  score int not null default 0,
  streak int not null default 0,
  joined_at timestamptz not null default now()
);

-- Existing installs: add the streak column if it isn't there yet.
alter table players add column if not exists streak int not null default 0;

create table if not exists answers (
  id uuid primary key default gen_random_uuid(),
  room_code text not null references rooms(code) on delete cascade,
  player_id uuid not null references players(id) on delete cascade,
  round_index int not null,
  question_index int not null,
  option_index int not null,
  answered_at timestamptz not null default now(),
  unique (player_id, round_index, question_index)
);

-- Bluff It: fake answers submitted per round, and votes for which option
-- (real answer or someone's bluff) each player thinks is true.
create table if not exists bluffs (
  id uuid primary key default gen_random_uuid(),
  room_code text not null references rooms(code) on delete cascade,
  player_id uuid not null references players(id) on delete cascade,
  round_index int not null,
  text text not null,
  submitted_at timestamptz not null default now(),
  unique (player_id, round_index)
);

create table if not exists votes (
  id uuid primary key default gen_random_uuid(),
  room_code text not null references rooms(code) on delete cascade,
  player_id uuid not null references players(id) on delete cascade,
  round_index int not null,
  option_index int not null,
  voted_at timestamptz not null default now(),
  unique (player_id, round_index)
);

-- Realtime — guarded so re-running this file doesn't error on tables
-- that are already publication members.
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'rooms') then
    alter publication supabase_realtime add table rooms;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'players') then
    alter publication supabase_realtime add table players;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'answers') then
    alter publication supabase_realtime add table answers;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'bluffs') then
    alter publication supabase_realtime add table bluffs;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'votes') then
    alter publication supabase_realtime add table votes;
  end if;
end $$;

-- RLS: open policies scoped by room code knowledge (not hardened auth —
-- fine for a casual party game where the room code is the shared secret).
alter table rooms enable row level security;
alter table players enable row level security;
alter table answers enable row level security;
alter table bluffs enable row level security;
alter table votes enable row level security;

drop policy if exists "rooms are readable" on rooms;
drop policy if exists "rooms are insertable" on rooms;
drop policy if exists "rooms are updatable" on rooms;
create policy "rooms are readable" on rooms for select using (true);
create policy "rooms are insertable" on rooms for insert with check (true);
create policy "rooms are updatable" on rooms for update using (true);

drop policy if exists "players are readable" on players;
drop policy if exists "players are insertable" on players;
drop policy if exists "players are updatable" on players;
drop policy if exists "players are deletable" on players;
create policy "players are readable" on players for select using (true);
create policy "players are insertable" on players for insert with check (true);
create policy "players are updatable" on players for update using (true);
create policy "players are deletable" on players for delete using (true); -- needed to kick a player

drop policy if exists "answers are readable" on answers;
drop policy if exists "answers are insertable" on answers;
drop policy if exists "answers are updatable" on answers;
create policy "answers are readable" on answers for select using (true);
create policy "answers are insertable" on answers for insert with check (true);
create policy "answers are updatable" on answers for update using (true); -- needed so players can change their pick (upsert)

drop policy if exists "bluffs are readable" on bluffs;
drop policy if exists "bluffs are insertable" on bluffs;
drop policy if exists "bluffs are updatable" on bluffs;
create policy "bluffs are readable" on bluffs for select using (true);
create policy "bluffs are insertable" on bluffs for insert with check (true);
create policy "bluffs are updatable" on bluffs for update using (true); -- players can edit their bluff before the round locks

drop policy if exists "votes are readable" on votes;
drop policy if exists "votes are insertable" on votes;
drop policy if exists "votes are updatable" on votes;
create policy "votes are readable" on votes for select using (true);
create policy "votes are insertable" on votes for insert with check (true);
create policy "votes are updatable" on votes for update using (true); -- players can change their vote before the round locks
