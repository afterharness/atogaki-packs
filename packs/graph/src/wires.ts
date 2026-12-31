import { clamp, fade, glow, middle, type Box, type Brush, type FileState, type Point, type Scene } from "@atogaki/stage";
import { Network } from "./network.js";

/** A connection on screen, seen from `a`. */
export interface Wire {
  a: FileState;
  b: FileState;
  /** Its two ends, and the point that bends it. */
  from: Point;
  bow: Point;
  to: Point;
  /** How far it has grown from `a` to `b`. */
  reach: number;
}

const wire = (a: FileState, b: FileState, bend: number, reach: number): Wire => {
  const [from, to] = [middle(a.view), middle(b.view)];
  return { a, b, from, to, reach, bow: { x: (from.x + to.x) / 2 - (to.y - from.y) * bend, y: (from.y + to.y) / 2 + (to.x - from.x) * bend } };
};

/** The same wire, seen from its other end. */
const flip = ({ a, b, from, bow, to, reach }: Wire): Wire => ({ a: b, b: a, from: to, bow, to: from, reach });

/**
 * All connections of a moment. In the world of this pack they are those of
 * its network. The animations also work in other worlds, which have none, so
 * there every file is connected to the closest one before it.
 */
export function wires(scene: Scene): Wire[] {
  if (scene.course instanceof Network) {
    const network = scene.course;
    return network.links.flatMap((link) => {
      const [a, b] = [scene.file(link.a), scene.file(link.b)];
      if (!a || !b || Math.min(a.born, b.born) < 0.5) return [];
      const reach = network.reach(link, scene.t);
      return reach > 0 ? [wire(a, b, link.bend, reach)] : [];
    });
  }
  const files = scene.files.filter((file) => file.born > 0.5);
  return files.slice(1).map((file, index) => {
    const at = middle(file.view);
    const far = (other: FileState) => Math.hypot(middle(other.view).x - at.x, middle(other.view).y - at.y);
    const near = files.slice(0, index + 1).reduce((best, other) => (far(other) < far(best) ? other : best));
    return wire(near, file, index % 2 ? 0.1 : -0.1, 1);
  });
}

/** The connections of one file, all seen from it. */
export const wiresOf = (scene: Scene, file: FileState): Wire[] =>
  wires(scene).filter(({ a, b, reach }) => reach >= 1 && (a.path === file.path || b.path === file.path)).map((item) => (item.a.path === file.path ? item : flip(item)));

/** A point on a wire, `k` of the way. */
export function on({ from, bow, to }: Wire, k: number): Point {
  const [u, v, w] = [(1 - k) ** 2, 2 * k * (1 - k), k * k];
  return { x: from.x * u + bow.x * v + to.x * w, y: from.y * u + bow.y * v + to.y * w };
}

/** Adds the part of a wire between two shares of its length to the current path. */
export function trace(g: Brush, item: Wire, start = 0, end = 1): void {
  const [a, b] = [clamp(start), clamp(end)];
  if (b <= a) return;
  const [first, last] = [on(item, a), on(item, b)];
  const { from, bow, to } = item;
  // The bend of a part of the curve, by splitting it at both ends.
  const mid = (key: "x" | "y") => (1 - a) * (1 - b) * from[key] + ((1 - a) * b + a * (1 - b)) * bow[key] + a * b * to[key];
  g.moveTo(first.x, first.y);
  g.quadraticCurveTo(mid("x"), mid("y"), last.x, last.y);
}

/** Draws a part of a wire. Widths are those for one wire alone, and come out finer as there are many. */
export function strand(g: Brush, item: Wire, start: number, end: number, width: number, color: string): void {
  if (end <= start) return;
  g.beginPath();
  trace(g, item, start, end);
  g.lineWidth = width * 0.62;
  g.lineCap = "round";
  g.strokeStyle = color;
  g.stroke();
}

/** A packet of light on its way along a wire, with a tail behind it. */
export function packet(g: Brush, item: Wire, k: number, size: number, color: string, alpha = 1): void {
  if (k <= 0 || k >= 1 || alpha <= 0) return;
  for (let back = 3; back > 0; back--) strand(g, item, k - back * 0.09, k, size * (1.1 - back * 0.25), fade(color, alpha * (0.6 - back * 0.13)));
  const at = on(item, k);
  glow(g, at, size * 3.2, color, alpha * 0.9);
  dot(g, at, size * 0.6, fade("#ffffff", alpha));
}

export function dot(g: Brush, at: Point, radius: number, color: string): void {
  if (radius <= 0) return;
  g.beginPath();
  g.arc(at.x, at.y, radius, 0, Math.PI * 2);
  g.fillStyle = color;
  g.fill();
}

/** How large the node of a file is on screen, whatever shape it has in the world it is in. */
export const sizeOf = ({ view }: { view: Box }): number => clamp(Math.min(view.w, view.h) / 2, 10, 90);

/** Adds a closed shape with a number of corners to the current path. Fewer than three make a circle. */
export function shape(g: Brush, at: Point, radius: number, corners: number, turn = 0): void {
  if (corners < 3) {
    g.moveTo(at.x + radius, at.y);
    g.arc(at.x, at.y, radius, 0, Math.PI * 2);
    return;
  }
  for (let corner = 0; corner <= corners; corner++) {
    const angle = turn - Math.PI / 2 + (corner / corners) * Math.PI * 2;
    const point = { x: at.x + Math.cos(angle) * radius, y: at.y + Math.sin(angle) * radius };
    corner === 0 ? g.moveTo(point.x, point.y) : g.lineTo(point.x, point.y);
  }
}

/** The file closest to a point, which is where waves through the network start. */
export function closest(scene: Scene, at: Point): FileState | undefined {
  const files = scene.files.filter((file) => file.born > 0.5);
  const far = ({ view }: FileState) => Math.hypot(middle(view).x - at.x, middle(view).y - at.y);
  return files.reduce<FileState | undefined>((best, file) => (best && far(best) <= far(file) ? best : file), undefined);
}

/** The way a wave spreads: how many links each file is away from where it starts, and over which wires it gets there. */
export interface Wave {
  steps: Map<string, number>;
  wires: { wire: Wire; step: number }[];
  /** The most links that any file is away. */
  far: number;
}

/** Works out how a wave runs from some files through the whole network. */
export function wave(scene: Scene, from: (FileState | undefined)[]): Wave {
  const steps = new Map<string, number>();
  const paths: Wave["wires"] = [];
  const all = wires(scene).filter(({ reach }) => reach >= 1);
  let edge = from.filter((file) => file !== undefined);
  for (const file of edge) steps.set(file.path, 0);
  for (let step = 0; edge.length > 0; step++) {
    const next: FileState[] = [];
    for (const file of edge) {
      for (const item of all) {
        if (item.a.path !== file.path && item.b.path !== file.path) continue;
        const own = item.a.path === file.path ? item : flip(item);
        const known = steps.get(own.b.path);
        if (known !== undefined && known <= step) continue;
        paths.push({ wire: own, step });
        if (known !== undefined) continue;
        steps.set(own.b.path, step + 1);
        next.push(own.b);
      }
    }
    edge = next;
  }
  return { steps, wires: paths, far: Math.max(1, ...steps.values()) };
}

/** The wires from one file to another, over as few links as possible. */
export function way(scene: Scene, from: FileState, to: FileState): Wire[] {
  const { wires: all, steps } = wave(scene, [from]);
  const found: Wire[] = [];
  let here = to.path;
  while (here !== from.path) {
    const step = steps.get(here);
    const last = all.find(({ wire: item, step: at }) => item.b.path === here && at + 1 === step);
    if (!last) return [];
    found.unshift(last.wire);
    here = last.wire.a.path;
  }
  return found;
}
