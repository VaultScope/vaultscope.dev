/**
 * Reads the public VaultScope catalog and reduces it to what this page shows.
 * Runs during `next build` and in tools/update-catalog.mjs, never in the browser.
 * No imports here, so Node can run the file directly.
 */

export type TierKey = "starter" | "standard" | "pro";

export type App = {
  id: string;
  slug: string;
  name: string;
  category: string;
  description: string;
  licence: string;
  source: string | null;
  tier: TierKey;
  port: number;
  ramMb: number;
  diskGb: number;
  /** Names of the settings the app offers. */
  settings: string[];
};

export type Plan = { id: string; key: TierKey; name: string; price: number; cpu: number; ramGb: number; diskGb: number };
export type GamePlan = { id: string; price: number; cpu: number; ramGb: number; diskGb: number };
export type Game = { key: string; name: string; minGb: number; variants: { name: string; minGb: number }[] };
export type Catalog = { apps: App[]; plans: Plan[]; gamePlans: GamePlan[]; games: Game[] };

const API = "https://api.vaultscope.de/api/storefront";
const TIERS: { key: TierKey; name: string }[] = [
  { key: "starter", name: "Starter" },
  { key: "standard", name: "Standard" },
  { key: "pro", name: "Pro" }
];

/** Short names and plain descriptions. An app that is missing here shows the catalog's own text. */
const APP_TEXT: Record<string, { name: string; description?: string }> = {
  bun: { name: "Bun", description: "JavaScript and TypeScript runtime with a built-in bundler and package manager." },
  caddy: { name: "Caddy", description: "Web server and reverse proxy." },
  dart: { name: "Dart", description: "Runs Dart backends, such as Shelf APIs." },
  deno: { name: "Deno", description: "JavaScript and TypeScript runtime that is locked down by default." },
  "docker-container": { name: "Docker container", description: "An empty rootless container for your own code, based on Alpine, Debian or Node.js." },
  elixir: { name: "Elixir", description: "Runs Elixir and Erlang apps, including Phoenix." },
  filebrowser: { name: "FileBrowser", description: "Upload, preview and share files in the browser." },
  forgejo: { name: "Forgejo", description: "Git hosting with pull requests, packages and CI, governed by its community." },
  gitea: { name: "Gitea", description: "Lightweight Git hosting with pull requests, issues and webhooks." },
  go: { name: "Go", description: "Builds and runs your Go modules." },
  java: { name: "Java", description: "OpenJDK 8 to 21 for Spring Boot, Ktor or any JAR." },
  luvit: { name: "Luvit", description: "LuaJIT runtime with Node-style asynchronous I/O." },
  mariadb: { name: "MariaDB", description: "Relational database, compatible with MySQL." },
  nodejs: { name: "Node.js", description: "Runs your Node.js app with npm or yarn." },
  "nodvard-deck": { name: "Nodvard Deck" },
  ntfy: { name: "ntfy", description: "Sends push notifications to your phone or desktop from a simple HTTP request." },
  pocketbase: { name: "PocketBase", description: "A backend in one file: SQLite database, sign-in, realtime updates and an admin page." },
  postgres: { name: "PostgreSQL", description: "Relational database with JSONB support." },
  python: { name: "Python", description: "Runs Python apps and installs your requirements when it starts." },
  redis: { name: "Redis", description: "In-memory store for caches and queues." },
  rust: { name: "Rust", description: "Builds and runs your Cargo project." },
  "uptime-kuma": { name: "Uptime Kuma", description: "Checks your sites and services and shows the result on a status page." }
};

type Raw = Record<string, any>;

function toApps(rows: Raw[]): App[] {
  return rows
    .filter(row => row.deployable && row.allow_managed_commercial)
    .map(row => {
      const verified = row.compose_template?.tier_verification?.verified_min_tier;
      const text = APP_TEXT[row.slug];
      return {
        id: row.id,
        slug: row.slug,
        name: text?.name ?? row.name,
        category: row.category,
        description: text?.description ?? row.description,
        licence: row.spdx_license,
        source: /^https:\/\//.test(row.source_code_url ?? "") ? row.source_code_url : null,
        tier: TIERS.some(tier => tier.key === verified) ? verified : "starter",
        port: Number(row.default_port),
        ramMb: Number(row.min_ram_mb),
        diskGb: Number(row.min_disk_gb),
        settings: (row.env_schema ?? []).map((entry: Raw) => String(entry.key))
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }));
}

function toPlans(products: Raw[]): Plan[] {
  return TIERS.flatMap(({ key, name }) => {
    const row = products.find(product => product.category === "odp" && product.specs?.tier_key === key);
    if (!row) return [];
    return [{
      id: row.id,
      key,
      name,
      price: Number(row.price),
      cpu: Number(row.specs.cpu_cores),
      ramGb: Number(row.specs.ram_mb) / 1024,
      diskGb: Number(row.specs.disk_gb)
    }];
  });
}

function toGamePlans(products: Raw[]): GamePlan[] {
  return products
    .filter(product => product.category === "gameserver")
    .map(row => ({
      id: row.id,
      price: Number(row.price),
      cpu: Number(row.specs.cpu_cores),
      ramGb: Number(row.specs.ram_mb) / 1024,
      diskGb: Number(row.specs.disk_gb)
    }))
    .sort((a, b) => a.ramGb - b.ramGb);
}

/** "Minecraft: Paper" and "Minecraft: Forge" become one game with two variants. */
function toGames(rows: Raw[]): Game[] {
  const games = new Map<string, Game>();
  for (const row of rows.filter(entry => entry.deployable)) {
    const [name, variant] = String(row.name).split(": ");
    const minGb = Math.ceil(row.min_ram_mb / 1024);
    const key = row.game?.game ?? row.slug;
    const game: Game = games.get(key) ?? { key, name, minGb, variants: [] };
    game.minGb = Math.min(game.minGb, minGb);
    if (variant) game.variants.push({ name: variant.replace(/ modpack$/, ""), minGb });
    games.set(key, game);
  }
  for (const game of games.values()) game.variants.sort((a, b) => a.minGb - b.minGb || a.name.localeCompare(b.name));
  return [...games.values()].sort((a, b) => a.minGb - b.minGb || b.variants.length - a.variants.length || a.name.localeCompare(b.name));
}

async function read(path: string): Promise<Raw[]> {
  const response = await fetch(`${API}/${path}`, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(`${path} answered ${response.status}`);
  return response.json();
}

/** Throws when the API is unreachable or its answer is missing something the page needs. */
export async function fetchCatalog(): Promise<Catalog> {
  const [products, apps, games] = await Promise.all([read("catalog"), read("ocd/apps"), read("ocd/games")]);
  const catalog = { apps: toApps(apps), plans: toPlans(products), gamePlans: toGamePlans(products), games: toGames(games) };

  const numbers = [...catalog.plans, ...catalog.gamePlans].flatMap(plan => [plan.price, plan.cpu, plan.ramGb, plan.diskGb]);
  const complete =
    catalog.apps.length > 0 &&
    catalog.plans.length === TIERS.length &&
    catalog.gamePlans.length > 1 &&
    catalog.games.length > 0 &&
    numbers.every(value => Number.isFinite(value) && value > 0);
  if (!complete) throw new Error("the answer is incomplete");
  return catalog;
}
