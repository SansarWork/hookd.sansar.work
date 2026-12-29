# hookd.sansar.work

Server-rendered reference documentation for **hookd**, the small self-hosted webhook runner written in Blood. It is written for humans first, with first-class exports for LLM agents.

- **SSR in Blood.** The native binary renders every page from Blood data, gzips responses once at startup, and serves them from memory in about a millisecond.
- **Fuzzy search.** `/api/search?q=...` ranks page overviews and sections with `pkg/fuzzy`; the browser dialog is progressive enhancement, and `/search/?q=...` works without JavaScript.
- **SEO and sharing.** Canonical URLs, meta descriptions, Open Graph/Twitter cards, JSON-LD (`TechArticle`, `BreadcrumbList`, `WebSite`, `SoftwareApplication`), `sitemap.xml`, `robots.txt`, and a generated `og.png`.
- **Accessible and fast.** Semantic landmarks, skip link, keyboard-complete search combobox in a native `<dialog>`, visible focus styles, reduced-motion support, zero framework JS, self-hosted fonts, hashed/immutable assets, subresource integrity on CSS/JS, gzip and ETag/304 responses, and a hash-locked CSP with Trusted Types.
- **One running example.** Every guide extends `acme/storefront`: push-to-deploy, issue triage, stable releases, and a Podman Quadlet rollout.
- **LLM-readable.** `/llms.txt`, `/llms-full.txt`, and `/docs/<slug>.md` are generated from the same page bodies as the HTML.

## Run it

Requires Blood 0.0.26 and Clang 16+.

```sh
blood check --all-errors
blood test
blood build hookd.docs.main -o target/hookd-docs --release --opt z --strip-blame
./target/hookd-docs --port 8080
```

Or use `make check`, `make test`, `make build`, and `./target/hookd-docs`.

```text
hookd docs 0.1.0 - reference documentation site

USAGE:
  hookd-docs [--host HOST] [--port PORT]
  hookd-docs --help | --version

OPTIONS:
  --host HOST   Bind address: 127.0.0.1 (default), localhost, or 0.0.0.0
  --port PORT   TCP port (default 8080)
```

The listener is plain HTTP on `127.0.0.1` by default. Put Caddy, nginx, or another TLS reverse proxy in front of it; keep it on loopback unless you have a reason not to.

Example Caddyfile:

```caddyfile
hookd.sansar.work {
    encode zstd gzip
    reverse_proxy 127.0.0.1:8080
}
```

The binary sends gzip itself when the client accepts it, so proxy compression is optional.

## Routes

| Route | Output |
| --- | --- |
| `/` | Landing page. |
| `/docs/` | Documentation index. |
| `/docs/{slug}/` | Server-rendered guide or reference page. `/docs/{slug}` redirects with `308`. |
| `/docs/{slug}.md` | Raw Markdown for that page. |
| `/search/` | HTML search page (`?q=`), works without JavaScript. |
| `/api/search?q=` | Fuzzy search JSON `{q, count, results}`. |
| `/llms.txt` | Compact LLM index with links and agent guidance. |
| `/llms-full.txt` | Every page as one Markdown document. |
| `/sitemap.xml`, `/robots.txt`, `/site.webmanifest` | Crawler and browser metadata. |
| `/favicon.svg`, `/assets/*` | Embedded icons, fonts, stylesheet, script, and OG image. |
| `/healthz`, `/readyz` | `{"ok":true,"status":"ok"|"ready"}` probes. |

## Project layout

```text
package.blood              Blood package + http, md, syntax, fuzzy dependencies
src/main.blood             CLI flags and HTTP server lifecycle
src/content*.blood         All documentation content as Markdown page specs
src/content.blood          Catalog order and navigation groups
src/markdown.blood         Markdown -> HTML, syntax highlighting, TOC, plain-text extraction
src/template.blood         Shared HTML shell, docs page, docs index, search page, 404
src/home.blood             Landing page
src/exports.blood          llms.txt, llms-full.txt, sitemap, robots, manifest, page Markdown
src/site.blood             Build, fuzzy search, HTTP routes, headers, gzip/ETag handling
src/assets.blood           Generated from assets/style.css, assets/app.js, assets/favicon.svg
src/binary_assets.blood    Generated from fonts and PNGs under assets/
src/site_tests.blood       Catalog, Markdown, search, HTTP, cache, and export tests
assets/style.css           Stylesheet source
assets/app.js              Progressive enhancement: search dialog + copy buttons
assets/favicon.svg         Favicon source
assets/og.svg, og.png      Social card source and render (1200x630)
assets/fonts/              Anton + IBM Plex Mono (SIL OFL, licence files included)
scripts/sync_assets.py     Embeds CSS/JS/SVG into src/assets.blood
scripts/sync_binary_assets.py  Embeds fonts/PNGs into src/binary_assets.blood
```

## Editing the docs

Each page lives in a `content_*.blood` module as a `page(slug, title, description, kicker, body)` call. `body` is Markdown in a raw Blood string (`r###"..."###`). The same body feeds the HTML page, `.md` export, `llms-full.txt`, reading time, table of contents, and search index, so there is only one source of truth.

To add a page:

1. Add the `page(...)` entry to the appropriate `content_*.blood` function.
2. Add its slug to a `NavGroup` in `src/content.blood` (the order there is also the previous/next reading order).
3. Run `make check test`; the tests assert navigation coverage and unique slugs.

Current catalog:

- **Start here:** quickstart, installation, concepts
- **Guides:** configuration, events, commands, quadlets, deployment, operations, recipes
- **Reference:** cli, configuration-reference, providers, diagnostics
- **For LLMs:** for-llms

### Editing styles or JavaScript

`src/assets.blood` and `src/binary_assets.blood` are generated. Edit `assets/style.css` or `assets/app.js`, then run:

```sh
make assets
make check test
```

CSS font URLs use `__FONT_ANTON__`, `__FONT_400__`, and `__FONT_500__` placeholders; the site substitutes content hashes at startup so fonts can be cached immutably.

If you change `assets/og.svg`, `assets/favicon.svg`, or a font, re-render the PNGs before `make assets`:

```sh
rsvg-convert -w 1200 -h 630 assets/og.svg -o assets/og.png
rsvg-convert -w 180 -h 180 assets/favicon.svg -o assets/icon-180.png
rsvg-convert -w 512 -h 512 assets/favicon.svg -o assets/icon-512.png
```

## Caching, compression, and security headers

- HTML/markdown/LLM exports: gzip level 9 precomputed in memory, strong ETag (`If-None-Match` -> `304`), `Cache-Control: public, max-age=0, must-revalidate` (or `no-store` for search and 404).
- Hashed CSS/JS/fonts/PNG URLs: `Cache-Control: public, max-age=31536000, immutable`; fonts and PNGs also carry ETags.
- `Vary: Accept-Encoding` on compressible and versioned resources.
- Every response gets `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, and HSTS.
- HTML responses get the strictest practical CSP for this site:
  - `default-src 'none'` — everything is denied unless explicitly listed.
  - `script-src 'sha256-<site.js>' 'sha256-<page JSON-LD>' 'strict-dynamic'` — no `'self'` host allowlist, no `'unsafe-inline'`, no `'unsafe-eval'`; scripts are locked to the exact SHA-256 hashes. Pages without JSON-LD list only the script hash.
  - `script-src-attr 'none'`, `style-src 'self'`, `style-src-attr 'none'`, `img-src 'self'`, `font-src 'self'`, `connect-src 'self'`, `manifest-src 'self'`, `media-src 'none'`, `object-src 'none'`, `frame-src 'none'`, `worker-src 'none'`, `child-src 'none'`.
  - `base-uri 'none'`, `form-action 'self'`, `frame-ancestors 'none'`.
  - `require-trusted-types-for 'script'` and `trusted-types 'none'` — DOM XSS sinks are enforced and no Trusted Types policy may be created.
  - CSS and JS `<link>`/`<script>` tags carry matching SHA-256 `integrity` attributes generated at startup. The inline `application/ld+json` block is non-executable structured data and is separately hash-locked.
  - No `data:` images, no inline styles, no inline event handlers, and no host sources in `script-src`.

## Search details

Search records are generated per page overview and per level-two section. Ranking uses Blood's `fuzzy` Smith-Waterman scorer (`Matcher.score_only`) per whitespace-separated query term with weights: section/page title ×6, context label ×3, body ×1. Every term must match with a non-negative score in at least one field; results sort by total score and original order. Titles and headings therefore outrank incidental body matches, while typos, prefixes, and subsequences still match.

The browser dialog calls `/api/search?q=` and renders results with `textContent` only. Without JavaScript, the header search link opens `/search/`, which performs the same ranking on the server and returns a normal HTML page.

## Third-party assets

Anton and IBM Plex Mono are distributed under the SIL Open Font License 1.1. Licence texts are in `assets/fonts/anton-OFL.txt` and `assets/fonts/ibm-plex-mono-OFL.txt`.
