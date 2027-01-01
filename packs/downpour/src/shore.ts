import { clamp, type Box, type FileInfo, type Frame } from "@atogaki/stage";

/** Distance from one column to the next, and the width of one. */
const PITCH = 44;
const WIDE = 25;

/** Space between two folders. */
const GAP = 30;

/** Width of a character of a folder's name, which can be wider than its columns. */
const LETTER = 7.4;

/** The most characters of a folder's name. */
export const LONGEST = 18;

/** What a row needs below its columns, for the names that hang down into the water. */
export const NAMES = 142;

/** How far behind the last row the water ends. */
const FAR = 46;

/** The height that columns may reach, by the number of rows. */
const TALL = [330, 250, 205, 180, 160];

/** Every row further back is a little smaller. */
const SHRINK = 0.93;

/** The part of a folder's name that tells the most. */
export function folderName(dir: string): string {
  const parts = dir.split("/").filter((part) => part !== "src");
  while (parts.length > 1 && parts.join("/").length > LONGEST) parts.shift();
  return parts.join("/").slice(0, LONGEST);
}

/** Columns of one folder that stand next to each other. */
export interface Bank {
  group: number;
  dir: string;
  files: FileInfo[];
  /** Left edge, the line on which they stand, and how far they reach. */
  x: number;
  y: number;
  w: number;
  /** Size, compared to the row at the front. */
  scale: number;
}

/** Where everything stands. All of it is in world units, with the front row at 0. */
export interface Shore {
  banks: Bank[];
  /** The foot of each file's column in `x` and `y`, its width, and the height it may reach. */
  places: Box[];
  /** Where the water meets the sky. */
  horizon: number;
  bounds: Box;
}

/** Deals folders out to rows. A folder that is wider than a row is split. */
function deal(files: FileInfo[], rows: number): { group: number; dir: string; files: FileInfo[]; w: number }[][] {
  const wide = (dir: string, count: number) => Math.max(count * PITCH, folderName(dir).length * LETTER + 8);
  const groups = [...Map.groupBy(files, (file) => file.group).values()];
  const dirOf = (members: FileInfo[]) => members[0]?.dir ?? "";
  const total = groups.reduce((sum, members) => sum + wide(dirOf(members), members.length) + GAP, 0);
  const room = Math.max(PITCH * 3, total / rows);
  const pieces = groups.flatMap((members) => {
    const most = Math.max(1, Math.floor(room / PITCH));
    return Array.from({ length: Math.ceil(members.length / most) }, (_, at) => members.slice(at * most, (at + 1) * most));
  });
  const out: ReturnType<typeof deal> = [[]];
  let left = room;
  for (const members of pieces) {
    const [first, dir] = [members[0] as FileInfo, dirOf(members)];
    const w = wide(dir, members.length);
    // A piece goes where the larger part of it fits, which keeps the rows about equally long.
    if (w / 2 > left && out.length < rows && (out.at(-1) as unknown[]).length > 0) {
      out.push([]);
      left += room;
    }
    out.at(-1)?.push({ group: first.group, dir, files: members, w });
    left -= w + GAP;
  }
  return out;
}

/**
 * Lines up a column for every file along the water, folder by folder. As many
 * rows as it takes to fill the frame well stand behind each other: one in a
 * wide frame, more in a square or upright one or for a large repo. The files that the
 * film begins with are at the front.
 */
export function settle(files: FileInfo[], frame: Frame): Shore {
  let best: { zoom: number; shore: Shore } | undefined;
  for (let rows = 1; rows <= Math.min(TALL.length, Math.max(1, files.length)); rows++) {
    const dealt = deal(files, rows);
    const tall = TALL[rows - 1] as number;
    const places: Box[] = [];
    const banks: Bank[] = [];
    let y = 0;
    let scale = 1;
    for (const [nth, row] of dealt.entries()) {
      const long = row.reduce((sum, { w }) => sum + w + GAP, -GAP) * scale;
      let x = -long / 2;
      for (const { group, dir, files: members, w } of row) {
        banks.push({ group, dir, files: members, x, y, w: w * scale, scale });
        for (const [at, file] of members.entries()) places[file.index] = { x: x + (at + 0.5) * PITCH * scale - (WIDE * scale) / 2, y, w: WIDE * scale, h: tall * scale };
        x += (w + GAP) * scale;
      }
      if (nth === dealt.length - 1) break;
      scale *= SHRINK;
      y -= (tall + NAMES) * scale;
    }
    const wide = Math.max(PITCH * 3, ...banks.map((bank) => Math.abs(bank.x) * 2), ...banks.map((bank) => (bank.x + bank.w) * 2));
    const bounds = { x: -wide / 2, y: y - tall * scale, w: wide, h: tall * scale - y + NAMES };
    const zoom = Math.min((frame.width * 0.86) / bounds.w, (frame.safe.h * 0.8) / bounds.h);
    if (!best || zoom > best.zoom * 1.04) best = { zoom, shore: { banks, places, horizon: y - FAR * scale, bounds } };
  }
  return best?.shore ?? { banks: [], places: [], horizon: -FAR, bounds: { x: -200, y: -300, w: 400, h: 400 } };
}

/**
 * How high the signs of a file are stacked. It grows ever slower, so that a
 * file of forty lines can be seen next to one of two thousand.
 */
export function stacked(lines: number, most: number): number {
  if (lines <= 0) return 0;
  const root = Math.sqrt(lines);
  return most * clamp((1.24 * root) / (root + 13), 0.09, 1);
}
