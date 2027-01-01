import { clamp, glyph, type Brush, type Point } from "@atogaki/stage";

/** A stable number from 0 to 1 for some whole numbers. The rain is scattered by it, so that every frame scatters it alike. */
export function scatter(...keys: number[]): number {
  let state = 0x9e3779b9;
  for (const key of keys) {
    state = Math.imul(state ^ (key + 0x7f4a7c15), 0x85ebca6b) >>> 0;
    state = Math.imul(state ^ (state >>> 13), 0xc2b2ae35) >>> 0;
  }
  return ((state ^ (state >>> 16)) >>> 0) / 4294967296;
}

/** How thick the strokes of a sign are, as a share of its size. The same as in the rest of the film's script. */
const STROKE = 0.115;

/**
 * The strokes of one sign at size 1, around its middle. `glyph` of the stage
 * draws them with a brush that only takes notes, so that these are the very
 * signs that stand for hidden text.
 */
function strokesOf(key: number): Point[][] {
  const strokes: Point[][] = [];
  const notes = {
    beginPath() {},
    stroke() {},
    moveTo: (x: number, y: number) => strokes.push([{ x, y }]),
    lineTo: (x: number, y: number) => strokes.at(-1)?.push({ x, y }),
  };
  glyph(notes as unknown as Brush, { x: 0, y: 0 }, 1, key, "#000000");
  return strokes;
}

/** More than the script has, so that all of its signs are among them. */
const SIGNS = Array.from({ length: 96 }, (_, key) => strokesOf(key));

/** Sizes in a file's column, as shares of its width: a sign, the space between two rows, and how far each strand is from the middle. */
export const COLUMN = { sign: 0.76, row: 0.66, apart: 0.25 };

/**
 * Which sign stands in a row of a file's column, and how bright it is by
 * nature. Animations that light up a column draw the same signs again.
 */
export function standing(file: number, side: number, row: number, t: number): { key: number; still: number } {
  const still = scatter(file, side + 5, row);
  // A few of them keep turning into others.
  return { key: Math.floor(still * 997) + (still > 0.86 ? Math.floor(t * 0.9 + still * 40) : 0), still };
}

/** One sign somewhere in the picture. */
export interface Sign extends Point {
  /** Any whole number. */
  key: number;
  /** How bright it is, from 0 to 1. */
  light: number;
}

/** Adds a sign to the current path. */
function trace(g: Brush, { x, y, key }: Sign, size: number): void {
  for (const stroke of SIGNS[(key >>> 0) % SIGNS.length] as Point[][]) {
    for (const [index, point] of stroke.entries()) {
      const [px, py] = [x + point.x * size, y + point.y * size];
      index === 0 ? g.moveTo(px, py) : g.lineTo(px, py);
    }
  }
}

/**
 * Draws many signs of one size. There are up to two thousand of them in a
 * frame, and a stroke for each would take too long. So their light is rounded
 * to a few steps, and all signs of a step are one stroke.
 *
 * @param color what a sign looks like at a step of light.
 */
export function ink(g: Brush, signs: Sign[], size: number, color: (light: number) => string, steps = 6): void {
  if (size <= 0) return;
  const shelves: Sign[][] = Array.from({ length: steps + 1 }, () => []);
  for (const sign of signs) if (sign.light > 0.02) shelves[Math.ceil(clamp(sign.light) * steps)]?.push(sign);
  g.lineWidth = size * STROKE;
  g.lineCap = "round";
  g.lineJoin = "round";
  for (const [step, shelf] of shelves.entries()) {
    if (shelf.length === 0) continue;
    g.beginPath();
    for (const sign of shelf) trace(g, sign, size);
    g.strokeStyle = color(step / steps);
    g.stroke();
  }
}

/**
 * Points along the strokes of one very large sign, at even distances, for
 * shapes that are made of many small ones.
 */
export function outline(key: number, at: Point, size: number, apart: number): Point[] {
  const points: Point[] = [];
  for (const stroke of SIGNS[(key >>> 0) % SIGNS.length] as Point[][]) {
    for (const [index, to] of stroke.slice(1).entries()) {
      const from = stroke[index] as Point;
      const count = Math.max(1, Math.round((Math.hypot(to.x - from.x, to.y - from.y) * size) / apart));
      // The corner between two lines belongs to the first of them.
      for (let nth = index > 0 ? 1 : 0; nth <= count; nth++) points.push({ x: at.x + (from.x + ((to.x - from.x) * nth) / count) * size, y: at.y + (from.y + ((to.y - from.y) * nth) / count) * size });
    }
  }
  return points;
}
