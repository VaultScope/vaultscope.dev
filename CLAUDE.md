# CLAUDE.md

@AGENTS.md

## Repository facts (verified against source)

- Frontend-only, single-page Next.js 16 static export (`output: "export"`, `trailingSlash: true`) deployed as a static-assets Cloudflare Worker (`wrangler.jsonc` → `./out`, name `vaultscope-dev`). No API, auth, database or server routes.
- This directory is the git repository (`origin` → `VaultScope/vaultscope.dev`, branch `main`). Application files live at the repo root.
- Node is pinned to `22.23.4` (`.nvmrc`); `package.json` requires `>=22`.
- Source: `app/page.tsx` is a Server Component that reads the catalog and renders the sections in `app/_components/` (`hero`, `anatomy`, `app-wall`, `game-servers`, `plans`, `control`, `your-files`, `closing`, plus `nav`, `footer`). `app/providers.tsx` holds MotionConfig and ReactLenis. Fonts: Anybody (variable width, display), Geist (text), Geist Mono (real code only), all through `next/font/google`.
- **Catalog**: `app/_lib/catalog.ts` fetches apps, plans, games and prices at build time through `catalog-source.ts`, never in the browser (`connect-src 'self'`). If the API fails, the build falls back to `catalog.snapshot.json` (`npm run catalog:update` refreshes it). Prices on the live site change only with a new build.
- **Block world** (`app/_components/world/`): a WebGL2 renderer without dependencies. `block-world.ts` builds and draws instanced cells, `shaders.ts` blends the two looks with `uWorld` (0 = code wall for apps, 1 = block landscape for games), `pixel-font.ts` holds the letters, `catalog-code.ts` the JSON on the wall, `use-block-world.ts` starts it lazily and falls back to `address-text.tsx` (plain HTML) without WebGL. It pauses off screen, lowers its resolution on slow devices and stands still with reduced motion. The address breaks into three lines when its slot is narrower than 620 px. Both the hero and the closing section use it.
- **Tones**: `tone.tsx` sets `data-tone` (`night`, `violet`, `torch`) on `<html>` while scrolling; `globals.css` fades registered `@property` colours. Sections have no lines between them, on purpose. `data-kind="app|game"` switches the accent between lilac and amber.
- **Copy**: claims must match VAMOS. Addresses start as `name-<random>.vaultscope.dev` and can be changed in the dashboard. Example names in `picks.ts` must not be reserved subdomains (`status`, `api`, `docs` and others are). Don't promise automatic backups, app versions, deploying to a customer's own server, or that the Compose export starts elsewhere.
- `public/_headers` sets the security headers and CSP for Cloudflare (`script-src 'self' 'unsafe-inline'`, `connect-src 'self'`). Keep new external resources compatible with this CSP.
- `wrangler.jsonc` sets `not_found_handling: "404-page"`, so unknown paths return `out/404.html` with status 404.
- Pushing to `main` deploys to production through Cloudflare Workers Builds.

## Commands

```bash
npm run dev        # next dev (http://localhost:3000)
npm run build      # next build -> ./out
npm run typecheck  # tsc --noEmit
npm run catalog:update  # refresh the offline copy of the catalog
npm run deploy     # wrangler deploy (uploads ./out only)
```

Do not run `npm run start` (it fails with `output: "export"`). Do not switch the build to OpenNext.
