/** What the other scripts need to know about the packs in this repo. */
import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

export const ROOT = join(import.meta.dirname, "..");
export const REPO = "https://github.com/afterharness/atogaki-packs";

/** Where GitHub Pages serves the list of packs and their previews. */
export const PAGES = "https://afterharness.github.io/atogaki-packs";

/** Names of all packs, which are the names of their folders. */
export async function packNames() {
  const names = await readdir(join(ROOT, "packs"));
  return names.filter((name) => existsSync(join(ROOT, "packs", name, "package.json"))).sort();
}

/** The `package.json` of a pack. */
export const manifestOf = async (name) => JSON.parse(await readFile(join(ROOT, "packs", name, "package.json"), "utf8"));

/** The tag of a version's release. */
export const tagOf = ({ name, version }) => `${name}-${version}`;

/** The published packs. There are none as long as the list was never published. */
export async function published() {
  const response = await fetch(`${PAGES}/index.json`, { signal: AbortSignal.timeout(30_000) });
  if (response.status === 404) return [];
  if (!response.ok) throw new Error(`${response.url} answered ${response.status}`);
  return (await response.json()).packs;
}
