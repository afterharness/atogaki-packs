import { clamp, createRng, easeOut, type Brush, type Point, type Rng } from "@atogaki/stage";

/**
 * What files look like: eight kinds of growth, one for each folder.
 *
 * Nothing here is scaled up when a file gets longer. Every growth is planned
 * once at its largest, as a list of parts that know how far from the root they
 * begin. `reach` then tells how far it has got, so a longer file has longer
 * branches, more of them, and a thicker stem, and a change of a few lines
 * moves only the tips.
 */

/** The height that no growth gets past, in world units. */
export const TALLEST = 196;

/** The height of a growth. It rises ever slower, so that a long file stays in the picture and still grows with every edit. */
export const heightOf = (lines: number): number => 20 + (TALLEST - 20) * (1 - Math.exp(-Math.sqrt(Math.max(0, lines)) / 8));

/** Which of its three colors a part has: what lies behind, the body, or the living tips. */
export type Tone = "shade" | "body" | "tint";

/** How a growth looks at one moment, worked out by the world from the state of its file. */
export interface Look {
  /** How high it has grown, in world units. */
  reach: number;
  /** The time, for the sway of the water. */
  t: number;
  /** How far its polyps are open, from 0 to 1. */
  open: number;
  /** Whether it is only a silhouette, which needs no parts that nobody could tell from others. */
  plain: boolean;
  /** How far its tips hang down, from 0 to 1, at a share of its height. */
  droop(share: number): number;
  color(tone: Tone, share: number): string;
}

/** One part of a growth, as a straight piece of a branch. */
interface Limb {
  from: Point;
  to: Point;
  /** How far along the branches it begins, and its length. */
  at: number;
  long: number;
  /** How well its branch grows, compared with the best one. */
  vigor: number;
  back: boolean;
  /** Whether nothing grows out of its end. */
  last: boolean;
}

/** One growth, planned at its largest. */
export interface Plant {
  kind: number;
  /** Sets its sway apart from that of its neighbors. */
  phase: number;
  limbs: Limb[];
  /** Random numbers from 0 to 1, for parts that are not limbs. */
  chance: number[];
}

/**
 * Draws with the bend of the water, and collects lines of one color and width
 * into one stroke, as a reef has thousands of them. Without a brush it only
 * finds out where the tips are.
 */
class Pen {
  readonly tips: Point[] = [];
  private lines = new Map<string, { color: string; width: number; points: number[] }>();

  constructor(private readonly g: Brush | null, readonly look: Look, private readonly phase: number, private readonly loose: number) {}

  /** Where a point of the growth is right now: moved by the water, and hanging down if it is sick. */
  bend(x: number, y: number, extra = 0): Point {
    const high = Math.max(0, -y) / TALLEST;
    const sway = Math.sin(this.look.t * 0.9 + this.phase + high * 2.2 + extra) * (this.loose * high ** 1.4);
    const droop = this.look.droop(clamp(-y / this.look.reach)) * high ** 1.2;
    return { x: x + sway + Math.sign(x || 0.5) * droop * 20, y: y + droop * 46 };
  }

  line(a: Point, b: Point, width: number, tone: Tone, share: number): void {
    const color = this.look.color(tone, share);
    const wide = Math.round(width * 2) / 2;
    const key = `${color} ${wide}`;
    const own = this.lines.get(key) ?? { color, width: wide, points: [] };
    own.points.push(a.x, a.y, b.x, b.y);
    this.lines.set(key, own);
  }

  /** Puts the lines so far on the picture, so that what comes next lies on top. */
  flush(): void {
    const { g } = this;
    if (g) {
      g.lineCap = "round";
      g.lineJoin = "round";
      for (const { color, width, points } of this.lines.values()) {
        g.beginPath();
        for (let at = 0; at < points.length; at += 4) {
          g.moveTo(points[at] as number, points[at + 1] as number);
          g.lineTo(points[at + 2] as number, points[at + 3] as number);
        }
        g.lineWidth = width;
        g.strokeStyle = color;
        g.stroke();
      }
    }
    this.lines.clear();
  }

  /** A closed shape through points, rounded between them. */
  blob(points: Point[], tone: Tone, share: number, edge?: number): void {
    const { g } = this;
    if (!g || points.length < 3) return;
    g.beginPath();
    for (const [index, point] of points.entries()) {
      const next = points[(index + 1) % points.length] as Point;
      const half = { x: (point.x + next.x) / 2, y: (point.y + next.y) / 2 };
      if (index === 0) {
        const last = points.at(-1) as Point;
        g.moveTo((last.x + point.x) / 2, (last.y + point.y) / 2);
      }
      g.quadraticCurveTo(point.x, point.y, half.x, half.y);
    }
    g.fillStyle = this.look.color(tone, share);
    g.fill();
    if (edge === undefined) return;
    g.lineWidth = edge;
    g.strokeStyle = this.look.color("tint", share);
    g.stroke();
  }

  dot(at: Point, size: number, tone: Tone, share: number, wide = 1): void {
    const { g } = this;
    if (!g || size <= 0) return;
    g.beginPath();
    g.ellipse(at.x, at.y, size * wide, size, 0, 0, Math.PI * 2);
    g.fillStyle = this.look.color(tone, share);
    g.fill();
  }

  tip(at: Point): void {
    this.tips.push(at);
  }
}

const polar = (from: Point, angle: number, far: number, slim = 1): Point => ({ x: from.x + Math.sin(angle) * far * slim, y: from.y - Math.cos(angle) * far });

/** Lets a branch grow, and others out of it, until it is as long as it may get. */
function branch(limbs: Limb[], rng: Rng, from: Point, aim: number, at: number, most: number, vigor: number, back: boolean, depth: number, cap: number): void {
  let [here, angle, gone] = [from, aim, at];
  while (gone < most && limbs.length < cap) {
    const long = Math.min(rng.between(17, 27), Math.max(8, most - gone));
    // It grows towards the light, and never in a straight line.
    angle = angle * 0.86 + rng.between(-0.24, 0.24);
    const to = polar(here, angle, long, 0.9);
    const ends = gone + long >= most - 1;
    limbs.push({ from: here, to, at: gone, long, vigor, back, last: ends });
    const [splits, side, room, leans] = [rng(), rng() < 0.5 ? -1 : 1, rng.between(26, 78), rng.between(0.5, 0.95)];
    if (!ends && depth < 3 && splits < 0.74) branch(limbs, rng, to, angle + side * leans, gone + long, Math.min(most, gone + long + room), vigor, back, depth + 1, cap);
    [here, gone] = [to, gone + long];
  }
}

/** Stems that start together and fork again and again, like antlers. */
function antlers(rng: Rng): Limb[] {
  const limbs: Limb[] = [];
  const stems = 5;
  for (let index = 0; index < stems; index++) {
    const angle = ((index + 0.5) / stems - 0.5) * 1.75 + rng.between(-0.12, 0.12);
    const vigor = 1 - 0.3 * Math.abs(angle) ** 1.5;
    branch(limbs, rng, { x: angle * 9, y: 0 }, angle, rng.between(0, 10), TALLEST * 1.04, vigor, index % 2 === 1, 0, limbs.length + 19);
  }
  return limbs;
}

/**
 * A flat fan that fills its outline: rings of points, each of which hangs on
 * the closest one further in, as the veins of a leaf do.
 */
function fan(rng: Rng): Limb[] {
  const limbs: Limb[] = [];
  const wide = 1.02;
  const ringGap = 17.5;
  let inner: { at: Point; angle: number; path: number }[] = [{ at: { x: 0, y: -14 }, angle: 0, path: 14 }];
  limbs.push({ from: { x: 0, y: 0 }, to: { x: 0, y: -14 }, at: 0, long: 14, vigor: 1, back: false, last: false });
  for (let far = 14 + ringGap; far < TALLEST; far += ringGap) {
    const count = Math.max(3, Math.round((2 * wide * far) / 20));
    const outer = Array.from({ length: count }, (_, index) => {
      const angle = ((index + 0.5) / count - 0.5) * 2 * wide + rng.between(-0.3, 0.3) / count;
      const at = polar({ x: 0, y: 0 }, angle, far * rng.between(0.97, 1.03), 0.62);
      const root = inner.reduce((best, other) => (Math.abs(other.angle - angle) < Math.abs(best.angle - angle) ? other : best));
      limbs.push({ from: root.at, to: at, at: root.path, long: ringGap, vigor: 1 - 0.2 * (angle / wide) ** 2, back: false, last: far + ringGap >= TALLEST });
      return { at, angle, path: root.path + ringGap };
    });
    inner = outer;
  }
  return limbs;
}

/** How thick a limb is: the more has grown beyond it, the more it has to carry. */
const girth = (beyond: number, least: number, most: number) => Math.min(most, least + Math.max(0, beyond) * (most / 190));

/** Draws limbs as far as they have grown, those at the back first. */
function limbs(pen: Pen, plant: Plant, least: number, most: number, tipSize: number): void {
  const { look } = pen;
  for (const back of [true, false]) {
    const ends: { at: Point; share: number }[] = [];
    for (const limb of plant.limbs) {
      if (limb.back !== back) continue;
      const beyond = look.reach * limb.vigor - limb.at;
      if (beyond <= 0) continue;
      const k = clamp(beyond / limb.long);
      const [x, y] = [limb.from.x + (limb.to.x - limb.from.x) * k, limb.from.y + (limb.to.y - limb.from.y) * k];
      const [a, b] = [pen.bend(limb.from.x, limb.from.y), pen.bend(x, y)];
      const share = clamp(limb.at / look.reach);
      const width = girth(beyond, least, most);
      pen.line(a, b, width, back ? "shade" : "body", share);
      if (k < 1 || limb.last) ends.push({ at: b, share });
    }
    pen.flush();
    if (look.plain) continue;
    for (const { at, share } of ends) {
      pen.line(at, at, tipSize * (0.8 + 0.5 * look.open), back ? "body" : "tint", share);
      pen.tip(at);
    }
    pen.flush();
  }
}

/** A bundle of tubes, open at the top. */
function tubes(pen: Pen, { chance }: Plant): void {
  const { look } = pen;
  const order = [1, 4, 0, 3, 2];
  for (const [nth, index] of order.entries()) {
    const own = (salt: number) => chance[index * 5 + salt] as number;
    const beyond = look.reach - [0, 26, 52, 84, 112][(index + 2) % 5]! * (0.8 + 0.3 * own(0));
    if (beyond <= 4) continue;
    const high = Math.max(6, beyond * (index === 2 ? 1 : 0.94));
    const wide = (11 + 9 * own(1)) * (0.45 + 0.55 * clamp(high / 90));
    const x = (index - 2) * 17 + (own(2) - 0.5) * 7;
    const lean = (index - 2) * 0.09 + (own(3) - 0.5) * 0.1;
    const back = nth < 2;
    const at = (y: number, side: number) => {
      // Narrow at the foot, and a little bulged below the rim.
      const swell = 0.72 + 0.28 * Math.sin(Math.min(1, y / high) * 2.4);
      return pen.bend(x + lean * y + side * wide * swell, -y);
    };
    const levels = [0, 0.25, 0.5, 0.75, 1].map((share) => share * high);
    pen.blob([...levels.map((y) => at(y, -1)), ...levels.toReversed().map((y) => at(y, 1))], back ? "shade" : "body", 0.5);
    for (const share of [0.34, 0.6]) if (high > 50) pen.line(at(high * share, -0.55), at(high * share - 3, 0.35), 2, back ? "body" : "shade", share);
    pen.flush();
    const rim = at(high * 0.97, 0);
    pen.dot(rim, wide * 0.36, back ? "body" : "tint", 1, 2.7);
    pen.dot({ x: rim.x, y: rim.y + 1 }, wide * 0.2, "shade", 1, 3.2);
    for (const side of [-0.86, 0.8]) pen.tip(at(high * 0.97, side));
  }
}

/** Thin stalks, each with a crown of feathers that opens when there is light. */
function feathers(pen: Pen, { chance }: Plant): void {
  const { look } = pen;
  for (let index = 0; index < 7; index++) {
    const own = (salt: number) => chance[index * 5 + salt] as number;
    const place = [0, -1, 1, -2, 2, -3, 3][index] as number;
    const beyond = look.reach * (1 - 0.1 * Math.abs(place)) - index * 15;
    if (beyond <= 5) continue;
    const high = beyond * (0.8 + 0.2 * own(0));
    const foot = place * 9;
    const lean = place * 0.17 + (own(1) - 0.5) * 0.16;
    const back = index % 2 === 1;
    const at = (share: number) => pen.bend(foot + Math.sin(share * 1.5) * lean * high * 0.8, -share * (high - 12), own(2) * 2);
    for (let step = 0; step < 5; step++) pen.line(at(step / 5), at((step + 1) / 5), 5.5 - step * 0.5, "shade", step / 5);
    pen.flush();
    const top = at(1);
    const size = (9 + 13 * clamp(high / 80)) * (0.62 + 0.38 * look.open);
    const spread = 0.75 + 0.62 * look.open;
    if (look.plain) {
      const rim = Array.from({ length: 9 }, (_, step) => polar(top, (step / 4 - 1) * (spread + 0.3), size * (step % 2 ? 1.05 : 0.9)));
      pen.blob([{ x: top.x, y: top.y + 3 }, ...rim], "body", 1);
      continue;
    }
    const plumes = 11;
    for (const layer of [0, 1]) {
      for (let plume = 0; plume < plumes; plume++) {
        const angle = (((plume + layer * 0.5) / (plumes - 1)) * 2 - 1) * spread + lean * 0.5;
        const far = size * (layer ? 0.66 : 1.06) * (0.84 + 0.16 * Math.cos(angle * 1.3));
        const middle = polar(top, angle * 0.72, far * 0.6);
        const end = polar(top, angle * 1.14, far);
        pen.line(top, middle, layer ? 2 : 2.5, layer && !back ? "tint" : back ? "shade" : "body", 1);
        pen.line(middle, end, layer ? 2 : 2.5, layer && !back ? "tint" : "body", 1);
      }
    }
    pen.flush();
    pen.dot(top, 3.6, "tint", 1);
    pen.tip(top);
  }
}

/** Plates on a stem, each wider than the one above would need, as they all want light. */
function plates(pen: Pen, { chance }: Plant): void {
  const { look } = pen;
  const levels = [24, 54, 86, 120, 156, 190];
  const crown = Math.max(8, look.reach - 6);
  const foot = (y: number) => pen.bend(Math.sin(y / 46 + (chance[0] as number) * 6) * 5, -y);
  for (let y = 0; y < crown - 4; y += 12) pen.line(foot(y), foot(Math.min(crown - 4, y + 12)), girth(crown - y, 5, 17), "shade", y / look.reach);
  pen.flush();
  for (const [index, level] of levels.entries()) {
    const own = (salt: number) => chance[index * 4 + salt] as number;
    const y = Math.min(level, crown);
    const beyond = look.reach - (index === 0 ? 0 : level - 14);
    if (beyond <= 2) break;
    const wide = (38 + 26 * own(0)) * easeOut((beyond - 2) / 90) * (1 - 0.05 * index);
    const aside = (index % 2 ? 1 : -1) * (8 + 14 * own(1)) * clamp(beyond / 60) * (index === 0 ? 0.3 : 1);
    const middle = foot(y).x + aside;
    const thick = clamp(beyond / 24);
    const at = (x: number, down: number) => pen.bend(middle + x * wide, -y + down * thick + 3 * x * (own(2) - 0.5));
    pen.blob([at(-1.04, 1), at(-0.9, -5), at(-0.3, -7), at(0.3, -7), at(0.9, -5), at(1.04, 1), at(0.55, 8), at(0, 14), at(-0.55, 8)], "body", y / look.reach);
    pen.line(at(-0.86, -2), at(-0.28, -4), 3, "tint", y / look.reach);
    pen.line(at(-0.28, -4), at(0.28, -4), 3, "tint", y / look.reach);
    pen.line(at(0.28, -4), at(0.86, -2), 3, "tint", y / look.reach);
    const nubs = 6;
    for (let nub = 0; nub <= nubs; nub++) {
      const x = (nub / nubs) * 2 - 1;
      const root = at(x * 0.88, -4);
      const end = { x: root.x, y: root.y - (3 + 5 * ((nub * 7 + index * 3) % 4) / 3) * (0.7 + 0.5 * look.open) * clamp(beyond / 34) };
      pen.line(root, end, 4, "tint", y / look.reach);
      if (nub % 2 === 0) pen.tip(end);
    }
    pen.flush();
  }
}

/** A soft column with arms that feel around in the water. */
function arms(pen: Pen, { chance }: Plant): void {
  const { look } = pen;
  const high = look.reach * 0.3;
  const wide = 10 + look.reach * 0.1;
  const count = 21;
  const body = (x: number, y: number) => pen.bend(x * wide, -y * high);
  for (const layer of [0, 1]) {
    for (let index = 0; index < count; index++) {
      const own = (salt: number) => chance[(index * 3 + layer * 17 + salt) % chance.length] as number;
      const beyond = look.reach - ((index * 8 + layer * 5) % count) * 3.2;
      if (beyond <= 4) continue;
      const aim = ((index + 0.5 * layer) / (count - 1) - 0.5) * 2.7;
      const long = beyond * (0.6 + 0.16 * own(0)) * (1 - 0.1 * Math.abs(aim)) * (layer ? 0.72 : 1) * (0.86 + 0.14 * look.open);
      const feel = Math.sin(look.t * 1.1 + own(1) * 6.3) * 0.16;
      const root = body(Math.sin(aim) * 0.9, 0.92 + 0.1 * Math.cos(aim));
      let here = root;
      const joints = look.plain ? 2 : 4;
      for (let step = 0; step < joints; step++) {
        const angle = aim * (0.74 - step * 0.07) + feel * (step + 1) * 0.5;
        const next = polar(here, angle, long / joints, 0.8);
        const drop = look.droop(1) * (step + 1) * 5;
        next.y += drop;
        pen.line(here, next, (layer ? 6 : 5.5) - step * 0.7, layer ? "body" : "shade", 0.4 + step * 0.15);
        here = next;
      }
      pen.line(here, here, layer ? 7 : 6, layer ? "tint" : "body", 1);
      if (layer && index % 2 === 0) pen.tip(here);
    }
    pen.flush();
  }
  pen.blob([body(-1.05, 0), body(-0.86, 0.5), body(-1, 1), body(0, 1.24), body(1, 1), body(0.86, 0.5), body(1.05, 0), body(0, -0.06)], "body", 0.2);
  for (const x of [-0.5, 0, 0.5]) pen.line(body(x, 0.14), body(x * 0.9, 0.78), 2, "shade", 0.1);
  pen.flush();
}

/** Ruffled leaves around one middle, the outer ones behind. */
function ruffles(pen: Pen, { chance }: Plant): void {
  const { look } = pen;
  const leaves = [-0.3, 0.34, -0.72, 0.76, 0.02, -0.5, 0.52, -1.02, 1.04, -0.16, 0.2];
  for (const [index, aim] of leaves.entries()) {
    const own = (salt: number) => chance[index * 4 + salt] as number;
    const behind = leaves.length - 1 - index;
    const beyond = look.reach - behind * 1.5 - [44, 62, 30, 38, 18, 14, 10, 6, 4, 2, 0][index]! * 0.4;
    const high = beyond * (1 - index * 0.058) * (0.95 + 0.1 * own(0)) * (1 - 0.14 * Math.abs(aim));
    if (high <= 6) continue;
    const spread = 0.3 + 0.12 * own(1);
    const at = (angle: number, far: number) => {
      const point = polar({ x: aim * 9, y: 2 }, angle, far, 0.66);
      return pen.bend(point.x, point.y);
    };
    const edge = Array.from({ length: 9 }, (_, step) => at(aim + (step / 4 - 1) * spread, high * (step % 2 ? 1.02 : 0.93) * (1 - 0.05 * Math.abs(step - 4))));
    pen.blob([at(aim, high * 0.04), at(aim - spread * 0.8, high * 0.45), ...edge, at(aim + spread * 0.8, high * 0.45)], index % 3 === 0 ? "shade" : "body", 0.5, 2.5);
    pen.line(at(aim, high * 0.2), at(aim, high * 0.72), 2, index % 3 === 0 ? "body" : "shade", 0.4);
    pen.flush();
    pen.tip(edge[4] as Point);
  }
}

/** Long strands with leaves on both sides, which the water moves most. */
function strands(pen: Pen, { chance }: Plant): void {
  const { look } = pen;
  for (const [nth, index] of [1, 3, 4, 2, 0].entries()) {
    const own = (salt: number) => chance[index * 6 + salt] as number;
    const beyond = look.reach * (1 - 0.05 * index) - [0, 20, 38, 60, 84][index]!;
    if (beyond <= 6) continue;
    const foot = [0, -15, 17, -30, 32][index] as number;
    const at = (y: number) => pen.bend(foot + Math.sin(y / 34 + own(0) * 6) * 4 + foot * 0.25 * (y / TALLEST), -y, own(1));
    const back = nth < 2;
    for (let y = 0; y < beyond; y += 14) pen.line(at(y), at(Math.min(beyond, y + 14)), 3.5, back ? "shade" : "body", y / look.reach);
    pen.flush();
    for (let y = 16, leaf = 0; y < beyond; y += 15, leaf++) {
      const side = leaf % 2 ? 1 : -1;
      const size = Math.min(1, (beyond - y) / 46) * (21 - 6 * (y / TALLEST));
      if (size < 2) continue;
      const root = at(y);
      const flap = Math.sin(look.t * 1.2 + y * 0.05 + own(2) * 6) * 0.14 + look.droop(y / look.reach) * 1.1;
      const angle = side * (0.92 + flap);
      const end = polar(root, angle, size);
      const [over, under] = [polar(root, angle - side * 0.55, size * 0.6), polar(root, angle + side * 0.5, size * 0.56)];
      pen.blob([root, over, end, under], back ? "shade" : leaf % 4 === 1 ? "tint" : "body", y / look.reach);
    }
    const top = at(beyond);
    pen.dot(top, 4, back ? "body" : "tint", 1);
    pen.tip(top);
    if (beyond > 70) pen.tip(at(beyond * 0.55));
  }
}

/** The kinds, each with how far the water moves it at the top. */
const KINDS: { loose: number; plan?: (rng: Rng) => Limb[]; draw(pen: Pen, plant: Plant): void }[] = [
  { loose: 3, plan: antlers, draw: (pen, plant) => limbs(pen, plant, 4, 13, 7) },
  { loose: 2.5, draw: tubes },
  { loose: 9, plan: fan, draw: (pen, plant) => limbs(pen, plant, 2, 7.5, 4.5) },
  { loose: 7, draw: feathers },
  { loose: 7, draw: arms },
  { loose: 15, draw: strands },
  { loose: 2, draw: plates },
  { loose: 3, draw: ruffles },
];

/** How many kinds there are. */
export const KIND_COUNT = KINDS.length;

/** Plans one growth. The same seed always gives the same one. */
export function sprout(kind: number, seed: number): Plant {
  const rng = createRng(seed, kind, 41);
  return { kind, phase: rng() * 6.3, limbs: KINDS[kind]?.plan?.(rng) ?? [], chance: Array.from({ length: 64 }, () => rng()) };
}

/** Draws a growth with its root at the origin, and returns where its tips are. Without a brush it only finds the tips. */
export function drawPlant(g: Brush | null, plant: Plant, look: Look): Point[] {
  const kind = KINDS[plant.kind] as (typeof KINDS)[number];
  const pen = new Pen(g, look, plant.phase, kind.loose);
  kind.draw(pen, plant);
  return pen.tips;
}
