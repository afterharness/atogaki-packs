import { clamp, type Point } from "@atogaki/stage";
import { Track } from "./geometry.js";
import type { Hub, Line, TransitMap } from "./map.js";
import { STAND } from "./shapes.js";

/** How trains get from one place to another: always on the tracks, and by the shortest way. */

/** A place on a line. */
export interface Berth {
  line: Line;
  s: number;
}

/** A stretch of one line that a train runs along. On a loop, its end can be beyond the end of the line. */
export interface Ride {
  line: Line;
  from: number;
  to: number;
}

/**
 * A part of a trip without a change of direction. The track reaches further
 * than the trip on both sides, as half of the train is ahead of its middle.
 */
export interface Leg {
  track: Track;
  long: number;
}

/** Track beyond both ends of a leg. */
export const SPARE = 70;

/** The points between two distances on a line. On a loop, it goes on at the beginning when it has come to the end. */
export function stretchOf({ track, closed }: Line, from: number, to: number): Point[] {
  if (!closed) return track.slice(from, to);
  const [low, high] = [Math.min(from, to), Math.max(from, to)];
  const points: Point[] = [];
  for (let round = Math.floor(low / track.length); round * track.length < high; round++) {
    const start = round * track.length;
    points.push(...track.slice(Math.max(low - start, 0), Math.min(high - start, track.length)));
  }
  if (points.length === 0) points.push(placeOf({ track, closed }, low));
  return from <= to ? points : points.reverse();
}

/** The point at a distance, which may be beyond the end of a loop. */
export function placeOf({ track, closed }: Pick<Line, "track" | "closed">, s: number): Point {
  return track.spot(closed ? ((s % track.length) + track.length) % track.length : s);
}

/** The shorter of the two ways around a loop, as the distance at which it ends. */
function nearer({ track, closed }: Line, from: number, to: number): number {
  if (!closed) return to;
  return [to - track.length, to, to + track.length].reduce((best, s) => (Math.abs(s - from) < Math.abs(best - from) ? s : best));
}

/** The way with the least distance from one place to another, as rides with a change between each two of them. */
export function routeOf(map: TransitMap, from: Berth, to: Berth): Ride[] {
  interface Visit { cost: number; rides: Ride[]; hub: Hub; line: Line; s: number }
  const open: Visit[] = [];
  const done = new Set<string>();
  const key = (hub: Hub, line: Line) => `${map.hubs.indexOf(hub)} ${line.index}`;
  let best: { cost: number; rides: Ride[] } | undefined;
  const board = (line: Line, s: number, cost: number, rides: Ride[]) => {
    if (line === to.line) {
      const end = nearer(line, s, to.s);
      const total = cost + Math.abs(end - s);
      if (!best || total < best.cost) best = { cost: total, rides: [...rides, { line, from: s, to: end }] };
    }
    for (const hub of map.hubs) {
      const call = hub.calls.find((item) => item.line === line);
      if (!call || done.has(key(hub, line))) continue;
      const end = nearer(line, s, call.s);
      open.push({ cost: cost + Math.abs(end - s), rides: [...rides, { line, from: s, to: end }], hub, line, s: call.s });
    }
  };
  board(from.line, from.s, 0, []);
  while (open.length > 0) {
    open.sort((a, b) => b.cost - a.cost);
    const { cost, rides, hub, line } = open.pop() as Visit;
    if (best && cost >= best.cost) break;
    if (done.has(key(hub, line))) continue;
    done.add(key(hub, line));
    const here = hub.calls.find((call) => call.line === line);
    for (const call of hub.calls) {
      // Changing takes a while, so a direct line is better than one that is hardly shorter.
      if (call.line !== line && !done.has(key(hub, call.line))) board(call.line, call.s, cost + 40 + Math.abs(call.y - (here?.y ?? 0)), rides);
    }
  }
  return best?.rides ?? [{ line: to.line, from: to.s, to: to.s }];
}

/** Direction of a ride along its line. One that goes nowhere has none. */
const wayOf = ({ from, to }: Ride): number => Math.sign(Math.round((to - from) * 10));

/** Whether something on a line moves to the right or to the left at a distance. */
const heading = (line: Line, s: number, way: number): number => Math.sign(placeOf(line, s + way * 3).x - placeOf(line, s - way * 3).x);

/** Collects the points of a leg, and the track beyond its ends. */
function legOf(before: Point[], points: Point[], after: Point[]): Leg {
  const clean = (list: Point[]) => list.filter((point, index) => index === 0 || Math.hypot(point.x - (list[index - 1] as Point).x, point.y - (list[index - 1] as Point).y) > 0.05);
  const long = new Track(clean(points)).length;
  return { track: new Track(clean([...before, ...points, ...after])), long };
}

/**
 * Turns rides into legs that a train can run along.
 *
 * Where it goes on in the same direction on another line, it slides over at
 * 45 degrees around the interchange. Where it has to go back, it stands still
 * in the interchange first, and changes once all of it has left that again.
 */
export function legsOf(rides: Ride[]): Leg[] {
  const legs: Leg[] = [];
  const moving = rides.filter((ride, index) => wayOf(ride) !== 0 || index === 0 || index === rides.length - 1);
  const first = moving[0] as Ride;
  let way = wayOf(first) || 1;
  let before = stretchOf(first.line, first.from - way * SPARE, first.from);
  let points: Point[] = [placeOf(first.line, first.from)];
  let at = first.from;
  for (const [index, ride] of moving.entries()) {
    const next = moving[index + 1];
    const own = wayOf(ride) || way;
    if (!next) {
      if (wayOf(ride) !== 0) points.push(...stretchOf(ride.line, at, ride.to));
      legs.push(legOf(before, points, stretchOf(ride.line, ride.to, ride.to + own * SPARE)));
      break;
    }
    const [a, b] = [placeOf(ride.line, ride.to), placeOf(next.line, next.from)];
    const shift = Math.abs(b.y - a.y);
    const out = wayOf(next);
    const [into, onto] = [wayOf(ride) === 0 ? 0 : heading(ride.line, ride.to, own), out === 0 ? 0 : heading(next.line, next.from, out)];
    if (out === 0) {
      // It ends on the other line, right here, so it changes before the interchange.
      const start = Math.min(STAND + shift, Math.abs(ride.to - at));
      points.push(...stretchOf(ride.line, at, ride.to - own * start), { x: b.x - into * Math.max(0, start - shift), y: b.y }, b);
      const on = heading(next.line, next.from, 1) === into ? 1 : -1;
      legs.push(legOf(before, points, stretchOf(next.line, next.from, next.from + on * SPARE)));
      break;
    }
    if (into === onto) {
      const start = Math.min(shift / 2, Math.abs(ride.to - at));
      const end = next.from + out * Math.min(shift - start, Math.abs(next.to - next.from));
      points.push(...stretchOf(ride.line, at, ride.to - own * start), placeOf(next.line, end));
      at = end;
    } else {
      if (wayOf(ride) !== 0) {
        points.push(...stretchOf(ride.line, at, ride.to));
        legs.push(legOf(before, points, stretchOf(ride.line, ride.to, ride.to + own * SPARE)));
        before = stretchOf(ride.line, ride.to + own * SPARE, ride.to);
      } else {
        const back = heading(ride.line, ride.to, 1) === onto ? -1 : 1;
        before = stretchOf(ride.line, ride.to + back * SPARE, ride.to);
      }
      const end = next.from + out * Math.min(STAND + shift, Math.abs(next.to - next.from));
      points = [a, { x: a.x + onto * STAND, y: a.y }, placeOf(next.line, end)];
      at = end;
    }
    way = out;
  }
  return legs;
}

/** How a train gets under way, runs evenly, and brakes: the share of its way after a share of its time. */
export function pace(k: number): number {
  const [share, edge] = [clamp(k), 0.32];
  const top = 1 / (1 - edge);
  if (share < edge) return (top * share * share) / (2 * edge);
  if (share > 1 - edge) return 1 - (top * (1 - share) ** 2) / (2 * edge);
  return top * (share - edge / 2);
}
