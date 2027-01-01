import type { FileInfo } from "@atogaki/stage";
import { CHAR, shorten, type Grid } from "./grid.js";

/** A file in the listing. */
export interface Listed {
  path: string;
  name: string;
  x: number;
  y: number;
  w: number;
}

/**
 * The repo as it was when the session began: a line or two for every folder,
 * with its name in a column of its own and its files behind it.
 */
export interface Listing {
  size: number;
  row: number;
  h: number;
  /** How many lines it has. */
  rows: number;
  folders: { name: string; y: number }[];
  files: Listed[];
}

/** Space between two columns, in characters. */
const GAP = 2;

/** Sets the listing in one text size. All positions count from its own top. */
function set(folders: [string, FileInfo[]][], grid: Grid, size: number): Listing {
  const char = size * CHAR;
  const row = Math.round(size * 1.6);
  const cols = Math.floor((grid.right - grid.left) / char);
  const labels = folders.map(([dir]) => dir.length);
  const label = Math.min(Math.max(0, ...labels), Math.floor(cols * 0.36));
  const from = label > 0 ? label + GAP : 0;
  const names = folders.flatMap(([, files]) => files.map(({ name }) => name.length)).sort((a, b) => a - b);
  const usual = (names[Math.floor((names.length - 1) * 0.8)] ?? 8) + GAP;
  const stops = Math.max(1, Math.floor((cols - from + GAP) / usual));
  const stop = Math.floor((cols - from + GAP) / stops);
  // Most names fit between two stops. A longer one takes two, as with a tab, and comes last, so that it leaves no holes.
  const span = ({ name }: FileInfo) => Math.min(stops, 2, Math.ceil((name.length + GAP) / stop));
  const listing: Listing = { size, row, h: 0, rows: 0, folders: [], files: [] };
  for (const [dir, files] of folders) {
    if (dir) listing.folders.push({ name: shorten(dir, label), y: listing.rows * row });
    let at = 0;
    for (const file of files.toSorted((a, b) => span(a) - span(b))) {
      const { path, name } = file;
      const wide = span(file);
      if (at + wide > stops) {
        at = 0;
        listing.rows++;
      }
      const shown = shorten(name, wide * stop - GAP);
      listing.files.push({ path, name: shown, x: grid.left + (from + at * stop) * char, y: listing.rows * row, w: shown.length * char });
      at += wide;
    }
    listing.rows++;
  }
  listing.h = listing.rows * row;
  return listing;
}

/**
 * Lists all files that are there from the start, in the largest text with
 * which they fit into `room` pixels.
 */
export function listingOf(files: FileInfo[], grid: Grid, room: number): Listing | undefined {
  const standing = files.filter(({ created }) => !created);
  if (standing.length === 0) return undefined;
  const byName = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  const folders = [...Map.groupBy(standing, ({ dir }) => dir)].sort(([a], [b]) => byName(a, b)).map(([dir, list]): [string, FileInfo[]] => [dir, list.sort((a, b) => byName(a.name, b.name))]);
  let listing = set(folders, grid, grid.size);
  for (let size = grid.size - 2; size >= grid.least - 2 && listing.h > room; size -= 2) listing = set(folders, grid, size);
  return listing;
}
