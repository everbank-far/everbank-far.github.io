-- EverBank FAR People Ops: stage 1 foundation.
-- The tracker's whole shared data file lives in app_state as one gzip+base64
-- document with a version number. Saves go through save_state(), which refuses
-- a save built on an older version, so two people can never overwrite each other.

create table if not exists public.members (
  email      text primary key,
  emp_id     text,
  name       text,
  role       text not null default 'Analyst',
  tracker    boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.members enable row level security;

create table if not exists public.app_state (
  id         text primary key,
  version    bigint not null default 0,
  data_gz    text,
  size_bytes integer,
  saved_at   timestamptz not null default now(),
  saved_by   text
);
alter table public.app_state enable row level security;

create table if not exists public.app_state_history (
  id         bigserial primary key,
  doc        text not null,
  version    bigint not null,
  data_gz    text,
  size_bytes integer,
  saved_at   timestamptz,
  saved_by   text
);
alter table public.app_state_history enable row level security;

-- Files the app needs that hold people data and so cannot sit in the public
-- site (alert history, attendance seed, e-mail list). Read after sign-in.
create table if not exists public.assets (
  name       text primary key,
  content    text not null,
  updated_at timestamptz not null default now()
);
alter table public.assets enable row level security;

create or replace function public.my_email() returns text
language sql stable as $$ select lower(coalesce(auth.jwt() ->> 'email', '')) $$;

create or replace function public.is_tracker_user() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.members m where lower(m.email) = public.my_email() and m.tracker)
$$;

create or replace function public.is_director() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.members m where lower(m.email) = public.my_email()
                 and m.tracker and m.role in ('Project Director', 'Project MD'))
$$;

drop policy if exists members_read on public.members;
create policy members_read on public.members for select to authenticated
  using (lower(email) = public.my_email() or public.is_tracker_user());

drop policy if exists members_write on public.members;
create policy members_write on public.members for all to authenticated
  using (public.is_director()) with check (public.is_director());

drop policy if exists app_state_read on public.app_state;
create policy app_state_read on public.app_state for select to authenticated
  using (public.is_tracker_user());

drop policy if exists history_read on public.app_state_history;
create policy history_read on public.app_state_history for select to authenticated
  using (public.is_director());

drop policy if exists assets_read on public.assets;
create policy assets_read on public.assets for select to authenticated
  using (public.is_tracker_user());

drop policy if exists assets_write on public.assets;
create policy assets_write on public.assets for all to authenticated
  using (public.is_director()) with check (public.is_director());

create or replace function public.save_state(p_id text, p_expected bigint, p_data_gz text, p_size integer)
returns jsonb language plpgsql security definer set search_path = public as $$
declare cur public.app_state%rowtype; nv bigint;
begin
  if not public.is_tracker_user() then raise exception 'Not allowed to save'; end if;
  if p_data_gz is null or length(p_data_gz) < 20 then raise exception 'Empty save refused'; end if;
  select * into cur from public.app_state where id = p_id for update;
  if not found then
    if p_expected <> 0 then
      return jsonb_build_object('ok', false, 'version', 0);
    end if;
    insert into public.app_state (id, version, data_gz, size_bytes, saved_at, saved_by)
      values (p_id, 1, p_data_gz, p_size, now(), public.my_email());
    return jsonb_build_object('ok', true, 'version', 1, 'saved_at', now());
  end if;
  if cur.version <> p_expected then
    return jsonb_build_object('ok', false, 'version', cur.version, 'saved_at', cur.saved_at, 'saved_by', cur.saved_by);
  end if;
  -- Keep a copy of the version being replaced, at most one an hour.
  if not exists (select 1 from public.app_state_history h where h.doc = p_id and h.saved_at > now() - interval '1 hour') then
    insert into public.app_state_history (doc, version, data_gz, size_bytes, saved_at, saved_by)
      values (p_id, cur.version, cur.data_gz, cur.size_bytes, cur.saved_at, cur.saved_by);
    delete from public.app_state_history where doc = p_id and id not in
      (select id from public.app_state_history where doc = p_id order by id desc limit 400);
  end if;
  nv := cur.version + 1;
  update public.app_state set version = nv, data_gz = p_data_gz, size_bytes = p_size,
    saved_at = now(), saved_by = public.my_email() where id = p_id;
  return jsonb_build_object('ok', true, 'version', nv, 'saved_at', now());
end $$;

revoke all on public.members, public.app_state, public.app_state_history, public.assets from anon;
grant select on public.members, public.app_state, public.app_state_history, public.assets to authenticated;
grant insert, update, delete on public.members, public.assets to authenticated;
revoke execute on function public.save_state(text, bigint, text, integer) from public, anon;
grant execute on function public.save_state(text, bigint, text, integer) to authenticated;
grant execute on function public.is_tracker_user(), public.is_director(), public.my_email() to authenticated;
