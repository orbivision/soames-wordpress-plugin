# Changelog

All notable changes to the Soames WordPress plugin are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project follows
[Semantic Versioning](https://semver.org/spec/v2.0.0.html) as defined in the README.

The version of record is the `Version:` header in `soames-wordpress-plugin.php`. Each release
is a git tag `vX.Y.Z` whose GitHub Release carries the installable zip.

## [Unreleased]

## [2.0.2] — 2026-12-31

### Fixed

- When WPGraphQL Yoast SEO Addon is active, return null for focuskw unless the viewer can edit the corresponding post or term. Public SEO fields remain available.

## [2.0.1] — 2026-12-22

### Fixed

- Show the Knowledge Base panel on the first Menus visit in WordPress 7.2.
  Later visits still respect the editor’s preference.

- Knowledge Base order numbers now follow a drag within the article's sibling group.
  Use the grip or focus it and press the up and down arrows. Escape cancels a drag.
- Reordering requires the complete list in its default order. Clear filters and
  sorting, then use Screen Options to show all articles on one page.
- Failed saves show a reload link. Parent articles keep their children when moved.
  This admin-only patch keeps the same theme requirements as 2.0.0.

## [2.0.0] — 2026-11-22

A **MAJOR** with a **security fix**: install it promptly, **after** theme `0.1.39`. The
`optimaExpress.kestrel` REST payload no longer carries `activationToken`.

### Security

- **The Optima Express registration key is no longer published** (ORBI-91). Up to 1.7.0,
  `soames/v1/settings` (public, anonymous) carried the site's registration key as
  `optimaExpress.kestrel.activationToken`, and a static front end baked it into every IDX page.
  Optima Express 9.0.2+ treats that key as a secret, and the service refuses it once it has been
  public. After that, Optima Express settings saves stop reaching the IDX account. A site
  that ran 1.7.0 or earlier with Optima Express registered should **register a new key after
  upgrading** (and after its theme is on `0.1.39`).

### Changed (breaking)

- `optimaExpress.kestrel` is now `{ authenticationToken, platform }`: the **public** token
  Optima Express prints in its own pages (`ihfKestrel.config.authenticationToken`).
  `activationToken` is gone. Theme `0.1.38` and earlier read it for the edge's displayability
  check, which would then 404 every listing, so upgrade the theme first.

### Added

- A rebuild is scheduled (the usual deferred build) whenever `ihf_authentication_token` is
  added or changes. Optima Express replaces it on every successful registration, including the one
  each of its settings saves runs, and the token is baked into the static site at build time.

## [1.7.0] — 2026-10-26

A **MINOR** with a **security fix**: install it promptly. Two new REST keys; nothing an existing
theme reads changed. Pairs with any `0.1.x` theme; Preview works again from `0.1.33`.

### Security

- **Preview tokens are now issued only to someone who can edit the post** (ORBI-85). Before,
  an anonymous request for `/?p=<id>&preview=true` got a token for any draft, and
  `GET soames/v1/preview?token=…` returned that draft's full content, so anyone could read
  unpublished posts and pages by iterating IDs.
  - Not logged in → sent to log in, then back to the preview.
  - Logged in without `edit_post` on that item → 403.
  - Editors clicking Preview in wp-admin see no change: their login cookie is on the request.

### Added

- **`heroBackgroundImage` and `blogImage` on the preview REST response**, plus
  `blogHero.heroBackgroundImage`. These are the dedicated images the built pages use, so a
  preview's hero and sidebar match the published page. Null when unset, as in GraphQL.

## [1.6.0] — 2026-10-09

A **MINOR**: one new REST route. Nothing an existing theme reads changed. Pairs with any `0.1.x`
theme; the theme serves the listing sitemaps from `0.1.32`.

### Added

- **`GET soames/v1/optima-express/sitemap`** (ORBI-82): the Optima Express listing URLs, as
  `{ count, urls: [{ loc, lastmod }] }`.
  - Optima Express has no sitemap of its own; it only feeds these URLs to Google XML Sitemaps
    or Yoast, which a static front end doesn't have.
  - This makes the same request through Optima Express's public requestor class, so its
    server-side credentials never leave WordPress, with the same 1-hour cache.
  - Gated like the settings payload: 404 unless Optima Express is active and registered.

## [1.5.0] — 2026-10-08

A **MINOR**: two new settings. Nothing a theme reads changed: no REST key, GraphQL field or
block markup. Pairs with any `0.1.x` theme.

### Added

- **Edge bypass** (ORBI-82). A request carrying `X-Soames-Edge: <secret>` skips the front-end
  redirect and WordPress's `redirect_canonical`. That lets a static site's edge function fetch a
  page server-side (Optima Express listing heads) while every visitor is still redirected, so the
  WordPress host stops being a crawlable duplicate.
  - The secret is the new **Edge secret** setting, shown where Optima Express is registered,
    at least 32 characters.
  - No secret → the header is ignored; a wrong one is treated as absent.
  - Never in REST or GraphQL.
  - Bypassed responses are sent `no-cache` and `X-Robots-Tag: noindex`.
- **Redirect type** setting for front-end redirection: 302 (default, unchanged) or 301. The 301
  is for a site retiring its WordPress host as a public duplicate, since search engines
  consolidate on a 301 sooner.

## [1.4.0] — 2026-10-05

A **MINOR**: one new setting and one new key inside the `optimaExpress` payload. Nothing an older
theme reads changed. Pairs with any `0.1.x` theme; the IDX heroes need `0.1.28`.

### Added

- **Optima Express page** setting (ORBI-82). It's a page picker in Soames Settings, shown only
  where Optima Express is registered, and works like the Knowledge Base page. The chosen page's
  hero background image, caption and overlay become the hero for the Optima Express *landing*
  pages: search, featured listings, results, market reports, agent and office lists. Each keeps
  its own title. Listing and other detail pages get a slim title bar instead, so the listing
  stays above the fold. The ID is sent as `optimaExpress.heroPageId`, inside the gated payload,
  so subsites without a registered Optima Express never see it.

## [1.3.3] — 2026-09-29

A **PATCH**. Pairs with any `0.1.x` theme.

### Fixed

- **1.3.2's activation fix did nothing on a multisite with domain mapping** (ORBI-82). WordPress
  MU Domain Mapping's `domain_mapping_adminurl` also filters `admin_url` at priority 10. It was
  registered later, so it ran after ours and rewrote the ajax URL back to the admin domain.
  wp-env has no domain mapping, which is why 1.3.2's tests passed. The filter now runs at
  `PHP_INT_MAX`, which is safe given its narrow scope. A new test registers a competing
  priority-10 filter that restores the WordPress host, the way the domain mapper does. With the
  old priority it reproduces the live failure exactly.

## [1.3.2] — 2026-09-28

A **PATCH**: it changes only what Optima Express reports when it activates. No block markup,
settings key, REST key or GraphQL field changed. Pairs with any `0.1.x` theme.

### Fixed

- **Optima Express pages failed with `BaseUrlMismatchError` on a headless front end**
  (ORBI-82). Kestrel only renders when the page URL starts with the account's stored base URL.
  For WordPress accounts that base comes from the ajax URL Optima Express sends at activation,
  and its host comes from **siteurl**: the WordPress host, which a headless site's visitors
  never load. When home and siteurl are on different hosts, that one URL is now reported on
  home's origin instead.
  - **Deliberately narrow.** Only `admin-ajax.php`, only under a split home, and only when the
    caller is Optima Express's `getAjaxBaseUrl()` (in 8.7.7 its one caller is the activation
    request). wp-admin's own `ajaxurl` and every other `admin_url()` are unchanged.
  - **An interim fix.** Taking that host from home is an open issue in Optima Express itself.
    Once it ships, this becomes a no-op and should be removed.
  - **Takes effect at the next activation.** Re-save Optima Express's activation page. The static
    site should proxy `/wp-admin/admin-ajax.php` to WordPress so the reported endpoint exists.

## [1.3.1] — 2026-09-26

A **PATCH**: editor/admin behaviour only. No block markup, settings key, REST key or GraphQL
field changed. Pairs with any `0.1.x` theme.

### Fixed

- **The block editor broke when a site's Site Address (home) is on a different host from its
  WordPress Address (siteurl)** (ORBI-82). That split is the normal headless setup: the public
  site lives at the static front end, and WordPress stays on its own host. It's also what makes
  Optima Express register the front end as the site's address. WordPress builds `rest_url()`
  from `home`, so the editor's REST root pointed at the front end, which has no `/wp-json`.
  The editor drew from preloaded data and then couldn't load or save anything. REST URLs are
  now rebuilt on the WordPress host.
  - **Only when the hosts differ.** A scheme-only mismatch on the same host (`http` siteurl,
    `https` home) is left exactly as WordPress built it. Rewriting it would hand the editor an
    `http` REST root and cause mixed content.
  - A `home` with a path loses the path as well as the host. Upgraded to `https` when the admin
    request is https.

## [1.3.0] — 2026-09-25

A **MINOR**: one new REST key and one admin notice. No block markup, GraphQL field, or
existing settings key changed, and no assertion in `blocks.spec.ts` or `graphql.spec.ts`
moved. An older theme ignores the new key, so this pairs with any `0.1.x` theme; the
Optima Express pages themselves need a theme that reads it (`0.1.27`).

### Added

- **Optima Express (IDX) support for static sites** (ORBI-82). `soames/v1/settings` gains
  `optimaExpress`: the Kestrel config and the virtual-page URL patterns a static build needs
  to emit one shell per page type plus a rewrite from each pattern to its shell.
  - It is `null` unless Optima Express is **active and registered** on that site. The plugin
    is network-activated on a multisite, so "active" alone is true everywhere; registration
    (Optima Express's own `isActivated()`) is what keeps it off every other subsite.
  - The URL patterns come from **WordPress's rewrite table**, not from Optima Express's
    classes, so they survive that plugin's refactors and already reflect an admin's
    customised slugs. All 52 of Optima Express 8.7.7's rules translate. Any rule outside the
    supported shape is counted in `skippedRules` rather than silently dropped.
  - Carries only the public `activationToken` (Optima Express prints it in every page head
    anyway), never the server-side authentication token.
- **wp-admin notice** when Optima Express is registered but not in Kestrel mode. Soames
  supports Kestrel only: legacy mode renders each page body on the server at request time,
  which a static site can't do.

### Fixed

- **Front-end redirection sent Optima Express pages to a dead slug.** WordPress resolves a
  virtual page to Optima Express's placeholder post, so a listing URL redirected to
  `<frontend>/listingaddress/`. With Optima Express registered, a virtual page now keeps its
  own path and query (the static site serves the same URL). Without it, the page goes to
  the front-end home page.

## [1.2.1] — 2026-09-17

A **PATCH**, not a minor: nothing the theme parses changed. No block markup, no settings key,
no REST key, no GraphQL field — the two new options are internal and unexposed, and no
assertion in `blocks.spec.ts` or `graphql.spec.ts` moved. Pairs with any `0.1.x` theme.

### Added

- **The build hook now measures whether it is actually firing on time** (ORBI-80). Publishing
  schedules a build 30 seconds out and relies on WP-Cron to run it; on a headless WordPress
  with almost no traffic of its own, that event can simply sit unrun, and the symptom — a save
  that never reaches the live site — reads as a plugin bug. ORBI-77 fixed that with a server
  cron entry. This makes a recurrence announce itself.

  Lateness is recorded **at fire time**, not checked at read time. That distinction is the
  whole design: WordPress spawns WP-Cron from incoming requests, so on a headless install the
  admin page load that would display a warning is itself the traffic that clears the condition.
  An "is anything overdue right now" check reports healthy precisely when somebody is there to
  read it.

  A warning appears in wp-admin when the last build ran more than five minutes late, or when a
  build has been waiting that long without running. It appears only on sites that have a
  Netlify build hook configured — the other subsites on a network have nothing to be late —
  and only for users who can manage options. An on-time build clears it.

  This does **not** duplicate WordPress's own `Tools › Site Health` check, which already
  reports any event overdue by five minutes. Core only ever inspects *pending* events and keeps
  no memory of one that has already fired, so it cannot report that a build ran late, only that
  something is late now. The notice links to Site Health rather than restating it.

### Documentation

- **`deploy/soames-wp-cron`** and a new README section, *The server-side half: WP-Cron*
  (ORBI-80). The ORBI-77 fix lived only on the Linode, where a host rebuild or restore would
  silently revert publishing to the broken state. The file is a **restore recipe, not a synced
  copy** — the server remains authoritative — and the README records the four things that each
  broke it once: WP-CLI must sit somewhere `www-data` can traverse, one cron entry per subsite
  because cron queues are per-site on multisite, never `>/dev/null`, and never verify with
  "Deploy now" (it bypasses cron and so reports success on the exact fault being tested for).

## [1.2.0] — 2026-08-11

### Added

- **Blog Image field on posts** (ORBI-64). A dedicated per-post image, shown in the single
  post's sidebar above *Recent Posts* — where the post's **featured image** used to render.
  Stored as an attachment ID in `soames_blog_image_id` and exposed as `blogImage` on the
  `Post` GraphQL type, resolved to a full-size URL at query time so it survives
  media-library URL changes. Modelled on `soames_hero_bg_id`.

  Registered for **`post` only**, and so `blogImage` is on `Post` alone: this is a blog
  concept, and registering it for `page` would put a meaningless control on every page.

  **There is deliberately no featured-image fallback.** Leave it blank and the post shows no
  sidebar image at all. This frees the featured image for other uses — it still drives hero
  backgrounds via the theme's fallback chain, which is unchanged. Existing posts therefore
  show no sidebar image until a Blog Image is set on each one; that's a content step, not a
  defect.

  **Needs `soames-astro-theme` >= 0.1.24**, which carries the matching renderer. This pairing
  is stricter than usual in one direction: that theme adds `blogImage` to its posts query, and
  an unknown GraphQL field throws during the build — so a site on >= 0.1.24 **requires** this
  plugin version. Upgrade the plugin first, then the theme.

### Fixed

- The sidebar image no longer overflows its column (ORBI-64; fixed theme-side in 0.1.24).
  It rendered at its intrinsic WordPress width — 1600px inside a ~440px column — and was
  clipped at the viewport edge. Noted here because the two halves ship together.

## [1.1.0] — 2026-08-06

### Added

- **Soames Icon Header block** (ORBI-63). A full-width gray band with an icon tile beside a
  title / subtitle / meta stack — the shape a résumé or timeline entry wants. Emits
  `wp-block-soames-icon-header` carrying `data-image`, `data-title`, `data-subtitle` and
  `data-meta`.

  It exists because that band was previously hand-written as a raw
  `<section class="soames-section-subhead">` in post content, and the theme's built-in-block
  fallback (ORBI-59) now constrains any unmapped top-level element to the content column — so
  the band stopped stretching edge to edge. The theme skips wrapping anything classed
  `wp-block-soames-*`, so moving the markup into a real block restores the full-width band by
  construction, without changing that fallback for anything else.

  **Needs `soames-astro-theme` >= 0.1.21**, which carries the matching renderer. Against an
  older theme the block emits its div and nothing renders it — an empty gap, not an error.

### Changed

- Block counts in `tests/e2e/admin.spec.ts` (10 → 11 instances, 8 → 9 registered types) to
  account for the new block. Both are deliberate guards against the suite silently falling
  behind the plugin, and both failed before being updated.

## [1.0.1] — 2026-08-03

### Fixed

- **Knowledge Base articles could not be added to a navigation menu.** On Appearance → Menus
  the "Knowledge Base" panel was missing, with no way to reach it short of knowing to tick it
  under Screen Options.

  Not a misconfiguration and not a WordPress 7.0 regression: the first time any user opens the
  Menus screen, core's `wp_initial_nav_menu_meta_boxes()` hides every panel except a hardcoded
  four — page, post, custom links, category — and writes the rest into that user's
  `metaboxhidden_nav-menus`. Every custom post type is hidden, `docs` included, despite
  `show_in_nav_menus => true`. The list has no filter, so a plugin cannot opt into it.

  It bites more than once because the value is stored per user, and `get_user_option()` is
  blog-prefixed — so on multisite each site in the network starts hidden again.

  The plugin now un-hides the panel **once** per user and records that it has done so, leaving
  the checkbox under the user's control from then on. Covered by `tests/e2e/nav-menus.spec.ts`,
  including that a deliberate re-hide is respected.

## [1.0.0] — 2026-08-02

**Soames is now a single plugin.** The companion WordPress theme is no longer required: its
front-end redirect and its theme-support declarations moved here (ORBI-58), so installing
Soames is WPGraphQL → Soames, and you keep whatever theme you like. This mirrors how
[Faust.js](https://wordpress.org/plugins/faustwp/) handles headless redirection.

### Upgrading from 0.9.0

Nothing to do. The redirect takes over automatically and behaves the same, so the companion
theme becomes inert whether or not it stays active. You can switch to any theme at your
convenience — it will never render, because the redirect runs before template loading.

### Added

- **Front-end redirection in the plugin** (`includes/frontend-redirect.php`), on
  `template_redirect`. Posts, pages and Knowledge Base articles redirect to their matching
  address on the front-end site; everything else goes to its home page.
- **A "Front-end redirection" setting** under Soames → Settings, on by default. Turn it off to
  make WordPress serve its own theme again while debugging. It has no effect until a Frontend
  Site URL is set.
- **A `soames_frontend_redirect_target` filter** — the escape hatch for requests the built-in
  exclusions don't anticipate. Return `''` to leave a request alone.
- **`redirect.spec.ts`** — 13 e2e tests covering the mapping and, more importantly, every
  exclusion: GraphQL, REST, wp-admin, previews, `robots.txt`, and both off-switches.

### Fixed

- **Posts redirected to a hardcoded `/blog`** regardless of the site's actual Posts page. The
  Astro front end derives that base from WordPress's "Posts page" setting, so any install
  using a different slug — `news`, `articles` — sent visitors to a URL the front end never
  generates. Both sides now read the same setting, with the same `blog` fallback.
- **Knowledge Base articles lost their path.** The theme handled only posts and pages, so a
  `/docs/<slug>` article fell through to the catch-all and landed on the front end's home
  page. Any single item now keeps its path.

### Changed

- **All redirects are now 302**, including the catch-all the theme issued as a 301. The
  destination is a user-configurable setting, and a 301 is cached hard by browsers and CDNs —
  changing the Frontend Site URL later would strand everyone who had hit the old one.
- `post-thumbnails` support is declared by the plugin on `after_setup_theme`. It's theme-level
  in WordPress, so without it the featured-image box vanishes when you leave the companion
  theme.
- `custom-logo` support was **not** carried over. Soames serves its logo from its own
  `soames_logo_id` setting, and nothing read the `custom_logo` theme mod.

## [0.9.0] — 2026-08-01

**First versioned release.** Everything below shipped continuously to a single production
install before this plugin had a version line at all — the header read `1.0.0` throughout,
across roughly twenty merged projects, so it told you nothing. This release restarts the line
honestly at `0.9.0` and reserves `1.0.0` for the first public download (ORBI-57).

Entries are grouped by area and tagged with the ORBI project that introduced them; they are
not in release order, because there were no releases.

### Added

- **Gutenberg blocks** — the `soames/*` block family, all dynamic (`save: null` +
  `render_callback`), emitting `wp-block-soames-*` markup the Astro theme maps to components
  (ORBI-17). Migrated to Block API v3 (ORBI-28).
  - Icon List: grouped editor UI with a Media Library picker (ORBI-20), size setting
    small/medium/large (ORBI-49).
  - Gallery Menu: shared grouped editor (ORBI-20), compact view setting (ORBI-44).
  - Text List: refactored into a dynamic item repeater (ORBI-42).
  - Feature: Media Library image picker and an HTML body textarea (ORBI-43).
  - Hero Header: dedicated title and caption settings, with HTML allowed in the title
    (ORBI-52).
- **Knowledge Base (`docs`) custom post type**, self-registered in the plugin after weDocs was
  evaluated and dropped for breaking the block editor (ORBI-27). Rebranded in the admin as
  "Knowledge Base"/"Article" and nested under the Soames menu, with the post-type key, slugs,
  and GraphQL fields unchanged (ORBI-36, ORBI-37). Drag-to-reorder in wp-admin (ORBI-38).
- **Site Assets settings** — logo, favicon, contact blurb, company name and a show-in-header
  toggle, exposed over a REST endpoint the theme reads (ORBI-12).
- **Documentation page setting** driving the `/docs/` hero (ORBI-31).
- **Dedicated hero background image** per page, with single posts and docs inheriting their
  parent's hero (ORBI-41).
- **Author profile pictures** — a local avatar picker overriding Gravatar via
  `pre_get_avatar_data`, which also covers WPGraphQL's `avatar { url }` (ORBI-53).
- **Automatic rebuilds** — POST to a user-configured build hook URL on content publish
  (ORBI-32).
- **Header and footer nav menu locations**, moved here from the companion theme (ORBI-14).
- **Custom admin menu icon** — monochrome Soames mark (ORBI-46).
- **End-to-end test suite** — the repo's first CI. Contract tests over block markup, WPGraphQL
  fields, the settings REST shape, avatar resolution, and admin pages, against a real
  WordPress in Docker via `@wordpress/env` (ORBI-54).
- **`bin/build-zip.sh`** — allowlist-based installable zip, with a guard that fails if
  dev-only paths leak in (ORBI-54). Now also ships the `LICENSE` (ORBI-57).
- **`LICENSE`** (GPL-2.0-or-later) — the plugin had been distributed without one (ORBI-57).

### Changed

- Plugin header completed for distribution: `Requires at least`, `Tested up to`,
  `Requires Plugins: wp-graphql`, `License`, `License URI`, `Text Domain`, `Author URI`
  (ORBI-57).
- Asset cache-busting now derives from the plugin version via `soames_asset_version()`
  instead of three hardcoded `'1.0.0'` literals and one `filemtime()` call. mtime is still
  used under `WP_DEBUG` for local iteration, but never in a released install, where it would
  differ per install and change on every redeploy (ORBI-57).
- All Soames functionality migrated out of the companion WordPress theme's `functions.php`
  into this plugin, leaving the theme with theme-support declarations and its redirect
  (ORBI-12).

### Fixed

- `add_post_type_support( 'page', 'excerpt' )` moved out of the `init` hook so WPGraphQL picks
  it up regardless of hook order.
- Block category registration corrected and `useBlockProps` removed (ORBI-17).
- Icon List reorder/remove controls made usable in the Block API v3 iframed editor, which
  doesn't load Dashicons into the canvas and rendered icon-only buttons invisible (ORBI-49).
- Feature block content wrapper is a `<div>`, not a `<p>` — the block inlines HTML, which is
  invalid inside a paragraph (ORBI-43).
- Soames admin submenu order (ORBI-37).

[Unreleased]: https://github.com/orbivision/soames-wordpress-plugin/compare/v2.0.1...HEAD
[2.0.1]: https://github.com/orbivision/soames-wordpress-plugin/releases/tag/v2.0.1
[1.2.0]: https://github.com/orbivision/soames-wordpress-plugin/releases/tag/v1.2.0
[1.1.0]: https://github.com/orbivision/soames-wordpress-plugin/releases/tag/v1.1.0
[1.0.1]: https://github.com/orbivision/soames-wordpress-plugin/releases/tag/v1.0.1
[1.0.0]: https://github.com/orbivision/soames-wordpress-plugin/releases/tag/v1.0.0
[0.9.0]: https://github.com/orbivision/soames-wordpress-plugin/releases/tag/v0.9.0
