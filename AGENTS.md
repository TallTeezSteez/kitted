# Kitted: rules for coding agents

Personal gear-checklist + trip-planning PWA. Vite + React 19 + TypeScript, zustand, Supabase (auth + Postgres), Vercel. Live: https://kitted-xi.vercel.app. Repo: TallTeezSteez/kitted (public, MIT). The look comes from the **shared theme** in `theme/` (a copy of the master in the Drift repo, `TallTeezSteez/drift`, folder `theme/`; read `theme/README.md`). Screenshots of the current look: `design/shared-theme/after/`. The logo and wordmark still follow `design/App Light/` (Identity sheet).

## Commands
- `npm run dev` runs the app against Supabase (`.env.local`). To run in local mode with no backend: `VITE_SUPABASE_URL= npm run dev`
- `npm run build` type-checks the app and `api/`, then builds. Run it before every commit.
- `npm run lint` (oxlint). `npm run icons` regenerates the PWA PNGs from `scripts/make-icons.mjs`.

## Rules that matter (these fix real bugs from the original build)
- **Structure has one source of truth: `src/state/registry.ts`.** Tabs, the category switcher, sidebar, move-item picker, rename/delete dialogs and labels must all read `buildRegistry` / `useRegistry`. Never copy lists of built-in tabs or categories into a component. `src/catalog/` is read only for seeding, reset-to-defaults and the admin defaults preview.
- Built-ins are ordinary user rows with a `builtin_key`. Deleting one soft-deletes it (`deleted_at`) so it can be restored; deleting a custom row deletes it for real (`softOrHard` in `state/actions.ts`).
- The Armory "Edit build…" editor is gated on `list.kind === 'build'`, seeded from the explicit `BUILD_LIST_KEYS` set. Never gate it by list name.
- **Never hardcode a location.** Zip, weather and fuel price all come only from the user's saved settings or what they type in.
- **Simple mode** (`settings.advanced = false`) hides only the tools bar, the search box and the filter rows (including the tag chips). Any active filter or tag is ignored in simple mode. It never navigates anywhere and never hides the list tabs.
- Trip conditions live in one registry, `src/domain/conditions.ts`. The Trip and Gas calculators share the same towing flags (`settings.calc.conditions`).
- All data writes go through `put` / `patch` / `remove` / `patchSettings` in `state/store.ts`. That queues them in the outbox that `state/sync.ts` sends to Supabase. Don't call Supabase for table writes from components.
- **Seeding the starter lists must go through `maybeSeed()`**, which first asks the `claim_seed()` RPC for permission. Several tabs signing in at once once seeded three copies.
- **`items.weight_oz` is the weight of ONE item.** Totals (row and list) are `weight_oz × qty`, computed for display only and never written back. Label per-item weights "each" wherever a total is also shown, so the total isn't mistaken for the stored value.
- **Item tags live in `items.tag_ids` (uuid array), not a join table.** The outbox sends upserts before deletes, so a join table would break when you untag and retag an item before a sync. Read tags through `useTags` / `tagsOfItem` in `registry.ts`, which ignore deleted tags. Built-in tags are seeded on the server by `seed_builtin_tags()` (migration 0003). `BUILTIN_TAGS` in `src/catalog/structure.ts` mirrors them for local mode, so keep the two in step. The tag filter chips sit in the collapsible filter area under the search bar, so the filter button shows and hides them. An active tag keeps filtering while the area is collapsed, and the filter button stays lit.
- **Numeric inputs bound to a stored number use `DecimalInput` (`src/ui/DecimalInput.tsx`).** Tying `value` straight to a parsed number drops the "." while you type it, so decimals like 3.49 couldn't be entered. It also sets `inputMode="decimal"` for the phone keypad. A form that edits a local draft string and parses it on save (like `ItemEditor`) is fine as a plain input.
- **Phone spacing comes from the variables at the top of the layout section in `app.css`** (`--safe-top`, `--safe-bottom`, `--nav-h`, `--nav-bottom`, `--fab-bottom`). Don't write `env(safe-area-inset-*)` or fixed pixel offsets for the nav, FAB or toast. The status bar is translucent (`viewport-fit=cover`), so `.frame::before` paints a strip behind it.
- **The bottom nav is `position: sticky`, and sticky elements ignore margin.** Its gap above the home indicator must be the `bottom` offset, or the bar sits on the home indicator and taps trigger the home swipe.
- **Horizontal chip rows (`.tools-bar`, `.findbar .filter-row`) are centered with `margin: auto` on the first and last chip, not `justify-content: center`.** That keeps them centered when they fit, and a row too wide for a phone still scrolls from its first chip instead of cutting it off.
- **The floating "+" is the shared `Fab` component (`src/ui/Fab.tsx`), which renders the theme's `.fab`.** Don't hand-roll `.fab` buttons; move it with `--fab-right` / `--fab-bottom`. On desktop it sits in the gutter to the right of the 760px list column, and `.content` adds right padding when that gutter is too narrow, so it never covers list rows.

## Working on it
- Work on a branch and open a pull request. Never push to `main`. Nobody applies a migration to the live database without the owner's OK.
- **This repo is public.** No real names, emails, addresses, workplaces, home network details, keys or real data in code, commits or screenshots. Sample data only.

## Theme (shared with the owner's other apps)
- **`theme/` is a copy of the master in the Drift repo** (version line at the top of `theme/README.md`). Never edit it here: change the master in its own Drift pull request (only `theme/`, with `preview.html`, `tokens.json`, parts list, version and change log), then copy the whole folder back in. Only add things more than one app could use; changing an existing color or size changes every app, so ask the owner first.
- `src/main.tsx` loads `theme/fonts.css` and `theme/theme.css` before `src/styles/app.css`, and calls `installDialogKeys()` from `theme/dialog-keys.js` (a dialog takes the cursor, Tab stays inside, Escape closes the top one).
- **Never write a color, corner size or shadow by hand.** Use the theme's role variables (`--accent`, `--panel`, `--surface`, `--line-soft`, `--r-md`, `--shadow-2`...). No hex anywhere in `src/` (the logo's two fixed colors in `Logo.tsx` are the one approved exception). `src/styles/app.css` holds only Kitted's own parts, built from those variables.
- **Use the theme's parts, not copies:** `.btn` (+ `primary` `soft` `ghost` `danger` `link`, `small`), `.iconbtn`, plain inputs/selects (no class), `Toggle` (`src/ui/Toggle.tsx`, the theme's `.toggle`; pass `inLabel` inside a `<label>` row), `.segmented`, `.searchbox` + `input.bare`, `.card`, `.navbtn`, `.menu`, `.toast`, `.fab`, `.bottomnav`. Kitted-only parts: `.fchip` (filter chips; the theme's `.chip` is a small tag), `.formfield` (a name above its text box; the theme's `.field` is a settings row), `.item-section`, `.findbar`.
- **Dialogs:** `openSheet` renders the theme's `.scrim.sheet`; the content renders `<div|form className="dialog [wide|narrow]">` with `<header>` (title, `.grow`, close `iconbtn`), `<div className="bodypad stack">`, and `<footer>` (`.grow`, Cancel first, primary last). On a phone it docks to the bottom; touch menus open as an action sheet (`.menu` inside the sheet).
- **Settings** is a page that uses the theme's settings layout (`.settings .cols`: `nav` of `.navbtn`, `.setpane` of `.field` rows); a strip along the top on a phone.
- **Looks:** `settings.theme` stays `'mocha' | 'light' | 'dark' | 'system'` in the database; `useTheme` in `App.tsx` maps `light` to the theme's `latte` look, and `system` to Latte or Dark. The old Base color setting (`base_hue`) is no longer used (the column stays). Black needs a migration to allow `'black'` first.
- **Touch sizes:** `index.html` sets `data-size="auto"`, so on a touch screen the theme's controls are 44px and text boxes use 16px text (no iPhone zoom). Kitted keeps `.btn.small` / `.iconbtn.small` / `.round-btn` at 44px on touch screens too. Text is `--tx: 1.07` (15px body).
- **Window transparency is desktop app only** (Settings → Desktop app, 0-40%, default 0, saved in the app's `desktop-settings.json` through the `transparency:get` / `transparency:set` IPC; the page sends the active theme through `glass:theme`). Only works in Mocha. The page sets `data-glass='on'` and `--t` (`applyGlass` in `src/lib/desktop.ts`, never on web or phone, off under `prefers-reduced-transparency`). The theme's `glass.css` does the layers (dialogs, menus and toasts stay at least 78% solid and blur what's behind); `app.css` only marks Kitted's panels (`.main` on a computer, `.content` on a phone). Windows uses acrylic, Mac vibrancy.
- Settings shows "Theme: Catppuccin (MIT)" under the version line.

## Database
- Migrations live in `supabase/migrations/`. For a schema change, add a new numbered file there and apply that same SQL to the project. Apply the migration before deploying client code that uses it, because sync fails on unknown columns.
- Every table has RLS limited to `auth.uid()`. The column defaults on `settings` are the account's seed values.
- `app_owners` controls the admin-only UI. Add your own user id to it (see the README).

## Deploying
- `main` is production (Vercel deploys it automatically). Work on a branch, push it, and wait for the Vercel preview to succeed. Check with `gh api repos/TallTeezSteez/kitted/commits/<sha>/statuses`. Only then fast-forward `main`.
- Vercel env vars: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, plus optional `ANTHROPIC_API_KEY`, which turns on `/api/estimate`. Never commit keys; `.env.local` is gitignored.

## Desktop app (Windows)
- `desktop/` is an Electron window around the live site (kitted-xi.vercel.app). It holds no app code, so every Vercel deploy shows up in it by itself. It has its own `package.json`; the root `package.json` must never gain Electron dependencies.
- The app adds `KittedDesktop/<version>` to the user agent, and exposes `window.kittedDesktop` (version, update controls) through `desktop/preload.js`. That bridge only exists inside the app, so code must go through `desktop()` in `src/lib/desktop.ts` and treat `null` as "web or phone". The "Desktop app" group in Settings and `UpdateNote` only show there.
- Updates use electron-updater, reading this repo's Releases. "Update automatically" is a device setting saved in the app's own folder (not Supabase): on by default, checks on launch and every 7 days, downloads in the background, installs the next time the app closes. "Check for updates" always works.
- Releases: Actions > Release > Run workflow (version blank = next number). It builds on GitHub's Windows machine and publishes `Kitted-Setup.exe` (same name every time: https://github.com/TallTeezSteez/kitted/releases/latest/download/Kitted-Setup.exe), its `.blockmap` and `latest.yml`. `Checks` builds and lints every pull request.
- `npm run icons` also writes `desktop/icon.png`.
