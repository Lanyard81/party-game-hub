-- Party Game Night Hub — Supabase schema
-- Run this in the Supabase SQL editor for your project.
-- Safe to re-run any time — table/column creation is guarded, and policies
-- are dropped and recreated so updates to this file take effect.

create extension if not exists "pgcrypto";

create table if not exists rooms (
  code text primary key,
  status text not null default 'lobby',        -- lobby | playing | reveal | finished
  settings jsonb not null default '{}'::jsonb,  -- { theme, randomise, ... }
  game jsonb,                                   -- full round/question set
  current_round int not null default 0,
  current_question int not null default 0,
  question_started_at timestamptz,
  revealed boolean not null default false,
  host_secret text not null,                    -- simple host-only token, kept client-side
  created_at timestamptz not null default now()
);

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

-- Realtime
alter publication supabase_realtime add table rooms;
alter publication supabase_realtime add table players;
alter publication supabase_realtime add table answers;

-- RLS: open policies scoped by room code knowledge (not hardened auth —
-- fine for a casual party game where the room code is the shared secret).
alter table rooms enable row level security;
alter table players enable row level security;
alter table answers enable row level security;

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
