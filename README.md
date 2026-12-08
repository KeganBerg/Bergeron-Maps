# Bergeron Maps

A web app for mapping parking facilities (valet lots, garages, hotel and event parking). Managers draw maps
with rows of numbered spaces, landmarks and multiple floors; employees open the map on a phone, search for a
space like "B16" and get walking directions to it.

Live: the marketing site is <https://bergeronmaps.com> and the app is <https://bergeronmaps.com/app/>.

## What's in this repo

| Folder | What it is |
|---|---|
| `src/` | The app: React 18 + TypeScript, built with Vite. Map drawing uses Konva (react-konva). |
| `src/model/` | Pure map logic with no UI: data types, rows and numbering, snapping, floors, search, walking directions. Most bugs and features start here. |
| `src/editor/` | The desktop map editor: state and undo (`store.ts`), canvas, panels, autosave, keyboard. |
| `src/viewer/` | The phone-first, read-only map employees and the public see. |
| `src/i18n/` | The whole app (viewer, public links, sign-in, signed-in pages and the editor) in English, Spanish, Chinese (Simplified and Traditional), Tagalog, Vietnamese, French, Haitian Creole and Portuguese. See [docs/LANGUAGES.md](docs/LANGUAGES.md). |
| `src/cloud/` | Online mode: Supabase sign-in, saving, accounts and admin pages. |
| `src/storage/` | The `MapRepository` interface and the browser-only (IndexedDB) version of it. |
| `src/assets/` | The built-in symbol library (all original artwork, drawn in code). |
| `src/render/` | Konva shapes shared by the editor and the viewer. |
| `supabase/migrations/` | The database: tables, row-level security and functions, in order. The source of truth for the schema. |
| `supabase/tests/` | Database tests (permissions, concurrency, backups) run against a real Postgres. |
| `e2e/` | Playwright browser tests (Chrome, Safari, Firefox; desktop and phone). Pull requests run Chrome only; Safari, Firefox and the 1920 wide desktop run nightly (`ALL_BROWSERS=1` runs them locally). `e2e/online/` runs the online app against a mock Supabase. |
| `site/` | The marketing site (plain HTML, Tailwind). Built by `npm run build:site`, which also writes the translated copies (`/es/` and the rest, from `site/i18n/`; see [docs/LANGUAGES.md](docs/LANGUAGES.md)). Bergeron Maps University (the tutorial videos, common questions and how to get help) is Training inside the app, with its videos in `public/training/`; old `/university/` links redirect there (`deploy/cloudflare/_redirects`). |
| `scripts/` | Build, deploy, screenshot, load-test and uptime scripts, and the tutorial videos (`scripts/tutorials/`). |
| `docs/` | Architecture, runbooks and rules (see below). |
| `.claude/` | Skills and helper agents for Claude Code. `skills/impeccable/` is the [Impeccable](https://impeccable.style) design skill (v4.13.0, Apache 2.0), used for UI design, critique and polish work. It is third-party code: update it with `npx impeccable install --project --providers=claude --no-hooks --force`, never edit it by hand. Its usage reporting is off for this project in `.impeccable/config.json`. `skills/web-animation-design/` (MIT) covers motion. `skills/design-taste-frontend/` is [tasteskill](https://www.tasteskill.dev/) 2.5.1 (MIT): copy rules and browser checks for the marketing site, with its finish-gate hook removed and a Bergeron Maps overrides section at the top of its SKILL.md; `SOURCE.md` says how to update it. |

## Run it

Needs Node 22.

```bash
npm install
npm run dev        # http://localhost:5173
```

Without Supabase settings the app runs in **browser-only mode**: maps are saved in the browser and there are
no accounts. To run online mode locally, put `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in a `.env.local`
file (the values are in `.github/workflows/cloudflare.yml`; the anon key is public by design).

## Check it

```bash
npm run typecheck
npm run lint       # ESLint
npm run format     # Prettier check (npm run format:fix to fix)
npm test           # unit tests (Vitest)
npm run test:e2e   # browser tests (Playwright); run `npx playwright install` once first
npm run test:db    # database tests; needs DATABASE_URL pointing at a Postgres 16 you can create databases on
```

CI (`.github/workflows/ci.yml`) runs on pull requests. Every commit gets the type check, lint, format, unit, build and
database tests. Browser tests run in Chrome once the pull request is ready for review (not while it is a draft) and
only when it changes the app (only the site tests when it changes just `site/`). Safari, Firefox and the 1920 wide desktop
run nightly when `main` changed that day. A newer commit on a pull request cancels the older run. The repository is
private, so Actions minutes cost money: the reasoning and numbers are in the comments at the top of `ci.yml`.

## Deploy

Merging to `main` deploys the site and the app to Cloudflare (`.github/workflows/cloudflare.yml`); every pull
request gets its own preview address. Details in [docs/HOSTING.md](docs/HOSTING.md).

Database changes are not deployed automatically: a new file in `supabase/migrations/` must also be run on
the live Supabase project. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#database-changes).

## Docs

- [Contributor rules](CLAUDE.md): typography, look, naming, site claims, code size. Read these first.
- [Architecture](docs/ARCHITECTURE.md): data model, saving, online mode, access model
- [Requirements matrix](docs/REQUIREMENTS.md): every product requirement, where it lives and how it's tested
- [Hosting](docs/HOSTING.md), [domain](docs/DOMAIN.md), [monitoring](docs/MONITORING.md), [recovery runbook](docs/RECOVERY.md), [emails](docs/EMAIL.md)
- [Typography](docs/TYPOGRAPHY.md), [asset style](docs/ASSET_STYLE.md), [asset licenses](docs/ASSET_LICENSES.md), [accessibility](docs/ACCESSIBILITY.md)
- [Site claims checklist](docs/SITE_CLAIMS.md), [load test](docs/LOAD_TEST.md), [languages](docs/LANGUAGES.md), [reading sketch photos](docs/SKETCH_READING.md)

## Using the editor

- **New map:** Build it for me (answer four numbers), From a photo of your sketch (read into a draft whose counts you check first; see [docs/SKETCH_READING.md](docs/SKETCH_READING.md)), or Start blank.
- **Rows of spaces:** "Draw a row of spaces", then drag across the map; or "Add row by number". Pick the count, prefix and starting number. Click a row to select it and change its settings later. Double-click a space to edit just that one.
- **Landmarks:** search or browse the library on the left; click to add, or drag onto the map.
- **Floors:** tabs along the bottom. Double-click to rename, right-click (or ⋯) to duplicate, reorder or delete.
- **Layers:** Layers tab. Lock layers to protect them, hide them to declutter.
- **Shortcuts:** the usual ones: Ctrl/⌘ + C, V, X, D, Z, Y (or Shift+Z), A, S; Delete; Escape; arrow keys nudge. Hold Space and drag to pan; Ctrl/⌘ + scroll to zoom.
- **Preview** shows exactly what employees will see on a phone.
