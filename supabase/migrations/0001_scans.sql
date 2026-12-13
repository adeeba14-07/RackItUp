-- CrackSight scan history.
--
-- Run this once in the Supabase SQL editor (Dashboard → SQL → New query) before
-- the dashboard's Inspections page can show anything. Every row belongs to one
-- signed-in user, and row level security keeps each account to its own scans.

create table if not exists public.scans (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  structure_name text not null,
  structure_type text not null,
  location text not null default '',
  priority text not null,
  risk_score integer,
  crack_count integer not null default 0,
  engine text,
  reason text,
  action text,
  weather_description text,
  annotated_image_url text
);

create index if not exists scans_user_created_idx
  on public.scans (user_id, created_at desc);

alter table public.scans enable row level security;

-- Table privileges. RLS filters *rows*, but Postgres refuses the statement
-- before RLS is ever consulted when the role holds no privilege on the table —
-- that refusal is the "permission denied for table scans" (42501) the dashboard
-- was hitting, and no policy can fix it. Supabase grants these automatically
-- when a table is created through the dashboard UI; creating it with SQL does
-- not, so they are spelled out here.
--
-- Only `authenticated` gets access: every row is scoped to a signed-in user, and
-- leaving `anon` without a grant denies it at the privilege level.
grant select, insert, delete on table public.scans to authenticated;


drop policy if exists "Users read their own scans" on public.scans;
create policy "Users read their own scans"
  on public.scans for select
  using (auth.uid() = user_id);

drop policy if exists "Users insert their own scans" on public.scans;
create policy "Users insert their own scans"
  on public.scans for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users delete their own scans" on public.scans;
create policy "Users delete their own scans"
  on public.scans for delete
  using (auth.uid() = user_id);
