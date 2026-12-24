-- Item tags (Maintenance / Charge / Wash built in; custom tags later).
-- Tags are ordinary user rows like categories: built-ins carry builtin_key and soft-delete.
-- Items reference tags through a tag_ids array (same pattern as attachments). A join table
-- would break under the outbox, which sends upserts before deletes: untag + retag before a
-- sync would insert the new link before deleting the old one.

create table public.tags (
  id          uuid primary key,
  user_id     uuid not null references auth.users(id) on delete cascade default auth.uid(),
  name        text not null,
  color       text not null default 'neutral',
  icon        text,
  position    double precision not null default 0,
  builtin_key text,
  deleted_at  timestamptz,
  updated_at  timestamptz not null default now()
);
create index on public.tags (user_id);
-- at most one copy of each built-in tag per account
create unique index tags_user_builtin on public.tags (user_id, builtin_key) where builtin_key is not null;

alter table public.tags enable row level security;
create policy "own rows: select" on public.tags for select to authenticated using ((select auth.uid()) = user_id);
create policy "own rows: insert" on public.tags for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own rows: update" on public.tags for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own rows: delete" on public.tags for delete to authenticated using ((select auth.uid()) = user_id);

-- Existing items get no tags.
alter table public.items add column tag_ids uuid[] not null default '{}';

-- Built-in tags. Mirrored in src/catalog/structure.ts (BUILTIN_TAGS) for local mode.
create function public.seed_builtin_tags(uid uuid) returns void
language sql security definer set search_path = '' as $$
  insert into public.tags (id, user_id, name, color, icon, position, builtin_key)
  select gen_random_uuid(), uid, t.name, t.color, t.icon, t.pos, t.key
  from (values
    ('maintenance', 'Maintenance', 'amber', 'wrench',  1),
    ('charge',      'Charge',      'blue',  'battery', 2),
    ('wash',        'Wash',        'teal',  'droplet', 3)
  ) as t(key, name, color, icon, pos)
  on conflict do nothing;
$$;
revoke all on function public.seed_builtin_tags(uuid) from public, anon, authenticated;

-- existing accounts
select public.seed_builtin_tags(user_id) from public.settings;

-- new accounts
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.settings (user_id) values (new.id) on conflict do nothing;
  perform public.seed_builtin_tags(new.id);
  return new;
end $$;
revoke all on function public.handle_new_user() from public, anon, authenticated;
