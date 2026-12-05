-- =============================================================================
-- QA Test Case Manager: database schema
--
-- Run this once in the Supabase SQL editor of a NEW, empty project.
--
-- Rebuilt from an export of the live database (columns, constraints, indexes,
-- RLS policies, functions and triggers). It creates, in order:
--   1. tables, constraints and indexes
--   2. functions (roll-ups, cloning, run start, CSV export, reports)
--   3. triggers (per-project numbering, project-code lock, profile creation,
--      role/active-status protection)
--   4. Row Level Security policies
--
-- Afterwards, see the "Database Setup" section of the README for creating the
-- first admin and the demo account.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. Tables
-- -----------------------------------------------------------------------------

create table public.profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  display_name text check (display_name is null or display_name ~ '\S'),
  role         text not null default 'user',
  created_at   timestamptz not null default now(),
  is_active    boolean not null default true,
  email        text
);

create table public.projects (
  id                  uuid primary key default gen_random_uuid(),
  code                text not null unique check (code ~ '^[A-Z0-9]{2,10}$'),
  name                text not null check (name ~ '\S'),
  description         text,
  created_at          timestamptz not null default now(),
  archived_at         timestamptz,
  -- Counters behind the per-project numbers (DEMO-12, M-03, S-04, SB-02).
  -- Advanced by the assign_project_seq() trigger; never write to them by hand.
  next_test_case_seq  integer not null default 1,
  next_module_seq     integer not null default 1,
  next_suite_seq      integer not null default 1,
  next_step_block_seq integer not null default 1
);

create table public.test_cases (
  id            uuid primary key default gen_random_uuid(),
  title         text not null check (title ~ '\S'),
  preconditions text,
  created_at    timestamptz not null default now(),
  seq_number    integer not null,            -- set by trigger
  archived_at   timestamptz,
  priority      text not null default 'medium'
                check (priority in ('low', 'medium', 'high', 'critical')),
  project_id    uuid not null references public.projects(id),
  steps         jsonb not null default '[]'::jsonb check (jsonb_typeof(steps) = 'array'),
  steps_text    text not null default '',
  constraint test_cases_id_project_key  unique (id, project_id),
  constraint test_cases_project_seq_key unique (project_id, seq_number)
);

create table public.modules (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (name ~ '\S'),
  description text,
  created_at  timestamptz not null default now(),
  seq_number  integer not null,              -- set by trigger
  archived_at timestamptz,
  project_id  uuid not null references public.projects(id),
  constraint modules_id_project_key  unique (id, project_id),
  constraint modules_project_seq_key unique (project_id, seq_number)
);

create table public.suites (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (name ~ '\S'),
  description text,
  created_at  timestamptz not null default now(),
  seq_number  integer not null,              -- set by trigger
  archived_at timestamptz,
  project_id  uuid not null references public.projects(id),
  constraint suites_id_project_key  unique (id, project_id),
  constraint suites_project_seq_key unique (project_id, seq_number)
);

create table public.step_blocks (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references public.projects(id),
  seq_number  integer not null,              -- set by trigger
  title       text not null check (title ~ '\S'),
  steps       jsonb not null default '[]'::jsonb check (jsonb_typeof(steps) = 'array'),
  steps_text  text not null default '',
  created_at  timestamptz not null default now(),
  archived_at timestamptz,
  constraint step_blocks_id_project_id_key         unique (id, project_id),
  constraint step_blocks_project_id_seq_number_key unique (project_id, seq_number)
);

create table public.module_cases (
  id           uuid primary key default gen_random_uuid(),
  module_id    uuid not null,
  test_case_id uuid not null,
  created_at   timestamptz not null default now(),
  position     integer,
  project_id   uuid not null,
  foreign key (module_id, project_id)
    references public.modules(id, project_id) on delete cascade,
  foreign key (test_case_id, project_id)
    references public.test_cases(id, project_id) on delete cascade
);

create table public.suite_cases (
  id           uuid primary key default gen_random_uuid(),
  suite_id     uuid not null,
  test_case_id uuid not null,
  created_at   timestamptz not null default now(),
  position     integer,
  project_id   uuid not null,
  foreign key (suite_id, project_id)
    references public.suites(id, project_id) on delete cascade,
  foreign key (test_case_id, project_id)
    references public.test_cases(id, project_id) on delete cascade
);

create table public.test_runs (
  id            uuid primary key default gen_random_uuid(),
  suite_id      uuid not null,
  tester_name   text not null,
  status        text not null default 'in_progress',
  started_at    timestamptz not null default now(),
  completed_at  timestamptz,
  os            text,
  build_version text,
  outcome       text,
  started_by    uuid references public.profiles(id) on delete set null,
  project_id    uuid not null references public.projects(id),
  devices       jsonb,                        -- snapshot of the devices used
  foreign key (suite_id, project_id) references public.suites(id, project_id)
);

create table public.run_results (
  id                uuid primary key default gen_random_uuid(),
  test_run_id       uuid not null references public.test_runs(id) on delete cascade,
  test_case_id      uuid references public.test_cases(id) on delete set null,
  title             text not null,
  status            text not null default 'pending',
  notes             text,
  updated_at        timestamptz not null default now(),
  test_case_code    text,                     -- e.g. DEMO-12, frozen at run start
  position          integer,
  steps             jsonb not null default '[]'::jsonb check (jsonb_typeof(steps) = 'array'),
  step_results      jsonb not null default '{}'::jsonb,
  status_overridden boolean not null default false
);

create table public.user_devices (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  name        text not null,
  device_type text not null default 'other'
              check (device_type in ('phone', 'tablet', 'laptop', 'desktop', 'other')),
  cpu         text,
  gpu         text,
  ram         text,
  os          text,
  notes       text,
  created_at  timestamptz not null default now()
);


-- Indexes (the unique ones above already have their own)

create index test_cases_steps_gin        on public.test_cases using gin (steps jsonb_path_ops);
create index user_devices_user_id_idx    on public.user_devices (user_id);
create index test_runs_started_at_idx    on public.test_runs (started_at desc);
create index test_runs_suite_id_idx      on public.test_runs (suite_id);
create index test_runs_started_by_idx    on public.test_runs (started_by);
create index test_runs_project_id_idx    on public.test_runs (project_id);
create index module_cases_module_id_idx  on public.module_cases (module_id);
create index module_cases_test_case_id_idx on public.module_cases (test_case_id);
create index module_cases_project_id_idx on public.module_cases (project_id);
create index suite_cases_suite_id_idx    on public.suite_cases (suite_id);
create index suite_cases_test_case_id_idx on public.suite_cases (test_case_id);
create index suite_cases_project_id_idx  on public.suite_cases (project_id);
create index run_results_test_run_id_idx on public.run_results (test_run_id);
create index run_results_test_case_id_idx on public.run_results (test_case_id);


-- -----------------------------------------------------------------------------
-- 2. Functions
-- -----------------------------------------------------------------------------

-- rollup_step_status
CREATE OR REPLACE FUNCTION public.rollup_step_status(p_steps jsonb, p_step_results jsonb)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  with per_step as (
    select coalesce(p_step_results -> (st.elem ->> 'id') ->> 'status', 'pending') as status
    from jsonb_array_elements(coalesce(p_steps, '[]'::jsonb)) as st(elem)
  ),
  s as (
    select
      count(*)                                      as total,
      count(*) filter (where status = 'fail')       as n_fail,
      count(*) filter (where status = 'blocked')    as n_blocked,
      count(*) filter (where status = 'pass')       as n_pass,
      count(*) filter (where status = 'skipped')    as n_skipped
    from per_step
  )
  select case
    when total = 0                      then 'pending'
    when n_fail > 0                     then 'fail'
    when n_blocked > 0                  then 'blocked'
    when n_pass + n_skipped < total     then 'pending'
    when n_pass > 0                     then 'pass'
    else 'skipped'
  end
  from s;
$function$;

-- expand_steps
CREATE OR REPLACE FUNCTION public.expand_steps(p_steps jsonb)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select coalesce(jsonb_agg(x.item order by x.ord, x.sub), '[]'::jsonb)
  from (
    -- the case's own steps, in place
    select s.ord, 0 as sub, s.elem as item
      from jsonb_array_elements(p_steps) with ordinality as s(elem, ord)
     where coalesce(s.elem ->> 'type', 'step') <> 'block'
    union all
    -- each reference replaced by that block's steps, in the block's order
    select s.ord, b.sub, b.elem
      from jsonb_array_elements(p_steps) with ordinality as s(elem, ord)
      join step_blocks sb on sb.id::text = s.elem ->> 'block_id'
     cross join lateral jsonb_array_elements(sb.steps) with ordinality as b(elem, sub)
     where s.elem ->> 'type' = 'block'
  ) x
$function$;

-- clone_source_project
CREATE OR REPLACE FUNCTION public.clone_source_project(p_kind text, p_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
declare
  v_project uuid;
begin
  if p_kind = 'test_case' then
    select project_id into v_project from test_cases where id = p_id;
  elsif p_kind = 'module' then
    select project_id into v_project from modules where id = p_id;
  elsif p_kind = 'suite' then
    select project_id into v_project from suites where id = p_id;
  else
    raise exception 'Unknown item type: %', p_kind;
  end if;
  return v_project;
end;
$function$;

-- clone_scope
CREATE OR REPLACE FUNCTION public.clone_scope(p_kind text, p_id uuid)
 RETURNS TABLE(case_ids uuid[], module_ids uuid[])
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
declare
  v_cases uuid[] := '{}';
  v_modules uuid[] := '{}';
begin
  if p_kind = 'test_case' then
    v_cases := array[p_id];
  elsif p_kind = 'module' then
    select coalesce(array_agg(x.test_case_id order by x.pos, x.created_at), '{}')
      into v_cases
    from (
      select mc.test_case_id, coalesce(mc.position, 2147483647) as pos, mc.created_at
      from module_cases mc
      join test_cases tc on tc.id = mc.test_case_id
      where mc.module_id = p_id and tc.archived_at is null
    ) x;
  elsif p_kind = 'suite' then
    select coalesce(array_agg(x.test_case_id order by x.pos, x.created_at), '{}')
      into v_cases
    from (
      select sc.test_case_id, coalesce(sc.position, 2147483647) as pos, sc.created_at
      from suite_cases sc
      join test_cases tc on tc.id = sc.test_case_id
      where sc.suite_id = p_id and tc.archived_at is null
    ) x;
  else
    raise exception 'Unknown item type: %', p_kind;
  end if;
 
  if p_kind = 'module' then
    v_modules := array[p_id];
  else
    select coalesce(array_agg(s.id order by s.seq_number), '{}')
      into v_modules
    from (
      select distinct m.id, m.seq_number
      from module_cases mc
      join modules m on m.id = mc.module_id
      where mc.test_case_id = any(v_cases) and m.archived_at is null
    ) s;
  end if;
 
  return query select v_cases, v_modules;
end;
$function$;

-- clone_preview
CREATE OR REPLACE FUNCTION public.clone_preview(p_kind text, p_id uuid, p_target_project_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
declare
  v_source uuid;
  v_target_archived timestamptz;
  v_case_ids uuid[];
  v_module_ids uuid[];
  v_reused int;
begin
  v_source := clone_source_project(p_kind, p_id);
  if v_source is null then
    raise exception 'That item could not be found.';
  end if;
 
  select archived_at into v_target_archived from projects where id = p_target_project_id;
  if not found then
    raise exception 'The target project does not exist.';
  end if;
  if v_target_archived is not null then
    raise exception 'The target project is archived.';
  end if;
  if v_source = p_target_project_id then
    raise exception 'Choose a different project from the one this item is already in.';
  end if;
 
  select cs.case_ids, cs.module_ids
    into v_case_ids, v_module_ids
  from clone_scope(p_kind, p_id) cs;
 
  select count(*) into v_reused
  from modules m
  where m.id = any(v_module_ids)
    and exists (
      select 1 from modules t
      where t.project_id = p_target_project_id
        and t.archived_at is null
        and lower(t.name) = lower(m.name)
    );
 
  return jsonb_build_object(
    'cases', coalesce(array_length(v_case_ids, 1), 0),
    'modules', coalesce(array_length(v_module_ids, 1), 0),
    'modules_reused', v_reused
  );
end;
$function$;

-- clone_to_project
CREATE OR REPLACE FUNCTION public.clone_to_project(p_kind text, p_id uuid, p_target_project_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_source uuid;
  v_target_archived timestamptz;
  v_case_ids uuid[];
  v_module_ids uuid[];
  v_new_case_ids uuid[] := '{}';
  v_new_module_ids uuid[] := '{}';
  v_modules_created int := 0;
  v_modules_reused int := 0;
  v_top uuid;
  v_new uuid;
  v_new_m uuid;
  v_new_c uuid;
  v_idx int;
  v_pos int;
  r record;
begin
  v_source := clone_source_project(p_kind, p_id);
  if v_source is null then
    raise exception 'That item could not be found.';
  end if;

  select archived_at into v_target_archived from projects where id = p_target_project_id;
  if not found then
    raise exception 'The target project does not exist.';
  end if;
  if v_target_archived is not null then
    raise exception 'The target project is archived.';
  end if;
  if v_source = p_target_project_id then
    raise exception 'Choose a different project from the one this item is already in.';
  end if;

  select cs.case_ids, cs.module_ids
    into v_case_ids, v_module_ids
  from clone_scope(p_kind, p_id) cs;

  -- 1. Copy the test cases, in source order.
  for v_idx in 1 .. coalesce(array_length(v_case_ids, 1), 0) loop
    -- Step Block references become plain steps: the other project does not have
    -- these blocks, and a copy should stand on its own.
    insert into test_cases (project_id, title, preconditions, steps, steps_text, priority)
    select p_target_project_id, title, preconditions, expand_steps(steps), steps_text, priority
    from test_cases
    where id = v_case_ids[v_idx]
    returning id into v_new;
    v_new_case_ids := v_new_case_ids || v_new;
  end loop;

  -- 2. Create or reuse the modules.
  for v_idx in 1 .. coalesce(array_length(v_module_ids, 1), 0) loop
    v_new := null;
    select t.id into v_new
    from modules t
    where t.project_id = p_target_project_id
      and t.archived_at is null
      and lower(t.name) = (select lower(name) from modules where id = v_module_ids[v_idx])
    order by t.seq_number
    limit 1;

    if v_new is null then
      insert into modules (project_id, name, description)
      select p_target_project_id, name, description
      from modules
      where id = v_module_ids[v_idx]
      returning id into v_new;
      v_modules_created := v_modules_created + 1;
    else
      v_modules_reused := v_modules_reused + 1;
    end if;
    v_new_module_ids := v_new_module_ids || v_new;
  end loop;

  -- 3. Link copied cases to the modules (only links among copied items),
  --    appending after whatever a reused module already contains.
  for r in
    select mc.module_id, mc.test_case_id
    from module_cases mc
    where mc.module_id = any(v_module_ids)
      and mc.test_case_id = any(v_case_ids)
    order by mc.module_id, coalesce(mc.position, 2147483647), mc.created_at
  loop
    v_new_m := v_new_module_ids[array_position(v_module_ids, r.module_id)];
    v_new_c := v_new_case_ids[array_position(v_case_ids, r.test_case_id)];
    select coalesce(max(position), -1) + 1 into v_pos
    from module_cases where module_id = v_new_m;
    insert into module_cases (project_id, module_id, test_case_id, position)
    values (p_target_project_id, v_new_m, v_new_c, v_pos);
  end loop;

  -- 4. Suites: create the suite and link the copied cases in order.
  if p_kind = 'suite' then
    insert into suites (project_id, name, description)
    select p_target_project_id, name, description
    from suites
    where id = p_id
    returning id into v_top;

    for v_idx in 1 .. coalesce(array_length(v_new_case_ids, 1), 0) loop
      insert into suite_cases (project_id, suite_id, test_case_id, position)
      values (p_target_project_id, v_top, v_new_case_ids[v_idx], v_idx - 1);
    end loop;
  elsif p_kind = 'module' then
    v_top := v_new_module_ids[1];
  else
    v_top := v_new_case_ids[1];
  end if;

  return jsonb_build_object(
    'id', v_top,
    'cases', coalesce(array_length(v_new_case_ids, 1), 0),
    'modules_created', v_modules_created,
    'modules_reused', v_modules_reused
  );
end;
$function$;

-- clone_step_block
CREATE OR REPLACE FUNCTION public.clone_step_block(p_id uuid, p_target_project_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_source uuid;
  v_target_archived timestamptz;
  v_new uuid;
begin
  select project_id into v_source from step_blocks where id = p_id;
  if v_source is null then
    raise exception 'That item could not be found.';
  end if;

  select archived_at into v_target_archived from projects where id = p_target_project_id;
  if not found then
    raise exception 'The target project does not exist.';
  end if;
  if v_target_archived is not null then
    raise exception 'The target project is archived.';
  end if;
  if v_source = p_target_project_id then
    raise exception 'Choose a different project from the one this item is already in.';
  end if;

  -- The copy gets the next Step Block number in the target project. A block
  -- holds plain steps only (blocks cannot contain blocks), so nothing else needs
  -- to be copied or resolved.
  insert into step_blocks (project_id, title, steps, steps_text)
  select p_target_project_id, title, steps, steps_text
  from step_blocks
  where id = p_id
  returning id into v_new;

  return jsonb_build_object('id', v_new);
end;
$function$;

-- export_test_cases
CREATE OR REPLACE FUNCTION public.export_test_cases(p_project_id uuid, p_suite_id uuid DEFAULT NULL::uuid, p_module_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(id uuid, seq_number integer, title text, preconditions text, steps jsonb, priority text, module_names text[])
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select
    tc.id,
    tc.seq_number,
    tc.title,
    tc.preconditions,
    tc.steps,
    tc.priority,
    coalesce(
      (
        select array_agg(m.name order by m.name)
        from module_cases mc
        join modules m on m.id = mc.module_id
        where mc.test_case_id = tc.id and m.archived_at is null
      ),
      '{}'
    ) as module_names
  from test_cases tc
  where tc.project_id = p_project_id
    and tc.archived_at is null
    and (
      p_suite_id is null
      or exists (select 1 from suite_cases sc where sc.test_case_id = tc.id and sc.suite_id = p_suite_id)
    )
    and (
      p_module_id is null
      or exists (select 1 from module_cases mc2 where mc2.test_case_id = tc.id and mc2.module_id = p_module_id)
    );
$function$;

-- set_step_result
CREATE OR REPLACE FUNCTION public.set_step_result(p_result_id uuid, p_run_id uuid, p_step_id text, p_status text)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_run_status text;
  v_steps      jsonb;
  v_results    jsonb;
  v_status     text;
begin
  if p_status is not null and p_status not in ('pass', 'fail', 'blocked', 'skipped') then
    raise exception 'That is not a valid step status.';
  end if;

  select status into v_run_status from test_runs where id = p_run_id;
  if v_run_status is distinct from 'in_progress' then
    raise exception 'This run is locked and cannot be edited.';
  end if;

  -- The result must belong to the run that was just checked. Lock the row so
  -- two quick clicks cannot overwrite each other's step.
  select steps, step_results
    into v_steps, v_results
    from run_results
   where id = p_result_id and test_run_id = p_run_id
     for update;
  if not found then
    raise exception 'That result does not belong to this run.';
  end if;

  if not exists (
    select 1 from jsonb_array_elements(v_steps) e where e ->> 'id' = p_step_id
  ) then
    raise exception 'That step is not part of this test case.';
  end if;

  if p_status is null then
    v_results := v_results - p_step_id;
  else
    v_results := jsonb_set(v_results, array[p_step_id], jsonb_build_object('status', p_status));
  end if;

  v_status := rollup_step_status(v_steps, v_results);

  update run_results
     set step_results       = v_results,
         status             = v_status,
         status_overridden  = false,
         updated_at         = now()
   where id = p_result_id;

  return v_status;
end;
$function$;

-- start_run
CREATE OR REPLACE FUNCTION public.start_run(p_suite_id uuid, p_tester_name text, p_os text, p_build_version text, p_results jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_project uuid;
  v_run uuid;
begin
  select project_id into v_project from suites where id = p_suite_id;
  if v_project is null then
    raise exception 'That suite could not be found.';
  end if;

  if p_results is null
     or jsonb_typeof(p_results) <> 'array'
     or jsonb_array_length(p_results) = 0 then
    raise exception 'This suite has no active test cases, so there is nothing to run.';
  end if;

  -- Every result must be a test case that is actually in this suite.
  if exists (
    select 1
    from jsonb_array_elements(p_results) r
    where not exists (
      select 1 from suite_cases sc
      where sc.suite_id = p_suite_id
        and sc.test_case_id = (r ->> 'test_case_id')::uuid
    )
  ) then
    raise exception 'The results include a test case that is not in this suite.';
  end if;

  insert into test_runs (project_id, suite_id, tester_name, started_by, os, build_version)
  values (v_project, p_suite_id, p_tester_name, auth.uid(), p_os, p_build_version)
  returning id into v_run;

  insert into run_results (test_run_id, test_case_id, title, steps, test_case_code, position)
  select
    v_run,
    (r ->> 'test_case_id')::uuid,
    r ->> 'title',
    coalesce(r -> 'steps', '[]'::jsonb),
    r ->> 'test_case_code',
    (r ->> 'position')::int
  from jsonb_array_elements(p_results) r;

  return v_run;
end;
$function$;

-- start_run_with_devices
CREATE OR REPLACE FUNCTION public.start_run_with_devices(p_suite_id uuid, p_tester_name text, p_os text, p_build_version text, p_results jsonb, p_devices jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
AS $function$
declare
  v_run_id uuid;
begin
  v_run_id := start_run(p_suite_id, p_tester_name, p_os, p_build_version, p_results);

  update test_runs set devices = p_devices where id = v_run_id;
  if not found then
    raise exception 'Could not save the devices on the new run';
  end if;

  return v_run_id;
end;
$function$;

-- never_run_test_cases
CREATE OR REPLACE FUNCTION public.never_run_test_cases(p_project_id uuid)
 RETURNS TABLE(id uuid, title text, seq_number integer, priority text, suite_count bigint, module_names text[])
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select
    tc.id,
    tc.title,
    tc.seq_number,
    tc.priority,
    (
      select count(*)
      from suite_cases sc
      join suites s on s.id = sc.suite_id
      where sc.test_case_id = tc.id and s.archived_at is null
    ) as suite_count,
    coalesce(
      (
        select array_agg(m.name order by m.name)
        from module_cases mc
        join modules m on m.id = mc.module_id
        where mc.test_case_id = tc.id and m.archived_at is null
      ),
      '{}'
    ) as module_names
  from test_cases tc
  where tc.project_id = p_project_id
    and tc.archived_at is null
    and not exists (
      select 1 from run_results rr
      where rr.test_case_id = tc.id and rr.status <> 'pending'
    )
  order by
    case tc.priority when 'critical' then 0 when 'high' then 1 when 'medium' then 2 else 3 end,
    tc.seq_number;
$function$;

-- module_breakdown
CREATE OR REPLACE FUNCTION public.module_breakdown(p_project_id uuid, p_range_start timestamp with time zone DEFAULT NULL::timestamp with time zone, p_range_end timestamp with time zone DEFAULT NULL::timestamp with time zone, p_suite_id uuid DEFAULT NULL::uuid, p_tester_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(id uuid, name text, total bigint, pass bigint, fail bigint)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select
    m.id,
    m.name,
    count(*) as total,
    count(*) filter (where rr.status = 'pass') as pass,
    count(*) filter (where rr.status = 'fail') as fail
  from run_results rr
  join test_runs tr on tr.id = rr.test_run_id
  join module_cases mc on mc.test_case_id = rr.test_case_id
  join modules m on m.id = mc.module_id
  where tr.project_id = p_project_id
    and (p_range_start is null or tr.started_at >= p_range_start)
    and (p_range_end is null or tr.started_at <= p_range_end)
    and (p_suite_id is null or tr.suite_id = p_suite_id)
    and (p_tester_id is null or tr.started_by = p_tester_id)
  group by m.id, m.name;
$function$;

-- suite_breakdown
CREATE OR REPLACE FUNCTION public.suite_breakdown(p_project_id uuid, p_range_start timestamp with time zone DEFAULT NULL::timestamp with time zone, p_range_end timestamp with time zone DEFAULT NULL::timestamp with time zone, p_tester_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(id uuid, name text, total bigint, pass bigint, fail bigint)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select
    s.id,
    s.name,
    count(*) as total,
    count(*) filter (where tr.status = 'completed' and tr.outcome = 'pass') as pass,
    count(*) filter (where tr.status = 'completed' and tr.outcome = 'fail') as fail
  from test_runs tr
  join suites s on s.id = tr.suite_id
  where tr.project_id = p_project_id
    and (p_range_start is null or tr.started_at >= p_range_start)
    and (p_range_end is null or tr.started_at <= p_range_end)
    and (p_tester_id is null or tr.started_by = p_tester_id)
  group by s.id, s.name;
$function$;

-- tester_workload
CREATE OR REPLACE FUNCTION public.tester_workload(p_project_id uuid, p_range_start timestamp with time zone DEFAULT NULL::timestamp with time zone, p_range_end timestamp with time zone DEFAULT NULL::timestamp with time zone, p_suite_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(id uuid, name text, completed bigint, in_progress bigint, cancelled bigint)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select
    tr.started_by as id,
    coalesce(nullif(p.display_name, ''), 'Unknown') as name,
    count(*) filter (where tr.status = 'completed') as completed,
    count(*) filter (where tr.status = 'in_progress') as in_progress,
    count(*) filter (where tr.status = 'cancelled') as cancelled
  from test_runs tr
  left join profiles p on p.id = tr.started_by
  where tr.project_id = p_project_id
    and tr.started_by is not null
    and (p_range_start is null or tr.started_at >= p_range_start)
    and (p_range_end is null or tr.started_at <= p_range_end)
    and (p_suite_id is null or tr.suite_id = p_suite_id)
  group by tr.started_by, p.display_name;
$function$;

-- weekly_run_stats
CREATE OR REPLACE FUNCTION public.weekly_run_stats(p_project_id uuid, p_range_start timestamp with time zone DEFAULT NULL::timestamp with time zone, p_range_end timestamp with time zone DEFAULT NULL::timestamp with time zone, p_suite_id uuid DEFAULT NULL::uuid, p_tester_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(week_start date, total bigint, pass bigint, fail bigint)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select
    (date_trunc('week', tr.started_at at time zone 'UTC'))::date as week_start,
    count(*) as total,
    count(*) filter (where tr.status = 'completed' and tr.outcome = 'pass') as pass,
    count(*) filter (where tr.status = 'completed' and tr.outcome = 'fail') as fail
  from test_runs tr
  where tr.project_id = p_project_id
    and (p_range_start is null or tr.started_at >= p_range_start)
    and (p_range_end is null or tr.started_at <= p_range_end)
    and (p_suite_id is null or tr.suite_id = p_suite_id)
    and (p_tester_id is null or tr.started_by = p_tester_id)
  group by 1
  order by 1;
$function$;


-- -----------------------------------------------------------------------------
-- 3. Trigger functions and triggers
-- -----------------------------------------------------------------------------

-- assign_project_seq
CREATE OR REPLACE FUNCTION public.assign_project_seq()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v integer;
begin
  if tg_table_name = 'test_cases' then
    update projects set next_test_case_seq = next_test_case_seq + 1
      where id = new.project_id
      returning next_test_case_seq - 1 into v;
  elsif tg_table_name = 'modules' then
    update projects set next_module_seq = next_module_seq + 1
      where id = new.project_id
      returning next_module_seq - 1 into v;
  elsif tg_table_name = 'suites' then
    update projects set next_suite_seq = next_suite_seq + 1
      where id = new.project_id
      returning next_suite_seq - 1 into v;
  elsif tg_table_name = 'step_blocks' then
    update projects set next_step_block_seq = next_step_block_seq + 1
      where id = new.project_id
      returning next_step_block_seq - 1 into v;
  end if;

  if v is null then
    raise exception 'Unknown project for %', tg_table_name;
  end if;

  new.seq_number := v;
  return new;
end;
$function$;

-- handle_new_user
CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
begin
  insert into public.profiles (id, display_name, email)
  values (new.id, new.email, new.email);
  return new;
end;
$function$;

-- profiles_protect_privileged_columns
CREATE OR REPLACE FUNCTION public.profiles_protect_privileged_columns()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if (new.role is distinct from old.role
      or new.is_active is distinct from old.is_active)
     and auth.uid() is not null
     and not exists (
       select 1 from public.profiles p
       where p.id = auth.uid() and p.role = 'admin'
     )
  then
    raise exception 'Only admins can change role or active status';
  end if;
  return new;
end;
$function$;

-- projects_lock_code
CREATE OR REPLACE FUNCTION public.projects_lock_code()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if new.code is distinct from old.code then
    raise exception 'Project code cannot be changed';
  end if;
  return new;
end;
$function$;

-- Per-project numbering (test cases, modules, suites, Step Blocks)
create trigger test_cases_assign_seq  before insert on public.test_cases
  for each row execute function public.assign_project_seq();
create trigger modules_assign_seq     before insert on public.modules
  for each row execute function public.assign_project_seq();
create trigger suites_assign_seq      before insert on public.suites
  for each row execute function public.assign_project_seq();
create trigger step_blocks_assign_seq before insert on public.step_blocks
  for each row execute function public.assign_project_seq();

-- A project code can never change once created
create trigger projects_lock_code before update on public.projects
  for each row execute function public.projects_lock_code();

-- Only admins can change a profile's role or active status
create trigger profiles_protect_privileged_columns before update on public.profiles
  for each row execute function public.profiles_protect_privileged_columns();

-- Every new Supabase Auth user gets a profiles row
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();


-- -----------------------------------------------------------------------------
-- 4. Row Level Security
-- -----------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.test_cases enable row level security;
alter table public.modules enable row level security;
alter table public.suites enable row level security;
alter table public.step_blocks enable row level security;
alter table public.module_cases enable row level security;
alter table public.suite_cases enable row level security;
alter table public.test_runs enable row level security;
alter table public.run_results enable row level security;
alter table public.user_devices enable row level security;

create policy "Users can read all profiles" on public.profiles for select
  using ((auth.uid() IS NOT NULL));
create policy "Users can update own profile" on public.profiles for update
  using ((auth.uid() = id));
create policy "Allow read" on public.test_cases for select
  using ((auth.uid() IS NOT NULL));
create policy "Allow insert" on public.test_cases for insert
  with check ((auth.uid() IS NOT NULL));
create policy "Allow update" on public.test_cases for update
  using ((auth.uid() IS NOT NULL));
create policy "Allow read" on public.suites for select
  using ((auth.uid() IS NOT NULL));
create policy "Allow insert" on public.suites for insert
  with check ((auth.uid() IS NOT NULL));
create policy "Allow update" on public.suites for update
  using ((auth.uid() IS NOT NULL));
create policy "Allow read" on public.modules for select
  using ((auth.uid() IS NOT NULL));
create policy "Allow insert" on public.modules for insert
  with check ((auth.uid() IS NOT NULL));
create policy "Allow update" on public.modules for update
  using ((auth.uid() IS NOT NULL));
create policy "Allow read" on public.suite_cases for select
  using ((auth.uid() IS NOT NULL));
create policy "Allow insert" on public.suite_cases for insert
  with check ((auth.uid() IS NOT NULL));
create policy "Allow delete" on public.suite_cases for delete
  using ((auth.uid() IS NOT NULL));
create policy "Allow update" on public.suite_cases for update
  using ((auth.uid() IS NOT NULL));
create policy "Allow read" on public.module_cases for select
  using ((auth.uid() IS NOT NULL));
create policy "Allow insert" on public.module_cases for insert
  with check ((auth.uid() IS NOT NULL));
create policy "Allow delete" on public.module_cases for delete
  using ((auth.uid() IS NOT NULL));
create policy "Allow update" on public.module_cases for update
  using ((auth.uid() IS NOT NULL));
create policy "Allow read" on public.test_runs for select
  using ((auth.uid() IS NOT NULL));
create policy "Allow insert" on public.test_runs for insert
  with check ((auth.uid() IS NOT NULL));
create policy "Allow update" on public.test_runs for update
  using ((auth.uid() IS NOT NULL));
create policy "Allow read" on public.run_results for select
  using ((auth.uid() IS NOT NULL));
create policy "Allow insert" on public.run_results for insert
  with check ((auth.uid() IS NOT NULL));
create policy "Allow update" on public.run_results for update
  using ((auth.uid() IS NOT NULL));
create policy "Admins can update any profile" on public.profiles for update
  using ((EXISTS ( SELECT 1 FROM profiles p WHERE ((p.id = auth.uid()) AND (p.role = 'admin'::text)))));
create policy "Allow read" on public.projects for select
  using ((auth.uid() IS NOT NULL));
create policy "Admins can insert" on public.projects for insert
  with check ((EXISTS ( SELECT 1 FROM profiles p WHERE ((p.id = auth.uid()) AND (p.role = 'admin'::text)))));
create policy "Admins can update" on public.projects for update
  using ((EXISTS ( SELECT 1 FROM profiles p WHERE ((p.id = auth.uid()) AND (p.role = 'admin'::text)))));
create policy "Allow read" on public.step_blocks for select
  using ((auth.uid() IS NOT NULL));
create policy "Allow insert" on public.step_blocks for insert
  with check ((auth.uid() IS NOT NULL));
create policy "Allow update" on public.step_blocks for update
  using ((auth.uid() IS NOT NULL));
create policy "devices readable by all" on public.user_devices for select to authenticated
  using (true);
create policy "devices insert own" on public.user_devices for insert to authenticated
  with check ((user_id = auth.uid()));
create policy "devices update own" on public.user_devices for update to authenticated
  using ((user_id = auth.uid()))
  with check ((user_id = auth.uid()));
create policy "devices delete own" on public.user_devices for delete to authenticated
  using ((user_id = auth.uid()));
