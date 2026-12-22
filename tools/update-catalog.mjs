// Refreshes the fallback catalog: npm run catalog:update
import { writeFile } from "node:fs/promises";
import { fetchCatalog } from "../app/_lib/catalog-source.ts";

const target = new URL("../app/_lib/catalog.snapshot.json", import.meta.url);
const catalog = await fetchCatalog();
await writeFile(target, `${JSON.stringify(catalog, null, 2)}\n`);
console.log(`Saved ${catalog.apps.length} apps, ${catalog.plans.length} app plans, ${catalog.gamePlans.length} game plans, ${catalog.games.length} games.`);
