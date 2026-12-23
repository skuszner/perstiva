-- Supabase publishes the "public" schema as a web API. Everything here lives in a private schema
-- instead, so browsers can only reach it through our own function.
create schema perstiva;
revoke all on schema perstiva from public;
set search_path = perstiva;

-- What the function uses for a signed-in user's queries. It can't sign in, and row-level security applies to it.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'perstiva_app') then create role perstiva_app nologin; end if;
end $$;
grant perstiva_app to current_user;

-- Matches JavaScript's Date.toISOString().
create function iso(t timestamptz) returns text language sql stable
  as $$ select to_char(t at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') $$;

-- ── Training data ──────────────────────────────────────────────────────────
-- Ids are generated on devices (possibly offline, possibly as a guest), so every key is scoped by
-- user: one person's ids can never collide with, or reveal, another's.
create table sync_state (
  user_id uuid primary key references auth.users on delete cascade,
  rev integer not null default 0,
  -- How many times the user has cleared their data.
  epoch integer not null default 0
);
create table user_settings (
  user_id uuid primary key references auth.users on delete cascade,
  unit text not null check (unit in ('kg','lb')),
  default_rest_seconds integer not null check (default_rest_seconds between 0 and 1800),
  auto_rest boolean not null,
  weekly_targets jsonb not null,
  rest_weeks jsonb not null,
  cycle jsonb not null default '[]',
  updated_at timestamptz not null,
  rev integer not null
);
create table exercises (
  user_id uuid not null references auth.users on delete cascade,
  id uuid not null,
  name text not null,
  description text not null,
  muscle_group text not null,
  secondary_muscles jsonb not null,
  equipment text not null,
  category text not null check (category in ('compound','isolation')),
  tracking text not null check (tracking in ('weight','bodyweight')),
  image_url text,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  rev integer not null,
  primary key (user_id, id)
);
create table routines (
  user_id uuid not null references auth.users on delete cascade,
  id uuid not null,
  name text not null,
  description text not null,
  days jsonb not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  rev integer not null,
  primary key (user_id, id)
);
-- exercise_id has no foreign key: it may point at the built-in catalogue, which ships with the code.
create table routine_exercises (
  user_id uuid not null,
  routine_id uuid not null,
  id uuid not null,
  exercise_id uuid not null,
  position integer not null,
  target_sets integer not null check (target_sets between 1 and 20),
  reps_min integer not null check (reps_min >= 1),
  reps_max integer not null check (reps_max >= reps_min),
  rest_seconds integer,
  primary key (user_id, routine_id, id),
  foreign key (user_id, routine_id) references routines on delete cascade
);
create table workouts (
  user_id uuid not null references auth.users on delete cascade,
  id uuid not null,
  routine_id uuid, -- provenance only; the routine may since have changed or gone
  name text not null,
  status text not null check (status in ('active','completed')),
  started_at timestamptz not null,
  completed_at timestamptz,
  local_date date not null,
  paused_at timestamptz,
  paused_ms bigint not null check (paused_ms >= 0),
  duration_seconds integer check (duration_seconds >= 0),
  notes text not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  rev integer not null,
  primary key (user_id, id),
  check (status = 'active' or completed_at >= started_at)
);
create index workouts_history on workouts (user_id, completed_at desc) where status = 'completed' and deleted_at is null;
-- Exercise details are copied here so history survives edits to, or deletion of, the exercise.
create table workout_exercises (
  user_id uuid not null,
  workout_id uuid not null,
  id uuid not null,
  exercise_id uuid not null,
  exercise_name text not null,
  muscle_group text not null,
  secondary_muscles jsonb not null,
  equipment text not null,
  tracking text not null,
  position integer not null,
  notes text not null,
  rest_seconds integer,
  reps_min integer,
  reps_max integer,
  primary key (user_id, workout_id, id),
  foreign key (user_id, workout_id) references workouts on delete cascade
);
create index workout_exercises_by_exercise on workout_exercises (user_id, exercise_id);
create table workout_sets (
  user_id uuid not null,
  workout_id uuid not null,
  workout_exercise_id uuid not null,
  id uuid not null,
  position integer not null,
  set_type text not null check (set_type in ('normal','warmup','drop','failure')),
  weight_kg numeric(7,3) check (weight_kg >= 0),
  reps integer check (reps >= 0),
  completed boolean not null,
  completed_at timestamptz,
  primary key (user_id, workout_id, workout_exercise_id, id),
  foreign key (user_id, workout_id, workout_exercise_id) references workout_exercises on delete cascade
);

-- ── Progression: an append-only ledger. The key makes double rewards impossible. ──
create table xp_events (
  user_id uuid not null references auth.users on delete cascade,
  key text not null,
  kind text not null check (kind in ('workout','record','week','achievement')),
  amount integer not null check (amount > 0),
  label text not null,
  day date not null,
  at timestamptz not null,
  rev integer not null,
  primary key (user_id, key)
);
create table achievements (
  user_id uuid not null references auth.users on delete cascade,
  id text not null,
  at timestamptz not null,
  rev integer not null,
  primary key (user_id, id)
);

create index exercises_rev on exercises (user_id, rev);
create index routines_rev on routines (user_id, rev);
create index workouts_rev on workouts (user_id, rev);
create index xp_events_rev on xp_events (user_id, rev);
create index achievements_rev on achievements (user_id, rev);

-- ── Row-level security ─────────────────────────────────────────────────────
do $$ declare t text; begin
  foreach t in array array['sync_state','user_settings','exercises','routines','routine_exercises','workouts',
                           'workout_exercises','workout_sets','xp_events','achievements'] loop
    execute format('alter table %I enable row level security', t);
    execute format('alter table %I force row level security', t);
    execute format($p$create policy own_rows on %I
      using (user_id = nullif(current_setting('app.user_id', true), '')::uuid)
      with check (user_id = nullif(current_setting('app.user_id', true), '')::uuid)$p$, t);
    execute format('grant select, insert, update, delete on %I to perstiva_app', t);
  end loop;
end $$;
-- XP and achievements are permanent, so the application cannot change or remove them.
revoke update, delete on xp_events, achievements from perstiva_app;
grant usage on schema perstiva to perstiva_app;
reset search_path;
