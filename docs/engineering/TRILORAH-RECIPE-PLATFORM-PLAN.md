# App-control recipes as a platform

How Trilorah keeps driving EasyWorship, MediaShout, ZionWorx, Pewbeam, Presenter and Proclaim
when their vendors ship updates, and how the ninth app costs a day instead of a week.
A sequel to [TRILORAH-APP-CONTROL-PLAN.md](TRILORAH-APP-CONTROL-PLAN.md), written against
`controller/` as it stands on 2026-11-30 (eight apps, two by API, six by recipe).

## What is true today

- A recipe (`controller/recipes/schema.ts`) names each control by several cues and is replayed
  without a model. `verify()` (`runner.ts`) re-resolves every cue at sound check and names the
  broken step in the operator's words; the main window shows "X has changed since it was taught".
- Shipped recipes live inside the build (`controller/recipes/shipped`, copied to
  `resources/controller/shipped` by `electron-builder.yml`). A vendor redesign therefore needs a
  Trilorah release and every church updating before the fix reaches a Sunday.
- A church's own taught recipe (`%AppData%/ai-preacher-assistant/controller/recipes`) beats a
  shipped one. Nothing a church teaches ever leaves its PC.
- Six doors are in use, from steady to brittle: vendor API (ProPresenter, OpenLP), accessibility
  by name/id (MediaShout, Presenter, Pewbeam), accessibility by class/within/path (EasyWorship,
  ZionWorx), and Win32 messages to a control's own window as the mechanism behind the Delphi
  apps. Nobody has recorded which rung each step sits on, or why a higher one was not used.
- Recipes were recorded against one version each (EasyWorship 7.4.2.12, MediaShout 7.7.1, …).
  Older and newer releases are untested; the version string is a note, not a match.

## What "done once and good" means

Not "never breaks": no screen-driven integration survives a vendor rewrite. It means

1. a redesign is detected by the first church that installs it, at sound check, not during the sermon;
2. one engineer fixes it in an afternoon by re-teaching, with no code;
3. the fix reaches every church within hours, without a Trilorah release;
4. a new app is a checklist (probe, teach, run the standard test, write the quirks row), not research;
5. the catalogue grows from churches' own teaching, reviewed and signed by us.

## The pieces, in build order

| # | Piece | Where | Done when |
| --- | --- | --- | --- |
| 1 | **Signed catalogue over the air.** Shipped recipes are published as data at `https://trilorah.com/controller/recipes/catalog.json` (built by `scripts/build-recipe-catalog.mjs` from `controller/recipes/shipped`, signed Ed25519 with a key that never enters the repo). Trilorah fetches it after launch and every six hours, verifies the signature and each file's hash, caches it under `userData/controller/catalog`, and loads recipes taught > catalogue > shipped. Offline, the cache or the bundled copy serves. | `controller/recipes/catalog.ts`, `store.ts`, `electron/main.ts`, `web/public/controller/recipes/` | A recipe pushed to the site is in use on a church PC at its next launch without an installer. Tests: a bad signature, a wrong hash, a truncated download and an unreachable site each leave the previous recipes in place. |
| 2 | **Versions and revisions** (done 2026-11-30). A recipe carries `app.versions` (a range: `>=7 <8`, `7.x`) and a `revision`. `apps` in both inspectors reports each running app's version (Windows: the executable's version resource as four numbers; macOS: `CFBundleShortVersionString`); the switchable host learns them in the background when targets are listed or chosen, the store picks the recipe whose range holds the version, and a choice made before the version was known is re-made when it lands. The target list carries the version. | `schema.ts`, `store.ts`, `targets.ts`, `windows/trilorah-inspect.ps1`, `macos/inspect.swift` | A church on EasyWorship 6 and one on 7 each get their own recipe from one catalogue. The Mac side is written but not compiled or run here. |
| 3 | **Verify reports home** (done 2026-11-30; needs `npx supabase db push` and `SUPABASE_SECRET_KEY` on the site). Each sound check's outcome (app, version, recipe source and revision, abilities checked, the broken steps' labels and problems, Trilorah version, platform; no church, no screen contents) is posted to `trilorah.com/api/recipes/report` when the Console's "report sound checks to Trilorah" switch is on (off by default). `/recipes/health` shows app × version × ability pass rates over 90 days and the latest problems. | `controller/recipes/report.ts`, `electron/main.ts` (`onVerified`), `web/src/app/api/recipes/report`, `web/src/app/recipes/health`, `supabase/migrations/…_recipe_reports.sql` | The first church on MediaShout 8 shows up on the page the day it installs. |
| 4 | **The ladder of doors, declared** (declaration done 2026-11-30; the hotkey moves are per-app rehearsals still to do). The door a step uses is read off the step itself (`doorOf` in `schema.ts`: `key` → hotkey; aimed by name or id → accessible; by class, pane or path only → structural; `via: message` → message; `via: click` or `at` → pointer), so nothing is declared twice. A recipe carries `doors`, a reason per ability that goes below accessible; the catalogue builder and `shipped.test.ts` refuse a recipe without one, and every shipped recipe now has its reasons and a version range. Still to do, one app at a time against the real install: next/previous/clear onto the vendor's documented hotkeys (EasyWorship and ZionWorx would need a posted key, since a hotkey needs focus), EasyWorship's Remote TCP for stepping, Pewbeam's HTTP API for what it can. | `schema.ts`, each `shipped/*.json`, `shipped/README.md`, `scripts/build-recipe-catalog.mjs` | The README table shows a rung per ability; the catalogue refuses a recipe that uses `pointer` without a reason. |
| 5 | **Cues that heal** (resolution side done 2026-11-30). When a step's cues together find nothing, the runner drops one at a time — path, name, id, class — and takes the control when the cues that remain still find exactly one; two or none and the step stays broken. Verify reports such a step as `healed` (which cue went stale, which words found it) beside broken, the report home carries it, the health page lists it as "about to break", and a mid-service heal is logged. Still to do: the teacher recording more independent cues per step (help text, position among siblings) so there is more to fall back on — an inspector change on both platforms. | `runner.ts`, `host.ts`, `targets.ts`, `report.ts`, the web route and page | A renamed button no longer breaks the step; the dashboard shows the heal. |
| 6 | **The probe and the standard test** (done 2026-11-30). `npx tsx controller/cli/probe.ts <App>` reads the app's whole accessibility tree once (`see --all`; Windows now marks controls that are windows of their own), knocks on the ports its process listens on, adds what we know about the vendor (`VENDOR_NOTES`), names the toolkit (Delphi, WPF, web, Qt, WinForms) and proposes a rung per ability with the reason; it lists what only a person can check (the vendor's shortcuts, a companion module). `npx tsx controller/cli/rehearse.ts <App>` loads the recipe Trilorah would use, verifies without pressing, then performs findVerse → show → next → previous → clear, timed, stopping at the first failure, and prints one summary line for the README's rehearsal log. Hotkeys are still not detectable by a probe; that stays a hand check. | `controller/recipes/probe.ts`, `controller/recipes/rehearse.ts`, `controller/cli/probe.ts`, `controller/cli/rehearse.ts`, `windows/trilorah-inspect.ps1` | A new app goes from unseen to catalogued with all seven abilities, or a written reason per missing one, in one engineer-day. |
| 7 | **Churches as the long tail** (done 2026-11-30; needs the migration pushed). "Send to Trilorah" beside a taught app in the Console asks once, then posts the recipe with the app's name and version and Trilorah's (`controller/recipes/submit.ts`; a recipe whose typed step carries real words stays home) to `/api/recipes/submit`, which inserts into `recipe_submissions` as the anon role. `scripts/review-recipe-submissions.mjs` lists what is new, shows one, takes one into `controller/recipes/shipped/<name>.json` with a version range and revision 1 (its `doors` reasons are ours to write; the gate asks), or declines it with a note. Then the usual path: rehearse on the real app, README row, `npm run recipes:catalog`. | Console, `controller/recipes/submit.ts`, `electron/main.ts`, `web/src/app/api/recipes/submit`, `scripts/review-recipe-submissions.mjs`, `supabase/migrations/…_recipe_submissions.sql` | The first church on a new version fixes it for everyone. |

Steps 1 to 3, 6 and 7 are done, with 4's declaration and 5's resolution; 4's hotkey moves and 5's extra cues are recipe-by-recipe and can be done one app at a time against the real
installs on the owner's PC (see `shipped/README.md` for how each was rehearsed). 6 and 7 follow.

## Constraints that hold throughout

- Nothing runs during a service that was not verified at sound check. Trilorah's own wall is
  always a target.
- A recipe never brings the target forward or moves the pointer when the app offers any other door.
- Every refusal is in the operator's words.
- Claims are proven on the real installed app, not the fixtures (the EasyWorship importer taught
  that lesson: three bugs the fixtures never showed).
- A church's taught recipe always beats ours; what a church teaches never leaves its PC unless
  it chooses to send it.

## Step 1 in detail: the catalogue

**On the site.** `web/public/controller/recipes/catalog.json`:

```json
{
  "catalog": {
    "format": 1,
    "generatedAt": "2026-11-30T20:00:00.000Z",
    "recipes": [
      { "file": "windows/easyworship.json", "platform": "windows",
        "app": { "id": "EasyWorship.exe", "name": "EasyWorship", "versions": ">=7 <8" },
        "revision": 1, "sha256": "…", "bytes": 4821 }
    ]
  },
  "signature": "base64 Ed25519 over the canonical JSON of `catalog`"
}
```

The recipe files sit beside it. `npm run recipes:catalog` builds and signs both from
`controller/recipes/shipped`; the private key is read from `TRILORAH_RECIPE_KEY_FILE` or
`~/.trilorah/recipe-signing.pem` and is never committed. The public key is
`controller/recipes/catalogKey.ts`. Losing the private key means a new public key in the next
Trilorah release and re-signing; so the file is backed up by the owner, not by git.

**In the app.** `refreshCatalog()` runs twenty seconds after launch and every six hours:
download the envelope (256 KiB cap, 15 s), verify the signature against the embedded key,
check `format`, then for each entry whose hash is not already cached download the file,
check its byte length and SHA-256, parse it with `parseRecipe`, and write it under
`userData/controller/catalog/`. Only once every file is in place is the new `catalog.json`
written (atomically) and stale files removed. Any failure leaves the previous cache untouched
and is logged in one line. `loadRecipes()` reads taught, then catalogue, then shipped, first
one per app wins. The setting `recipeCatalogUrl` points elsewhere for a staging site, or is
empty to switch the fetch off.

**What a church sees.** Nothing, until the day it matters: the Console's taught-apps list
shows the source of each recipe (taught, catalogue, shipped) and when it was recorded.
