-- Kitted schema. Normalized: categories -> lists -> sections -> items.
-- Built-in rows are seeded per user (copied from the client catalog) and carry
-- builtin_key so they can be soft-deleted, restored, or reset to defaults.
-- Every table is owned by auth.uid() and protected by RLS.

-- ─── settings (one row per user; column defaults ARE the seed values) ───
create table public.settings (
  user_id      uuid primary key references auth.users(id) on delete cascade default auth.uid(),
  theme        text    not null default 'dark' check (theme in ('dark','light','system')),
  advanced     boolean not null default true,
  base_hue     integer not null default 80,
  tagline      text    not null default 'Get in control and get Kitted out',
  zip          text,
  owm_key      text,
  show_weights boolean not null default true,
  onboarded    boolean not null default false,
  vehicles     jsonb   not null default '{
    "truck":   {"label": "6\" lift, 37s, diesel", "mpg": 15, "tank": 30, "fuel": "diesel"},
    "sxs":     {"label": "stock (gas, 87 octane minimum)", "mpg": 15, "tank": 8, "towMpg": 12, "fuel": "gas"},
    "hauler":  {"towMpg": 10}
  }'::jsonb,
  calc         jsonb   not null default '{
    "preset": "weekend", "nights": 1,
    "conditions": {"wife": true, "kids": true},
    "kidsCount": 2
  }'::jsonb,
  gas          jsonb   not null default '{}'::jsonb,
  updated_at   timestamptz not null default now()
);

-- ─── categories ───
create table public.categories (
  id          uuid primary key,
  user_id     uuid not null references auth.users(id) on delete cascade default auth.uid(),
  name        text not null,
  icon        text,
  position    double precision not null default 0,
  builtin_key text,
  deleted_at  timestamptz,
  updated_at  timestamptz not null default now()
);

-- ─── lists (tabs). system = 'campmenu' | 'packing' for the tool-backed lists ───
create table public.lists (
  id          uuid primary key,
  user_id     uuid not null references auth.users(id) on delete cascade default auth.uid(),
  category_id uuid references public.categories(id) on delete cascade,
  name        text not null,
  kind        text not null default 'gear' check (kind in ('gear','build')),
  system      text check (system in ('campmenu','packing')),
  position    double precision not null default 0,
  builtin_key text,
  deleted_at  timestamptz,
  updated_at  timestamptz not null default now()
);

-- ─── sections ───
create table public.sections (
  id          uuid primary key,
  user_id     uuid not null references auth.users(id) on delete cascade default auth.uid(),
  list_id     uuid not null references public.lists(id) on delete cascade,
  name        text not null,
  note        text,
  position    double precision not null default 0,
  builtin_key text,
  deleted_at  timestamptz,
  updated_at  timestamptz not null default now()
);

-- ─── items ───
create table public.items (
  id          uuid primary key,
  user_id     uuid not null references auth.users(id) on delete cascade default auth.uid(),
  section_id  uuid not null references public.sections(id) on delete cascade,
  name        text not null,
  qty         integer not null default 1 check (qty >= 1),
  price       numeric(10,2),
  link        text,
  photo       text,
  notes       text,
  weight_oz   numeric(8,2),
  checked     boolean not null default false,
  scale       text check (scale in ('day','night','person')),
  condition   text,
  attachments text[] not null default '{}',
  ammo_used   text,
  position    double precision not null default 0,
  builtin_key text,
  deleted_at  timestamptz,
  updated_at  timestamptz not null default now()
);

-- ─── trips (saved Trip Calculator configurations) ───
create table public.trips (
  id         uuid primary key,
  user_id    uuid not null references auth.users(id) on delete cascade default auth.uid(),
  name       text not null,
  trip_date  date,
  config     jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ─── shopping list ───
create table public.shopping_items (
  id         uuid primary key,
  user_id    uuid not null references auth.users(id) on delete cascade default auth.uid(),
  name       text not null,
  qty        integer not null default 1 check (qty >= 1),
  price      numeric(10,2),
  link       text,
  source     text,
  in_cart    boolean not null default false,
  position   double precision not null default 0,
  updated_at timestamptz not null default now()
);

-- ─── rules (reminders tied to trip conditions) ───
create table public.rules (
  id         uuid primary key,
  user_id    uuid not null references auth.users(id) on delete cascade default auth.uid(),
  condition  text not null,
  message    text not null,
  add_to_shopping boolean not null default false,
  enabled    boolean not null default true,
  position   double precision not null default 0,
  updated_at timestamptz not null default now()
);

-- ─── app owners (admin-only UI). Readable only by the owner themself. ───
create table public.app_owners (
  user_id uuid primary key references auth.users(id) on delete cascade
);

-- indexes on FKs / owner
create index on public.categories (user_id);
create index on public.lists (user_id);
create index on public.lists (category_id);
create index on public.sections (user_id);
create index on public.sections (list_id);
create index on public.items (user_id);
create index on public.items (section_id);
create index on public.trips (user_id);
create index on public.shopping_items (user_id);
create index on public.rules (user_id);

-- ─── RLS ───
do $$
declare t text;
begin
  foreach t in array array['settings','categories','lists','sections','items','trips','shopping_items','rules'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "own rows: select" on public.%I for select to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('create policy "own rows: insert" on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "own rows: update" on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "own rows: delete" on public.%I for delete to authenticated using ((select auth.uid()) = user_id)', t);
  end loop;
end $$;

alter table public.app_owners enable row level security;
create policy "owner can see self" on public.app_owners for select to authenticated using ((select auth.uid()) = user_id);

-- ─── new user → settings row with seed defaults ───
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.settings (user_id) values (new.id) on conflict do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ─── delete my account (cascades to every table above) ───
create function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  delete from auth.users where id = auth.uid();
end $$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
