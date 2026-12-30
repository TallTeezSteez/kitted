# Kitted: rules for coding agents

Personal gear-checklist + trip-planning PWA. Vite + React 19 + TypeScript, zustand, its own small server (`server/`, Better Auth + plain Postgres), Vercel + Neon. Live: https://kitted-xi.vercel.app. Repo: TallTeezSteez/kitted (public, MIT). The look comes from the **shared theme** in `theme/` (a copy of the master in the app-team repo, `TallTeezSteez/app-team`, folder `theme/`; read `theme/README.md`). Screenshots of the current look: `design/shared-theme/after/`. The logo and wordmark still follow `design/App Light/` (Identity sheet).

## Commands
- `VITE_LOCAL_ONLY=1 npm run dev` runs just the page, with data in the browser. With the server: `DATABASE_URL=... npm run server` next to `npm run dev`.
- `npm run build` type-checks the app, `api/` and `server/`, then builds. `npm test` runs the server's tests against the Postgres in `DATABASE_URL`. Run both before every commit.
- `npm run lint` (oxlint). `npm run icons` regenerates the PWA PNGs from `scripts/make-icons.mjs`.

## Rules that matter (these fix real bugs from the original build)
- **Structure has one source of truth: `src/state/registry.ts`.** Tabs, the category switcher, sidebar, move-item picker, rename/delete dialogs and labels must all read `buildRegistry` / `useRegistry`. Never copy lists of built-in tabs or categories into a component. `src/catalog/` is read only for seeding, reset-to-defaults and the admin defaults preview.
- Built-ins are ordinary user rows with a `builtin_key`. Deleting one soft-deletes it (`deleted_at`) so it can be restored; deleting a custom row deletes it for real (`softOrHard` in `state/actions.ts`).
- The Armory "Edit build…" editor is gated on `list.kind === 'build'`, seeded from the explicit `BUILD_LIST_KEYS` set. Never gate it by list name.
- **Never hardcode a location.** Zip, weather and fuel price all come only from the user's saved settings or what they type in.
- **Simple mode** (`settings.advanced = false`) hides only the tools bar, the search box and the filter rows (including the tag chips). Any active filter or tag is ignored in simple mode. It never navigates anywhere and never hides the list tabs.
- Trip conditions live in one registry, `src/domain/conditions.ts`. The Trip and Gas calculators share the same towing flags (`settings.calc.conditions`).
- All data writes go through `put` / `patch` / `remove` / `patchSettings` in `state/store.ts`. That queues them in the outbox that `state/sync.ts` sends to the server. Components never write rows through `/api/data` themselves.
- **Seeding the starter lists must go through `maybeSeed()`**, which first asks `/api/seed` for permission. Several tabs signing in at once once seeded three copies.
- **`items.weight_oz` is the weight of ONE item.** Totals (row and list) are `weight_oz × qty`, computed for display only and never written back. Label per-item weights "each" wherever a total is also shown, so the total isn't mistaken for the stored value.
- **Item tags live in `items.tag_ids` (uuid array), not a join table.** The outbox sends upserts before deletes, so a join table would break when you untag and retag an item before a sync. Read tags through `useTags` / `tagsOfItem` in `registry.ts`, which ignore deleted tags. Built-in tags come with a new account (`starter` in `server/data.ts`). `BUILTIN_TAGS` in `src/catalog/structure.ts` mirrors them for local mode, so keep the two in step. The tag filter chips sit in the collapsible filter area under the search bar, so the filter button shows and hides them. An active tag keeps filtering while the area is collapsed, and the filter button stays lit.
- **Numeric inputs bound to a stored number use `DecimalInput` (`src/ui/DecimalInput.tsx`).** Tying `value` straight to a parsed number drops the "." while you type it, so decimals like 3.49 couldn't be entered. It also sets `inputMode="decimal"` for the phone keypad. A form that edits a local draft string and parses it on save (like `ItemEditor`) is fine as a plain input.
- **Phone spacing comes from the variables at the top of the layout section in `app.css`** (`--safe-top`, `--safe-bottom`, `--nav-h`, `--nav-bottom`, `--fab-bottom`). Don't write `env(safe-area-inset-*)` or fixed pixel offsets for the nav, FAB or toast. The status bar is translucent (`viewport-fit=cover`), so `.frame::before` paints a strip behind it.
- **The bottom nav is `position: sticky`, and sticky elements ignore margin.** Its gap above the home indicator must be the `bottom` offset, or the bar sits on the home indicator and taps trigger the home swipe.
- **Horizontal chip rows (`.tools-bar`, `.findbar .filter-row`) are centered with `margin: auto` on the first and last chip, not `justify-content: center`.** That keeps them centered when they fit, and a row too wide for a phone still scrolls from its first chip instead of cutting it off.
- **The floating "+" is the shared `Fab` component (`src/ui/Fab.tsx`), which renders the theme's `.fab`.** Don't hand-roll `.fab` buttons; move it with `--fab-right` / `--fab-bottom`. On desktop it sits in the gutter to the right of the 760px list column, and `.content` adds right padding when that gutter is too narrow, so it never covers list rows.

## Working on it
- Work on a branch and open a pull request. Never push to `main`. A change to the live database's tables needs the owner's OK.
- **This repo is public.** No real names, emails, addresses, workplaces, home network details, keys or real data in code, commits or screenshots. Sample data only.

## Theme (shared with the owner's other apps)
- **`theme/` is a copy of the master in the app-team repo** (version line at the top of `theme/README.md`). Never edit it here: change the master in its own app-team pull request (only `theme/`, with `preview.html`, `tokens.json`, parts list, version and change log), then copy the whole folder back in. Only add things more than one app could use; changing an existing color or size changes every app, so ask the owner first.
- `src/main.tsx` loads `theme/fonts.css` and `theme/theme.css` before `src/styles/app.css`, and calls `installDialogKeys()` from `theme/dialog-keys.js` (a dialog takes the cursor, Tab stays inside, Escape closes the top one).
- **Never write a color, corner size or shadow by hand.** Use the theme's role variables (`--accent`, `--panel`, `--surface`, `--line-soft`, `--r-md`, `--shadow-2`...). No hex anywhere in `src/` (the logo's two fixed colors in `Logo.tsx` are the one approved exception). `src/styles/app.css` holds only Kitted's own parts, built from those variables.
- **Use the theme's parts, not copies:** `.btn` (+ `primary` `soft` `ghost` `danger` `link`, `small`), `.iconbtn`, plain inputs/selects (no class), `Toggle` (`src/ui/Toggle.tsx`, the theme's `.toggle`; pass `inLabel` inside a `<label>` row), `.segmented`, `.searchbox` + `input.bare`, `.card`, `.navbtn`, `.menu`, `.toast`, `.fab`, `.bottomnav`. Kitted-only parts: `.fchip` (filter chips; the theme's `.chip` is a small tag), `.formfield` (a name above its text box; the theme's `.field` is a settings row), `.item-section`, `.findbar`.
- **Dialogs:** `openSheet` renders the theme's `.scrim.sheet`; the content renders `<div|form className="dialog [wide|narrow]">` with `<header>` (title, `.grow`, close `iconbtn`), `<div className="bodypad stack">`, and `<footer>` (`.grow`, Cancel first, primary last). On a phone it docks to the bottom; touch menus open as an action sheet (`.menu` inside the sheet).
- **Settings** is a page that uses the theme's settings layout (`.settings .cols`: `nav` of `.navbtn`, `.setpane` of `.field` rows); a strip along the top on a phone.
- **Looks:** `settings.theme` stays `'mocha' | 'light' | 'dark' | 'system'` in the database; `useTheme` in `App.tsx` maps `light` to the theme's `latte` look, and `system` to Latte or Dark. The old Base color setting (`base_hue`) is no longer used (the column stays). Black needs a new step in `server/schema.ts` that allows `'black'` first.
- **Touch sizes:** `index.html` sets `data-size="auto"`, so on a touch screen the theme's controls are 44px and text boxes use 16px text (no iPhone zoom). Kitted keeps `.btn.small` / `.iconbtn.small` / `.round-btn` at 44px on touch screens too. Text is `--tx: 1.07` (15px body).
- **Window transparency is desktop app only** (Settings → Desktop app, 0-40%, default 0, saved in the app's `desktop-settings.json` through the `transparency:get` / `transparency:set` IPC; the page sends the active theme through `glass:theme`). Only works in Mocha. The page sets `data-glass='on'` and `--t` (`applyGlass` in `src/lib/desktop.ts`, never on web or phone, off under `prefers-reduced-transparency`). The theme's `glass.css` does the layers (dialogs, menus and toasts stay at least 78% solid and blur what's behind); `app.css` only marks Kitted's panels (`.main` on a computer, `.content` on a phone). Windows uses acrylic, Mac vibrancy.
- Settings shows "Theme: Catppuccin (MIT)" under the version line.

## Server and database
- **Plain Postgres and web-standard code only.** Nothing that only Vercel, Neon or another host has: the same app must run at home with `docker compose up`. `server/app.ts` is the whole back end; `api/index.ts` (Vercel) and `server/node.ts` (home) only pass requests to it.
- Tables are numbered steps in `server/schema.ts`, run by the app itself at startup. Never change a step that has shipped; add one at the end. A new column also goes in `COLUMNS` in `server/data.ts` and in `src/domain/types.ts`.
- **Every query carries the signed-in person's id.** The id a client sends is ignored, and links between tables include `user_id`, so nobody can attach rows to someone else's. A new endpoint gets a test in `tests/server.test.mjs` that shows a stranger and another account can't use it.
- Requests are capped at about 4 MB on Vercel and photos live in the rows, so reads come in pages and writes in batches (`read` in `server/data.ts`, `batches` in `state/sync.ts`).
- Nobody signs up on their own: setup code for the owner, invite links for everyone else (`server/people.ts`). Links are stored as hashes and work once. There is no email service.
- Vercel previews use the schema `preview`, production uses `kitted` (`server/db.ts`), so a preview never shows or changes real data.

## Deploying
- `main` is production (Vercel deploys it automatically). Work on a branch, push it, and wait for the Vercel preview to succeed. Check with `gh api repos/TallTeezSteez/kitted/commits/<sha>/statuses`. Only then fast-forward `main`.
- Vercel env vars: `DATABASE_URL` and `DATABASE_URL_UNPOOLED` (filled in by the Neon connection), optional `ANTHROPIC_API_KEY` (lookups) and `SETUP_CODE`. Never commit keys; `.env.local` is gitignored.

## Desktop app (Windows)
- `desktop/` is an Electron window around the live site (kitted-xi.vercel.app). It holds no app code, so every Vercel deploy shows up in it by itself. It has its own `package.json`; the root `package.json` must never gain Electron dependencies.
- The app adds `KittedDesktop/<version>` to the user agent, and exposes `window.kittedDesktop` (version, update controls) through `desktop/preload.js`. That bridge only exists inside the app, so code must go through `desktop()` in `src/lib/desktop.ts` and treat `null` as "web or phone". The "Desktop app" group in Settings and `UpdateNote` only show there.
- Updates use electron-updater, reading this repo's Releases. "Update automatically" is a device setting saved in the app's own folder (not the account): on by default, checks on launch and every 7 days, downloads in the background, installs the next time the app closes. "Check for updates" always works.
- Releases: Actions > Release > Run workflow (version blank = next number). It builds on GitHub's Windows machine and publishes `Kitted-Setup.exe` (same name every time: https://github.com/TallTeezSteez/kitted/releases/latest/download/Kitted-Setup.exe), its `.blockmap` and `latest.yml`. `Checks` lints, builds and tests every pull request.
- `npm run icons` also writes `desktop/icon.png`.

<!-- app-team:begin -->
## App team
This app uses the shared app team (repo app-team). This app's own rules win over the team's files, except on the owner's firm rules for all his apps: one family look, every feature free forever, nothing private in the code, and what waits for his go. An older rule here that says otherwise? Follow the firm rule and tell the Lead, who gets the old line fixed.
- "The owner" is the person this app belongs to. In the thread they talk to, you're the Lead: follow `.team/lead.md`. With a job card, you're a helper: follow `.team/rules.md` and the role it names, and skip the Lead's files.
- **All of this app's rules count for both Claude and Codex.** If `CLAUDE.md` holds more than a line that points here, those are rules too. Codex: read it, and when it's long, search it for the parts your job touches. New rules go in this file.
- **Team scripts** run as `.team/run.cmd X.py`, in PowerShell or Git Bash. It finds a Python even when `python` isn't there.
- **Start by getting the latest,** work on a branch, and push before you stop. The owner works from several computers.
- **Every agent keeps the board true.** New thread: read it with `.team/run.cmd board.py`. Before starting, find or create its issue and `--take "Job (#12)"`. Pick one up from another chat: `--take` with `--from`. Changed or stopping: `--update`. Finished: `--done`, in the same turn. Helpers only use `--note`. The exact lines are in `.team/board.md`. Only `docs/milestones.md` may also track goals. Follow `.team/showcase.md` for visible changes, proven milestones and screenshots.
- **One repo per app.** The board, directions and job issues are in this app's own repo, and that can be public: nothing private on them, no open security hole, nothing about money. The business page and server plan go in the owner's own notes, never on GitHub.
- **He never waits for tests.** A change goes to a preview link he can try within minutes, then you start his next job. Full checks run later, in one batch, before the main version: `.team/previews.md`.
- **Stop and ask first:** database changes, deleting data, sign-in, payments, who can see what, anything public, anything that costs money.
- **The owner's newest direction wins** over older docs, screens and your own memory. Before you change how something looks or works, run `.team/run.cmd directions.py WORD`. A new one? The Lead writes it there in the same turn (`.team/directions.md`).
- **One family look for every app:** `.team/family-look.md`. No fonts, text sizes or colors written by hand.
- **No personal info or keys** in code, commits, pull requests or sample data. Write "the owner", never a name.
- **Use the team's skills.** They are our set ways of doing a job, the same for Claude and Codex: a wish or change `brief`, a new app idea `team-idea-check`, building a new app `team-new-app`, one feature from screen to data `team-feature`, a bug `team-fix`, going public `team-launch`, servers and costs `team-scale`, a check or a messy app `team-review`, junk files `team-cleanup`. No skill button? Read `.agents/skills/<name>/SKILL.md`. Where a general add-on skill covers the same thing, like brainstorming, planning, branches or reviews, the team's way wins.
- No favourites between Claude and Codex. The Lead picks with `.team/lead.md`, `.team/models.md` and `.team/scoreboard.md`, and hands work over with `.team/handoff.md`.
- Plain words to app words: search `.team/word-book.md` and `.team/my-words.md`.
- Don't edit the team's files here. Change them in the app-team repo, then run its installer. `.team/my-words.md`, `.team/scoreboard.md` and `.team/app.json` are the exceptions.
<!-- app-team:end -->
