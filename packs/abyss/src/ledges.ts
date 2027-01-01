import { createRng, type FileInfo, type Frame, type Point, type Rng, type Stop } from "@atogaki/stage";
import { heightOf, KIND_COUNT, sprout, type Plant } from "./species.js";

/** Where everything stands: folders are ledges of rock, one above the other, and files grow on them. */

/** Rock below the growths of a ledge, which has their names on it. */
export const FACE = 92;

/** Rock on both sides of the growths of a ledge, and water between two ledges next to each other. */
const SHOULDER = 34;
const GAP = 64;

/** Share of the frame that the reef may take up, and the pixels above and below it for the submarine and for commands. */
const WIDE = 0.93;
const ABOVE = 110;
const BELOW = 130;

/** One file, rooted on its ledge. It never moves, so that everybody can find it again. */
export interface Spot extends Point {
  path: string;
  group: number;
  /** Index of its ledge. */
  ledge: number;
  /** Position on its ledge, from the left. */
  nth: number;
  /** The room it has to the sides, and its height at its largest. */
  room: number;
  high: number;
  plant: Plant;
}

/** A ledge, whose top is at `y`, with the growths of one folder or a part of it. */
export interface Ledge {
  group: number;
  dir: string;
  /** Row of ledges it is in, from 0 at the bottom. */
  tier: number;
  x: number;
  y: number;
  w: number;
  /** Its edge, from the lower left over the top to the lower right. */
  edge: Point[];
}

/** A row of ledges: the height of its top, and the room that its tallest growth needs. */
export interface Tier {
  y: number;
  high: number;
}

export interface Terraces {
  spots: Map<string, Spot>;
  ledges: Ledge[];
  tiers: Tier[];
  width: number;
}

/** Files of one folder that fit on one ledge. */
interface Shelf {
  group: number;
  files: FileInfo[];
  wide: number;
  high: number;
}

/**
 * Folders in the order in which they first matter, so that a film starts at
 * the bottom of the reef and works its way up. Those that are never used come
 * last, and so are at the top, far from the lamp.
 */
export function inOrder(files: FileInfo[], stops: Stop[]): FileInfo[][] {
  const folders = [...Map.groupBy(files, (file) => file.group).values()];
  const first = (folder: FileInfo[]) => {
    const paths = new Set(folder.map(({ path }) => path));
    return stops.find((stop) => paths.has(stop.path))?.start ?? Infinity;
  };
  return folders
    .map((folder) => ({ folder, at: first(folder), group: folder[0]?.group ?? 0 }))
    .sort((a, b) => (a.at === b.at ? a.group - b.group : a.at - b.at))
    .map(({ folder }) => folder);
}

/** Fills rows from the bottom, each up to a width. */
function fill(shelves: Shelf[], most: number): Shelf[][] {
  const rows: Shelf[][] = [];
  let room = 0;
  for (const shelf of shelves) {
    const row = rows.at(-1);
    if (row && room + GAP + shelf.wide <= most) {
      row.push(shelf);
      room += GAP + shelf.wide;
    } else {
      rows.push([shelf]);
      room = shelf.wide;
    }
  }
  return rows;
}

const widthOf = (row: Shelf[]) => row.reduce((sum, { wide }) => sum + wide, 0) + GAP * (row.length - 1);
const heightOfRow = (row: Shelf[]) => Math.max(...row.map(({ high }) => high));

/** How large a reef of these rows would be on screen. */
function fits(rows: Shelf[][], { width, height }: Frame): number {
  return Math.min((width * WIDE) / Math.max(...rows.map(widthOf)), (height - ABOVE - BELOW) / rows.reduce((sum, row) => sum + heightOfRow(row) + FACE, 0));
}

/** Points on each side of an edge, before the flat part begins. */
export const SIDE = 11;

/** The edge of a ledge: nearly flat where something grows, and worn into steps at the sides, which get wider towards the foot. */
function carve(rng: Rng, x: number, y: number, w: number): Point[] {
  const side = (way: 1 | -1, from: number): Point[] => {
    const points = [{ x: from + way * 9, y: y + 9 }];
    let [out, down] = [rng.between(4, 12), 12];
    for (let step = 0; step < (SIDE - 1) / 2; step++) {
      down += rng.between(24, 50) * (1 + step * 0.7);
      points.push({ x: from + way * (out - rng.between(1, 9)), y: y + down - rng.between(8, 15) });
      out += rng.between(9, 24) * (1 + step * 0.45);
      points.push({ x: from + way * out, y: y + down });
    }
    return points;
  };
  const left = side(-1, x).toReversed();
  const right = side(1, x + w);
  const steps = Math.max(3, Math.round(w / 62));
  const top = Array.from({ length: steps + 1 }, (_, index) => ({ x: x + (w * index) / steps, y: y + (index === 0 || index === steps ? 1 : rng.between(-3.5, 2.5)) }));
  return [...left, ...top, ...right];
}

/**
 * Lays out the whole reef. It tries rows of every width and takes the one in
 * which the files come out largest. If a taller reef is nearly as good, it
 * takes that, as there is more to rise through.
 */
export function terrace(files: FileInfo[], stops: Stop[], frame: Frame, rng: Rng): Terraces {
  const spots = new Map<string, Spot>();
  const seed = Math.floor(rng() * 1e6);
  if (files.length === 0) return { spots, ledges: [], tiers: [{ y: 0, high: 120 }], width: 900 };
  const slot = files.length <= 9 ? 150 : files.length <= 20 ? 134 : files.length <= 36 ? 116 : 102;
  const most = frame.width > frame.height ? 11 : 6;
  const tall = (file: FileInfo) => heightOf(Math.max(file.before, file.after));
  const shelves = inOrder(files, stops).flatMap((folder): Shelf[] => {
    const parts = Math.ceil(folder.length / most);
    const each = Math.ceil(folder.length / parts);
    return Array.from({ length: parts }, (_, index) => folder.slice(index * each, (index + 1) * each))
      .filter((part) => part.length > 0)
      .map((part) => ({ group: part[0]?.group ?? 0, files: part, wide: part.length * slot + SHOULDER * 2, high: Math.max(...part.map(tall)) }));
  });
  const least = Math.max(...shelves.map(({ wide }) => wide));
  const total = widthOf(shelves);
  const ways = Array.from({ length: 50 }, (_, index) => fill(shelves, least + ((total - least) * index) / 49)).map((rows) => ({ rows, size: Math.min(1.25, fits(rows, frame)) }));
  const best = Math.max(...ways.map(({ size }) => size));
  const { rows, size } = ways.filter((way) => way.size >= best * 0.86).reduce((a, b) => (b.rows.length > a.rows.length || (b.rows.length === a.rows.length && b.size > a.size) ? b : a));
  const width = Math.max(Math.max(...rows.map(widthOf)), Math.min((frame.width * WIDE) / size, 1500));
  const ledges: Ledge[] = [];
  const tiers: Tier[] = [];
  let y = 0;
  for (const [tier, row] of rows.entries()) {
    const high = heightOfRow(row);
    tiers.push({ y, high });
    const free = width - widthOf(row);
    // A row of one leans to one side and the next to the other, as a way up does.
    const shares = row.length === 1 ? [rows.length === 1 ? 0.5 : tier % 2 ? rng.between(0.66, 0.84) : rng.between(0.16, 0.34)] : Array.from({ length: row.length + 1 }, (_, index) => (index === 0 || index === row.length ? 0.7 : 1) * rng.between(0.5, 1));
    const sum = row.length === 1 ? 1 : shares.reduce((a, b) => a + b, 0);
    let x = -width / 2;
    for (const [nth, { group, files: own, wide, high: tallest }] of row.entries()) {
      x += (free * (shares[nth] as number)) / sum + (nth > 0 ? GAP : 0);
      // Where little grows there is room to be higher up, so that a row does not look like a shelf.
      const top = y - (row.length > 1 ? rng.between(0, 12) + rng.between(0.2, 0.9) * Math.min(46, high - tallest) : 0);
      for (const [place, file] of own.entries()) {
        // The seed is that of the file's place among all, so that its neighbors never look the same.
        const kind = (group + Math.floor(group / KIND_COUNT) * 3) % KIND_COUNT;
        spots.set(file.path, {
          path: file.path, group, ledge: ledges.length, nth: place, room: slot, high: tall(file), plant: sprout(kind, seed + file.index * 97),
          x: x + SHOULDER + slot * (place + 0.5) + rng.between(-0.07, 0.07) * slot, y: top + 3,
        });
      }
      ledges.push({ group, dir: own[0]?.dir ?? "", tier, x, y: top, w: wide, edge: carve(createRng(seed, ledges.length, 5), x, top, wide) });
      x += wide;
    }
    y -= FACE + (rows[tier + 1] ? high : 0);
  }
  return { spots, ledges, tiers, width };
}
