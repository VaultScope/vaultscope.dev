import type { Catalog } from "./catalog-source";
import { deployApp, orderGameServer } from "./links";

/** One of the examples the visitor can click in the hero. */
export type Pick = {
  key: string;
  kind: "app" | "game";
  label: string;
  address: string;
  price: number;
  href: string;
  /** Position in the catalog, so the wall of code can point at it. */
  app: number;
  steps: [string, string];
};

/**
 * Which apps and games the hero offers, and the name each one gets in the example.
 * Some names are reserved and must not be shown here, such as "status" or "api"
 * (RESERVED_PREFIXES in VaultScope-API, routes/storefront/ocd.rs).
 */
const HERO_APPS = [
  { slug: "forgejo", address: "git" },
  { slug: "uptime-kuma", address: "uptime" },
  { slug: "nodejs", address: "my-bot" },
  { slug: "pocketbase", address: "backend" }
];
const HERO_GAMES = [
  { key: "minecraft", address: "survival" },
  { key: "fivem", address: "roleplay" },
  { key: "palworld", address: "pals" }
];

export function heroPicks({ apps, plans, gamePlans, games }: Catalog): Pick[] {
  const fromApps = HERO_APPS.flatMap(({ slug, address }): Pick[] => {
    const position = apps.findIndex(entry => entry.slug === slug);
    const app = apps[position];
    const plan = plans.find(entry => entry.key === app?.tier);
    if (!app || !plan) return [];
    return [{ key: app.id, kind: "app", label: app.name, address, price: plan.price, href: deployApp(app.id), app: position, steps: ["Starting the container", "Issuing the certificate"] }];
  });
  const fromGames = HERO_GAMES.flatMap(({ key, address }): Pick[] => {
    const game = games.find(entry => entry.key === key);
    const server = game && gamePlans.find(plan => plan.ramGb >= game.minGb);
    if (!game || !server) return [];
    return [{ key: `${key}-${server.id}`, kind: "game", label: game.name, address, price: server.price, href: orderGameServer(server.id), app: -1, steps: ["Starting the server", "Setting up the address"] }];
  });
  return [...fromApps, ...fromGames];
}
