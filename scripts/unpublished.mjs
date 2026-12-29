/** Prints the names of the packs whose version has no release yet, with spaces in between. Needs the GitHub CLI. */
import { execFileSync } from "node:child_process";
import { manifestOf, packNames, REPO, tagOf } from "./packs.mjs";

const releases = JSON.parse(execFileSync("gh", ["release", "list", "--repo", REPO, "--limit", "1000", "--json", "tagName"], { encoding: "utf8" }));
const tags = new Set(releases.map(({ tagName }) => tagName));
const names = [];
for (const name of await packNames()) if (!tags.has(tagOf(await manifestOf(name)))) names.push(name);
console.log(names.join(" "));
