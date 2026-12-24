# Kitted

Free gear checklists, a trip calculator and a camp menu for truck, camping and hunting trips. Open source, no subscription.

- **Use it:** https://kitted-xi.vercel.app
- **Windows app:** [Kitted-Setup.exe](https://github.com/TallTeezSteez/kitted/releases/latest/download/Kitted-Setup.exe). If Windows says "Windows protected your PC", click **More info**, then **Run anyway**. After that it updates itself.
- **Run your own copy:** see [Deploy](#deploy-vercel--supabase) below.

Personal gear checklists and trip planning (PWA). Built with Vite + React + TypeScript, with Supabase for auth and Postgres, deployed on Vercel.

## Run locally

```bash
cp .env.example .env.local   # fill in the Supabase URL + anon/publishable key
npm install
npm run dev
```

If the `VITE_SUPABASE_*` variables are missing, the app runs in **local mode**. There's no sign-in and data stays in the browser, which is handy for UI work.

## Architecture

```
src/
  catalog/      built-in categories/lists (structure.ts) + default item content (content.ts)
  domain/       types, trip conditions registry, pure trip/gas math (plan.ts)
  state/
    store.ts    zustand store; every write goes through put/patch/remove → outbox
    sync.ts     IndexedDB cache per user + outbox flush to Supabase + pull/merge
    registry.ts THE single source of truth for categories/lists/sections (see below)
    actions.ts  domain operations (add/rename/move/delete/restore/reset, trips, shopping…)
    prefs.ts    per-device UI prefs + hash routing
  features/     gear, items (row/editor/move/menus), calc, plan, settings, auth
  ui/           icon set, overlays (context menu / long-press / sheets / dialogs), logo
api/estimate.ts Vercel function: web-search-backed fuel/grocery/weather estimates (Claude)
supabase/migrations/
```

### The single source of truth for tabs and categories

On signup, the catalog is copied into the user's own `categories / lists / sections / items` rows. After that, built-ins and custom rows have the same shape. The only difference is that built-ins carry a `builtin_key`, which lets them be soft-deleted, restored, or reset to defaults. Every UI surface reads structure from `state/registry.ts` (`buildRegistry` / `useRegistry`): tabs, the category switcher, the sidebar, rename dialogs, move-item pickers, category-delete handling, labels and restore lists. No surface keeps its own list of tabs.

The Armory "build" editor is gated on `list.kind === 'build'`. That value is seeded from the explicit `BUILD_LIST_KEYS` set in `catalog/structure.ts`, and a custom list can opt in from its settings.

### Data model

The data is normalized, and every table has row-level security scoped to `auth.uid()`:
`settings` (one row per user; the column defaults are the seed values), `categories → lists → sections → items`, `trips`, `shopping_items`, `rules`, and `app_owners` (for the admin-only UI).
Account deletion goes through the `delete_my_account()` RPC, which cascades to every table.

### Offline

The app shell is cached by `public/sw.js`. User data is cached in IndexedDB. Edits made offline queue in an outbox and sync when the device is back online, and pulls re-apply any pending local edits on top of the server's data.

## Deploy (Vercel + Supabase)

1. Apply every file in `supabase/migrations/`, in number order, to a fresh Supabase project (email/password auth on).
2. Import the repo in Vercel and set these environment variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and optionally `ANTHROPIC_API_KEY`, which turns on the search-based estimates.
3. Deploy a preview, check it, then promote it to production.
4. In Supabase → Auth → URL configuration, set the Site URL to the production domain so confirmation and reset emails link back to the app.
5. Optional: to see the admin-only "View default lists", run `insert into app_owners (user_id) values ('<your auth user id>');`.

Icons are regenerated with `npm run icons`.

## License

[MIT](LICENSE). The theme colors are from Catppuccin (MIT) and the IBM Plex fonts are under the [OFL](theme/fonts/OFL.txt).
