/**
 * Prints the packs that a change has to be tested with, as JSON: those it
 * touches, or all of them when it touches what they are tested with. Checks
 * too that each has a version that is not published yet, since a published
 * version never changes.
 *
 *   node scripts/changed.mjs <commit to compare with>
 */
import { execFileSync } from "node:child_process";
import { manifestOf, packNames, published } from "./packs.mjs";

/** What affects how every pack is built or tested. */
const SHARED = /^(atogaki\.ref|package(-lock)?\.json|scripts\/|\.github\/)/;

/** What can change in a pack without a new version, as it does not get into the archive. */
const UNPUBLISHED = /^packs\/[^/]+\/test\//;

const files = execFileSync("git", ["diff", "--name-only", `${process.argv[2]}...HEAD`], { encoding: "utf8" }).split("\n").filter(Boolean);
const names = await packNames();
const touched = names.filter((name) => files.some((file) => file.startsWith(`packs/${name}/`)));
const list = await published();
for (const name of touched) {
  if (files.every((file) => !file.startsWith(`packs/${name}/`) || UNPUBLISHED.test(file))) continue;
  const { version } = await manifestOf(name);
  if (!list.some((pack) => pack.name === name && pack.version === version)) continue;
  console.error(`${name} ${version} is published already; raise "version" in packs/${name}/package.json`);
  process.exitCode = 1;
}
console.log(JSON.stringify(files.some((file) => SHARED.test(file)) ? names : touched));
