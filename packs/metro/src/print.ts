import { clamp, contrast, mix, part, type Box, type Brush, type Point, type Scene } from "@atogaki/stage";

/** The printer's side of the map: its few flat colors, and the shapes that everything is made of. There are no shadows, lights, or gradients. */

/** The colors of a moment. All of them can be seen on the paper of any theme. */
export interface Inks {
  paper: string;
  water: string;
  park: string;
  /** Outlines and names: dark on light paper, light on dark paper. */
  ink: string;
  /** What is planned, or not important now. */
  pale: string;
  good: string;
  bad: string;
  look: string;
}

/** Luminance from 0 to 1, read from the contrast with black. */
const luminance = (color: string): number => (contrast(color, "#000000") * 0.05 - 0.05);

/** Brings a color closer to another until it can be seen on a background. */
export function legible(color: string, ground: string, towards: string, least: number): string {
  for (let k = 0; k < 0.8; k += 0.08) {
    const mixed = mix(color, towards, k);
    if (contrast(mixed, ground) >= least) return mixed;
  }
  return mix(color, towards, 0.8);
}

export function inksOf({ scenery, theme }: Pick<Scene, "scenery" | "theme">): Inks {
  const { colors } = theme;
  const paper = scenery.ground;
  const [dark, light] = luminance(colors.panel) < luminance(colors.onPanel) ? [colors.panel, colors.onPanel] : [colors.onPanel, colors.panel];
  // Paper that gets lighter in the course of a film turns the ink around in the middle, where both are equally clear.
  const ink = mix(light, dark, part(luminance(paper), 0.16, 0.2));
  const clear = (color: string) => legible(color, paper, ink, 2.6);
  return { paper, water: scenery.sky, park: scenery.horizon, ink, pale: mix(paper, ink, 0.3), good: clear(colors.good), bad: clear(colors.bad), look: clear(colors.look) };
}

/** The color of a folder's line. */
export function lineColor(scene: Pick<Scene, "theme">, group: number, { paper, ink }: Pick<Inks, "paper" | "ink">): string {
  const { files } = scene.theme.colors;
  return legible(files[group % files.length] as string, paper, ink, 2.2);
}

/**
 * Light or dark, whichever is easier to read on a color. The light one is not
 * quite white: hidden words in the plain color of text would come out in many
 * colors, which only works on the dark plates.
 */
export const textOn = (color: string): string => (contrast(color, "#ffffff") > 3 ? mix("#ffffff", "#000000", 0.012) : mix(color, "#000000", 0.78));

/** Runs along points without stroking them yet. */
export function trace(g: Brush, points: Point[]): void {
  g.beginPath();
  for (const [index, { x, y }] of points.entries()) index === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
}

/** Strokes a line of an even width. Dashes are always cut off straight. */
export function stroke(g: Brush, points: Point[], width: number, color: string, { dash, cap = "butt", from = 0 }: { dash?: number[]; cap?: CanvasLineCap; from?: number } = {}): void {
  if (points.length < 2 || width <= 0) return;
  trace(g, points);
  g.lineWidth = width;
  g.lineJoin = "round";
  g.lineCap = cap;
  g.strokeStyle = color;
  if (dash) {
    g.setLineDash(dash);
    g.lineDashOffset = from;
  }
  g.stroke();
  if (dash) g.setLineDash([]);
}

/** A shape with round ends and an even outline that lies inside of it. */
export function capsule(g: Brush, { x, y, w, h }: Box, fill: string, outline: string, width: number): void {
  const line = Math.min(width, w / 2, h / 2);
  if (w <= 0 || h <= 0) return;
  g.beginPath();
  g.roundRect(x, y, w, h, Math.min(w, h) / 2);
  g.fillStyle = outline;
  g.fill();
  g.beginPath();
  g.roundRect(x + line, y + line, w - line * 2, h - line * 2, Math.max(0, Math.min(w, h) / 2 - line));
  g.fillStyle = fill;
  g.fill();
}

/** A filled box with corners that are only just round, like all plates and signs on the map. */
export function plate(g: Brush, { x, y, w, h }: Box, color: string, radius = Math.min(h * 0.18, 10)): void {
  g.beginPath();
  g.roundRect(x, y, Math.max(0, w), Math.max(0, h), radius);
  g.fillStyle = color;
  g.fill();
}

export function disc(g: Brush, { x, y }: Point, radius: number, color: string): void {
  if (radius <= 0) return;
  g.beginPath();
  g.arc(x, y, radius, 0, Math.PI * 2);
  g.fillStyle = color;
  g.fill();
}

/** Two bars across each other: closed. */
export function cross(g: Brush, { x, y }: Point, arm: number, width: number, color: string): void {
  if (arm <= 0) return;
  g.beginPath();
  g.moveTo(x - arm, y - arm);
  g.lineTo(x + arm, y + arm);
  g.moveTo(x + arm, y - arm);
  g.lineTo(x - arm, y + arm);
  g.lineWidth = width;
  g.lineCap = "round";
  g.strokeStyle = color;
  g.stroke();
}

/** A check mark that is drawn as far as `k`. */
export function tick(g: Brush, { x, y }: Point, size: number, k: number, color: string, width = size * 0.24): void {
  if (k <= 0) return;
  g.beginPath();
  g.moveTo(x - size * 0.46, y + size * 0.02);
  g.lineTo(x - size * 0.12, y + size * 0.36);
  g.lineTo(x + size * 0.5, y - size * 0.34);
  g.setLineDash([size * 1.45 * clamp(k), size * 4]);
  g.lineWidth = width;
  g.lineCap = "round";
  g.lineJoin = "round";
  g.strokeStyle = color;
  g.stroke();
  g.setLineDash([]);
}

/** A box full of stripes at 45 degrees, for what is closed. */
export function hatch(g: Brush, { x, y, w, h }: Box, ground: string, color: string, pitch: number, radius = 0): void {
  if (w <= 0 || h <= 0) return;
  g.save();
  g.beginPath();
  g.roundRect(x, y, w, h, radius);
  g.clip();
  g.fillStyle = ground;
  g.fillRect(x, y, w, h);
  g.beginPath();
  for (let at = -h; at < w + h; at += pitch) {
    g.moveTo(x + at, y + h + 1);
    g.lineTo(x + at + h + 2, y - 1);
  }
  g.lineWidth = pitch * 0.36;
  g.lineCap = "butt";
  g.strokeStyle = color;
  g.stroke();
  g.restore();
}

/** A shape with eight corners, as everything that is not a line on the map has. */
export function octagon(g: Brush, { x, y, w, h }: Box, cut: number, color: string): void {
  g.beginPath();
  for (const [index, [u, v]] of ([[cut, 0], [w - cut, 0], [w, cut], [w, h - cut], [w - cut, h], [cut, h], [0, h - cut], [0, cut]] as const).entries()) {
    index === 0 ? g.moveTo(x + u, y + v) : g.lineTo(x + u, y + v);
  }
  g.closePath();
  g.fillStyle = color;
  g.fill();
}
