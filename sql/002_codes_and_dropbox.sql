-- Stage 2: everyone signs in with employee ID + code (no e-mail), and the
-- shared "Submissions" folder becomes the drop_files table.
--
-- Sign-in: the browser first gets an anonymous Supabase session, then calls
-- code_sign_in(emp, code). The code is checked against a bcrypt hash; on
-- success the anonymous user is bound to that employee in code_sessions.
-- Every access rule below works from that binding (or, for anyone still on an
-- e-mail session, from the members table).

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.people_access (
  emp_id     text primary key,
  name       text,
  role       text not null default 'Analyst',
  tracker    boolean not null default false,
  active     boolean not null default true,
  updated_at timestamptz not null default now()
);
alter table public.people_access enable row level security;

create table if not exists public.codes (
  emp_id     text not null,
  kind       text not null default 'team',
  code_hash  text not null,
  updated_at timestamptz not null default now(),
  primary key (emp_id, kind)
);
alter table public.codes enable row level security;

create table if not exists public.code_sessions (
  uid        uuid primary key,
  emp_id     text not null,
  created_at timestamptz not null default now()
);
alter table public.code_sessions enable row level security;

create table if not exists public.code_attempts (
  emp_id       text primary key,
  fails        integer not null default 0,
  locked_until timestamptz
);
alter table public.code_attempts enable row level security;

create table if not exists public.drop_files (
  name       text primary key,
  content_gz text not null,
  size_bytes integer,
  updated_at timestamptz not null default now(),
  by_emp     text
);
alter table public.drop_files enable row level security;

-- ── Who is this? ───────────────────────────────────────────────────────────
create or replace function public.current_emp() returns text
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select s.emp_id from public.code_sessions s where s.uid = auth.uid()),
    (select m.emp_id from public.members m where lower(m.email) = public.my_email()))
$$;

create or replace function public.is_tracker_user() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.members m where lower(m.email) = public.my_email() and m.tracker)
      or exists (select 1 from public.code_sessions s join public.people_access p on p.emp_id = s.emp_id
                 where s.uid = auth.uid() and p.tracker and p.active)
$$;

create or replace function public.is_director() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.members m where lower(m.email) = public.my_email()
                 and m.tracker and m.role in ('Project Director', 'Project MD'))
      or exists (select 1 from public.code_sessions s join public.people_access p on p.emp_id = s.emp_id
                 where s.uid = auth.uid() and p.tracker and p.active and p.role in ('Project Director', 'Project MD'))
$$;

create or replace function public.is_team_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.code_sessions s join public.people_access p on p.emp_id = s.emp_id
                 where s.uid = auth.uid() and p.active)
$$;

create or replace function public.whoami() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select jsonb_build_object('emp_id', p.emp_id, 'name', p.name, 'role', p.role, 'tracker', p.tracker, 'via', 'code')
       from public.code_sessions s join public.people_access p on p.emp_id = s.emp_id
      where s.uid = auth.uid() and p.active),
    (select jsonb_build_object('emp_id', m.emp_id, 'name', m.name, 'role', m.role, 'tracker', m.tracker, 'via', 'email')
       from public.members m where lower(m.email) = public.my_email()),
    'null'::jsonb)
$$;

-- ── Sign-in with employee ID + code ────────────────────────────────────────
create or replace function public.code_status(p_emp text) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare p public.people_access%rowtype; k text;
begin
  select * into p from public.people_access where emp_id = trim(p_emp) and active;
  if not found then return jsonb_build_object('known', false); end if;
  k := case when p.tracker then 'tracker' else 'team' end;
  return jsonb_build_object('known', true, 'name', p.name, 'tracker', p.tracker,
    'has_code', exists (select 1 from public.codes c where c.emp_id = p.emp_id and c.kind = k));
end $$;

create or replace function public.code_sign_in(p_emp text, p_code text, p_code2 text default null) returns jsonb
language plpgsql volatile security definer set search_path = public, extensions as $$
declare p public.people_access%rowtype; k text; h text; a public.code_attempts%rowtype;
begin
  if auth.uid() is null then raise exception 'No session'; end if;
  select * into p from public.people_access where emp_id = trim(p_emp) and active;
  if not found then return jsonb_build_object('ok', false, 'why', 'unknown'); end if;
  select * into a from public.code_attempts where emp_id = p.emp_id;
  if found and a.locked_until is not null and a.locked_until > now() then
    return jsonb_build_object('ok', false, 'why', 'locked', 'until', a.locked_until);
  end if;
  k := case when p.tracker then 'tracker' else 'team' end;
  select code_hash into h from public.codes where emp_id = p.emp_id and kind = k;
  if h is null then
    -- A tracker user's PIN only ever comes from the tracker itself, so nobody
    -- can claim a Director or Pod Lead seat by being first to pick a code.
    if p.tracker then return jsonb_build_object('ok', false, 'why', 'no_pin'); end if;
    if coalesce(p_code, '') !~ '^[0-9]{4}$' or p_code2 is distinct from p_code then
      return jsonb_build_object('ok', false, 'why', 'set');
    end if;
    insert into public.codes (emp_id, kind, code_hash) values (p.emp_id, k, crypt(p_code, gen_salt('bf')));
  elsif h <> crypt(coalesce(p_code, ''), h) then
    insert into public.code_attempts (emp_id, fails) values (p.emp_id, 1)
      on conflict (emp_id) do update set fails = public.code_attempts.fails + 1;
    update public.code_attempts set locked_until = now() + interval '15 minutes', fails = 0
      where emp_id = p.emp_id and fails >= 5;
    return jsonb_build_object('ok', false, 'why', 'wrong');
  end if;
  delete from public.code_attempts where emp_id = p.emp_id;
  insert into public.code_sessions (uid, emp_id) values (auth.uid(), p.emp_id)
    on conflict (uid) do update set emp_id = excluded.emp_id, created_at = now();
  return jsonb_build_object('ok', true, 'emp_id', p.emp_id, 'name', p.name, 'role', p.role, 'tracker', p.tracker);
end $$;

create or replace function public.code_sign_out() returns void
language sql volatile security definer set search_path = public as $$
  delete from public.code_sessions where uid = auth.uid()
$$;

-- ── The tracker keeps the people list and the codes in step ───────────────
-- p_people: [{emp_id, name, role, tracker, active}]
-- p_codes:  [{emp_id, kind, code}]   (plain codes, as the tracker holds them)
create or replace function public.sync_access(p_people jsonb, p_codes jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public, extensions as $$
declare r jsonb; h text; n_people int := 0; n_codes int := 0; d boolean;
begin
  if not public.is_tracker_user() then raise exception 'Not allowed'; end if;
  -- Only a Director's tracker may decide roles and who uses the tracker; a
  -- Pod Lead's sync keeps names and the active flag up to date only.
  d := public.is_director();
  for r in select * from jsonb_array_elements(coalesce(p_people, '[]'::jsonb)) loop
    if coalesce(r->>'emp_id', '') = '' then continue; end if;
    insert into public.people_access (emp_id, name, role, tracker, active, updated_at)
      values (r->>'emp_id', r->>'name',
              case when d then coalesce(r->>'role', 'Analyst') else 'Analyst' end,
              case when d then coalesce((r->>'tracker')::boolean, false) else false end,
              coalesce((r->>'active')::boolean, true), now())
      on conflict (emp_id) do update set
        name = excluded.name,
        role = case when d then excluded.role else public.people_access.role end,
        tracker = case when d then excluded.tracker else public.people_access.tracker end,
        active = excluded.active, updated_at = now();
    n_people := n_people + 1;
  end loop;
  for r in select * from jsonb_array_elements(coalesce(p_codes, '[]'::jsonb)) loop
    if coalesce(r->>'code', '') !~ '^[0-9]{4,6}$' then continue; end if;
    select code_hash into h from public.codes where emp_id = r->>'emp_id' and kind = coalesce(r->>'kind', 'team');
    if h is null or h <> crypt(r->>'code', h) then
      insert into public.codes (emp_id, kind, code_hash, updated_at)
        values (r->>'emp_id', coalesce(r->>'kind', 'team'), crypt(r->>'code', gen_salt('bf')), now())
        on conflict (emp_id, kind) do update set code_hash = excluded.code_hash, updated_at = now();
      n_codes := n_codes + 1;
    end if;
  end loop;
  return jsonb_build_object('people', n_people, 'codes_changed', n_codes);
end $$;

-- ── The shared folder ─────────────────────────────────────────────────────
create or replace function public.drop_files_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  new.by_emp := public.current_emp();
  return new;
end $$;
drop trigger if exists drop_files_stamp on public.drop_files;
create trigger drop_files_stamp before insert or update on public.drop_files
  for each row execute function public.drop_files_stamp();

create or replace function public.own_file(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.current_emp() is not null
     and p_name ~ ('^(checkin|login|leave|halfleave|paid|qack|dispute|confirm|coredeem)-' || public.current_emp() || '-')
$$;

drop policy if exists drop_read on public.drop_files;
create policy drop_read on public.drop_files for select to authenticated using (
  public.is_tracker_user()
  or (public.is_team_member() and (name ~ '^[a-z-]+-status\.json$' or public.own_file(name))));

drop policy if exists drop_insert on public.drop_files;
create policy drop_insert on public.drop_files for insert to authenticated with check (
  public.is_tracker_user() or (public.is_team_member() and public.own_file(name)));

drop policy if exists drop_update on public.drop_files;
create policy drop_update on public.drop_files for update to authenticated
  using (public.is_tracker_user() or (public.is_team_member() and public.own_file(name)))
  with check (public.is_tracker_user() or (public.is_team_member() and public.own_file(name)));

drop policy if exists drop_delete on public.drop_files;
create policy drop_delete on public.drop_files for delete to authenticated using (
  public.is_tracker_user() or (public.is_team_member() and public.own_file(name)));

drop policy if exists people_read on public.people_access;
create policy people_read on public.people_access for select to authenticated using (public.is_tracker_user());

revoke all on public.people_access, public.codes, public.code_sessions, public.code_attempts, public.drop_files from anon;
revoke all on public.codes, public.code_sessions, public.code_attempts from authenticated;
grant select on public.people_access to authenticated;
grant select, insert, update, delete on public.drop_files to authenticated;
revoke execute on function public.code_status(text), public.code_sign_in(text, text, text), public.code_sign_out(),
  public.sync_access(jsonb, jsonb), public.whoami() from public, anon;
grant execute on function public.code_status(text), public.code_sign_in(text, text, text), public.code_sign_out(),
  public.sync_access(jsonb, jsonb), public.whoami(), public.current_emp(), public.is_team_member() to authenticated;

-- The two who are already in, so the first sign-in by code works before the
-- tracker has synced the full list.
insert into public.people_access (emp_id, name, role, tracker)
  select emp_id, name, role, tracker from public.members where emp_id is not null
  on conflict (emp_id) do nothing;
