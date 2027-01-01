import { clamp, type Point } from "@atogaki/stage";

/** Lines on the map: how they turn, and how something moves along them. */

/** A point where a line turns, with the radius of the curve it takes there. */
export interface Corner extends Point {
  r: number;
}

/** Longest piece of a curve, in world units. Short enough that nobody sees that it is made of straight ones. */
const GRAIN = 3.5;

const between = (a: Point, b: Point, k: number): Point => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });

/**
 * Turns corners into a line of points, with an arc at every corner. A curve
 * never takes more than half of a stretch, so that two of them always fit.
 */
export function rounded(corners: Corner[]): Point[] {
  const points: Point[] = [];
  for (const [index, corner] of corners.entries()) {
    const [before, after] = [corners[index - 1], corners[index + 1]];
    if (!before || !after) {
      points.push({ x: corner.x, y: corner.y });
      continue;
    }
    const [near, far] = [Math.hypot(before.x - corner.x, before.y - corner.y), Math.hypot(after.x - corner.x, after.y - corner.y)];
    const [u, v] = [between(corner, before, 1 / (near || 1)), between(corner, after, 1 / (far || 1))];
    const [a, b] = [{ x: u.x - corner.x, y: u.y - corner.y }, { x: v.x - corner.x, y: v.y - corner.y }];
    const turn = Math.PI - Math.acos(clamp(a.x * b.x + a.y * b.y, -1, 1));
    if (turn < 0.01) continue;
    const cut = Math.min(corner.r * Math.tan(turn / 2), near / 2, far / 2);
    const r = cut / Math.tan(turn / 2);
    const inward = { x: a.x + b.x, y: a.y + b.y };
    const size = Math.hypot(inward.x, inward.y) || 1;
    const reach = r / Math.cos(turn / 2);
    const center = { x: corner.x + (inward.x / size) * reach, y: corner.y + (inward.y / size) * reach };
    const start = Math.atan2(corner.y + a.y * cut - center.y, corner.x + a.x * cut - center.x);
    const sweep = (a.x * b.y - a.y * b.x > 0 ? -1 : 1) * turn;
    const pieces = Math.max(1, Math.ceil((Math.abs(sweep) * r) / GRAIN));
    for (let piece = 0; piece <= pieces; piece++) {
      const angle = start + (sweep * piece) / pieces;
      points.push({ x: center.x + Math.cos(angle) * r, y: center.y + Math.sin(angle) * r });
    }
  }
  return points;
}

/** A line that something can run along, by the distance from its beginning. */
export class Track {
  /** How far each point is from the beginning. */
  readonly at: number[] = [0];
  readonly length: number;

  constructor(readonly points: Point[]) {
    for (let index = 1; index < points.length; index++) {
      const [a, b] = [points[index - 1], points[index]] as [Point, Point];
      this.at.push((this.at[index - 1] as number) + Math.hypot(b.x - a.x, b.y - a.y));
    }
    this.length = this.at.at(-1) as number;
  }

  /** The stretch between two points that a distance falls into. */
  private stretch(s: number): number {
    let [low, high] = [0, this.at.length - 2];
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if ((this.at[middle] as number) <= s) low = middle;
      else high = middle - 1;
    }
    return Math.max(0, low);
  }

  /** The point at a distance. Beyond its ends, the line goes straight on. */
  spot(s: number): Point {
    if (this.points.length < 2) return this.points[0] ?? { x: 0, y: 0 };
    const index = this.stretch(s);
    const from = this.at[index] as number;
    const long = (this.at[index + 1] as number) - from;
    return between(this.points[index] as Point, this.points[index + 1] as Point, (s - from) / (long || 1));
  }

  /** The points between two distances, in the direction from the first to the second. */
  slice(from: number, to: number): Point[] {
    const [low, high] = [Math.min(from, to), Math.max(from, to)];
    const inner = this.points.filter((_, index) => (this.at[index] as number) > low + 0.01 && (this.at[index] as number) < high - 0.01);
    const points = [this.spot(low), ...inner, this.spot(high)];
    return from <= to ? points : points.reverse();
  }

  /** The distance at which the line comes closest to a point. */
  nearest({ x, y }: Point): number {
    let best = { far: Infinity, s: 0 };
    for (let index = 0; index < this.points.length - 1; index++) {
      const [a, b] = [this.points[index], this.points[index + 1]] as [Point, Point];
      const long = (this.at[index + 1] as number) - (this.at[index] as number);
      if (long === 0) continue;
      const k = clamp(((x - a.x) * (b.x - a.x) + (y - a.y) * (b.y - a.y)) / (long * long));
      const spot = between(a, b, k);
      const far = Math.hypot(spot.x - x, spot.y - y);
      if (far < best.far) best = { far, s: (this.at[index] as number) + long * k };
    }
    return best.s;
  }
}
