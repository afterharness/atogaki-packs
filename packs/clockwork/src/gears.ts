import type { Point } from "@atogaki/stage";

/** The geometry of wheels: how large they are, what their teeth look like, and how two of them mesh. */

/**
 * The size of a tooth, in world units. All wheels of the movement share it,
 * since only teeth of one size can mesh: two wheels then turn together if
 * their centers are as far apart as both pitch radii.
 */
export const MODULE = 5;

/** How far a tooth reaches beyond the pitch circle, and how far the gap beside it goes below, in modules. */
export const TIP = 1;
export const ROOT = 1.25;

const FEWEST = 12;
const MOST = 60;

/** Teeth for a number of lines. Long files get more, but ever more slowly, so that they still fit the plate. */
export const teethFor = (lines: number): number => Math.round(FEWEST + (MOST - FEWEST) * (1 - Math.exp(-Math.max(0, lines) / 460)));

/** The circle on which a wheel rolls off its neighbors, in world units. */
export const pitchRadius = (teeth: number): number => (teeth * MODULE) / 2;

/**
 * Half the width of a tooth at the root and at the pitch circle, and the point
 * that pulls its flank into an arch, in modules. Teeth take up a little less
 * than half of the pitch, which is the play that real wheels need as well.
 */
const WIDE = { root: 0.86, pitch: 0.73, arch: { up: 0.74, half: 0.6 } };

/**
 * Half the width of a tooth at a height above the pitch circle, both in
 * modules. It follows the same curve that is drawn, and is what the tests
 * check the meshing with.
 */
export function halfWidth(height: number): number {
  if (height < -ROOT || height > TIP) return 0;
  if (height <= 0) return WIDE.pitch + ((WIDE.root - WIDE.pitch) * -height) / ROOT;
  // The flank is a curve from (0, pitch) over the arch to (TIP, 0).
  const [a, b] = [TIP - 2 * WIDE.arch.up, 2 * WIDE.arch.up];
  const k = Math.abs(a) < 1e-6 ? height / b : (-b + Math.sqrt(b * b + 4 * a * height)) / (2 * a);
  return WIDE.pitch * (1 - k) ** 2 + 2 * WIDE.arch.half * k * (1 - k);
}

/**
 * The phase that a wheel needs so that its teeth stand in the gaps of another
 * one. A tooth of the first that is a share of a pitch away from the line
 * between both centers needs the gap of the second at the same spot.
 *
 * @param angle direction from the first wheel to the second.
 */
export function meshing(teeth: number, phase: number, angle: number, otherTeeth: number): number {
  const share = ((angle - phase) * teeth) / (Math.PI * 2);
  return angle + Math.PI - ((0.5 - share) * Math.PI * 2) / otherTeeth;
}

/** What is cut of a wheel: all of it, or as many teeth as there are lines for. */
export interface Cut {
  teeth: number;
  phase: number;
  /** How many teeth there are already, counted from the first. A share of one is a tooth that is not as high yet. */
  cut?: number;
  /** A tooth that leans to the side, by a number of modules. */
  bent?: { tooth: number; by: number } | undefined;
}

/**
 * Adds the outline of a wheel to a path. Where no teeth are cut yet, it is a
 * plain disc that ends at the bottom of the gaps. That is why a wheel can sit
 * in a running train at any stage of its making: the teeth of its neighbors
 * pass over the place where its own will be.
 *
 * @param r pitch radius, in whatever unit the path is in.
 */
export function traceWheel(path: Path2D, at: Point, r: number, { teeth, phase, cut = teeth, bent }: Cut): void {
  const unit = (2 * r) / teeth;
  const root = r - ROOT * unit;
  const step = (Math.PI * 2) / teeth;
  const put = (far: number, angle: number): [number, number] => [at.x + Math.cos(angle) * far, at.y + Math.sin(angle) * far];
  for (let tooth = 0; tooth < teeth; tooth++) {
    const middle = phase + tooth * step;
    const grown = Math.min(1, Math.max(0, cut - tooth));
    if (grown <= 0.02) {
      if (tooth === 0) path.moveTo(...put(root, middle - step / 2));
      path.arc(at.x, at.y, root, middle - step / 2, middle + step / 2);
      continue;
    }
    traceTooth(path, at, r, unit, middle, grown, bent?.tooth === tooth ? bent.by : 0, tooth === 0);
  }
  path.closePath();
}

/** Adds one tooth to a path, from its left foot to its right one. `bend` pushes its tip to the side, in modules. */
export function traceTooth(path: Path2D, at: Point, r: number, unit: number, middle: number, grown = 1, bend = 0, first = true): void {
  const spot = (height: number, side: number): [number, number] => {
    const far = r + (-ROOT + (height + ROOT) * grown) * unit;
    const lean = bend * Math.max(0, (height + ROOT) / (TIP + ROOT)) ** 1.6;
    const angle = middle + ((side + lean) * unit) / r;
    return [at.x + Math.cos(angle) * far, at.y + Math.sin(angle) * far];
  };
  first ? path.moveTo(...spot(-ROOT, -WIDE.root)) : path.lineTo(...spot(-ROOT, -WIDE.root));
  path.lineTo(...spot(0, -WIDE.pitch));
  path.quadraticCurveTo(...spot(WIDE.arch.up, -WIDE.arch.half), ...spot(TIP, 0));
  path.quadraticCurveTo(...spot(WIDE.arch.up, WIDE.arch.half), ...spot(0, WIDE.pitch));
  path.lineTo(...spot(-ROOT, WIDE.root));
}

/** How the inside of a wheel is cut out. */
export interface Piercing {
  kind: "spokes" | "holes" | "curved" | "solid";
  count: number;
}

/** From the plainest to the finest. Large wheels have room for the later ones only, and small ones for the first. */
const PIERCINGS: Piercing[] = [
  { kind: "spokes", count: 3 }, { kind: "holes", count: 5 }, { kind: "spokes", count: 4 }, { kind: "curved", count: 4 },
  { kind: "spokes", count: 5 }, { kind: "holes", count: 7 }, { kind: "curved", count: 5 }, { kind: "spokes", count: 6 },
];

/** Gives a wheel a piercing, so that neighbors differ. Wheels with few teeth are too small for one. */
export function piercingFor(index: number, teeth: number): Piercing {
  if (teeth < 16) return { kind: "solid", count: 0 };
  const from = teeth < 24 ? 0 : teeth < 36 ? 2 : 4;
  return PIERCINGS[from + ((index * 3 + (index >> 2)) % 4)] as Piercing;
}

/** Radii that divide the face of a wheel: the inner edge of its rim, and its hub. */
export function faceOf(r: number, unit: number): { root: number; rim: number; hub: number } {
  const root = r - ROOT * unit;
  return { root, rim: root - Math.max(1.5 * unit, r * 0.13), hub: Math.max(1.9 * unit, r * 0.2) };
}

/** Adds the windows between the spokes of a wheel to a path, as holes for an even-odd fill. `open` is how far they are sawn out. */
export function traceWindows(path: Path2D, at: Point, r: number, unit: number, phase: number, { kind, count }: Piercing, open = 1): void {
  if (kind === "solid" || open <= 0.05) return;
  const face = faceOf(r, unit);
  const ring = (face.rim + face.hub) / 2;
  const [rim, hub] = [ring + (face.rim - ring) * open, ring + (face.hub - ring) * open];
  const put = (far: number, angle: number): [number, number] => [at.x + Math.cos(angle) * far, at.y + Math.sin(angle) * far];
  const step = (Math.PI * 2) / count;
  if (kind === "holes") {
    const far = (rim + hub) / 2;
    const size = Math.min((rim - hub) / 2 - 0.5 * unit, (far * Math.sin(step / 2) - 0.45 * unit) * open);
    if (size <= 0) return;
    for (let hole = 0; hole < count; hole++) {
      const [x, y] = put(far, phase + hole * step);
      path.moveTo(x + size, y);
      path.arc(x, y, size, 0, Math.PI * 2);
    }
    return;
  }
  const wide = Math.max(1.5 * unit, r * 0.085);
  const twist = kind === "curved" ? 0.5 : 0;
  const inner = hub + 0.7 * unit;
  const soft = Math.min((rim - inner) * 0.22, 2.4 * unit);
  for (let window = 0; window < count; window++) {
    const [from, to] = [phase + window * step, phase + (window + 1) * step];
    // Spokes are as wide at the hub as at the rim, so they take up more of the angle there.
    const edge = (far: number, side: 1 | -1) => (side > 0 ? from : to) + (side * wide) / 2 / far + twist * ((rim - far) / (rim - inner)) ** 1.5;
    if (edge(inner, 1) >= edge(inner, -1)) continue;
    path.moveTo(...put(rim, edge(rim, 1) + soft / rim));
    path.arc(at.x, at.y, rim, edge(rim, 1) + soft / rim, edge(rim, -1) - soft / rim);
    const side = (sign: 1 | -1, outward: boolean) => {
      const [a, b] = outward ? [inner + soft * 0.5, rim - soft] : [rim - soft, inner + soft * 0.5];
      path.quadraticCurveTo(...put(outward ? inner : rim, edge(outward ? inner : rim, sign)), ...put(a, edge(a, sign)));
      for (let at = 1; at <= (twist ? 5 : 1); at++) {
        const far = a + ((b - a) * at) / (twist ? 5 : 1);
        path.lineTo(...put(far, edge(far, sign)));
      }
    };
    side(-1, false);
    const [start, end] = [edge(inner, -1) - (soft * 0.5) / inner, edge(inner, 1) + (soft * 0.5) / inner];
    path.quadraticCurveTo(...put(inner, edge(inner, -1)), ...put(inner, Math.max(start, (start + end) / 2)));
    path.arc(at.x, at.y, inner, Math.max(start, (start + end) / 2), Math.min(end, (start + end) / 2), true);
    side(1, true);
    path.quadraticCurveTo(...put(rim, edge(rim, 1)), ...put(rim, edge(rim, 1) + soft / rim));
    path.closePath();
  }
}
