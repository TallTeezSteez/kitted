# Kitted

Kitted helps you plan gear, packing and meals for camping, hunting and road trips.

- Keep separate checklists for different kits.
- Check off items as you pack for a trip.
- Estimate fuel needs for the route.
- Plan meals and snacks for the trip.

![Kitted with sample data](docs/showcase/1.jpg)

## Get started

- **Use it:** https://kitted-xi.vercel.app
- **Windows app:** [Kitted-Setup.exe](https://github.com/TallTeezSteez/kitted/releases/latest/download/Kitted-Setup.exe). If Windows says "Windows protected your PC", click **More info**, then **Run anyway**. After that it updates itself.
- **Run your own copy:** see [Deploy](#run-your-own) below.

Personal gear checklists and trip planning (PWA). Built with Vite, React and TypeScript, with a small server of its own on any plain Postgres. It runs the same on Vercel + Neon as on a computer at home.

## Run locally

```bash
npm install
VITE_LOCAL_ONLY=1 npm run dev     # just the page: no account, data stays in this browser
```

With the server too (needs a Postgres):

```bash
DATABASE_URL=postgres://postgres@localhost/kitted npm run server   # prints the setup code for the first account
npm run dev
```

`npm test` runs the server's tests against the Postgres in `DATABASE_URL`, in a schema of their own.

## Architecture

```
src/
  catalog/      built-in categories/lists (structure.ts) + default item content (content.ts)
  domain/       types, trip conditions registry, pure trip/gas math (plan.ts)
  state/
    store.ts    zustand store; every write goes through put/patch/remove → outbox
    sync.ts     IndexedDB cache per user + outbox flush to the server + pull/merge
    registry.ts THE single source of truth for categories/lists/sections (see below)
    actions.ts  domain operations (add/rename/move/delete/restore/reset, trips, shopping…)
    prefs.ts    per-device UI prefs + hash routing
  features/     gear, items (row/editor/move/menus), calc, plan, settings, auth
  ui/           icon set, overlays (context menu / long-press / sheets / dialogs), logo
server/
  app.ts        every /api/ address: one function from a web Request to a Response
  schema.ts     the tables, as numbered steps the app runs by itself
  data.ts       reading and writing a person's gear
  people.ts     accounts, invites, password resets, setup code
  estimate.ts   fuel/grocery/weather lookups (Claude with web search), owner only
  node.ts       the server for a home install
api/index.ts    Vercel's door to server/app.ts
```

### The single source of truth for tabs and categories

On signup, the catalog is copied into the user's own `categories / lists / sections / items` rows. After that, built-ins and custom rows have the same shape. The only difference is that built-ins carry a `builtin_key`, which lets them be soft-deleted, restored, or reset to defaults. Every UI surface reads structure from `state/registry.ts` (`buildRegistry` / `useRegistry`): tabs, the category switcher, the sidebar, rename dialogs, move-item pickers, category-delete handling, labels and restore lists. No surface keeps its own list of tabs.

The Armory "build" editor is gated on `list.kind === 'build'`. That value is seeded from the explicit `BUILD_LIST_KEYS` set in `catalog/structure.ts`, and a custom list can opt in from its settings.

### Data model

The data is normalized, and every query is tied to the signed-in person's id, and the keys between tables include that id, so a row can't be hung under someone else's list:
`settings` (one row per user; the column defaults are the seed values), `categories → lists → sections → items`, `trips`, `shopping_items`, `rules`, and `app_owners` (for the admin-only UI).
Deleting an account cascades to every table. Sign-in is [Better Auth](https://better-auth.com), with its tables in the same database.

### Offline

The app shell is cached by `public/sw.js`. User data is cached in IndexedDB. Edits made offline queue in an outbox and sync when the device is back online, and pulls re-apply any pending local edits on top of the server's data.

## Run your own

Accounts are invite only. The owner makes the first account with a setup code, then sends invite links from **Settings → People**. There's no email service: a forgotten password gets a new-password link from the same place.

**At home (Docker):**

1. `docker compose up -d`
2. `docker compose logs app` shows the setup code.
3. Open `http://<that computer>:8787` and make your account with it.

Phones only install Kitted as an app and open it offline over https, so put a proxy with https in front for that and set `APP_URL` to its address. Back up with `docker compose exec db pg_dump -U kitted kitted > kitted.sql`.

**Online (Vercel + Neon, both free):**

1. Import the repo in Vercel and connect a Neon database (Storage → Neon). That fills in `DATABASE_URL`.
2. Add `SETUP_CODE` with a long random text of your own, and optionally `ANTHROPIC_API_KEY`.
3. Deploy, open `/#setup`, and make your account. Then take `SETUP_CODE` out again.

Preview links get their own empty copy of the tables, so trying a change never touches real data.

Icons are regenerated with `npm run icons`.

## License

[MIT](LICENSE). The theme colors are from Catppuccin (MIT) and the IBM Plex fonts are under the [OFL](theme/fonts/OFL.txt).
