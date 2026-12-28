// The database, as numbered steps. The app runs the missing ones by itself when it starts, on any plain Postgres.
// Never change a step that has shipped: add a new one at the end.

const owned = (name: string, cols: string) => `
create table ${name} (
  id          uuid primary key,
  user_id     text not null references "user"(id) on delete cascade,
  ${cols},
  updated_at  timestamptz not null default now(),
  unique (id, user_id)
);
create index on ${name} (user_id);`

export const STEPS: string[] = [
  // 1: sign-in (Better Auth's own tables, names and all), invites, and the gear
  `
create table "user" ("id" text primary key, "name" text not null, "email" text not null unique, "emailVerified" boolean not null default false, "image" text, "createdAt" timestamptz not null default now(), "updatedAt" timestamptz not null default now());
create table "session" ("id" text primary key, "expiresAt" timestamptz not null, "token" text not null unique, "createdAt" timestamptz not null default now(), "updatedAt" timestamptz not null, "ipAddress" text, "userAgent" text, "userId" text not null references "user"("id") on delete cascade);
create table "account" ("id" text primary key, "accountId" text not null, "providerId" text not null, "userId" text not null references "user"("id") on delete cascade, "accessToken" text, "refreshToken" text, "idToken" text, "accessTokenExpiresAt" timestamptz, "refreshTokenExpiresAt" timestamptz, "scope" text, "password" text, "createdAt" timestamptz not null default now(), "updatedAt" timestamptz not null default now());
create table "verification" ("id" text primary key, "identifier" text not null, "value" text not null, "expiresAt" timestamptz not null, "createdAt" timestamptz not null default now(), "updatedAt" timestamptz not null default now());
create table "rateLimit" ("id" text primary key, "key" text not null unique, "count" integer not null, "lastRequest" bigint not null);
create index on "session" ("userId");
create index on "account" ("userId");
create index on "verification" ("identifier");

-- values the app makes for itself, like the key that signs sessions
create table app_values (key text primary key, value text not null);
create table app_owners (user_id text primary key references "user"(id) on delete cascade);
-- invite and password-reset links. Only a hash is kept, so the table alone can't be used to get in.
create table links (
  token_hash text primary key,
  kind       text not null check (kind in ('invite','reset')),
  user_id    text references "user"(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  check ((kind = 'reset') = (user_id is not null))
);
create table hits (key text primary key, count integer not null, resets_at timestamptz not null);

create table settings (
  user_id      text primary key references "user"(id) on delete cascade,
  theme        text    not null default 'mocha' check (theme in ('mocha','dark','light','system')),
  advanced     boolean not null default true,
  base_hue     integer not null default 80,
  tagline      text    not null default 'Get in control and get Kitted out',
  zip          text,
  owm_key      text,
  show_weights boolean not null default true,
  onboarded    boolean not null default false,
  seeded       boolean not null default false,
  vehicles     jsonb   not null default '{
    "truck":   {"label": "6\\" lift, 37s, diesel", "mpg": 15, "tank": 30, "fuel": "diesel"},
    "sxs":     {"label": "stock (gas, 87 octane minimum)", "mpg": 15, "tank": 8, "towMpg": 12, "fuel": "gas"},
    "hauler":  {"towMpg": 10}
  }',
  calc         jsonb   not null default '{"preset": "weekend", "nights": 1, "conditions": {"wife": true, "kids": true}, "kidsCount": 2}',
  gas          jsonb   not null default '{}',
  updated_at   timestamptz not null default now()
);
${owned('categories', `name text not null, icon text, position double precision not null default 0, builtin_key text, deleted_at timestamptz`)}
${owned('lists', `category_id uuid, name text not null, kind text not null default 'gear' check (kind in ('gear','build')),
  system text check (system in ('campmenu','packing')), position double precision not null default 0, builtin_key text, deleted_at timestamptz,
  foreign key (category_id, user_id) references categories (id, user_id) on delete cascade`)}
create index on lists (category_id);
${owned('sections', `list_id uuid not null, name text not null, note text, position double precision not null default 0, builtin_key text, deleted_at timestamptz,
  foreign key (list_id, user_id) references lists (id, user_id) on delete cascade`)}
create index on sections (list_id);
-- weight_oz is the weight of ONE item; tag_ids is an array because the app sends additions before deletions
${owned('items', `section_id uuid not null, name text not null, qty integer not null default 1 check (qty >= 1), price numeric(10,2), link text, photo text,
  notes text, weight_oz numeric(8,2), checked boolean not null default false, scale text check (scale in ('day','night','person')), condition text,
  attachments text[] not null default '{}', ammo_used text, tag_ids uuid[] not null default '{}', position double precision not null default 0,
  builtin_key text, deleted_at timestamptz,
  foreign key (section_id, user_id) references sections (id, user_id) on delete cascade`)}
create index on items (section_id);
${owned('tags', `name text not null, color text not null default 'neutral', icon text, position double precision not null default 0, builtin_key text, deleted_at timestamptz`)}
create unique index on tags (user_id, builtin_key) where builtin_key is not null;
${owned('trips', `name text not null, trip_date date, config jsonb not null, created_at timestamptz not null default now()`)}
${owned('shopping_items', `name text not null, qty integer not null default 1 check (qty >= 1), price numeric(10,2), link text, source text,
  in_cart boolean not null default false, position double precision not null default 0`)}
${owned('rules', `condition text not null, message text not null, add_to_shopping boolean not null default false, enabled boolean not null default true,
  position double precision not null default 0`)}
`,
]
