-- One-time starter-list seeding must be claimed atomically: several tabs/devices signing in
-- at the same moment each saw an empty account and seeded their own copy.
alter table public.settings add column seeded boolean not null default false;

create function public.claim_seed() returns boolean
language sql security invoker set search_path = '' as $$
  update public.settings set seeded = true
  where user_id = (select auth.uid()) and not seeded
  returning true;
$$;
revoke all on function public.claim_seed() from public, anon;
grant execute on function public.claim_seed() to authenticated;

update public.settings s set seeded = true
where exists (select 1 from public.lists l where l.user_id = s.user_id);
