-- Stage 3: mail without anyone's laptop.
--  * A "mail robot" (a scheduled GitHub Actions run) opens the web tracker
--    headless every 15 minutes. The tracker's own reminder/report code queues
--    mails in the shared folder (drop_files, Outbox/Ready and Outbox/Remind).
--  * mail_feed / mail_ack let a Power Automate flow (standard RSS connector)
--    read those mails through the mail-feed edge function and send them from
--    the People Ops mailboxes, then move each one to Outbox/Sent (or Held).
-- Run once in the SQL editor. Secrets are created by admin_new_mail_keys().

create extension if not exists pgcrypto with schema extensions;

-- The robot is a tracker user with no PIN; it signs in with a long key only.
insert into public.people_access (emp_id, name, role, tracker, active, updated_at)
values ('000000', 'Mail robot', 'Robot', true, true, now())
on conflict (emp_id) do update set name = 'Mail robot', role = 'Robot', tracker = true, active = true, updated_at = now();

create table if not exists public.mail_keys (
  kind text primary key check (kind in ('robot', 'feed')),
  key_hash text not null,
  created_at timestamptz not null default now()
);
alter table public.mail_keys enable row level security;   -- no policies: only the functions below read it

create or replace function public.mail_key_ok(p_kind text, p_key text) returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select exists (select 1 from public.mail_keys k
                  where k.kind = p_kind and length(coalesce(p_key, '')) >= 32
                    and k.key_hash = crypt(p_key, k.key_hash))
$$;
revoke all on function public.mail_key_ok(text, text) from public, anon, authenticated;

-- Robot sign-in: binds the browser's anonymous session to the robot.
create or replace function public.robot_sign_in(p_key text) returns jsonb
language plpgsql volatile security definer set search_path = public, extensions as $$
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'why', 'no_session'); end if;
  if not public.mail_key_ok('robot', p_key) then
    perform pg_sleep(1);
    return jsonb_build_object('ok', false, 'why', 'wrong');
  end if;
  insert into public.code_sessions (uid, emp_id) values (auth.uid(), '000000')
    on conflict (uid) do update set emp_id = '000000';
  return jsonb_build_object('ok', true, 'emp_id', '000000');
end $$;
grant execute on function public.robot_sign_in(text) to anon, authenticated;

-- Waiting mails, oldest first (at most 25 a call).
create or replace function public.mail_feed(p_key text) returns setof jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
begin
  if not public.mail_key_ok('feed', p_key) then raise exception 'Not allowed'; end if;
  return query
    select jsonb_build_object('name', f.name, 'gz', f.content_gz, 'at', f.updated_at)
      from public.drop_files f
     where (f.name like 'Outbox/Ready/%.json' or f.name like 'Outbox/Remind/%.json')
     order by f.updated_at
     limit 25;
end $$;
grant execute on function public.mail_feed(text) to anon, authenticated;

-- After sending: Outbox/Ready|Remind/<file> moves to Outbox/Sent|Held/<file>.
create or replace function public.mail_ack(p_key text, p_name text, p_to text) returns jsonb
language plpgsql volatile security definer set search_path = public, extensions as $$
declare base text; dest text;
begin
  if not public.mail_key_ok('feed', p_key) then raise exception 'Not allowed'; end if;
  if p_to not in ('Sent', 'Held') then raise exception 'Bad target'; end if;
  if p_name !~ '^Outbox/(Ready|Remind)/[^/]+\.json$' then return jsonb_build_object('ok', false, 'why', 'name'); end if;
  base := regexp_replace(p_name, '^Outbox/(Ready|Remind)/', '');
  dest := 'Outbox/' || p_to || '/' || base;
  if exists (select 1 from public.drop_files where name = dest) then
    delete from public.drop_files where name = p_name;
  else
    update public.drop_files set name = dest where name = p_name;
  end if;
  return jsonb_build_object('ok', true, 'moved', dest);
end $$;
grant execute on function public.mail_ack(text, text, text) to anon, authenticated;

-- Admin only (SQL editor): makes new keys and shows them once.
drop function if exists public.admin_new_mail_keys();
create function public.admin_new_mail_keys() returns table (key_for text, key_value text)
language plpgsql volatile security definer set search_path = public, extensions as $$
declare r text; f text;
begin
  r := encode(gen_random_bytes(24), 'hex');
  f := encode(gen_random_bytes(24), 'hex');
  insert into public.mail_keys as m (kind, key_hash) values ('robot', crypt(r, gen_salt('bf')))
    on conflict on constraint mail_keys_pkey do update set key_hash = excluded.key_hash, created_at = now();
  insert into public.mail_keys as m (kind, key_hash) values ('feed', crypt(f, gen_salt('bf')))
    on conflict on constraint mail_keys_pkey do update set key_hash = excluded.key_hash, created_at = now();
  return query values ('robot'::text, r), ('feed'::text, f);
end $$;
revoke all on function public.admin_new_mail_keys() from public, anon, authenticated;
