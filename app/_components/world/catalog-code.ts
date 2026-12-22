import type { App } from "../../_lib/catalog-source";
import type { CodeLine } from "./block-world";

type Token = [text: string, tint: 0 | 1 | 2 | 3];

/** One app from the catalog as JSON, in the colours of a code editor. Always nine lines, block-world.ts relies on it. */
export function appTokens(app: App): Token[][] {
  const entry = (key: string, value: string | number | string[], last = false): Token[] => {
    const shown: Token[] = Array.isArray(value)
      ? [["[", 0], ...value.flatMap((item, index): Token[] => [[`"${item}"`, 2], ...(index < value.length - 1 ? [[", ", 0] as Token] : [])]), ["]", 0]]
      : [[JSON.stringify(value), typeof value === "number" ? 3 : 2]];
    return [["  ", 0], [`"${key}"`, 1], [": ", 0], ...shown, ...(last ? [] : [[",", 0] as Token])];
  };
  return [
    [["{", 0]],
    entry("app", app.slug),
    entry("port", app.port),
    entry("min_ram_mb", app.ramMb),
    entry("min_disk_gb", app.diskGb),
    entry("tested_on", app.tier),
    entry("settings", app.settings),
    entry("license", app.licence, true),
    [["}", 0]]
  ];
}

/** The whole catalog as one long file for the wall behind the address. */
export function catalogCode(apps: App[]): CodeLine[] {
  return apps.flatMap((app, index) =>
    appTokens(app).map((tokens, line, all) => {
      const comma: Token[] = line === all.length - 1 ? [[",", 0]] : [];
      const parts = [...tokens, ...comma];
      return {
        text: parts.map(([text]) => text).join(""),
        tints: parts.map(([text, tint]) => String(tint).repeat(text.length)).join(""),
        app: index
      };
    })
  );
}
