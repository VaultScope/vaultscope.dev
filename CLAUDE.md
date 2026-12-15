# CLAUDE.md

@AGENTS.md

## Repository facts (verified against source)

- Frontend-only, single-page Next.js 16 static export (`output: "export"`, `trailingSlash: true`) deployed as a static-assets Cloudflare Worker (`wrangler.jsonc` → `./out`, name `vaultscope-dev`). No API, auth, database or server routes.
- This directory is the git repository (`origin` → `VaultScope/vaultscope.dev`, branch `main`). Application files live at the repo root.
- Node is pinned to `22.23.4` (`.nvmrc`); `package.json` requires `>=22`.
- Source: `app/page.tsx` (sections: `Navigation`, `Hero`, `PortSequence`, project statement, `Ecosystem`, `AboutVaultScope`), `app/providers.tsx` (MotionConfig + ReactLenis, Lenis driven by Motion's `frame` loop), `app/layout.tsx` (metadata, Inter + JetBrains Mono via `next/font/google`), `app/globals.css`.
- `app/_components/port-sequence.tsx` is the scroll-driven crane sequence. It plays pre-rendered, path-traced frames through `port/frame-player.tsx` (canvas, object-fit cover, coarse-to-fine loading): `public/port/d/NNNN.webp` (2560x1440) for landscape screens and `public/port/m/NNNN.webp` (900x1600) for portrait ones, `FRAME_COUNT` = 360 each.
- The frames come from `tools/port-render/build.py`, a Blender 5.3 (Cycles, HIP GPU) script that models the yard (black flat-top tower crane; unbranded black European 4x2 tractor with a 20 ft skeletal container chassis, which must stay free of any manufacturer logos or badges; 20 ft "OCD" = One-Click Deploy container in VaultScope purple `#3A00A8` with white lettering, already slung from the hook at frame 0) and renders the sequence with a camera that follows the load (`SHOT` keys in `build.py`: close on the slung container, wide and side-on to the jib during the slew, close again for the landing, wide as the truck drives off; gaussian-smoothed, always level, aimed with lens shift so verticals stay vertical). The portrait set uses the same camera path and is a centred window of the same image plane each frame (narrower sensor + lens shift), not a second camera. Its `state_at` is a port of `port/timeline.ts` (same constants and curves): if you change `timeline.ts`, change `build.py` too and re-render, or the HUD and the picture drift apart. Lettering textures come from `tools/port-render/maketex.cjs` (Playwright canvas); the door markings are fitted between the four locking bars, and the counter-jib banner is drawn from the official lockup `tex/vaultscope-lockup-light.png`. Render commands are at the top of `build.py`; the defaults (`--bg 1.25`, exposure −0.45, Khronos PBR Neutral) render the backdrop as `#f2f2f0`, which `.port-sticky` matches.
- `port/scene.tsx` / `port/textures.ts` (the former live Three.js scene) are no longer imported.
- `app/_components/hero-preview.tsx` is the animated container-search mock in the hero (labelled concept / illustrative data).
- `public/_headers` sets the security headers and CSP for Cloudflare (`script-src 'self' 'unsafe-inline'`, `connect-src 'self'`). Keep new external resources compatible with this CSP.
- `app/page.tsx` is a `"use client"` component; the footer year is computed at render time.

## Commands

```bash
npm run dev        # next dev (http://localhost:3000)
npm run build      # next build -> ./out
npm run typecheck  # tsc --noEmit
npm run deploy     # wrangler deploy (uploads ./out only)
```

Do not run `npm run start` (it fails with `output: "export"`). Do not switch the build to OpenNext.
