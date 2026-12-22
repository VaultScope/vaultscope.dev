# vaultscope.dev — OCD landing page

The website of VaultScope One-Click Deploy at `vaultscope.dev`: a single, statically exported Next.js page about hosted apps and game servers. It has no backend, database, sign-in or server runtime.

The address in the hero is drawn with WebGL2. The same cells form a wall of code for apps and a block landscape for games. Motion runs the interface animations and Lenis the smooth scrolling.

## Local development

Requires Node.js 22.23.4 (pinned in `.nvmrc`).

```bash
npm install
npm run dev
```

Open <http://localhost:3000>.

## Apps, games and prices

`next build` reads the public VaultScope catalog (`https://api.vaultscope.de/api/storefront`) and bakes apps, plans and prices into the page. **They only change on the site when it is built again**, so start a new build after changing prices or apps.

If the API can't be reached, the build uses `app/_lib/catalog.snapshot.json` and prints a warning. Refresh that file now and then:

```bash
npm run catalog:update
```

## GitHub repository

The repository is **`VaultScope/vaultscope.dev`**. Keep the application files at the repository root (`package.json`, `next.config.ts`, `wrangler.jsonc`, `.nvmrc`, and the `app/` directory).

## Cloudflare Workers Builds — GitHub auto-deploy

This project uses **Next.js static export deployed as a static-assets-only Cloudflare Worker**. It intentionally does not use OpenNext: the site has no server-side routes or backend, so the static `out/` directory is all Cloudflare needs.

The committed `wrangler.jsonc` is important. It tells Wrangler to deploy `./out` directly and prevents automatic Next.js detection from trying to migrate the project to OpenNext.

### Cloudflare dashboard settings

Open the existing Worker `vaultscope-dev` → **Settings → Builds** and use:

| Setting | Value |
|---|---|
| Git repository | `VaultScope/vaultscope.dev` |
| Production branch | `main` |
| Root directory | `/` |
| Build command | `npm run build` |
| Deploy command | `npm run deploy` |
| Preview command (optional) | `npm run build && npx wrangler deploy` |

`npm run build` runs `next build` and generates `out/`. `npm run deploy` runs Wrangler, which reads `wrangler.jsonc` and uploads only the static files from `out/`.

Do not use `npx wrangler deploy` without the committed `wrangler.jsonc`, and do not set the build command to an OpenNext command. That would trigger the server adapter and recreate the previous `pages-manifest.json` error.

### Deploy an update

Every push to `main` is built and deployed by Cloudflare. Check the build locally first:

```bash
npm run typecheck
npm run build
git push origin main
```

### Domain

The Worker name is `vaultscope-dev` to match the existing Cloudflare Worker. After the first successful deployment, open **Worker → Settings → Domains & Routes → Add → Custom Domain** and add `vaultscope.dev`.

The domain can remain registered at Cloudflare. No nameserver changes are required.

## Project files

- `app/page.tsx`: the order of the sections
- `app/_components/`: one file per section (`hero`, `anatomy`, `app-wall`, `game-servers`, `plans`, `control`, `your-files`, `closing`), plus `nav`, `footer` and shared hooks
- `app/_components/world/`: the WebGL2 block world, with no 3D library
- `app/_lib/`: catalog reader and snapshot, links, examples used in the hero
- `app/globals.css`: all styles
- `app/layout.tsx`: metadata and fonts; `robots.ts`, `sitemap.ts`, `opengraph-image.png` and `not-found.tsx` sit next to it
- `public/_headers`: security headers and Content Security Policy
- `next.config.ts`: static export
- `wrangler.jsonc`: Cloudflare static assets, including the 404 page
- `.nvmrc`: Node.js version for Cloudflare builds
