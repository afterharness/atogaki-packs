import { clamp, fade, mix, type Brush, type Point } from "@atogaki/stage";
import { faceOf, traceTooth, traceWheel, traceWindows, type Cut, type Piercing } from "./gears.js";

/**
 * How metal looks: everything here is made of a few flat tones. The light
 * comes from the upper left and stays there, so edges shine on that side, and
 * the reflections on a wheel keep still while it turns beneath them. That is
 * what tells polished metal from a drawing of it.
 */

/** Direction of the light, as the way from an edge to its shine. */
const LIGHT = { x: -0.66, y: -0.75 };

const BLACK = "#000000";
const WHITE = "#ffffff";

/** Where a turned face reflects the light: towards it, and on the far side. */
const SHINE = Math.atan2(LIGHT.y, LIGHT.x);

/** The tones of a piece of metal, from its shine to its shadow. */
export const tones = (metal: string) => ({ shine: mix(metal, WHITE, 0.55), light: mix(metal, WHITE, 0.22), body: metal, dark: mix(metal, BLACK, 0.34), edge: mix(metal, BLACK, 0.68) });

/**
 * Fills a shape as a piece with beveled edges: the same outline a little
 * towards the light and a little away from it, and the face on top.
 */
export function bevel(g: Brush, path: Path2D, metal: string, depth: number, rule: CanvasFillRule = "nonzero"): void {
  const { shine, body, edge } = tones(metal);
  for (const [sign, color] of [[-1, edge], [1, shine]] as const) {
    g.save();
    g.translate(LIGHT.x * depth * sign, LIGHT.y * depth * sign);
    g.fillStyle = color;
    g.fill(path, rule);
    g.restore();
  }
  g.fillStyle = body;
  g.fill(path, rule);
}

/** The shadow of a shape on what lies `height` below it. */
export function cast(g: Brush, path: Path2D, height: number, strength: number, rule: CanvasFillRule = "nonzero"): void {
  if (strength <= 0) return;
  g.save();
  g.translate(-LIGHT.x * height, -LIGHT.y * height);
  g.fillStyle = fade(BLACK, strength);
  g.fill(path, rule);
  g.restore();
}

/** Parts of a ring around one or two directions, as one shape, for shines on round faces. */
function segments(g: Brush, at: Point, inner: number, outer: number, middles: number[], half: number): void {
  g.beginPath();
  for (const middle of middles) {
    g.moveTo(at.x + Math.cos(middle - half) * outer, at.y + Math.sin(middle - half) * outer);
    g.arc(at.x, at.y, outer, middle - half, middle + half);
    g.arc(at.x, at.y, inner, middle + half, middle - half, true);
    g.closePath();
  }
  g.fill();
}

/** Reflections on a round face that was turned on a lathe: bright towards the light and on the far side, dark across it. */
export function sheen(g: Brush, at: Point, inner: number, outer: number, strength: number): void {
  for (const [half, share] of [[0.7, 0.09], [0.42, 0.12], [0.17, 0.2]] as const) {
    g.fillStyle = fade(WHITE, share * strength);
    segments(g, at, inner, outer, [SHINE, SHINE + Math.PI], half);
  }
  for (const [half, share] of [[0.62, 0.13], [0.3, 0.14]] as const) {
    g.fillStyle = fade(BLACK, share * strength);
    segments(g, at, inner, outer, [SHINE + Math.PI / 2, SHINE - Math.PI / 2], half);
  }
}

/** A line that is cut into metal: dark, with light caught on its far edge. */
export function groove(g: Brush, at: Point, r: number, width: number, metal: string, strength = 1): void {
  if (r <= 0) return;
  for (const [shift, color] of [[width * 0.7, fade(tones(metal).shine, 0.5 * strength)], [0, fade(tones(metal).edge, 0.8 * strength)]] as const) {
    g.beginPath();
    g.arc(at.x - LIGHT.x * shift, at.y - LIGHT.y * shift, r, 0, Math.PI * 2);
    g.lineWidth = width;
    g.strokeStyle = color;
    g.stroke();
  }
}

/** A flat disc. */
export function disc(g: Brush, at: Point, r: number, color: string): void {
  if (r <= 0) return;
  g.beginPath();
  g.arc(at.x, at.y, r, 0, Math.PI * 2);
  g.fillStyle = color;
  g.fill();
}

/** A turned disc with a beveled edge. */
export function button(g: Brush, at: Point, r: number, metal: string, depth: number): void {
  if (r <= 0) return;
  const { shine, edge, body } = tones(metal);
  disc(g, { x: at.x - LIGHT.x * depth, y: at.y - LIGHT.y * depth }, r, edge);
  disc(g, { x: at.x + LIGHT.x * depth, y: at.y + LIGHT.y * depth }, r, shine);
  disc(g, at, r, body);
  // On the smallest parts, two tones are all that can be seen.
  if (r > 12) return sheen(g, at, 0, r, 0.8);
  g.fillStyle = fade(WHITE, 0.24);
  segments(g, at, 0, r, [SHINE, SHINE + Math.PI], 0.45);
}

/** A screw from above: a polished head with a slot, which `turn` rotates. */
export function screw(g: Brush, at: Point, r: number, metal: string, turn: number): void {
  button(g, at, r, metal, r * 0.13);
  const [x, y] = [Math.cos(turn) * r * 0.84, Math.sin(turn) * r * 0.84];
  for (const [shift, color] of [[r * 0.1, tones(metal).shine], [0, tones(metal).edge]] as const) {
    g.beginPath();
    g.moveTo(at.x - x - LIGHT.x * shift, at.y - y - LIGHT.y * shift);
    g.lineTo(at.x + x - LIGHT.x * shift, at.y + y - LIGHT.y * shift);
    g.lineWidth = r * 0.27;
    g.lineCap = "butt";
    g.strokeStyle = color;
    g.stroke();
  }
}

/** The color of a bearing. Rubies lean to the cool side, so that none of them is taken for a hot tooth. */
export const ruby = (colors: { bad: string; look: string }): string => mix(mix(colors.bad, colors.look, 0.3), BLACK, 0.3);

/** A ruby in its gold setting, with the hole for the pivot and a light on it. */
export function jewel(g: Brush, at: Point, r: number, gold: string, stone: string): void {
  if (r <= 0) return;
  button(g, at, r, gold, r * 0.1);
  disc(g, at, r * 0.72, mix(stone, BLACK, 0.45));
  disc(g, { x: at.x - LIGHT.x * r * 0.07, y: at.y - LIGHT.y * r * 0.07 }, r * 0.62, stone);
  g.beginPath();
  g.arc(at.x, at.y, r * 0.46, SHINE - 0.75, SHINE + 0.75);
  g.lineWidth = r * 0.13;
  g.lineCap = "round";
  g.strokeStyle = mix(stone, WHITE, 0.7);
  g.stroke();
  disc(g, at, r * 0.2, mix(stone, BLACK, 0.8));
}

/** Everything that tells one wheel from another at one moment. */
export interface Look extends Cut {
  metal: string;
  piercing: Piercing;
  /** How far the windows between its spokes are sawn out, from 0 to 1. */
  open?: number;
  /** How polished it is, from 0 for a dull blank to 1. */
  polish?: number;
  /** A colored line in its rim, for what is being done to it. */
  inlay?: { color: string; strength: number } | undefined;
  /** The last teeth that were cut, which are still bright. */
  fresh?: { count: number; color: string; strength: number } | undefined;
  /** A tooth that glows, with some of the heat in those beside it. */
  hot?: { tooth: number; color: string; strength: number } | undefined;
  /** The bearing: nothing for an empty hole, a steel pivot, or a ruby that is set by some share. */
  pivot?: { steel: string; ruby?: { gold: string; stone: string; set: number } | undefined } | undefined;
}

/** The outline of a wheel with its windows, for its shadow and its face. Fill it by the even-odd rule. */
export function wheelPath(at: Point, r: number, look: Look): Path2D {
  const path = new Path2D();
  traceWheel(path, at, r, look);
  traceWindows(path, at, r, (2 * r) / look.teeth, look.phase, look.piercing, look.open ?? 1);
  return path;
}

/** Some teeth of a wheel, from one to another, to color them. */
function teethPath(at: Point, r: number, { teeth, phase, cut = teeth, bent }: Cut, from: number, to: number): Path2D {
  const path = new Path2D();
  const unit = (2 * r) / teeth;
  for (let tooth = Math.max(0, Math.floor(from)); tooth < Math.min(teeth, to); tooth++) {
    traceTooth(path, at, r, unit, phase + (tooth * Math.PI * 2) / teeth, clamp(cut - tooth), bent?.tooth === tooth ? bent.by : 0);
    path.closePath();
  }
  return path;
}

/**
 * Paints a wheel in flat tones: bevels, a turned face, a line in the rim, its
 * hub, and its bearing. `px` is how large a unit is on screen, as a wheel
 * that is small there goes without the finest lines.
 *
 * @param r pitch radius.
 */
export function paintWheel(g: Brush, at: Point, r: number, look: Look, px = 1, path = wheelPath(at, r, look)): void {
  const { teeth, metal, polish = 1, inlay, fresh, hot, pivot, phase, piercing, open = 1 } = look;
  const unit = (2 * r) / teeth;
  const { root, rim, hub } = faceOf(r, unit);
  const depth = Math.max(0.2 * unit, 0.7 / px);
  bevel(g, path, metal, depth * (0.55 + 0.45 * polish), "evenodd");
  if (fresh && fresh.strength > 0.02) {
    const cut = look.cut ?? teeth;
    g.fillStyle = fade(fresh.color, fresh.strength);
    g.fill(teethPath(at, r, look, cut - fresh.count, Math.ceil(cut)));
  }
  if (hot && hot.strength > 0.01) {
    for (let side = -3; side <= 3; side++) {
      const tooth = (((hot.tooth + side) % teeth) + teeth) % teeth;
      g.fillStyle = fade(side === 0 ? mix(hot.color, WHITE, 0.25) : hot.color, hot.strength * (side === 0 ? 1 : 0.75 / Math.abs(side) ** 1.3));
      g.fill(teethPath(at, r, look, tooth, tooth + 1));
    }
  }
  const pierced = piercing.kind !== "solid" && open > 0.05;
  const band = pierced ? rim : hub;
  if (polish > 0.02) sheen(g, at, band, root, polish);
  const line = Math.max(0.16 * unit, 0.6 / px);
  const track = (root + rim) / 2;
  if (polish > 0.02 && (px * unit > 2.4 || inlay)) groove(g, at, track, line, metal, polish);
  if (inlay && inlay.strength > 0.01) {
    g.beginPath();
    g.arc(at.x, at.y, track, 0, Math.PI * 2);
    g.lineWidth = Math.max(0.5 * unit, 1.6 / px) * (0.5 + 0.5 * inlay.strength);
    g.strokeStyle = fade(inlay.color, inlay.strength);
    g.stroke();
  }
  if (!pierced && polish > 0.3 && rim - hub > 3 * unit) groove(g, at, hub + (rim - hub) * 0.5, line, metal, 0.6 * polish);
  // The hub is a piece of its own, pressed into the wheel.
  if (polish > 0.05) button(g, at, hub * (0.5 + 0.5 * polish), mix(metal, WHITE, 0.08 * polish), depth * 0.8);
  if (!pivot) return;
  const size = Math.max(1.15 * unit, hub * 0.56);
  if (pivot.ruby && pivot.ruby.set > 0) jewel(g, at, size * 1.25 * (1.5 - 0.5 * pivot.ruby.set) * clamp(pivot.ruby.set * 3), pivot.ruby.gold, pivot.ruby.stone);
  else {
    disc(g, at, size * 0.8, tones(metal).edge);
    button(g, at, size * 0.55, pivot.steel, depth * 0.4);
    // A flat on the pivot shows that it turns.
    g.beginPath();
    g.moveTo(at.x - Math.cos(phase) * size * 0.38, at.y - Math.sin(phase) * size * 0.38);
    g.lineTo(at.x + Math.cos(phase) * size * 0.38, at.y + Math.sin(phase) * size * 0.38);
    g.lineWidth = size * 0.14;
    g.strokeStyle = tones(pivot.steel).edge;
    g.stroke();
  }
}
