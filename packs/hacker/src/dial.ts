import { clamp, type Brush, type Point } from "@atogaki/stage";

/** Geometry of a dial: everything in this pack is an arc around its middle, or a cut along its radius. */

export const TURN = Math.PI * 2;

/** Straight up, where the channel to the core is. Angles grow clockwise. */
export const NORTH = -Math.PI / 2;

/** A place on a dial: how far from its middle, and in which direction. */
export interface Polar {
  r: number;
  a: number;
}

/**
 * Where a dial is drawn, and how large. The world draws around zero in its own
 * units, and animations around the vault's middle on screen, so all shapes
 * take one of these, with distances in units of the dial.
 */
export interface Dial extends Point {
  zoom: number;
}

export const spot = (dial: Dial, r: number, a: number): Point => ({ x: dial.x + Math.cos(a) * r * dial.zoom, y: dial.y + Math.sin(a) * r * dial.zoom });

/** The turn from one direction to another, the short way round. Clockwise is positive. */
export function turnTo(from: number, to: number): number {
  const turn = (((to - from) % TURN) + TURN) % TURN;
  return turn > Math.PI ? turn - TURN : turn;
}

/**
 * A way over the dial. From one point to the next, either only the distance
 * changes or only the direction, so it always goes along a ring or straight
 * across, never over a plate at a slant. Directions are not wrapped: a larger
 * one is further clockwise.
 */
export type Way = Polar[];

const between = (a: Polar, b: Polar): number => Math.abs(b.r - a.r) + Math.abs(b.a - a.a) * a.r;

/** Length of a way, in units of the dial. */
export const longOf = (way: Way): number => way.slice(1).reduce((sum, next, index) => sum + between(way[index] as Polar, next), 0);

/** The point at `k` of a way, from 0 to 1. */
export function along(way: Way, k: number): Polar {
  let left = clamp(k) * longOf(way);
  for (let index = 1; index < way.length; index++) {
    const [a, b] = [way[index - 1] as Polar, way[index] as Polar];
    const long = between(a, b);
    if (left <= long && long > 0) return { r: a.r + (b.r - a.r) * (left / long), a: a.a + (b.a - a.a) * (left / long) };
    left -= long;
  }
  return way.at(-1) ?? { r: 0, a: NORTH };
}

/** Adds the part of a way between two shares of its length to the current path. */
export function traceWay(g: Brush, dial: Dial, way: Way, from = 0, to = 1): void {
  const total = longOf(way);
  const [start, end] = [clamp(from) * total, clamp(to) * total];
  if (end <= start) return;
  let done = 0;
  const first = along(way, from);
  const begin = spot(dial, first.r, first.a);
  g.moveTo(begin.x, begin.y);
  for (let index = 1; index < way.length; index++) {
    const [a, b] = [way[index - 1] as Polar, way[index] as Polar];
    const long = between(a, b);
    const [low, high] = [clamp((start - done) / (long || 1)), clamp((end - done) / (long || 1))];
    done += long;
    if (high <= low) continue;
    if (a.r === b.r) g.arc(dial.x, dial.y, a.r * dial.zoom, a.a + (b.a - a.a) * low, a.a + (b.a - a.a) * high, b.a < a.a);
    else {
      const tip = spot(dial, a.r + (b.r - a.r) * high, a.a);
      g.lineTo(tip.x, tip.y);
    }
  }
}

/** Draws a part of a way as a fine line with square corners. */
export function line(g: Brush, dial: Dial, way: Way, from: number, to: number, width: number, color: string): void {
  if (to <= from) return;
  g.beginPath();
  traceWay(g, dial, way, from, to);
  g.lineWidth = width;
  g.lineCap = "butt";
  g.lineJoin = "miter";
  g.strokeStyle = color;
  g.stroke();
}

/** Draws an arc. `width` is in pixels of the canvas, for lines that keep their weight. */
export function curve(g: Brush, dial: Dial, r: number, from: number, to: number, width: number, color: string): void {
  if (to <= from || r <= 0 || width <= 0) return;
  g.beginPath();
  g.arc(dial.x, dial.y, r * dial.zoom, from, Math.min(to, from + TURN));
  g.lineWidth = width;
  g.lineCap = "butt";
  g.strokeStyle = color;
  g.stroke();
}

/** Outlines a plate: a piece of a ring between two distances and two directions, with straight ends. */
export function piece(g: Brush, dial: Dial, inner: number, outer: number, from: number, to: number): void {
  if (to <= from || outer <= inner) return;
  const start = spot(dial, inner, from);
  g.moveTo(start.x, start.y);
  g.arc(dial.x, dial.y, inner * dial.zoom, from, to);
  g.arc(dial.x, dial.y, outer * dial.zoom, to, from, true);
  g.closePath();
}

/** Adds a straight cut along the radius to the current path. */
export function cut(g: Brush, dial: Dial, a: number, from: number, to: number): void {
  const [cos, sin] = [Math.cos(a) * dial.zoom, Math.sin(a) * dial.zoom];
  g.moveTo(dial.x + cos * from, dial.y + sin * from);
  g.lineTo(dial.x + cos * to, dial.y + sin * to);
}
