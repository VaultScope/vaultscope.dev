import { fetchCatalog, type Catalog } from "./catalog-source";
import snapshot from "./catalog.snapshot.json";

/** Live prices and apps at build time, or the committed snapshot when the API can't be reached. */
export async function getCatalog(): Promise<Catalog> {
  try {
    return await fetchCatalog();
  } catch (error) {
    console.warn(`[catalog] Using catalog.snapshot.json: ${error instanceof Error ? error.message : error}`);
    return snapshot as Catalog;
  }
}
