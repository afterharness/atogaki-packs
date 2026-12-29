/**
 * Puts packs in archives, the way they are published, with what the list of
 * packs says about each next to it:
 *
 *   dist/arcade-1.0.0.tgz
 *   dist/arcade-1.0.0.json
 *
 * Names as arguments limit it to those packs.
 */
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { buildPack } from "@atogaki/render";
import { packNames, ROOT, tagOf } from "./packs.mjs";

/** Everyone who installs Atogaki or browses the gallery downloads these, so they are kept small. */
const LARGEST = 3 * 1024 * 1024;

const names = process.argv.length > 2 ? process.argv.slice(2) : await packNames();
await mkdir(join(ROOT, "dist"), { recursive: true });
for (const name of names) {
  const dir = join(ROOT, "packs", name);
  try {
    const { archive, release } = await buildPack(dir);
    if (release.name !== name) throw new Error(`its folder is called "${name}", but its package.json says "${release.name}"; they have to be the same`);
    if (!existsSync(join(dir, "LICENSE"))) throw new Error("it has no LICENSE file; add the text of its license, with your name in it");
    if (archive.length > LARGEST) throw new Error(`its archive has ${(archive.length / 1024 / 1024).toFixed(1)} MB, and ${LARGEST / 1024 / 1024} are the most; use smaller fonts or recordings`);
    await writeFile(join(ROOT, "dist", `${tagOf(release)}.tgz`), archive);
    await writeFile(join(ROOT, "dist", `${tagOf(release)}.json`), `${JSON.stringify(release, null, 2)}\n`);
    console.log(`${tagOf(release)}  ${Math.round(archive.length / 1024)} kB`);
  } catch (error) {
    console.error(`${name}: ${error.message}`);
    process.exitCode = 1;
  }
}
