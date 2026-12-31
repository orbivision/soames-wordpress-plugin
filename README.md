# Soames WordPress plugin

Site configuration, Gutenberg blocks, the Knowledge Base (`docs`) post type, author
profile pictures, preview support, and WPGraphQL extensions for the
[Soames Astro theme](https://github.com/orbivision/soames-astro-theme).

The plugin itself is **plain PHP** — `soames-wordpress-plugin.php` plus `includes/`
and `assets/`. Everything else in this repo (`package.json`, `tests/`, `.wp-env.json`)
is development tooling added in ORBI-54 and **does not ship**.

**Requires [WPGraphQL](https://wordpress.org/plugins/wp-graphql/)** — declared with the
`Requires Plugins` header, so WordPress 6.5+ enforces it at activation.

**No companion theme needed** as of 1.0.0. Keep whatever theme you like; it will never
render, because the plugin redirects front-end requests before template loading (ORBI-58).

## Front-end redirection (ORBI-58)

`includes/frontend-redirect.php` sends visitors who land on WordPress over to the published
Soames site. It used to be the companion theme's `index.php`.

| Request | Goes to |
|---|---|
| Single post | `<frontend>/<posts-page-slug>/<post-path>` |
| Page, Knowledge Base article, any other single item | `<frontend><path>` |
| Optima Express virtual page (listing, search, report…) | `<frontend><request path + query>` when Optima Express is registered, else `<frontend>/` (ORBI-82) |
| Archives, search, 404, front page | `<frontend>/` |

302 by default, deliberately: the destination is a user-configurable setting, and a 301 would
be cached hard by browsers and CDNs, stranding visitors if the Frontend Site URL ever changes.
**Redirect type** under Soames → Settings opts a site into 301 (ORBI-82). That's for a site
deliberately retiring its WordPress host as a public duplicate, because search engines
consolidate on a 301 sooner.
The blog base comes from WordPress's "Posts page" setting, mirroring `integration.ts` in the
Astro theme (including its `blog` fallback) so the two sides can't disagree.

**Moving this out of a theme removed a natural boundary.** As a theme it only ran once
WordPress rendered a template; from a plugin it runs on every front-end request. The bail-outs
are therefore the whole safety story, and each is asserted in `tests/e2e/redirect.spec.ts`:
wp-admin, AJAX, cron, REST, XML-RPC, JSON requests, **WPGraphQL**, previews, `robots.txt`,
feeds, trackbacks, sitemaps and embeds. GraphQL is the one that matters most — an install
whose endpoint redirects is a total build outage that presents as a broken site rather than a
broken WordPress.

Two off-switches: the **Front-end redirection** checkbox under Soames → Settings, and the
`soames_frontend_redirect_target` filter for anything the exclusions don't anticipate (return
`''` to leave a request alone).

### Edge bypass (ORBI-82)

A static front end's edge function can fetch WordPress pages server-side even while every
visitor is redirected. Today that means Optima Express listing heads, which only WordPress can
build. `includes/edge.php` lets a request carrying `X-Soames-Edge: <secret>` skip this redirect
**and** WordPress's own `redirect_canonical`. The secret is the **Edge secret** setting (shown
where Optima Express is registered; at least 32 characters, no whitespace), and the front end
holds the same value in its own environment (`SOAMES_EDGE_SECRET` on Netlify).

- No secret configured → the header is ignored. Wrong secret → identical to no header.
  Constant-time compare.
- The secret is in no REST or GraphQL payload (`show_in_rest: false`, and not in
  `soames/v1/settings`).
- A bypassed response is sent `no-cache` and `X-Robots-Tag: noindex`, so if a page cache or a
  crawler ever gets hold of one, it neither persists nor indexes.

Asserted in `tests/e2e/edge.spec.ts`.

## Versioning (ORBI-57)

The version of record is the **`Version:` header** in `soames-wordpress-plugin.php`. That's
what WordPress reads, so it's the one value a release can't forget. Nothing else in the repo
is authoritative: `bin/build-zip.sh` parses it out of the header, `SOAMES_PLUGIN_VERSION` is
derived from it at runtime via `get_file_data()`, `package.json`'s version is a courtesy
mirror for humans, and the release workflow **fails if the git tag doesn't match it**.

Releases are git tags `vX.Y.Z`; each one's GitHub Release carries the installable zip. See
[CHANGELOG.md](CHANGELOG.md).

### Release checks

Before tagging, run `npm run lint:php` and `npm run test:e2e` locally. On a
release tag, Actions checks the header and README, then calls the same PHP lint
and WordPress Playwright jobs used on pull requests. Both must pass on the
tagged commit before the zip can be built or published.

If the suite fails, inspect the failing step, WordPress debug log and
`e2e-report` artifact. For a transient runner failure, rerun failed jobs on
the same tag. For a code failure, fix and test the code before tagging a new
version. The separate Download check below runs after publication.

### What the numbers mean

Blocks are a two-sided contract — this plugin emits `wp-block-soames-*` markup carrying
`data-*` payloads, and `soames-astro-theme` components consume it. So SemVer here is defined
against **that contract**, not against how much code moved:

| Bump | Means | Examples |
|---|---|---|
| **MAJOR** | Breaking change to what the theme parses. An older theme renders wrongly or not at all. | Renaming/removing a block's `data-*` attribute or wrapper class; changing the shape of a `data-items` JSON payload; renaming a settings key, REST key, or GraphQL field. |
| **MINOR** | New capability, backward compatible. An older theme keeps working, it just won't use the new thing. | A new block; a new setting; a new GraphQL field or REST key; a new optional attribute on an existing block. |
| **PATCH** | No contract change. | Admin bug fixes, editor UX, PHP notices, wp-admin styling. |

So an admin-only change is a PATCH however large, and a one-line rename of a `data-`
attribute is a MAJOR. The e2e tests are the practical test of which one you're making:
**if an assertion in `blocks.spec.ts` or `graphql.spec.ts` had to change, it isn't a PATCH.**

### Compatibility with `soames-astro-theme`

| Plugin | Astro theme (npm) | Notes |
|---|---|---|
| `2.0.2` | `>= 0.1.39` with Optima Express; `>= 0.1.18` otherwise | Restrict Yoast GraphQL focus keyphrases to users who can edit the post or term (ORBI-107). |
| `2.0.1` | `>= 0.1.39` with Optima Express; `>= 0.1.18` otherwise | Knowledge Base drag handles, live sibling numbering and keyboard ordering (ORBI-106). Admin-only patch. |
| `2.0.0` | `>= 0.1.39` with Optima Express; `>= 0.1.18` otherwise | **Security:** the Optima Express registration key is no longer in `soames/v1/settings`. `optimaExpress.kestrel` carries the public `authenticationToken` instead, and a rebuild is scheduled when it changes (ORBI-91). MAJOR: `kestrel.activationToken` removed, so a theme before `0.1.39` breaks the edge's displayability check. Sites without Optima Express are unaffected. |
| `1.7.0` | `>= 0.1.18` (Preview: `>= 0.1.33`) | **Security:** preview tokens only for users who can edit the post (ORBI-85); before, anyone could read any draft. Adds `heroBackgroundImage` / `blogImage` to the preview REST response. MINOR: new keys only. Preview needs theme `0.1.33`, the first with a `/preview/` page. |
| `1.6.0` | `>= 0.1.18` (listing sitemaps: `>= 0.1.32`) | `GET soames/v1/optima-express/sitemap`: Optima Express listing URLs for a static front end's sitemaps (ORBI-82). MINOR: a new route only. |
| `1.5.0` | `>= 0.1.18` | Edge bypass (`X-Soames-Edge` + Edge secret) and an opt-in 301 for front-end redirection (ORBI-82). MINOR: new settings only, and nothing a theme reads changed; the theme's edge function that uses the bypass comes in a later version. |
| `1.4.0` | `>= 0.1.18` (IDX heroes: `>= 0.1.28`) | "Optima Express page" setting → `optimaExpress.heroPageId` (ORBI-82). MINOR: older themes ignore it; `0.1.28` renders the landing-page heroes and slim title bars. |
| `1.3.3` | `>= 0.1.18` (IDX: `>= 0.1.27`) | 1.3.2's activation fix now survives a domain-mapping `admin_url` filter (runs last) (ORBI-82). PATCH. |
| `1.3.2` | `>= 0.1.18` (IDX: `>= 0.1.27`) | Optima Express activation reports the ajax URL on home's origin under a split home, so Kestrel's host check passes on a headless front end (ORBI-82). Interim until Optima Express does this itself. PATCH. |
| `1.3.1` | `>= 0.1.18` (IDX: `>= 0.1.27`) | Editor fix when Site Address (home) and WordPress Address (siteurl) are on different hosts (ORBI-82). PATCH — nothing the theme parses changed. |
| `1.3.0` | `>= 0.1.18` (IDX: `>= 0.1.27`) | `optimaExpress` REST key + redirect fix for Optima Express virtual pages (ORBI-82). MINOR: an older theme ignores the key and renders the site exactly as before; only the Optima Express pages need `0.1.27`, the first theme that reads it. |
| `1.2.1` | `>= 0.1.18` | Admin-only (ORBI-80): a wp-admin warning when the build hook fires late, plus `deploy/`. PATCH — nothing the theme parses changed, so it pairs with any `0.1.x` theme. |
| `1.2.0` | `>= 0.1.24` | Blog Image field and the `blogImage` field on `Post` (ORBI-64). **Row added retroactively in 1.2.1** — 1.2.0 shipped without one. The pairing is real: `0.1.24` is the theme release that first reads `blogImage` (verified against the theme's git history), and an older theme renders no sidebar image. |
| `1.1.0` | `>= 0.1.21` | New Soames Icon Header block (ORBI-63). MINOR, but the pairing is real in one direction: an older theme has no renderer for `wp-block-soames-icon-header`, so the block emits its div and leaves an empty gap. Everything else keeps working. |
| `1.0.1` | `>= 0.1.19` | Admin-only fix (Knowledge Base panel on the Menus screen). Pairs with any 0.1.x theme; 0.1.19 is listed because it's current. |
| `1.0.0` | `>= 0.1.18` | Companion WordPress theme folded in — no longer required (ORBI-58). Front-end unchanged, so no Astro theme bump. |
| `0.9.0` | `>= 0.1.18` | First versioned release. Earlier theme versions predate this version line and were only ever paired by date. |

Add a row for every release, including patches with unchanged requirements.
Run `python3 bin/check_compatibility.py` before tagging. The release workflow
checks this table against the plugin header before packaging. Run the offline
tests with `python3 -B tests/test_compatibility.py` (Python 3, standard library).

Update the [Download table](https://soames.app/download/) in WordPress (page 312)
for the same release. Keep one row per version. Use the existing feature labels
and formats. New pairing formats need parser and test changes in the same PR.
The public page also caps pre-1.2.0 plugins at theme 0.1.23 and documents the
blog image requirement for 1.2.1.

After publication, a separate job runs `python3 bin/check_compatibility.py --live`
against the tagged README, allowing time for the site rebuild. On failure the
zip is already published. Check the reported version or fetch error, correct
the page if needed, verify the rebuild, and rerun only the failed Download job.
If the tagged README itself is incorrect, record the correction in a new release.

## Deploying

**Deploy the plugin whole.** The editor JS in `assets/` and the PHP in `includes/`
must ship together — a stale `blocks.php` silently breaks block rendering on the
front end even when the editor still looks perfectly correct.

```bash
npm run zip     # → build/soames-wordpress-plugin.zip
```

Use that rather than zipping the working directory or downloading the repo archive
from GitHub: both would sweep up `tests/`, `.wp-env.json`, and potentially a ~200MB
`node_modules`. The script copies an explicit allowlist and fails if a dev-only path
leaks in.

## The server-side half: WP-Cron (ORBI-77, ORBI-80)

**`deploy/soames-wp-cron` is a restore recipe, not a synced copy. The server is
authoritative.** It was transcribed from the live `/etc/cron.d/soames-wp-cron` on
**2026-09-17** and matched it byte for byte (1357 bytes). On **2026-09-29** (ORBI-82) it
gained the `optima-express.orbivision.net` entry and a corrected comment; that exact file was
installed back onto the server and the two matched by SHA-256 (1749 bytes). On **2026-11-28**
(ORBI-84) it gained `orbex.orbivision.net` (1952 bytes). Nothing keeps the two in
step, so treat a disagreement as the repo being stale — and re-verify before relying
on it.

### Why it exists

This plugin's build hook does not POST to Netlify when you publish. It schedules a
**single deferred WP-Cron event 30 seconds out**, so a burst of edits coalesces into
one build that captures the final state (ORBI-32). That design depends on WP-Cron
firing on time — and WP-Cron only runs when an HTTP request arrives. **This WordPress
is headless**: both front ends are static on Netlify, so almost no traffic reaches it
and the event simply sat unrun. Publishing a page often triggered no build at all,
and saving a second time appeared to fix it — that second save was just the next
request, running the overdue event.

Regular cron does not *enable* WP-Cron here; it supplies the requests WP-Cron was
always waiting for.

### Restoring it after a host rebuild

```bash
sudo install -o root -g root -m 644 deploy/soames-wp-cron /etc/cron.d/soames-wp-cron
sudo touch /var/log/soames-cron.log && sudo chown www-data:www-data /var/log/soames-cron.log
sudo install -o root -g root -m 644 deploy/soames-cron-logrotate /etc/logrotate.d/soames-cron
```

The last line rotates the log (ORBI-94): weekly, 8 kept, compressed. It ran unrotated for
two months and reached 20 MB, about 8 MB a month. It uses `copytruncate` because cron appends with
`>>`. Installed on **2026-11-27**, and it matches this file by SHA-256.

Five things that are easy to get wrong, each of which broke it once:

- **WP-CLI must live somewhere `www-data` can reach** — `/usr/local/bin/wp`, root:root
  755. It was originally installed to `~/bin`, and `/home/<user>` is mode 0750, so
  `www-data` could not traverse into it. The entries failed before WP-CLI even started.
- **One entry per subsite.** Cron queues are **per-site** on multisite. Only the sites
  carrying a Netlify build hook need one — currently `soames.orbivision.net`,
  `orbivision.net`, `optima-express.orbivision.net` and `orbex.orbivision.net`.
- **Never `>/dev/null`.** These entries failed silently for an entire debugging session
  because their output was discarded. A cron job that discards its errors cannot tell
  you it is broken. Rotate it instead of silencing it.
- **A glob in a `sudo` command expands as YOUR user.** `/var/log/apache2/` isn't readable without
  root, so `sudo zgrep … error.log*` receives the literal `error.log*` and reports `0`. Wrap the
  command in `sudo sh -c '…'` (ORBI-94 got a false zero this way).
- **Do not verify with "Deploy now."** That button fires the hook immediately and
  bypasses cron entirely, so it reports success on exactly the fault you are testing
  for. Verify by saving a post once and watching for a Netlify build.

### Verifying

Measure **strictly past a full period** — this is a per-minute cron, so any reading
inside the first 60 seconds is indistinguishable from failure, and repeat it. A single
observation of an intermittent process proves nothing; ORBI-77 made four wrong calls
in a row that way.

```bash
sudo tail -f /var/log/soames-cron.log
```

The diagnosis in full, including what the log should look like, is in the orbi-claude
repo at `projects/ORBI-77/plan.md`.

## Tests (ORBI-54)

End-to-end tests against a real WordPress in Docker via
[`@wordpress/env`](https://www.npmjs.com/package/@wordpress/env).

```bash
npm install
npx playwright install chromium   # once

npm run test:e2e         # start WordPress + seed + run everything
npm run test:e2e:only    # skip the WordPress boot (it's already running)
npm run lint:php         # php -l over every file, in a php:8.2-cli container

npm run env:start        # http://localhost:8977 (admin / password)
npm run env:destroy      # tear it all down
```

**Plugin order in `.wp-env.json` matters.** wp-env activates that array in sequence, and
since ORBI-57 the plugin declares `Requires Plugins: wp-graphql`, so WordPress 6.5+ refuses
to activate Soames while WPGraphQL is inactive — `wp-env start` dies with *"Soames requires
1 plugin to be installed and activated: WPGraphQL"* and then *"No plugins activated"*.
WPGraphQL is listed first for that reason; don't reorder it. (wp-env also rejects unknown
keys, so that note can't live in the JSON as a comment.)

### What these assert, and why

They test the plugin's **contract with the theme**, not how the admin looks. The
recorded failure mode here is a stale or refactored `render_callback` that silently
stops emitting the markup the theme parses: the editor looks right, the front end
renders nothing, and no screenshot test would notice.

| Spec | Covers |
|---|---|
| `blocks.spec.ts` | Every `soames/*` block emits its `wp-block-soames-*` wrapper with the expected `data-*` attributes; `data-items` payloads parse as JSON; comma-bearing labels survive; legacy comma-separated attributes still render |
| `graphql.spec.ts` | `heroTitle` / `heroCaption` / `overlayOpacity` / `heroBackgroundImage` are registered and round-trip; unset means `null` (not `""`); the author fragment; docs `menuOrder` + `parentDatabaseId`; the `docs` key and `Document`/`Documents` GraphQL names |
| `rest.spec.ts` | `soames/v1/settings` keeps the shape the theme's `getSoamesSettings()` destructures — unset values `null`, `showCompanyName` boolean; `soames/v1/preview` still registered |
| `avatar.spec.ts` | ORBI-53 profile pictures: local avatar overrides Gravatar, users without one fall through, `force_default` bypasses, `show_avatars=0` nulls the GraphQL avatar, and the picker round-trips through the real profile form |
| `nav-menus.spec.ts` | ORBI-60: the Knowledge Base panel is present on Appearance → Menus and lists articles; an article can be added to a menu and survives a save; and the un-hide happens **once** rather than being forced on every load, so a user who deliberately hides the panel keeps it hidden |
| `redirect.spec.ts` | ORBI-58 front-end redirection: the post/page/docs mapping, the blog base following the Posts page slug, and every exclusion — **GraphQL**, REST, wp-admin, previews, `robots.txt` — plus both off-switches. Sets a frontend URL in `beforeAll` and clears it in `afterAll`, since the rest of the suite fetches rendered HTML from WordPress directly and would otherwise get 302s |
| `edge.spec.ts` | ORBI-82 edge bypass: the right secret gets a `200` sent `noindex` + `no-cache`; no header, a wrong secret, or a header with no secret configured all get the ordinary redirect; it also skips `redirect_canonical`; the secret is in no public payload; the sanitizer rejects short or whitespace secrets; the redirect type is 302 by default and 301 only when opted in |
| `docs-ordering.spec.ts` | Knowledge Base drag preview, keyboard moves, hierarchy, restricted views and failed saves |
| `admin.spec.ts` | Soames admin pages load without PHP notices; the Knowledge Base submenu stays nested and ordered; **the all-blocks post opens in the editor with no block-validation warnings** (the Block API v3 iframe regression class — ORBI-49) |

### Fixtures

`tests/fixtures/seed.php` creates everything the specs assert against: an author with
a local avatar (and a second author without one), a post containing every Soames block
plus legacy variants, a page with all hero fields set (and a bare one), and a docs tree
with deliberate `menu_order`. Playwright's `globalSetup` runs it before every run and
writes the resulting IDs to `tests/e2e/.fixtures.json`, so no spec hard-codes an ID.

Two things to know if you extend it:

- **It purges and recreates** anything whose slug starts with `soames-e2e-`. Upserting
  can't be made reliable: when a slug collides WordPress appends `-2`, `-3`, … so a
  duplicate is no longer findable by the slug the seeder knows.
- **Pretty permalinks need `got_rewrite` forced.** WPGraphQL's `uri` (how the theme
  routes everything) comes from the permalink structure, but from WP-CLI
  `save_mod_rewrite_rules()` checks `got_mod_rewrite()` → `apache_get_modules()`, which
  doesn't exist in the CLI SAPI. So it writes a `.htaccess` containing the WordPress
  markers and **no rules**, Apache 404s every pretty URL, and `wp option get
  permalink_structure` still reports the correct value. The seed forces the filter,
  calls `$wp_rewrite->init()` *after* `update_option()`, and flushes hard.
- **Serialize dynamic blocks self-closing**, e.g. `<!-- wp:soames/feature {…} /-->`.
  Every Soames block is `save: null`, so the editor writes no inner HTML. Giving one
  inner content makes the editor flag "unexpected or invalid content" — and for the
  Feature block, whose body lives in a `content` *attribute*, the front end renders an
  empty body. Both were caught by these tests on their first run.

**Seed fidelity is the main limitation.** If the fixture drifts from what the block
editor actually produces, the contract tests can pass while production breaks. If that
starts to bite, generate the seed from real exported post content.
