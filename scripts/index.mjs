/**
 * Puts together what GitHub Pages serves: the list of packs that `atogaki pack
 * search` and the gallery read, and the previews.
 *
 * All of it comes from the releases and not from a new build, so the
 * checksums are always those of the archives that people download. Needs the
 * GitHub CLI.
 */
import { execFileSync } from "node:child_process";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { manifestOf, packNames, PAGES, REPO, ROOT, tagOf } from "./packs.mjs";

const site = join(ROOT, "dist/site");
await rm(site, { recursive: true, force: true });
await mkdir(site, { recursive: true });

const packs = [];
for (const name of await packNames()) {
  const tag = tagOf(await manifestOf(name));
  execFileSync("gh", ["release", "download", tag, "--repo", REPO, "--dir", site, "--pattern", `${tag}.json`, "--pattern", `${name}.jpg`, "--pattern", `${name}.mp4`], { stdio: "inherit" });
  const release = JSON.parse(await readFile(join(site, `${tag}.json`), "utf8"));
  await rm(join(site, `${tag}.json`));
  // The version is in the address, so that browsers fetch a new preview and keep an old one.
  packs.push({
    ...release,
    archive: `${REPO}/releases/download/${tag}/${tag}.tgz`,
    source: `${REPO}/tree/${tag}/packs/${name}`,
    poster: `${PAGES}/${name}.jpg?v=${release.version}`,
    preview: `${PAGES}/${name}.mp4?v=${release.version}`,
  });
}
await writeFile(join(site, "index.json"), `${JSON.stringify({ v: 1, packs }, null, 2)}\n`);
console.log(`Listed ${packs.map(tagOf).join(", ")}`);
