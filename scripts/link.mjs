/**
 * Lets the packs here find the Atogaki that they are checked with.
 *
 * Atogaki is not on npm, so its packages are linked into node_modules from a
 * checkout or an installation, whichever is there: ATOGAKI_ROOT, a checkout
 * next to this one, or what install.sh installed. Testing a pack with
 * `atogaki pack test` needs none of this. Types and unit tests do.
 */
import { existsSync } from "node:fs";
import { mkdir, rm, symlink } from "node:fs/promises";
import { homedir } from "node:os";
import { join, resolve } from "node:path";

const root = join(import.meta.dirname, "..");
const places = [process.env.ATOGAKI_ROOT, join(root, "../atogaki"), join(homedir(), ".local/share/atogaki/app")];
const atogaki = places.filter((place) => place !== undefined).map((place) => resolve(place)).find((place) => existsSync(join(place, "packages/stage/dist/index.js")));

if (atogaki) {
  const scope = join(root, "node_modules/@atogaki");
  await rm(scope, { recursive: true, force: true });
  await mkdir(scope, { recursive: true });
  for (const name of ["packs", "render", "schema", "stage"]) await symlink(join(atogaki, "packages", name), join(scope, name), "dir");
  console.log(`Checking packs with the Atogaki in ${atogaki}`);
} else {
  console.warn("There is no Atogaki here to check types with. Install it from https://atogaki.dev/install/, then run: node scripts/link.mjs");
}
