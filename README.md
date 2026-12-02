# VaultScope OCD — scroll-driven landing page

A minimal, single-page Next.js site for `vaultscope.dev`. The project is frontend-only: there is no database, API, authentication, CMS or product backend.

## Stack

- Next.js App Router + React
- TypeScript
- Motion for React for scroll-linked crane choreography, parallax and reveals
- Lenis for smooth page scrolling, driven by Motion's frame loop
- Custom SVG and CSS artwork — no WebGL, 3D runtime, UI framework or icon pack

## Run locally

```bash
npm install
npm run dev
```

Open <http://localhost:3000>.

## Production build

```bash
npm run typecheck
npm run build
npm start
```

## Project structure

```text
app/
  globals.css    # Visual system, responsive layout and reduced-motion fallbacks
  layout.tsx     # Metadata, viewport and root layout
  page.tsx       # Single-page content and scroll-controlled crane scene
  providers.tsx  # Lenis + Motion frame-loop integration
```

## Customize

- Edit the page content and subdomain list in `app/page.tsx`.
- Edit visual styling in `app/globals.css`.
- Edit SEO/social metadata in `app/layout.tsx`.
- Tune Lenis options in `app/providers.tsx`.

Subdomains shown on the page are informational placeholders and should be updated to reflect actual deployment and availability. `vaultscope.de` remains the main VaultScope website.

## Animation notes

The crane scene is one inline SVG. Motion values are tied to the scene's scroll progress: the trolley crosses the gantry, the cable extends as the container is lowered onto the truck, and the hoist retracts after the load is set down. Lenis drives the same Motion frame loop. The page respects the visitor's reduced-motion preference.
