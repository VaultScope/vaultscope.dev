# vaultscope.dev — OCD landing page

A frontend-only, single-page Next.js website for `vaultscope.dev`. It uses Motion for scroll-linked animation and Lenis for smooth scrolling. There is no API, database, authentication, or server-side runtime.

## Local development

Requires Node.js 22.23.4 (also pinned in `.nvmrc`).

```bash
npm install
npm run dev
```

Open <http://localhost:3000>.

## GitHub repository

The intended GitHub repository name is **`vaultscope.dev`**. Keep the project files at the repository root, so `package.json`, `next.config.ts`, `.nvmrc`, and the `app/` directory are at the top level.

If you have the repository already, extract/copy the contents of this project into that repository. Do not upload the ZIP file itself as a nested file.

If you are initializing the repository locally for the first time, run these commands from this project directory (replace the owner with the GitHub user or organization that owns the repository):

```bash
git init
git add .
git commit -m "Initial OCD website"
git branch -M main
git remote add origin https://github.com/<GITHUB_OWNER>/vaultscope.dev.git
git push -u origin main
```

If the repository already contains commits/files, clone it first and copy these project files into the cloned repository instead of running `git init`.

## Cloudflare Pages — GitHub auto-deployments

This project is configured for a **Next.js static HTML export**. `output: "export"` in `next.config.ts` makes `next build` generate the deployable site in `out/`. `.nvmrc` pins the Cloudflare build to Node.js 22.23.4.

1. In Cloudflare, open **Workers & Pages**.
2. At the bottom of the create screen, select **Continue to Pages**. Do not select the new Worker flow, Hello World, or Direct Upload.
3. Choose **Import an existing Git repository** and connect GitHub.
4. Select the repository **`vaultscope.dev`** and begin setup.
5. Choose the **Next.js (Static HTML Export)** framework preset, then confirm these settings:

   | Setting | Value |
   |---|---|
   | Production branch | `main` |
   | Build command | `npx next build` |
   | Build output directory | `out` |
   | Root directory | leave blank (repository root) |

6. Save and deploy. Cloudflare will install the npm dependencies, run the build, and publish `out/`.
7. After the first successful deployment, open **Custom domains** on the Pages project and add `vaultscope.dev`.

Because the domain is already managed by Cloudflare, you do not need to change nameservers. Add the custom domain through the Pages project so Cloudflare can configure the DNS record for the site.

### Automatic updates

With Git integration enabled and `main` selected as the production branch, every push to `main` triggers a production build and deployment. Pull requests and other branches can receive preview deployments. Do not create this project using Direct Upload: Direct Upload cannot later be converted into Git integration.

### If GitHub shows “No Git repositories found”

Cloudflare's **Cloudflare Workers & Pages** GitHub App needs both:

- **Installation access:** In GitHub → Settings → Applications → Installed GitHub Apps, configure Cloudflare Workers & Pages and grant it access to the `vaultscope.dev` repository. Select **Only select repositories** and include `vaultscope.dev`, or choose all repositories.
- **User authorization:** In GitHub → Settings → Applications → Authorized GitHub Apps, authorize Cloudflare Workers & Pages for the GitHub user you are using in Cloudflare.

These are separate permissions. If `vaultscope.dev` belongs to a GitHub organization, install the app for that organization too. Organization installation may require an organization owner or a member with GitHub App manager permissions. Then return to Cloudflare, choose **Add account** if needed, and refresh the repository picker.

### About Wrangler

A `wrangler.toml` / `wrangler.jsonc` file is not required for this Cloudflare Pages Git integration setup. The Wrangler configuration parser error usually means the new Workers creation flow was selected; use **Continue to Pages** and the Pages Git integration instead.

## Project files

- `app/page.tsx` — landing page and scroll-driven crane scene
- `app/globals.css` — styling and responsive layout
- `app/providers.tsx` — Motion/Lenis integration
- `app/layout.tsx` — SEO metadata and root layout
- `next.config.ts` — static export configuration
- `.nvmrc` — Node.js version for Cloudflare builds
