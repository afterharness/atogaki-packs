import { clamp, type Box, type Point, type Rng } from "@atogaki/stage";
import { rounded } from "./geometry.js";
import type { TransitMap } from "./map.js";
import { NAME, wide } from "./names.js";

/** Water and a park behind the network, which make it the map of a place. */
export interface Land {
  /** The middle of the river. It comes from beyond the map and leaves it again. */
  river: Point[];
  park?: Box;
}

/** How far the river goes on beyond the map, so that its ends are never seen. */
const BEYOND = 4000;

/** Distance from a point to the closest thing on the map. */
function clearance(map: TransitMap, river: Point[], { x, y }: Point): number {
  const toBox = (box: Box) => Math.hypot(Math.max(box.x - x, 0, x - box.x - box.w), Math.max(box.y - y, 0, y - box.y - box.h));
  let least = Infinity;
  for (const station of map.stations.values()) {
    const long = wide(station.rows);
    least = Math.min(least, toBox(station.level ? { x: station.x - long / 2, y: station.y - 20, w: long, h: 70 } : { x: station.x - 40, y: station.y - 16, w: 40 + NAME + long, h: 32 }));
  }
  for (const line of map.lines) {
    for (const plate of line.plates) least = Math.min(least, toBox(plate));
    const at = line.track.spot(line.track.nearest({ x, y }));
    least = Math.min(least, Math.hypot(at.x - x, at.y - y) - 8);
  }
  for (const point of river) least = Math.min(least, Math.hypot(point.x - x, point.y - y) - 55);
  return least;
}

/** Lets a river cross the map on a diagonal, and lays out a park where there is the most room for one. */
export function landOf(map: TransitMap, rng: Rng): Land {
  const { x, y, w, h } = map.bounds;
  const [falls, shift] = [rng() < 0.5, rng.between(-0.16, 0.16)];
  const [from, to] = falls ? [y + h * 0.06, y + h * 0.94] : [y + h * 0.94, y + h * 0.06];
  const [middle, half] = [x + w * (0.5 + shift), Math.abs(to - from) / 2];
  const river = rounded([{ x: x - BEYOND, y: from, r: 0 }, { x: middle - half, y: from, r: 110 }, { x: middle + half, y: to, r: 110 }, { x: x + w + BEYOND, y: to, r: 0 }]);
  // The river as points that are close to each other, to measure the distance to it.
  const dense = river.slice(1).flatMap((b, index) => {
    const a = river[index] as Point;
    return Array.from({ length: 24 }, (_, at) => ({ x: clamp(a.x, x - 200, x + w + 200) + (clamp(b.x, x - 200, x + w + 200) - clamp(a.x, x - 200, x + w + 200)) * (at / 24), y: a.y + (b.y - a.y) * (at / 24) }));
  });
  let best = { room: 0, x: 0, y: 0 };
  for (let column = 0; column <= 24; column++) {
    for (let row = 0; row <= 14; row++) {
      const at = { x: x + (w * column) / 24, y: y + (h * row) / 14 };
      // All of it is in the picture, so that it is not taken for a piece of something larger.
      const edge = Math.min(at.x - x, x + w - at.x, at.y - y, y + h - at.y) * 1.3;
      const room = Math.min(clearance(map, dense, at), edge, 130);
      if (room > best.room + 1) best = { room, ...at };
    }
  }
  const side = best.room * 0.72;
  return { river, ...(side > 34 ? { park: { x: best.x - side, y: best.y - side, w: side * 2, h: side * 2 } } : {}) };
}
