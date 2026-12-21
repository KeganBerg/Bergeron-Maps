# Architecture

## Stack (and why)

| Piece | Choice | Reason |
|---|---|---|
| App | React 18 + TypeScript, built with Vite | Mainstream, fast to build, easy to hire for |
| Map canvas | Konva via react-konva (MIT) | Handles thousands of shapes smoothly; built-in resize/rotate handles; works with touch |
| Editor state | Zustand + Immer | Small, predictable; whole-document snapshots make undo/redo simple and reliable |
| Browser-only storage | Browser IndexedDB | Used when there is no account ("Try it without an account") and in most tests |
| Backend | Supabase: Postgres, Auth, row-level security | Authorization enforced in the database, not the UI; free plan today |
| Hosting | Cloudflare Workers (static files, plus `/api/*` routes in `worker/`: Talk to us lead, emailed quotes, access email, Stripe Checkout and its webhook, which open and pause paid accounts and add locations bought later, the account lead's Billing page (with buying more locations), invoices an admin sends from All accounts (New sale), and a daily cron for grace-period and contract term reminders (`worker/term.js`, which also writes the term on each monthly invoice), all in `docs/STRIPE.md`) | See `docs/HOSTING.md` |
| Tests | Vitest (unit), Playwright (browser, desktop + phone), Vitest against real Postgres (database) | |
| Code style | TypeScript strict mode, ESLint, Prettier | Run in CI; see "Code size and structure" below. Prettier skips `src/assets/catalog/` (see `.prettierignore`) |

## Layout

```
src/
  model/      Pure map logic, no UI: types, row generation and numbering, snapping,
              alignment, copy/paste, floors, layers, duplicates, search, migrations,
              walking directions (route.ts + route/), side view
  assets/     Built-in symbol library (original artwork drawn in code)
  storage/    MapRepository interface + IndexedDB implementation, map files
  render/     Konva shapes shared by the editor and the viewer
  editor/     Desktop editor: store (state + undo), canvas, panels, autosave, keyboard
  viewer/     Phone-first, read-only view with search and directions
  home/       Maps list, new map, recently deleted (browser-only and online)
  cloud/      Online mode: Supabase client, SupabaseRepository, sign-in, team, admin pages
              (All accounts: AdminPage holds the companies list, AdminCompanyPane one company, AdminTools setup and backups;
              its search and pane choice are in model/adminAccounts.ts)
  ui/         Shared UI pieces: dialogs, fields, icons, brand, motion (useMotion: rows and cards that change ease in/out; a page fades in once),
              MoreMenu (a row's less-used actions), DropdownSelect (the app's own pick-one list for tool bars),
              useDismiss (every menu closes on a press outside it and on Escape), useMenuPlacement (a menu opens
              below its button, or above near the window's bottom, lined up with an edge and kept on screen;
              the rule is model/menuPlacement.ts), Toast (result notices that fade out), the language picker
  i18n/       What the app says in each language: viewer, public links and sign-in in one file per language,
              the signed-in pages and editor in app/<code>.json keyed by the English sentence (docs/LANGUAGES.md)
  errors/     Friendly error messages and optional error reports
supabase/
  migrations/ The database schema, in order (source of truth)
  tests/      Database tests against a real Postgres
e2e/          Playwright tests (e2e/online/: online mode against a mock Supabase)
site/         Marketing site. Bergeron Maps University is not here: it is Training inside the
              app (src/cloud/TrainingPage.tsx, videos in public/training/, lesson list in
              src/model/lessons.json, questions in src/model/questions.ts)
docs/         Architecture, runbooks, rules
```

## Data model

One `MapDocument` per facility, containing ordered `floors`. Each floor has its own ordered `layers` (bottom to top), `objects`, row settings (`rows`) and an optional `background` image tied to a layer.

Objects are `space` (parking space: identifier, row membership), `asset` (library symbol or stretchable area such as a wall or drive lane, with optional floor connections), or `text`. All positions are centers in world units; rotation is in degrees.

A generated row is a set of ordinary space objects plus a `RowSpec` (count, numbering, size, gap, direction). Editing row settings rebuilds the row from its first space, reusing space ids, so a row can be moved/rotated freely and still be edited later.

`schemaVersion` plus `model/migrate.ts` keeps older saved maps opening after the format changes. It also runs `model/cutLimits.ts` on every map opened (cloud, public link or file): the shape engine slows with the square of a cut-out's corners, so oversized cut-outs are thinned to fit instead of freezing the page.

Every space has a stable id that survives renumbering, so vehicle-location records (Part 17) can reference spaces later without changing this model.

## Key behaviours

- **Undo/redo:** each committed change pushes the previous document onto a 200-step history. Drags and transforms are one step each (`beginGesture` / `endGesture`).
- **Autosave:** 0.8 s after the last change. Failed saves retry after 5, 10, 20, then every 30 s, and at once when the browser comes back online. Recovery points are written every 10 minutes and on manual save. Old versions are deleted by age (`src/model/versionRetention.ts`): autosaves after 30 days (and only the newest 50 are kept), copies made on publish, restore or a conflict after 90 days; named versions stay until the map is deleted. Online, a daily pg_cron job (`purge_old_versions`) does the same.
- **Unsaved copy in this browser** (`src/storage/unsavedBackup.ts`): written when a save fails, when a save is still running after 1.5 s (so a tab crash mid-save loses nothing), on every change while saves are failing, and when the page closes. Small maps go to `localStorage`; maps too big for it (photo backgrounds) go to IndexedDB. The copy records the revision it was based on. On open it is offered back unless it matches what's stored; if the map was saved since, recovering first puts the stored version in Version history. "Not now" also moves the copy into Version history.
- **Bad connections:** a save that hasn't answered in 60 s counts as failed so it can't block later saves. Each editor remembers what it sent since its last confirmed save; a "conflict" whose stored copy is one of those is its own save whose answer was lost, so it is adopted, not shown as someone else's change.
- **Concurrent edits:** each save sends the revision it was based on. If the stored revision moved on, the save is rejected, autosave pauses, and the user chooses which version to keep; the other one is saved to version history. An editor with nothing unsaved checks the stored revision every 30 s and when its window gets focus, and loads a newer save made elsewhere, so a second manager doesn't carry on from an old copy. Publishing warns if what went live includes someone else's save made moments before. Database races (two saves from one revision, a save racing a delete, two maps for the last slot, two publishes for the last live place) are tested on real concurrent connections in `supabase/tests/concurrency.test.ts`.
- **Selection:** clicking a space selects its whole row (like a group in drawing apps); double-click enters the row to select one space. Locked and hidden layers are never selectable.
- **New-object layer:** "Automatic" by default (spaces → Parking spaces, columns → Structure, booths → Landmarks, …). Choosing a layer makes it the target.

## Online mode

- `src/cloud/client.ts` turns on online mode when the build has `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (set in `.github/workflows/cloudflare.yml`; the anon key is public by design). Without them, or after "Try it without an account", the app runs in browser-only mode with `IndexedDbRepository`.
- Sign-in is an emailed one-time link (PKCE). There is no role picker: access comes only from `memberships`, which admins and managers grant by email (`add_member`; invitations become memberships when the person first signs in).
- Access model: a Bergeron Maps admin (`platform_admins`, set in the SQL editor) creates each customer company and its sites. Each site has a **site link** (`#/site/<id>`) for its managers. The link narrows the view to that site, but grants nothing by itself. Employees join one site with its 6-character code and only see published maps.
- Map pictures (background images, imported pictures) live in Supabase Storage: private `map-images` bucket, `<company id>/<sha256>.<type>`, uploads limited by policy to the company's owners and managers. They load through short-lived signed links (`src/model/pictureLinks.ts`), which Supabase signs only for the company's owners and managers, employees whose published map shows the picture, and anyone for a public live map of an unpaused company (`can_view_map_image`, step 26 SQL). Maps keep only the address; map files and backup files carry the pictures inside. Pictures still inside older published copies and saved versions move out on their own, one copy per request, the first time an admin opens All accounts (`runPictureMoveOnce`). See `src/cloud/mapImages.ts`.
- Picture space: each company may store `companies.picture_space_mb` (default 100) of pictures. The upload policy checks what is already stored (`has_picture_room`), so a company can go over by one picture at most (20 MB). When Storage refuses an upload, `storeImage` asks `picture_space`; if the company is full it clears unused pictures (`unused_map_pictures`, deleted through the `map_images_unused_delete` policy, which only allows pictures no copy of a map names and over a day old) and tries once more, else throws `PictureSpaceFullError` (`src/model/pictureSpace.ts`). Admins clear unused pictures for every company once a day from All accounts (`tidyPicturesDaily`).
- Ticket files (screenshots and PDFs on support tickets) live in the private `ticket-files` bucket, `<company id>/<random id>.<type>`, apart from picture space: 25 MB per company, 5 MB and 3 files per message, 20 files a day per person (step 34 SQL, `can_add_ticket_file`). The app uploads first, then names the files in `open_support_ticket` or `reply_support_ticket`, which checks each is the caller's own fresh upload and records it in `support_files`. Only the ticket's creator, the uploader and admins can open one, through a signed link. Admins clear files on tickets closed for 90 days and uploads never sent once a day from All accounts (`tidyTicketFilesDaily`, `old_ticket_files`). See `src/cloud/ticketFiles.ts` and `src/model/ticketFiles.ts`.
- `SupabaseRepository` implements `MapRepository` against the tables in `supabase/migrations`. Saves are `update … where revision = base`: zero rows means someone else saved first (`ConflictError`). Row-level security enforces company and site separation on every request, so removed people lose access immediately.
- Public links: a map is public only while it is published (the database turns it private on unpublish, delete or move, `20261204000000_public_only_while_live.sql`). A published map marked public opens with no sign-in at `…/app/#/view/<site-link>/<map id>` (`get_public_site`, `src/cloud/PublicSitePage.tsx`). The link must name the map: its id is a random UUID, so a public map can't be found by guessing the site's name (migration `20261217010000_public_links_need_map.sql`). While it stays open it checks for a new version every minute by asking only for the publish times (`src/cloud/publicSiteRepository.ts`), and downloads the maps again only after a real publish, so a screen left on all day doesn't use up the Supabase data allowance.
- Page frame (the customer workspace): `AppHeader` (`src/home/AppHeader.tsx`) draws the top bar across the window and the side bar, `WorkspaceNav` (`src/ui/Workspace.tsx`): the sections from `model/workspace.ts` (All accounts for admins, Sites & people, Maps, Billing for the account lead once live payments are on, Branding for the account lead of a white-label company (`cloud/BrandingPage.tsx`, the branding window in `cloud/BrandingDialog.tsx`, colors and logo palette in `model/branding.ts`, logos in the public `brand-assets` bucket); hover only darkens the words so the current page is the one lit item), then Training (Bergeron Maps University, `cloud/TrainingPage.tsx`: a managers course and an employees course, `model/lessons.ts`; employees have no side bar and open their course from My Locations and the account menu; each person's progress, quick check results and certificate name are saved on their own sign-in as Supabase user metadata by `cloud/trainingStore.ts`) and Help and support (`ui/Help.tsx`, opened anywhere with `openHelp()`; My tickets, a manager's support tickets as threads, opens with `openTickets()`, and a red count from `cloud/supportInbox.ts` shows unread replies) at its foot. Bergeron Maps admins also get Support tickets (`cloud/SupportPage.tsx`, `#/support/<id>`), where our team answers them. The map editor opens inside the same frame: `EditorPage` takes the sections and shows them as a narrow icon rail (`WorkspaceRail`) from 1024px wide, saving the map before it leaves. From 1024px wide they are a side bar and the page scrolls on its own beside it, like the map editor; from 761px to 1023px they are tabs under the top bar; on phones the top bar stays at the top as the page scrolls and the sections are a list under a Menu button. Pages with no sections (sign-in, public site, My Locations) keep one centred column. Bergeron Maps admins open on All accounts when they sign in, and never get Company setup. All accounts (`cloud/AdminPage.tsx`) is a companies table (`cloud/AdminTable.tsx`): each row's status, sites against the contract, people, live maps and last sign-in come from `model/adminStatus.ts`, with filters for Needs attention and Setup not finished and a sort (A to Z by default; Z to A, newest or oldest first, remembered in the browser). The chosen company or admin tool opens in a side panel beside it, chosen by the link (`#/admin?company=<id>`, `#/admin?tool=setup|backups|maintenance`), with the company's To do list at the top; under 1100px the panel takes the page, with a way back; on phones the table shows only company, status and sites. The To do list names each problem once (all sites with no address on one line, all with no live map on another). Admins also get a Ctrl K (Cmd K) switcher on every page (`cloud/QuickSwitcher.tsx`, list from `model/quickSwitch.ts`) that jumps to any company, site or map, sharing the loaded data with All accounts through `cloud/adminData.ts`. Switching sections keeps the frame in place (a page's code loading shows the frame with an empty page area) and fades the page in once; Maps, Sites & people and All accounts remember what they last showed for this visit, so going back draws at once and refreshes quietly.
- End User License Agreement: after sign-in, `cloud/EulaGate.tsx` asks everyone once to press I agree (the version is `EULA_VERSION` in `model/eula.ts`; change it with `legal/eulaText.ts` to ask again). `accept_eula` keeps the acceptance record. The text is at `#/eula` (`cloud/EulaPage.tsx`), open without signing in.
- Scheduled maintenance: admins add a window in All accounts > Maintenance (`#/admin?tool=maintenance`, `cloud/MaintenancePanel.tsx`; Eastern Time maths in `model/maintenance.ts`). `cloud/MaintenanceNotice.tsx` draws the notice under the top bar in `AppHeader`, and `worker/maintenance.js` emails account leads and managers (`POST /api/maintenance`, plus the daily cron for the rest).
- Not yet built: live push updates (viewers refresh to get a newer publish), and a scheduled trash purge (`purge_expired_trash` exists; it needs a Supabase cron job).

## Database changes

- Every schema change is a new, dated file in `supabase/migrations/`. Never edit a migration that has already
  run on the live database; add a new one.
- `npm run test:db` builds a fresh database from all migrations in order (with a small shim for the Supabase
  parts, `supabase/tests/supabase-shim.sql`) and tests permissions, concurrency and backups against it. CI runs it.
- Migrations are not applied automatically. Each one is run on the live Supabase project by hand, in the SQL
  Editor, after review and before the app change that needs it is merged.

## Code size and structure

These keep the code readable for the next person. `src/codeSize.test.ts` and ESLint enforce the first two; files
  that were already too big are listed in that test and may only shrink.

- **Files stay under 600 lines** (tests and the symbol catalog data excepted). Big features are a
  small entry file plus a folder or set of files by job, e.g. `model/route.ts` + `model/route/`, or
  `editor/store.ts` + `objectActions.ts` / `structureActions.ts`. When a file gets close, split
  it by job, not by line count: a component per panel or sheet, a hook per concern, a module per step.
- **No `any`, no `@ts-ignore`.** Model the type instead.
- **Logic lives in `src/model/`**, with unit tests, not inside React components. Components show state and
  call model functions.
- **Facts about a symbol live on the symbol** (`src/assets/catalog/*`), not in lists elsewhere. For example,
  how walking directions treat a symbol is its `walk` property (and `entersBuilding` for building doors).
- **Docs change in the same pull request as the code** they describe.
