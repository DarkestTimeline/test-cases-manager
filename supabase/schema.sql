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


-- =============================================================================
-- 7. Security hardening   (this is migration 001_security.sql, applied on top of
--    the schema above so that a fresh install ends up identical to the live
--    database)
-- =============================================================================

-- =============================================================================
-- 001_security.sql
--
-- Closes the gaps found in the code review. Run it once in the Supabase SQL
-- editor of the live project (it is a single transaction: if anything fails,
-- nothing is changed). 001_security_rollback.sql puts everything back.
--
--   A. Deactivated users lose all data access (not just the app's proxy check).
--   B. Runs belong to the person who started them (admins can step in), and
--      the results of a finished run can no longer be edited.
--   C. Hygiene: fixed search_path on two functions, and a profile's email can
--      no longer be edited from the browser.
--
-- Before running, these two queries are worth a look (both should be 0, or at
-- least be runs you are happy to leave admin-only):
--   select count(*) from test_runs where started_by is null and status = 'in_progress';
--   select count(*) from profiles where is_active is not true;
-- =============================================================================


-- -----------------------------------------------------------------------------
-- Helpers. SECURITY DEFINER so they can read profiles without going through
-- profiles' own policies (no recursion); STABLE and wrapped in (select ...) in
-- the policies below so Postgres evaluates them once per statement, not per row.
-- -----------------------------------------------------------------------------

create or replace function public.is_active_user()
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.is_active
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.is_active and p.role = 'admin'
  );
$$;

revoke all on function public.is_active_user() from public, anon;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_active_user() to authenticated;
grant execute on function public.is_admin() to authenticated;


-- -----------------------------------------------------------------------------
-- A. Deactivated users
--
-- RESTRICTIVE policies are ANDed with the existing permissive ones, so none of
-- the current policies need to change. They only apply to signed-in users
-- (role "authenticated"); signed-out requests are already refused because the
-- permissive policies require auth.uid().
--
-- A deactivated user can still read their OWN profile row: the app's root
-- layout reads it to show "Your account has been deactivated" and sign them
-- out. (Keep this exception: without it that message cannot be shown.)
-- -----------------------------------------------------------------------------

create policy "Active users only" on public.projects      as restrictive for all to authenticated
  using ((select public.is_active_user())) with check ((select public.is_active_user()));
create policy "Active users only" on public.test_cases    as restrictive for all to authenticated
  using ((select public.is_active_user())) with check ((select public.is_active_user()));
create policy "Active users only" on public.modules       as restrictive for all to authenticated
  using ((select public.is_active_user())) with check ((select public.is_active_user()));
create policy "Active users only" on public.suites        as restrictive for all to authenticated
  using ((select public.is_active_user())) with check ((select public.is_active_user()));
create policy "Active users only" on public.step_blocks   as restrictive for all to authenticated
  using ((select public.is_active_user())) with check ((select public.is_active_user()));
create policy "Active users only" on public.module_cases  as restrictive for all to authenticated
  using ((select public.is_active_user())) with check ((select public.is_active_user()));
create policy "Active users only" on public.suite_cases   as restrictive for all to authenticated
  using ((select public.is_active_user())) with check ((select public.is_active_user()));
create policy "Active users only" on public.test_runs     as restrictive for all to authenticated
  using ((select public.is_active_user())) with check ((select public.is_active_user()));
create policy "Active users only" on public.run_results   as restrictive for all to authenticated
  using ((select public.is_active_user())) with check ((select public.is_active_user()));
create policy "Active users only" on public.user_devices  as restrictive for all to authenticated
  using ((select public.is_active_user())) with check ((select public.is_active_user()));

-- NOTE: no "(select ...)" wrappers in the two profiles policies on purpose.
-- The existing "Admins can update any profile" policy queries profiles, and
-- Postgres refuses ("infinite recursion detected in policy") when a second
-- profiles policy contains a sub-select. Plain function calls are fine.
create policy "Active users only (read)" on public.profiles as restrictive for select to authenticated
  using (id = auth.uid() or public.is_active_user());
create policy "Active users only (write)" on public.profiles as restrictive for update to authenticated
  using (public.is_active_user()) with check (public.is_active_user());


-- -----------------------------------------------------------------------------
-- B. Runs belong to whoever started them
--
-- Before: any signed-in user could start a run in someone else's name and edit
-- any run or result, finished or not. Now:
--   * a run is started in your own name;
--   * only the starter (or an admin) can change the run (complete, cancel,
--     devices, build info);
--   * results can only be added to, and edited in, a run that is still in
--     progress, by its starter (edits: or an admin);
--   * a finished run's status/outcome cannot be reopened or rewritten.
-- Reading stays open to every active user.
-- -----------------------------------------------------------------------------

drop policy "Allow insert" on public.test_runs;
drop policy "Allow update" on public.test_runs;

create policy "Start runs in your own name" on public.test_runs
  for insert to authenticated
  with check (started_by = (select auth.uid()));

create policy "Starter or admin updates a run" on public.test_runs
  for update to authenticated
  using (started_by = (select auth.uid()) or (select public.is_admin()))
  with check (started_by = (select auth.uid()) or (select public.is_admin()));

drop policy "Allow insert" on public.run_results;
drop policy "Allow update" on public.run_results;

create policy "Add results to your own open run" on public.run_results
  for insert to authenticated
  with check (exists (
    select 1 from public.test_runs tr
    where tr.id = run_results.test_run_id
      and tr.status = 'in_progress'
      and tr.started_by = (select auth.uid())
  ));

create policy "Edit results of an open run" on public.run_results
  for update to authenticated
  using (exists (
    select 1 from public.test_runs tr
    where tr.id = run_results.test_run_id
      and tr.status = 'in_progress'
      and (tr.started_by = (select auth.uid()) or (select public.is_admin()))
  ))
  with check (exists (
    select 1 from public.test_runs tr
    where tr.id = run_results.test_run_id
      and tr.status = 'in_progress'
      and (tr.started_by = (select auth.uid()) or (select public.is_admin()))
  ));

-- Once a run has left "in_progress" its outcome is final, and who/what it was
-- run against never changes. (Plain SQL, e.g. from the dashboard, is exempt so
-- you can still repair data by hand.)
create or replace function public.test_runs_guard_lifecycle()
returns trigger
language plpgsql
set search_path to 'public'
as $$
begin
  if auth.uid() is null then
    return new;
  end if;

  if new.started_by is distinct from old.started_by
     or new.suite_id   is distinct from old.suite_id
     or new.project_id is distinct from old.project_id then
    raise exception 'A run cannot be moved to another person, suite or project.';
  end if;

  if old.status <> 'in_progress'
     and (new.status       is distinct from old.status
          or new.outcome      is distinct from old.outcome
          or new.completed_at is distinct from old.completed_at) then
    raise exception 'This run is locked and cannot be reopened or changed.';
  end if;

  return new;
end;
$$;

create trigger test_runs_guard_lifecycle before update on public.test_runs
  for each row execute function public.test_runs_guard_lifecycle();


-- -----------------------------------------------------------------------------
-- C. Hygiene
-- -----------------------------------------------------------------------------

-- Both ran with the caller's search_path.
alter function public.start_run_with_devices(uuid, text, text, text, jsonb, jsonb)
  set search_path to 'public';

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  insert into public.profiles (id, display_name, email)
  values (new.id, new.email, new.email);
  return new;
end;
$$;

-- profiles.email is a copy of the sign-in email; only admins (or plain SQL)
-- may change it, like role and is_active.
create or replace function public.profiles_protect_privileged_columns()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if (new.role is distinct from old.role
      or new.is_active is distinct from old.is_active
      or new.email is distinct from old.email)
     and auth.uid() is not null
     and not exists (
       select 1 from public.profiles p
       where p.id = auth.uid() and p.role = 'admin'
     )
  then
    raise exception 'Only admins can change role, email or active status';
  end if;
  return new;
end;
$$;


-- =============================================================================
-- 8. Run integrity   (migration 002_run_integrity.sql, same idea; it replaces
--    start_run() and module_breakdown() defined earlier in this file)
-- =============================================================================

-- =============================================================================
-- 002_run_integrity.sql   (run AFTER 001_security.sql)
--
--   A. A test case can be in a suite / module only once (and in a run only once).
--   B. CHECK constraints: valid statuses and roles, sane text lengths.
--   C. Runs remember the module each test case was in when the run started.
--   D. start_run() decides what goes into a run (cases, order, titles, codes,
--      modules, tester name) from the database, instead of trusting the browser.
--   E. Reports count modules from that snapshot, so past numbers stop moving.
--   F. import_test_cases(): an import (cases + module links) is one transaction.
--
-- One transaction: if anything fails, nothing changes. Run it in the Supabase
-- SQL editor. 002_run_integrity_rollback.sql undoes it (except the duplicate
-- link rows removed in part A, which are redundant copies anyway).
--
-- Worth a look before running (each should be 0 / only the listed values):
--   select count(*) from (select suite_id, test_case_id from suite_cases group by 1,2 having count(*) > 1) d;
--   select count(*) from (select module_id, test_case_id from module_cases group by 1,2 having count(*) > 1) d;
--   select count(*) from (select test_run_id, test_case_id from run_results where test_case_id is not null group by 1,2 having count(*) > 1) d;
--   select status, count(*) from test_runs group by 1;     -- in_progress / completed / cancelled
--   select outcome, count(*) from test_runs group by 1;    -- pass / fail / null
--   select status, count(*) from run_results group by 1;   -- pending / pass / fail / blocked / skipped
--   select role, count(*) from profiles group by 1;        -- user / admin
-- =============================================================================


-- -----------------------------------------------------------------------------
-- A. No duplicate links
-- Redundant copies are removed (the oldest link is kept), then the database
-- refuses new ones. Before this, a double click or a second tab could add the
-- same case twice, and a run of that suite then contained it twice.
-- -----------------------------------------------------------------------------

delete from public.suite_cases a
using public.suite_cases b
where a.suite_id = b.suite_id
  and a.test_case_id = b.test_case_id
  and (a.created_at, a.id) > (b.created_at, b.id);

delete from public.module_cases a
using public.module_cases b
where a.module_id = b.module_id
  and a.test_case_id = b.test_case_id
  and (a.created_at, a.id) > (b.created_at, b.id);

alter table public.suite_cases
  add constraint suite_cases_suite_case_key unique (suite_id, test_case_id);
alter table public.module_cases
  add constraint module_cases_module_case_key unique (module_id, test_case_id);

-- Old runs may already contain a case twice (history is never rewritten), so
-- the same rule for run_results is only added when there is nothing to fix.
do $$
begin
  if exists (
    select 1 from public.run_results
    where test_case_id is not null
    group by test_run_id, test_case_id
    having count(*) > 1
  ) then
    raise notice 'run_results: some old runs contain a test case twice, so the one-case-per-run rule was NOT added.';
  else
    create unique index run_results_run_case_key
      on public.run_results (test_run_id, test_case_id)
      where test_case_id is not null;
  end if;
end $$;


-- -----------------------------------------------------------------------------
-- B. CHECK constraints
-- Statuses and roles are validated against the existing rows (the migration
-- stops with a clear error if one has an unexpected value). The length limits
-- are NOT VALID: they apply to new and edited rows, and leave old rows alone.
-- -----------------------------------------------------------------------------

alter table public.test_runs
  add constraint test_runs_status_check
    check (status in ('in_progress', 'completed', 'cancelled')),
  add constraint test_runs_outcome_check
    check (outcome is null or outcome in ('pass', 'fail'));

alter table public.run_results
  add constraint run_results_status_check
    check (status in ('pending', 'pass', 'fail', 'blocked', 'skipped'));

alter table public.profiles
  add constraint profiles_role_check check (role in ('user', 'admin'));

alter table public.projects     add constraint projects_name_length
  check (char_length(name) <= 200) not valid;
alter table public.modules      add constraint modules_name_length
  check (char_length(name) <= 200) not valid;
alter table public.suites       add constraint suites_name_length
  check (char_length(name) <= 200) not valid;
alter table public.test_cases   add constraint test_cases_title_length
  check (char_length(title) <= 300) not valid;
alter table public.step_blocks  add constraint step_blocks_title_length
  check (char_length(title) <= 300) not valid;
alter table public.profiles     add constraint profiles_display_name_length
  check (char_length(display_name) <= 100) not valid;
alter table public.test_runs    add constraint test_runs_os_length
  check (char_length(os) <= 100) not valid;
alter table public.test_runs    add constraint test_runs_build_version_length
  check (char_length(build_version) <= 100) not valid;
alter table public.test_runs    add constraint test_runs_tester_name_length
  check (char_length(tester_name) <= 200) not valid;


-- -----------------------------------------------------------------------------
-- C. Module snapshot on run results
-- When a case is in several modules, the first by name (A-Z) is used, so the
-- choice is always the same. Archived modules are not used. Existing runs are
-- filled in once from today's membership (the best information there is).
-- -----------------------------------------------------------------------------

alter table public.run_results
  add column module_id uuid references public.modules(id) on delete set null,
  add column module_name text;

update public.run_results rr
set module_id = pick.id, module_name = pick.name
from (
  select distinct on (mc.test_case_id) mc.test_case_id, m.id, m.name
  from public.module_cases mc
  join public.modules m on m.id = mc.module_id
  where m.archived_at is null
  order by mc.test_case_id, lower(m.name), m.id
) pick
where rr.test_case_id = pick.test_case_id
  and rr.module_id is null;

create index run_results_module_id_idx on public.run_results (module_id);


-- -----------------------------------------------------------------------------
-- D. start_run: the database decides what a run contains
--
-- The app still sends each case's steps (it expands Step Blocks, including the
-- "from SB-01" labels), as p_results = [{ test_case_id, steps }]. Everything
-- else is taken from the database: which cases (the suite's active ones, in the
-- suite's order), their titles, codes and modules, and the tester's name.
-- If the suite changed while the run was being started (a case is missing from
-- p_results), it stops with a message instead of silently dropping cases.
-- Same signature as before, so start_run_with_devices keeps working.
-- -----------------------------------------------------------------------------

create or replace function public.start_run(
  p_suite_id uuid,
  p_tester_name text,
  p_os text,
  p_build_version text,
  p_results jsonb
)
returns uuid
language plpgsql
set search_path to 'public'
as $function$
declare
  v_project uuid;
  v_run     uuid;
  v_name    text;
  v_total   integer;
begin
  select s.project_id into v_project
  from suites s
  join projects p on p.id = s.project_id
  where s.id = p_suite_id
    and s.archived_at is null
    and p.archived_at is null;
  if v_project is null then
    raise exception 'That suite could not be found.';
  end if;

  if p_results is null or jsonb_typeof(p_results) <> 'array' then
    raise exception 'The run could not be started. Reload the page and try again.';
  end if;

  select count(*) into v_total
  from suite_cases sc
  join test_cases tc on tc.id = sc.test_case_id
  where sc.suite_id = p_suite_id and tc.archived_at is null;
  if v_total = 0 then
    raise exception 'This suite has no active test cases, so there is nothing to run.';
  end if;

  -- Every active case of the suite must have been sent along.
  if exists (
    select 1
    from suite_cases sc
    join test_cases tc on tc.id = sc.test_case_id
    where sc.suite_id = p_suite_id
      and tc.archived_at is null
      and not exists (
        select 1
        from jsonb_array_elements(p_results) r
        where r ->> 'test_case_id' = tc.id::text
      )
  ) then
    raise exception 'This suite changed while the run was starting. Reload the page and try again.';
  end if;

  -- The tester is whoever is signed in.
  select coalesce(nullif(btrim(display_name), ''), nullif(btrim(p_tester_name), ''))
    into v_name
  from profiles
  where id = auth.uid();
  v_name := coalesce(v_name, nullif(btrim(p_tester_name), ''));
  if v_name is null then
    raise exception 'The run could not be started: no tester name.';
  end if;

  insert into test_runs (project_id, suite_id, tester_name, started_by, os, build_version)
  values (v_project, p_suite_id, v_name, auth.uid(), p_os, p_build_version)
  returning id into v_run;

  insert into run_results
    (test_run_id, test_case_id, title, steps, test_case_code, position, module_id, module_name)
  select
    v_run,
    c.id,
    c.title,
    case
      when jsonb_typeof(c.sent_steps) = 'array' then c.sent_steps
      else expand_steps(c.steps)
    end,
    pr.code || '-' || case when c.seq_number < 10 then '0' else '' end || c.seq_number::text,
    (row_number() over (order by c.position nulls last, c.id) - 1)::int,
    pm.id,
    pm.name
  from (
    select tc.id, tc.title, tc.steps, tc.seq_number, sc.position,
           (select r -> 'steps'
              from jsonb_array_elements(p_results) r
             where r ->> 'test_case_id' = tc.id::text
             limit 1) as sent_steps
    from suite_cases sc
    join test_cases tc on tc.id = sc.test_case_id
    where sc.suite_id = p_suite_id and tc.archived_at is null
  ) c
  join projects pr on pr.id = v_project
  left join lateral (
    select m.id, m.name
    from module_cases mc
    join modules m on m.id = mc.module_id
    where mc.test_case_id = c.id and m.archived_at is null
    order by lower(m.name), m.id
    limit 1
  ) pm on true;

  return v_run;
end;
$function$;


-- -----------------------------------------------------------------------------
-- E. Reports: modules come from the snapshot, so moving a test case to another
-- module no longer rewrites the numbers of runs that are already finished.
-- (A case now counts once, under its snapshot module, instead of once for
-- every module it belongs to.)
-- -----------------------------------------------------------------------------

create or replace function public.module_breakdown(
  p_project_id uuid,
  p_range_start timestamptz default null,
  p_range_end timestamptz default null,
  p_suite_id uuid default null,
  p_tester_id uuid default null
)
returns table(id uuid, name text, total bigint, pass bigint, fail bigint)
language sql
stable
set search_path to 'public'
as $function$
  select
    rr.module_id as id,
    coalesce(m.name, min(rr.module_name)) as name,
    count(*) as total,
    count(*) filter (where rr.status = 'pass') as pass,
    count(*) filter (where rr.status = 'fail') as fail
  from run_results rr
  join test_runs tr on tr.id = rr.test_run_id
  left join modules m on m.id = rr.module_id
  where rr.module_id is not null
    and tr.project_id = p_project_id
    and (p_range_start is null or tr.started_at >= p_range_start)
    and (p_range_end is null or tr.started_at <= p_range_end)
    and (p_suite_id is null or tr.suite_id = p_suite_id)
    and (p_tester_id is null or tr.started_by = p_tester_id)
  group by rr.module_id, m.name;
$function$;


-- -----------------------------------------------------------------------------
-- F. Import as one transaction
-- p_rows = [{ title, preconditions, steps, steps_text, priority, module_ids }].
-- The app still reads the file and matches module names to ids; the cases and
-- their module links are written here, together. Numbers (DEMO-12) are handed
-- out in row order. Returns how many cases were created.
-- -----------------------------------------------------------------------------

create or replace function public.import_test_cases(p_project_id uuid, p_rows jsonb)
returns integer
language plpgsql
set search_path to 'public'
as $function$
declare
  r       record;
  v_case  uuid;
  v_mod   uuid;
  v_count integer := 0;
begin
  if not exists (
    select 1 from projects where id = p_project_id and archived_at is null
  ) then
    raise exception 'That project could not be found.';
  end if;

  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 then
    raise exception 'There are no rows to import.';
  end if;

  for r in
    select e.elem
    from jsonb_array_elements(p_rows) with ordinality as e(elem, ord)
    order by e.ord
  loop
    insert into test_cases (project_id, title, preconditions, steps, steps_text, priority)
    values (
      p_project_id,
      r.elem ->> 'title',
      nullif(r.elem ->> 'preconditions', ''),
      coalesce(r.elem -> 'steps', '[]'::jsonb),
      coalesce(r.elem ->> 'steps_text', ''),
      coalesce(nullif(r.elem ->> 'priority', ''), 'medium')
    )
    returning id into v_case;

    for v_mod in
      select distinct m::uuid
      from jsonb_array_elements_text(coalesce(r.elem -> 'module_ids', '[]'::jsonb)) m
    loop
      insert into module_cases (project_id, module_id, test_case_id, position)
      values (
        p_project_id,
        v_mod,
        v_case,
        coalesce((select max(position) + 1 from module_cases where module_id = v_mod), 0)
      );
    end loop;

    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$function$;


-- =============================================================================
-- 9. Atomic reordering   (migration 003_reorder.sql)
-- =============================================================================

-- =============================================================================
-- 003_reorder.sql   (run after 002_run_integrity.sql)
--
-- Reordering the test cases of a module or suite used to send one update per
-- row, so a failure half way left a half-saved order. These two functions save
-- the whole order in ONE statement: all of it, or none of it.
--   reorder_module_cases(module id, link ids in the new order)
--   reorder_suite_cases(suite id,  link ids in the new order)
-- The ids are the ids of the module_cases / suite_cases rows. They run with the
-- caller's permissions, so the usual security rules apply.
-- =============================================================================


create or replace function public.reorder_module_cases(p_module_id uuid, p_ids uuid[])
returns void
language plpgsql
set search_path to 'public'
as $function$
declare
  v_updated integer;
begin
  if p_ids is null or cardinality(p_ids) = 0 then
    return;
  end if;

  if (select count(distinct x) from unnest(p_ids) as x) <> cardinality(p_ids) then
    raise exception 'The new order lists the same item twice. Reload the page and try again.';
  end if;

  update module_cases mc
  set position = o.ord - 1
  from unnest(p_ids) with ordinality as o(id, ord)
  where mc.id = o.id
    and mc.module_id = p_module_id;

  get diagnostics v_updated = row_count;
  if v_updated <> cardinality(p_ids) then
    raise exception 'Some of these test cases are no longer in this module. Reload the page and try again.';
  end if;
end;
$function$;

create or replace function public.reorder_suite_cases(p_suite_id uuid, p_ids uuid[])
returns void
language plpgsql
set search_path to 'public'
as $function$
declare
  v_updated integer;
begin
  if p_ids is null or cardinality(p_ids) = 0 then
    return;
  end if;

  if (select count(distinct x) from unnest(p_ids) as x) <> cardinality(p_ids) then
    raise exception 'The new order lists the same item twice. Reload the page and try again.';
  end if;

  update suite_cases sc
  set position = o.ord - 1
  from unnest(p_ids) with ordinality as o(id, ord)
  where sc.id = o.id
    and sc.suite_id = p_suite_id;

  get diagnostics v_updated = row_count;
  if v_updated <> cardinality(p_ids) then
    raise exception 'Some of these test cases are no longer in this suite. Reload the page and try again.';
  end if;
end;
$function$;


-- =============================================================================
-- Performance migration
-- Run once in the Supabase SQL editor (safe to run again).
-- Run it BEFORE deploying the app changes: the app now calls the three
-- functions below and the runs list selects the status_counts column.
-- =============================================================================

-- 1. Runs list: results per status for each run, as a computed column.
--    The runs page selects it with  .select("*, status_counts")  so the result
--    rows themselves (steps included) no longer travel to the server just to
--    be counted. Returns e.g. {"pass": 12, "fail": 1, "pending": 4}.
create or replace function public.status_counts(run public.test_runs)
returns jsonb
language sql
stable
set search_path to 'public'
as $$
  select coalesce(jsonb_object_agg(s.status, s.n), '{}'::jsonb)
  from (
    select rr.status, count(*) as n
    from public.run_results rr
    where rr.test_run_id = run.id
    group by rr.status
  ) s;
$$;

-- 2. Start Run dialog: test cases per active suite in ONE query (archived
--    cases are not counted). Replaces one count query per suite.
create or replace function public.suite_case_counts(p_project_id uuid)
returns table(suite_id uuid, case_count bigint)
language sql
stable
set search_path to 'public'
as $$
  select s.id, count(tc.id)
  from public.suites s
  left join public.suite_cases sc on sc.suite_id = s.id
  left join public.test_cases tc
         on tc.id = sc.test_case_id and tc.archived_at is null
  where s.project_id = p_project_id
    and s.archived_at is null
  group by s.id;
$$;

-- 3. Project overview: only the NUMBER of never-run cases (same rule as
--    never_run_test_cases, without building the list, sort and module names).
create or replace function public.never_run_count(p_project_id uuid)
returns bigint
language sql
stable
set search_path to 'public'
as $$
  select count(*)
  from public.test_cases tc
  where tc.project_id = p_project_id
    and tc.archived_at is null
    and not exists (
      select 1 from public.run_results rr
      where rr.test_case_id = tc.id and rr.status <> 'pending'
    );
$$;

grant execute on function public.status_counts(public.test_runs) to authenticated;
grant execute on function public.suite_case_counts(uuid)         to authenticated;
grant execute on function public.never_run_count(uuid)           to authenticated;

-- 4. Index for everything that lists a project's runs newest first (runs list,
--    overview, latest-run lookups, the "last run" on the projects page).
create index if not exists test_runs_project_started_idx
  on public.test_runs (project_id, started_at desc);

-- Optional, once there are many runs: the status-filtered runs list.
-- create index if not exists test_runs_project_status_started_idx
--   on public.test_runs (project_id, status, started_at desc);

-- Optional cleanup: both single-column indexes are covered by the one above
-- for the app's queries (every list filters by project first).
-- drop index if exists public.test_runs_project_id_idx;
-- drop index if exists public.test_runs_started_at_idx;

-- Make the API pick up the new functions straight away.
notify pgrst, 'reload schema';
