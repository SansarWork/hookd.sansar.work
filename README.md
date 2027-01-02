# HookD — GitOps for bare metal, in one under-5 MB binary

HookD is a self-hosted, event-driven GitOps runner for machines that do not need a Kubernetes cluster. Git stays the source of truth: when GitHub, GitLab, Gitea, or Bitbucket sends a signed push, release, or package event, HookD verifies it, records it durably, and runs the shell command or Podman Quadlet your single YAML file matches. Point a push to `main` at a deploy script that runs `git fetch` and `git checkout`; point a container publish at a Quadlet rollout. That is GitOps on bare metal, VMs, edge boxes, or laptops — no cluster, no control plane, no operator.

```sh
curl -fsSL https://hookd.sansar.work/install.sh | sh
```

- **One executable, under 5 MB.** Release builds target Linux (glibc or static musl, x64/arm64), macOS (x64/arm64), and Windows (x64/arm64), built with `--opt z --strip-blame` to minimize code size. No runtime, Node, Bun, or Kubernetes is needed. This repository's documentation server is likewise one executable — about 76 MB because it embeds the 90-second launch film alongside eight complete documentation translations.
- **Safe at the edge.** Constant-time signature verification over the raw body happens before JSON is parsed. Provider delivery IDs are deduplicated in SQLite for 30 days, and accepted deliveries are spooled to disk before HookD answers `202`.
- **Calm deployments.** Repository scopes, event patterns, and `when` payload filters decide what runs; named concurrency locks serialize deploys; timeouts and queue backpressure keep the host responsive; `skip` or `run` policies control restart recovery.
- **Day-two tools included.** Health probes, structured logs, Prometheus metrics, OTLP traces, opt-in payload capture and replay, and verified in-place self-upgrade (`hookd upgrade`) ship in the same binary.
- **One running example.** Every guide on the site extends `acme/storefront`: push-to-deploy, issue triage, stable releases, and a rootless Podman Quadlet rollout.

## GitOps without the cluster

```text
git push · release · package
        │ signed webhook
        ▼
HookD (one binary on the host) ── verify → dedupe → spool → 202
        │ match repository · event · when
        ▼
sh · cmd · ps · quadlet  →  checkout Git, build, restart systemd unit
```

A complete bare-metal deploy rule is a handful of lines. This runs whenever `acme/storefront` receives a push to `main`:

```yaml
acme/storefront:
  - name: deploy-main
    event: push
    when:
      ref: refs/heads/main
    concurrency: storefront-deploy
    sh: ./scripts/deploy.sh
```

`scripts/deploy.sh` pulls the desired state from Git and applies it:

```sh
#!/bin/sh
set -eu
cd /srv/storefront
git fetch --prune origin
git checkout --detach origin/main
# build, migrate, restart the service — keep it idempotent
```

Add a second rule under the same scope and publishing a container image drives a Podman Quadlet the same way, sharing the lock so a push and an image rollout never overlap:

```yaml
  - name: roll-out-container
    events: [package.published, registry_package.published]
    when:
      - package.package_type: [container, docker]
      - registry_package.package_type: [container, docker]
    concurrency: storefront-deploy
    quadlet:
      file: ./quadlets/storefront.container
      service: storefront
      action: restart
```

Start reading at [the quick start](https://hookd.sansar.work/docs/quickstart/); the full manual is also available as [one Markdown file](https://hookd.sansar.work/llms-full.txt).

## What this repository is

This is the source for HookD's server-rendered reference documentation at `https://hookd.sansar.work`. The site itself is written in Blood, rendered to HTML from Blood data, and deployed by HookD when a release is published. It is built for humans first, with first-class exports for LLM agents.

- **SSR in Blood.** The native binary renders pages from Blood data and lazily builds a gzipped, ETagged cache per resolved public host, then serves cached responses in about a millisecond.
- **Fuzzy search.** `/api/search?q=...` ranks page overviews and sections with `pkg/fuzzy`. The browser dialog is progressive enhancement; `/search/?q=...` works without JavaScript.
- **SEO and sharing, host-independent.** Canonical URLs, reciprocal `hreflang` alternates, Open Graph/Twitter cards, JSON-LD (`TechArticle`, `BreadcrumbList`, `WebSite`, `SoftwareApplication`), a multilingual `sitemap.xml` with `xhtml:link` alternates, `robots.txt`, and `llms*.txt` derive their origin from the request (`X-Forwarded-Proto`/`X-Forwarded-Host`/`Host`) or an explicit `--origin`/`HOOKD_DOCS_ORIGIN` override, so the same binary can be hosted on any domain.
- **Nine languages, translated URLs.** English stays at the root; French (`/fr`), German (`/de`), Spanish (`/es`), Portuguese (`/pt`), Arabic (`/ar`), Chinese (`/cn`), Russian (`/ru`), and Japanese (`/jp`) each ship translated navigation, UI, guides, reference pages, and ASCII transliterated page slugs (for example `/fr/docs/demarrage-rapide/`). Arabic renders right-to-left. A keyboard-accessible language switcher in the navbar keeps the current page (and client-side section anchor) when switching, and every page carries canonical, `hreflang`, `x-default`, and localized JSON-LD metadata.
- **Tailwind CSS v4, production-built.** Layout and color are Tailwind utilities over an OKLCH `@theme`. The CLI scans the Blood templates and JS, purges unused rules, and emits a minified stylesheet embedded in the binary. No Node/Bun runtime is needed to serve the site.
- **Blood crimson in OKLCH.** The palette is authored entirely in OKLCH: a pure high-chroma crimson, `oklch(0.58 0.242 23)`, with an electric ember, `oklch(0.665 0.242 21)`, for display type — Blood's signature rather than a soft coral.
- **Animated flow diagram, zero runtime cost.** The landing-page delivery flow is written in Mermaid, rendered at build time by [Pele](https://pele.run/), and embedded as accessible inline SVG. SMIL packets animate the edges; `prefers-reduced-motion` hides them. No diagram library ships to browsers.
- **Embedded launch film.** Every home page, in all nine languages, embeds the 90-second HookD launch film with localized headings and controls, a WebP poster, optional WebVTT captions, `preload="none"`, and byte-range streaming from the single binary. The MP4 is decoded lazily on the first film request; no third-party video host is contacted.
- **Accessible and fast.** Semantic landmarks, skip link, a keyboard-complete search combobox in a native `<dialog>` (`Ctrl+K`, `⌘K`, or `/`), visible focus styles, high-contrast OKLCH text, generous section spacing, reduced-motion support, zero framework JS, self-hosted fonts, hashed/immutable assets, subresource integrity on CSS/JS, gzip and ETag/304 responses, and a hash-locked CSP with Trusted Types.
- **One running example.** Every guide extends `acme/storefront`: push-to-deploy, issue triage, stable releases, and a Podman Quadlet rollout.
- **One-command installers.** `/install.sh` and `/install.ps1` serve checksum-verified release installers for Linux, macOS, and Windows. The home page and installation guide also cover mise (mise en place), `hookd init --start` host services, source builds, and `hookd upgrade`.
- **Public adoption estimate.** The home page sums binary `download_count` values across all `hookd` GitHub releases in the browser, excluding `hookdw` assets and checksum files, and refreshes the total every minute. Since GitHub exposes only current lifetime counts rather than daily history, it plots a smooth approximate cumulative curve grouped by release publication date, labeled with each version, its own download count above each point, and date, and colored per version, including versions with zero downloads, with an explicit caveat. There is no server-side install counter.
- **Event-driven AI use case.** Signed issue, PR, MR, review, comment, and CI webhooks wake a fresh, headless AI invocation only after deterministic filters match, so HookD carries the routing, dedupe, queueing, and state instead of a model burning tokens and context in the middle. See [AI agents from issues and PRs](https://hookd.sansar.work/docs/ai-agents/).
- **LLM-readable.** `/llms.txt`, `/llms-full.txt`, and `/docs/<slug>.md` are generated from the same page bodies as the HTML.

## Run the site

Requirements: Blood 0.0.30 and Clang 16+ (Clang 18+ on Linux arm64, or Apple Clang 17+ on macOS arm64) for the server and tests. Rebuilding CSS from source needs Bun (or Node with the same Tailwind CLI package), and rebuilding the Mermaid flow diagrams needs the `pele` dev dependency. The committed `src/assets.blood` and `src/diagrams.blood` already contain the built output, and the compiled binary has no Node/Bun dependency at runtime.

`src/site_version.blood` is generated from the `version` field in `package.blood` by `scripts/sync_version.py`. `make version` regenerates it, and `make check`, `make lint`, `make test`, and `make build` do so automatically. The documented HookD version is not compiled in: at runtime the server reads the latest release tag from the public GitHub `SansarWork/hookd` API and caches the lookup — including failures — for 60 seconds.

```sh
# Only when changing Tailwind classes or assets:
bun install

blood check --all-errors
blood lint
blood test
blood build hookd.docs.main -o target/hookd-docs --release --opt z --strip-blame
./target/hookd-docs --port 8080
```

Or use `make check`, `make lint`, `make test`, `make build`, and `./target/hookd-docs`.

```text
hookd docs 0.0.2 - reference documentation site

USAGE:
  hookd-docs [--host HOST] [--port PORT] [--origin URL]
  hookd-docs --help | --version

OPTIONS:
  --host HOST    Bind address: 127.0.0.1 (default), localhost, or 0.0.0.0
  --port PORT    TCP port (default 8080)
  --origin URL   Fixed public origin, e.g. https://docs.example.com
                 (default: resolved per request from proxy headers / Host)
  -h, --help     Show this help
  -v, --version  Print the site version

Environment:
  HOOKD_DOCS_ORIGIN  Default for --origin (a CLI --origin overrides it).
```

The listener is plain HTTP on `127.0.0.1` by default. Put Caddy, nginx, or another TLS reverse proxy in front of it, and keep it on loopback unless you have a reason not to.

Example Caddyfile (Caddy sets `X-Forwarded-Proto` and `X-Forwarded-Host` automatically):

```caddyfile
docs.example.com {
    encode zstd gzip
    reverse_proxy 127.0.0.1:8080
}
```

For nginx, forward the original host and scheme so canonical URLs stay correct:

```nginx
location / {
    proxy_pass http://127.0.0.1:8080;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
}
```

The binary sends gzip itself when the client accepts it, so proxy compression is optional. Proxy headers are optional too: if your proxy does not set them, pin the public origin with `--origin`.

## Releases

Pushes to `main` run `make check`, `make lint`, `make test`, and release builds for Linux, macOS, and Windows, then publish a GitHub release tagged `v<version>` from `package.blood` unless that release already exists. Release assets use fixed `<prefix>-<platform>-<cpu>[-<libc>][.exe]` names:

| Asset | Platform | CPU |
|---|---|---|
| `hookdw-linux-x64` | Linux (glibc) | x86_64 |
| `hookdw-linux-x64-musl` | Linux (musl, static) | x86_64 |
| `hookdw-linux-arm64` | Linux (glibc) | arm64 |
| `hookdw-linux-arm64-musl` | Linux (musl, static) | arm64 |
| `hookdw-macos-x64` | macOS | x86_64 |
| `hookdw-macos-arm64` | macOS | arm64 |
| `hookdw-windows-x64.exe` | Windows | x86_64 |
| `hookdw-windows-arm64.exe` | Windows | arm64 |

Download an asset from `https://github.com/<owner>/<repo>/releases/latest/download/<asset>`. Every asset has a matching `<asset>.sha256` file, and `SHA256SUMS.txt` lists all asset hashes.

CI builds both macOS targets in one macOS arm64 job: `macos-arm64` natively and `macos-x64` as a cross-compile target. To build locally on an Apple Silicon Mac with macOS 15+, Xcode Command Line Tools, and Blood 0.0.30 installed (Apple Clang 17+), clone the repository and run:

```sh
blood build hookd.docs.main --target macos-arm64 --release --opt z --strip-blame -o hookdw-macos-arm64
blood build hookd.docs.main --target macos-x64 --release --opt z --strip-blame -o hookdw-macos-x64
```

## Deployment

The production site at `https://hookd.sansar.work` runs on `sansar` and is managed by Ansible in `.deploy/ansible/`. Caddy terminates TLS, forwards `/webhook` to the `hookd` daemon on loopback, proxies everything else to the website binary, and sends `/otel` to Alloy. Future releases of this repository are deployed automatically by `hookd` when GitHub publishes a release — the documentation site deploys itself with the tool it documents. See [`.deploy/ansible/README.md`](.deploy/ansible/README.md) for the playbook, webhook configuration, service layout, and rollback steps.

## Dynamic public origin (SEO)

Every absolute URL the site emits is derived from the resolved public origin. Nothing is hardcoded to a deployment domain.

Resolution order:

1. `--origin URL` (highest priority), then `HOOKD_DOCS_ORIGIN`.
2. Otherwise, per request:
   - scheme: `https` when the first `X-Forwarded-Proto` value is `https`, else `http`;
   - host: the first valid `X-Forwarded-Host` value, else the first valid `Host` value, else `localhost`;
   - `X-Forwarded-Host` and `Host` are lowercased and strictly validated (ASCII letters, digits, `.`, `-`, `:`, `[`, `]`; no `/`, `@`, `?`, `#`, whitespace, or path). Malformed values are ignored, and default ports for the scheme are stripped (`:443` for `https`, `:80` for `http`).
3. A non-empty override must be `http(s)://host[:port]` with no path, query, fragment, or userinfo; invalid values exit with status `2`. A trailing slash is accepted and stripped.

Everything below follows the resolved origin automatically:

- `<link rel="canonical">`, `og:url`, `og:image`, `twitter:image`;
- all URLs in JSON-LD (`TechArticle`, `BreadcrumbList`, `CollectionPage`, `WebSite`, `SoftwareApplication`, `SearchAction`), and the matching JSON-LD hash in the CSP header;
- `sitemap.xml`, `robots.txt`, `llms.txt`, `llms-full.txt`;
- the `canonical:` comment in `/docs/<slug>.md`;
- absolute URLs inside documentation text, written as `__SITE_ORIGIN__` in page sources and resolved at render time.

The resolved origin is part of the rendered representation: ETags and CSP headers differ per origin, and cached responses are keyed by origin and locale. Up to 72 origin-locale bundles (eight origins across all nine languages) are cached; further bundles are rendered transiently without growing memory. Unknown paths return a static 404 and never build a cache. Relative search API URLs, hashed assets, CSS/JS integrity hashes, and fonts do not depend on the origin.

```sh
# Resolve from Host / X-Forwarded-* on every request (default)
./target/hookd-docs --port 8080

# Pin one public origin regardless of proxy headers
./target/hookd-docs --port 8080 --origin https://docs.example.com

# Or through the environment (CLI --origin wins if both are set)
HOOKD_DOCS_ORIGIN=https://docs.example.com ./target/hookd-docs --port 8080
```

Behind TLS termination, either let the proxy set `X-Forwarded-Proto` and `X-Forwarded-Host`/`Host`, or set `--origin https://your.domain` to make canonical URLs independent of proxy headers.

## Routes

| Route | Output |
| --- | --- |
| `/` | English landing page. |
| `/docs/` | Documentation index. |
| `/docs/{slug}/` | Server-rendered guide or reference page. `/docs/{slug}` redirects with `308`. |
| `/docs/{slug}.md` | Raw Markdown for that page. |
| `/search/` | HTML search page (`?q=`), works without JavaScript. |
| `/api/search?q=` | Fuzzy search JSON `{q, count, results}`. |
| `/{locale}/` | Localized landing page; `locale` is `fr`, `de`, `es`, `pt`, `ar`, `cn`, `ru`, or `jp`. |
| `/{locale}/docs/{localized-slug}/` | Localized guide or reference page with translated URL segments; English canonical slugs redirect (`308`) to the localized slug. |
| `/{locale}/docs/{localized-slug}.md` | Localized Markdown source. |
| `/{locale}/search/`, `/{locale}/api/search?q=` | Localized search page and JSON search API. |
| `/llms.txt` | Compact LLM index with links and agent guidance. |
| `/llms-full.txt` | Every page as one Markdown document. |
| `/sitemap.xml`, `/robots.txt`, `/site.webmanifest` | Multilingual sitemap with `xhtml:link` alternates, crawler policy, and browser metadata. |
| `/favicon.svg`, `/assets/*` | Embedded icons, fonts, stylesheet, script, and OG image. |
| `/assets/hookd-90.mp4`, `/assets/hookd-90-poster.webp`, `/assets/hookd-90.vtt` | Embedded home-page launch film (with byte-range support), poster, and captions. |
| `/install.sh`, `/install.ps1` | Checksum-verified HookD installers for Linux, macOS, and Windows. |
| `/healthz`, `/readyz` | `{"ok":true,"status":"ok"|"ready"}` probes. |

## Project layout

```text
package.blood              Blood package + http, tls, md, syntax, fuzzy dependencies
src/site_version.blood     Generated website version from package.blood
src/version.blood          Live GitHub HookD release lookup, 60s cache, static test layer
src/main.blood             CLI flags, --origin / HOOKD_DOCS_ORIGIN, HTTP server lifecycle
src/origin.blood           Request origin resolution/validation + per-origin cache builder
src/content*.blood         All documentation content as Markdown page specs
src/content.blood          Catalog order and navigation groups
src/markdown.blood         Markdown -> HTML, syntax highlighting, TOC, plain-text extraction
src/template.blood         Shared HTML shell, docs page, docs index, search page, 404
src/home.blood             Landing page: hero, animated flow, steps, features, example, docs paths
src/diagrams.blood         Generated animated Pele SVGs for the landing-page flow
src/exports.blood          llms.txt, llms-full.txt, sitemap, robots, manifest, page Markdown
src/site.blood             Site build, fuzzy search, HTTP routes, localized cache, headers
src/i18n.blood             Locale metadata, translated slug tables, URL rewriting, switcher links
src/i18n_strings.blood     Generated localized UI and JavaScript strings for all locales
src/content_<locale>.blood Generated translated page bodies and navigation groups per locale
src/assets.blood           Generated from the built Tailwind CSS, assets/app.js, and favicon.svg
src/binary_assets.blood    Generated from fonts, PNGs, and the film poster under assets/
src/film_mp4_chunk_*.blood Generated base64 chunks of the embedded home-page film (each under 16 MiB)
src/site_tests.blood       Catalog, Markdown, search, origin resolution, CSP, cache, export tests
package.json, bun.lock     Tailwind CSS v4, @tailwindcss/cli, and Pele dev tooling
assets/tailwind.css        Tailwind source: @theme OKLCH palette, base, prose/code, flow-diagram animation
assets/style.css           Generated production stylesheet (Tailwind CLI --minify, content-scanned)
assets/app.js              Progressive enhancement: Ctrl+K search dialog + copy buttons
assets/favicon.svg         Favicon source in OKLCH (served directly)
assets/og.svg, og.png      Social card source (sRGB equivalents) and render (1200x630)
assets/icon-180.png, icon-512.png  Raster touch/PWA icons rendered from the sRGB-equivalent crimson mark
assets/hookd-90.mp4        Home-page launch film (H.264/AAC, fast-start)
assets/hookd-90-poster.webp  Film poster still (1280x720)
assets/hookd-90.vtt        WebVTT captions for the film
assets/fonts/              Anton + IBM Plex Mono (SIL OFL, licence files included)
install.sh, install.ps1    Installer scripts served at /install.sh and /install.ps1
scripts/render_diagrams.mjs  Renders Mermaid flowcharts with Pele and adds SMIL packets -> src/diagrams.blood
scripts/render_brand_assets.py  Renders brand PNG icons + OG card from the OKLCH/sRGB SVG sources
scripts/sync_assets.py     Embeds built CSS/JS/SVG, film captions, and both installers into src/assets.blood
scripts/sync_binary_assets.py  Embeds fonts/PNGs/poster and generates the film chunk modules
scripts/sync_version.py    Generates src/site_version.blood from package.blood
```

## Editing the docs

Each page lives in a `content_*.blood` module as a `page(slug, title, description, kicker, body)` call. `body` is Markdown in a raw Blood string (`r###"..."###`). The same body feeds the HTML page, `.md` export, `llms-full.txt`, reading time, table of contents, and search index, so there is only one source of truth. Write absolute in-site links as `__SITE_ORIGIN__/docs/...`; the server replaces that token with the resolved origin for every HTML, Markdown, JSON-LD, sitemap, robots, and LLM output. Never hardcode a deployment domain in content or templates.

To add a page:

1. Add the `page(...)` entry to the appropriate `content_*.blood` function.
2. Add its slug to a `NavGroup` in `src/content.blood` (the order there is also the previous/next reading order).
3. Run `make check test`; the tests assert navigation coverage and unique slugs.

Current catalog:

- **Start here:** quickstart, installation, concepts
- **Guides:** configuration, events, commands, ai-agents, quadlets, deployment, operations, recipes
- **Reference:** cli, configuration-reference, providers, diagnostics
- **For LLMs:** for-llms

### Localization

The English pages are the source of truth at `src/content_*.blood`. Each locale has a generated `src/content_<locale>.blood` with the same canonical slug order plus translated titles, descriptions, kickers, bodies, and navigation groups. Localized slugs are ASCII, lowercase, hyphenated translations declared in `src/i18n.blood`; native-script page slugs are deliberately avoided to keep URLs readable instead of percent-encoded. Page bodies keep canonical `/docs/...` links and stable English heading anchor IDs; the server rewrites in-site links to the active locale and maps headings to the English anchor sequence so cross-page anchors keep working in every language.

`src/i18n.blood` also builds the switcher links. Page, docs-index, and search routes preserve the current page (including query strings for search) in each locale; `assets/app.js` appends the current `#fragment` and handles closing the switcher on Escape or outside clicks. Template strings live in `src/i18n_strings.blood` and are derived from the same `UiStrings` struct, including a JSON block on `<body>` for dynamic JavaScript messages. `src/content_<locale>.blood` and `src/i18n_strings.blood` hold the translated copies; update them alongside the English source when wording changes, then run `make check test`.

### Editing styles, JavaScript, and diagrams

`assets/style.css`, `src/assets.blood`, and `src/binary_assets.blood` are generated. Edit the Tailwind source or templates — not the minified CSS:

- **Design tokens:** `@theme` in `assets/tailwind.css` defines the OKLCH palette, fonts, and syntax-highlight colors.
- **Utilities:** header, footer, hero, cards, docs shell, pager, TOC, search, and 404 markup use Tailwind utility classes directly in `src/template.blood`, `src/home.blood`, and `assets/app.js`.
- **Long-form prose:** `.prose` and `.tok-*` in `@layer components` style Markdown output and syntax spans with `@apply` over the same theme tokens.
- **Flow diagram:** `.flow-diagram` rules style the pre-rendered Pele SVG with theme variables; `.flow-dot` / SMIL animate delivery packets and are hidden under `prefers-reduced-motion`. Pele inline `style` attributes are stripped at build time to satisfy `style-src-attr 'none'`.
- **Scanning:** `@source "../src/**/*.blood"` and `@source "../assets/app.js"` tell Tailwind where classes live. Only used utilities are emitted.

The animated landing-page graph is generated from two Mermaid sources in `scripts/render_diagrams.mjs` (horizontal for desktop, vertical for mobile) using Pele's flowchart renderer. Edit the Mermaid there, not `src/diagrams.blood`.

After editing, run:

```sh
bun install     # once, for tailwindcss, @tailwindcss/cli, and pele
make assets     # Pele diagrams -> Tailwind minify -> sync scripts embed into Blood
make check test
```

`package.json` exposes `bun run diagrams` (Pele render), `bun run css` (production `--minify`), and `bun run css:dev` (watch). The production stylesheet is content-scanned, minified, and embedded into the executable; the generated CSS header carries Tailwind's MIT notice and the diagram script carries Pele's MIT license in `node_modules`. CSS font URLs use `__FONT_ANTON__`, `__FONT_400__`, and `__FONT_500__` placeholders; the site substitutes content hashes at startup so fonts can be cached immutably.

### Palette (OKLCH)

No authored CSS, template, or SVG uses hex/rgb colors. Key tokens in `assets/tailwind.css`:

| Token | Value | Use |
| --- | --- | --- |
| `--color-night` | `oklch(0.135 0 0)` | Page background, theme color. |
| `--color-panel` | `oklch(0.19 0.006 20)` | Card and panel surfaces. |
| `--color-line` | `oklch(0.30 0.012 20)` | Borders and dividers. |
| `--color-ink` | `oklch(0.97 0.012 86)` | Warm paper-white headings and key text. |
| `--color-ink-soft` | `oklch(0.90 0.014 78)` | Body copy on cards and docs. |
| `--color-muted` | `oklch(0.78 0.014 68)` | Secondary copy and metadata (about 10:1 on night). |
| `--color-faint` | `oklch(0.68 0.014 60)` | Lowest-emphasis labels (about 7:1 on night). |
| `--color-blood` | `oklch(0.58 0.242 23)` | Primary crimson: marks, buttons, active borders, brand tile. |
| `--color-blood-bright` | `oklch(0.665 0.242 21)` | Electric ember for display type, flow accents, and highlights. |
| `--color-blood-ink` | `oklch(0.78 0.185 21)` | Readable crimson text on dark backgrounds (about 8:1 on night). |

Tailwind's minifier keeps these theme custom properties in OKLCH; it may lower some generated gradient fallbacks to sRGB hex for compatibility, while the authored source stays entirely OKLCH.

### Brand assets and raster images

The brand uses the crimson pair: a bright ember (`oklch(0.665 0.242 21)`, sRGB `#ff324e`) fading into primary Blood crimson (`oklch(0.58 0.242 23)`, sRGB `#e7002c`), with a rim of `oklch(0.78 0.185 21)` (`#ff7f83`, 38% opacity), warm ink (`oklch(0.97 0.012 86)`, sRGB `#f9f5ec`), and the night background (`oklch(0.135 0 0)`, sRGB `#080808`). The header and footer inline SVG marks, `assets/favicon.svg`, both PNG icons, and `assets/og.svg` / `assets/og.png` all use this same gradient and palette.

`favicon.svg` uses OKLCH directly for the browser. `librsvg` does not parse `oklch()`, so `scripts/render_brand_assets.py` converts it to sRGB, renders `icon-180.png` and `icon-512.png`, and renders `og.png` from the sRGB `assets/og.svg` using the project's Anton and IBM Plex Mono fonts. `assets/og.svg` deliberately avoids a hardcoded domain so the same social card works on any host.

```sh
make brand-assets   # render icons + OG PNG (needs rsvg-convert and woff2_decompress)
make assets         # re-embed favicon and PNGs into src/assets.blood + src/binary_assets.blood
make check test
```

If you change the mark geometry in `favicon.svg`, mirror the same geometry in `assets/og.svg` and the inline `brand_mark` / header SVG in `src/template.blood`. If you change the OKLCH red tokens, update the matching sRGB values in `assets/og.svg` and `scripts/render_brand_assets.py` (the latter converts `favicon.svg` automatically).

## Caching, compression, and security headers

- **HTML, Markdown, and LLM exports:** rendered templates carry an origin placeholder. The first request for a given origin and locale builds its gzipped, strongly ETagged bundle (about 45 ms in release builds) and caches it (up to 72 bundles); later responses take about a millisecond. `If-None-Match` returns `304`. `Cache-Control: public, max-age=0, must-revalidate`, or `no-store` for search and 404.
- **Search pages:** rendered per request, substitute the request origin, and compress/gzip on the fly.
- **Static assets:** production CSS is content-scanned and minified by Tailwind, gzip-compressed once by the server, and embedded in the binary. The animated flow diagram is inline SVG in the home page (no extra request). Hashed CSS/JS/font/PNG/WebP/MP4/VTT URLs use `Cache-Control: public, max-age=31536000, immutable`; binary assets carry ETags. The film MP4 is kept as chunked base64 constants for Blood's 16 MiB source/declaration limits, decoded lazily once per server instance on its first request, and served with `Accept-Ranges: bytes`, single byte-range `206` responses, and `416` for unsatisfiable ranges.
- **Vary:** `Vary: Accept-Encoding` on static resources. Origin-dependent responses also send `Vary: Accept-Encoding, Host, X-Forwarded-Host, X-Forwarded-Proto` alongside origin-keyed ETags and CSP headers, so shared caches never mix per-host variants.
- **Baseline headers:** every response gets `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, and HSTS.
- **HTML CSP (strictest practical):**
  - `default-src 'none'` — everything is denied unless explicitly listed.
  - `script-src 'sha256-<site.js>' 'sha256-<page JSON-LD>' 'strict-dynamic'` — no `'self'` host allowlist, no `'unsafe-inline'`, no `'unsafe-eval'`; scripts are locked to exact SHA-256 hashes. Pages without JSON-LD list only the script hash.
  - `script-src-attr 'none'`, `style-src 'self'`, `style-src-attr 'none'`, `img-src 'self'`, `font-src 'self'`, `connect-src 'self'`, `manifest-src 'self'`, `media-src 'self'` on home pages (`'none'` elsewhere), `object-src 'none'`, `frame-src 'none'`, `worker-src 'none'`, `child-src 'none'`.
  - `base-uri 'none'`, `form-action 'self'`, `frame-ancestors 'none'`.
  - `require-trusted-types-for 'script'` and `trusted-types 'none'` — DOM XSS sinks are enforced and no Trusted Types policy may be created.
  - CSS and JS `<link>`/`<script>` tags carry matching SHA-256 `integrity` attributes generated at startup. The inline `application/ld+json` block is non-executable structured data and is separately hash-locked with the resolved origin.
  - No `data:` images, no inline styles, no inline event handlers, and no host sources in `script-src`.

## Search details

Search records are generated per page overview and per level-two section. Ranking uses Blood's `fuzzy` Smith-Waterman scorer (`Matcher.score_only`) per whitespace-separated query term with weights: section/page title ×6, context label ×3, body ×1. Every term must match with a non-negative score in at least one field; results sort by total score and original order. Titles and headings therefore outrank incidental body matches, while typos, prefixes, and subsequences still match.

The browser dialog calls `/api/search?q=` and renders results with `textContent` only. Without JavaScript, the header search link opens `/search/`, which performs the same ranking on the server and returns a normal HTML page.

## Third-party assets

Anton and IBM Plex Mono are distributed under the SIL Open Font License 1.1. Licence texts are in `assets/fonts/anton-OFL.txt` and `assets/fonts/ibm-plex-mono-OFL.txt`.

Tailwind CSS v4 and `@tailwindcss/cli` are MIT-licensed build-time dev dependencies. Their output is embedded into `src/assets.blood` with its license header preserved; the Blood server itself has no Node/Bun runtime dependency.

## License

This project is licensed under the MIT License. See [LICENSE](LICENSE) for the full text.
