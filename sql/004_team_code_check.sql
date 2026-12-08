-- 8 Dec: a person who is both a tracker user and on the team (e.g. the Pod Lead)
-- signs in with the tracker PIN, but their check-ins must carry their team
-- check-in code. This lets the signed-in person confirm that code once.
create or replace function public.check_team_code(p_code text) returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select exists (
    select 1 from public.codes c
     where c.emp_id = public.current_emp() and c.kind = 'team'
       and c.code_hash = crypt(coalesce(p_code, ''), c.code_hash))
$$;
grant execute on function public.check_team_code(text) to authenticated, anon;

create or replace function public.has_team_code() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.codes c where c.emp_id = public.current_emp() and c.kind = 'team')
$$;
grant execute on function public.has_team_code() to authenticated, anon;
