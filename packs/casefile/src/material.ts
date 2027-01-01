import { clamp, contrast, fade, mix, type Box, type Brush, type Point, type Scene, type Theme } from "@atogaki/stage";

/** What everything on the board is made of: paper, tape, pins, string, and pencil. */

/** A small, stable number from 0 to 1 for a pair of whole numbers. */
export function noise(a: number, b: number): number {
  let value = Math.imul((a + 11) * 7919 + 13, (b + 5) * 104729 + 7);
  value = Math.imul(value ^ (value >>> 15), 0x2c1b3c6d);
  return ((value ^ (value >>> 12)) >>> 0) / 4294967296;
}

/** The colors of the materials, from those of the theme. */
export interface Tones {
  paper: string;
  /** Paper that is held close to the eye, which is bright however dark the board is. */
  leaf: string;
  /** The back of a sheet, and sheets below another one. */
  back: string;
  ink: string;
  cork: string;
  /** Shadows, and what the lamp does not reach. */
  dark: string;
}

/** The lighter of a theme's two text colors is the paper, whichever of them its panels have. */
export function paperAndInk({ colors: { panel, onPanel } }: Theme): [string, string] {
  return contrast(panel, "#ffffff") < contrast(onPanel, "#ffffff") ? [panel, onPanel] : [onPanel, panel];
}

export function tonesOf({ theme, scenery, light }: Scene): Tones {
  const [paper, ink] = paperAndInk(theme);
  const lit = mix(paper, scenery.ground, 0.14 * (1 - light) + 0.02);
  return { paper: lit, leaf: mix(paper, "#ffffff", 0.05), back: mix(lit, mix(scenery.ground, ink, 0.35), 0.58), ink, cork: scenery.ground, dark: mix(scenery.sky, "#000000", 0.55) };
}

/** A strip of paper on a panel: a little lighter than the panel, and still one that its text can be read on. */
export const pasted = ({ colors: { panel, onPanel } }: Theme): string => mix(panel, "#ffffff", contrast(panel, "#ffffff") < contrast(onPanel, "#ffffff") ? 0.5 : 0.07);

/** A color as it has to be to stand out on paper: a pale one of a theme made for dark panels gets darker. */
export function onPaper(theme: Theme, color: string, least = 3.4): string {
  const [paper, ink] = paperAndInk(theme);
  for (let k = 0; k < 1; k += 0.15) {
    const own = mix(color, ink, k);
    if (contrast(own, paper) >= least) return own;
  }
  return ink;
}

/**
 * The outline of a sheet with its corner at 0, 0. No edge is quite straight,
 * as all of them were cut by hand. `torn` is how deep the lower edge is torn.
 */
export function outline(g: Brush, w: number, h: number, key: number, rough = 1.4, torn = 0): void {
  const off = (index: number) => (noise(key, index) - 0.5) * rough * 2;
  const [across, down] = [Math.max(2, Math.round(w / 46)), Math.max(2, Math.round(h / 46))];
  g.beginPath();
  g.moveTo(off(1) * 0.5, off(2) * 0.5);
  for (let at = 1; at < across; at++) g.lineTo((w * at) / across, off(at + 10));
  g.lineTo(w + off(3) * 0.5, off(4) * 0.5);
  for (let at = 1; at < down; at++) g.lineTo(w + off(at + 50), (h * at) / down);
  const teeth = torn > 0 ? Math.round(w / 7) : across;
  for (let at = 0; at <= teeth; at++) g.lineTo(w - (w * at) / teeth, h + (torn > 0 ? -noise(key, at + 90) * torn : at === 0 || at === teeth ? 0 : off(at + 90)));
  for (let at = down - 1; at > 0; at--) g.lineTo(off(at + 150), (h * at) / down);
  g.closePath();
}

/** How a loose sheet looks. */
export interface SheetStyle {
  key?: number;
  color?: string;
  rough?: number;
  torn?: number;
  /** How far it is off the board, in pixels. Its shadow goes by it. */
  lift?: number;
  alpha?: number;
}

/**
 * A sheet of paper with its shadow. It covers what is behind it completely,
 * so that text on it is as easy to read in every shape of the frame.
 */
export function sheet(g: Brush, scene: Scene, box: Box, { key = 1, color, rough = 1.6, torn = 0, lift = 10, alpha = 1 }: SheetStyle = {}): void {
  if (alpha <= 0 || box.w <= 0 || box.h <= 0) return;
  const { ink, dark } = tonesOf(scene);
  g.save();
  g.globalAlpha *= clamp(alpha);
  g.translate(box.x, box.y);
  for (const [far, strength] of [[0.35, 0.2], [0.8, 0.14], [1.4, 0.09]] as const) {
    g.save();
    g.translate(lift * far * 0.45, lift * far);
    outline(g, box.w, box.h, key, rough, torn);
    g.fillStyle = fade(dark, strength);
    g.fill();
    g.restore();
  }
  outline(g, box.w, box.h, key, rough, torn);
  g.fillStyle = color ?? scene.theme.colors.panel;
  g.fill();
  g.lineWidth = 1;
  g.strokeStyle = fade(ink, 0.16);
  g.stroke();
  g.restore();
}

/** A strip of tape around `at`. Its ends are cut with teeth, and what is below shines through a little. */
export function tape(g: Brush, at: Point, w: number, h: number, angle: number, color: string, alpha = 0.9): void {
  if (alpha <= 0 || w <= 0) return;
  const teeth = Math.max(3, Math.round(h / 6));
  const deep = h * 0.1;
  g.save();
  g.translate(at.x, at.y);
  g.rotate(angle);
  g.beginPath();
  for (const side of [-1, 1]) {
    for (let at = 0; at <= teeth * 2; at++) {
      const x = side * (w / 2 - (at % 2 ? deep : 0));
      const y = side * (-h / 2 + (h * at) / teeth / 2);
      side === -1 && at === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
    }
  }
  g.closePath();
  g.fillStyle = fade(color, alpha);
  g.fill();
  g.fillStyle = fade("#ffffff", 0.1 * alpha);
  g.fillRect(-w / 2 + deep, -h / 2, w - deep * 2, h * 0.28);
  g.restore();
}

/**
 * A pin with a round head, seen from the front. With `lift` it is held off the
 * board: its needle shows, and its shadow moves away from it.
 */
export function pin(g: Brush, at: Point, r: number, color: string, dark: string, lift = 0): void {
  if (r <= 0.1) return;
  const head = { x: at.x - lift * r * 0.9, y: at.y - lift * r * 3.4 };
  g.beginPath();
  g.ellipse(at.x + r * (0.5 + lift * 1.6), at.y + r * (0.75 + lift * 1.4), r * (1.05 + lift * 0.3), r * (0.9 + lift * 0.2), 0.5, 0, Math.PI * 2);
  g.fillStyle = fade(dark, 0.42 - 0.2 * lift);
  g.fill();
  if (lift > 0.02) {
    g.beginPath();
    g.moveTo(head.x, head.y);
    g.lineTo(at.x, at.y);
    g.lineWidth = r * 0.26;
    g.lineCap = "round";
    g.strokeStyle = mix(dark, "#ffffff", 0.72);
    g.stroke();
  }
  for (const [off, size, tone] of [[0, 1, mix(color, "#000000", 0.36)], [-0.11, 0.86, color], [-0.24, 0.52, mix(color, "#ffffff", 0.2)], [-0.34, 0.2, "#ffffff"]] as const) {
    g.beginPath();
    g.arc(head.x + off * r, head.y + off * r * 1.1, r * size, 0, Math.PI * 2);
    g.fillStyle = tone;
    g.fill();
  }
}

/** The point at `k` of a string that hangs between two points, `sag` lower in its middle. */
export function hanging(a: Point, b: Point, sag: number, k: number): Point {
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k + sag * 4 * k * (1 - k) };
}

/** How far a string of a length hangs down when it is left alone. */
export const slack = (a: Point, b: Point): number => Math.min(46, 7 + 0.085 * Math.hypot(b.x - a.x, b.y - a.y));

/** A piece of twisted string from `a` to `b`, with the shadow that it throws on what is behind it. */
export function cord(g: Brush, a: Point, b: Point, sag: number, width: number, color: string, dark: string, alpha = 1): void {
  if (alpha <= 0) return;
  const trace = (x: number, y: number) => {
    g.beginPath();
    g.moveTo(a.x + x, a.y + y);
    g.quadraticCurveTo((a.x + b.x) / 2 + x, (a.y + b.y) / 2 + sag * 2 + y, b.x + x, b.y + y);
  };
  g.lineCap = "butt";
  trace(width * 0.9, width * 2);
  g.lineWidth = width * 1.15;
  g.strokeStyle = fade(dark, 0.34 * alpha);
  g.stroke();
  trace(0, 0);
  g.lineWidth = width;
  g.strokeStyle = fade(mix(color, "#000000", 0.24), alpha);
  g.stroke();
  // The twist: short, lighter pieces along it.
  g.setLineDash([width * 1.7, width * 0.6]);
  g.lineWidth = width * 0.66;
  g.strokeStyle = fade(mix(color, "#ffffff", 0.1), alpha);
  g.stroke();
  g.setLineDash([]);
}

/** A line of a grease pencil through some points, drawn as far as `k`. It is waxy, so it leaves gaps. */
export function grease(g: Brush, points: Point[], width: number, color: string, k = 1, alpha = 1): void {
  const last = Math.floor((points.length - 1) * clamp(k));
  if (last < 1 || alpha <= 0) return;
  const trace = (off: number) => {
    g.beginPath();
    for (const [index, point] of points.slice(0, last + 1).entries()) index === 0 ? g.moveTo(point.x + off, point.y + off) : g.lineTo(point.x + off, point.y + off);
  };
  g.lineCap = "round";
  g.lineJoin = "round";
  trace(0);
  g.lineWidth = width;
  g.strokeStyle = fade(color, 0.78 * alpha);
  g.stroke();
  g.setLineDash([width * 5, width * 1.7, width * 2.2, width * 2.4, width * 8, width * 1.5]);
  trace(width * 0.3);
  g.lineWidth = width * 0.5;
  g.strokeStyle = fade(mix(color, "#000000", 0.16), 0.75 * alpha);
  g.stroke();
  trace(-width * 0.34);
  g.lineWidth = width * 0.3;
  g.strokeStyle = fade(mix(color, "#ffffff", 0.35), 0.5 * alpha);
  g.stroke();
  g.setLineDash([]);
}

/** The points of a loop around a box, as somebody draws it in one go: a little more than once around, and never closed. */
export function loop({ x, y, w, h }: Box, key: number, room = 20): Point[] {
  const [rx, ry] = [w / 2 + room, h / 2 + room];
  const lean = (noise(key, 3) - 0.5) * 0.3;
  return Array.from({ length: 61 }, (_, index) => {
    const turn = -2.1 + (index / 60) * Math.PI * 2.28;
    const wide = 1 + 0.07 * Math.sin(turn * 1.5 + key) + (index / 60) * 0.08;
    const [dx, dy] = [Math.cos(turn) * rx * wide, Math.sin(turn) * ry * wide];
    return { x: x + w / 2 + dx * Math.cos(lean) - dy * Math.sin(lean), y: y + h / 2 + dx * Math.sin(lean) + dy * Math.cos(lean) };
  });
}

/**
 * What is left of a string that snapped: an end on each pin, which whips back
 * and then hangs straight down. `since` is the time since it happened.
 */
export function loose(g: Brush, a: Point, b: Point, since: number, width: number, color: string, dark: string, alpha = 1): void {
  const long = Math.min(112, Math.hypot(b.x - a.x, b.y - a.y) * 0.5);
  // Fibers fly off where it broke.
  const puff = clamp(since / 0.55);
  if (puff < 1) {
    g.beginPath();
    for (let fiber = 0; fiber < 14; fiber++) {
      const turn = noise(fiber, 81) * Math.PI * 2;
      const far = (14 + 60 * noise(fiber, 82)) * (1 - (1 - puff) ** 2);
      const at = { x: (a.x + b.x) / 2 + Math.cos(turn) * far, y: (a.y + b.y) / 2 + Math.sin(turn) * far + 50 * puff * puff };
      g.moveTo(at.x, at.y);
      g.lineTo(at.x + Math.cos(turn * 3) * 8, at.y + Math.sin(turn * 3) * 8);
    }
    g.lineWidth = width * 0.5;
    g.strokeStyle = fade(color, alpha * (1 - puff));
    g.stroke();
  }
  const fall = 1 - Math.exp(-5 * since);
  for (const [from, to, side] of [[a, b, 1], [b, a, -1]] as const) {
    const aim = Math.atan2(to.y - from.y, to.x - from.x);
    const down = Math.PI / 2;
    const swing = Math.exp(-1.7 * since) * Math.sin(since * 6.5) * 0.5 * side;
    const turn = aim + Math.atan2(Math.sin(down - aim), Math.cos(down - aim)) * fall + swing;
    const end = { x: from.x + Math.cos(turn) * long, y: from.y + Math.sin(turn) * long };
    cord(g, from, end, 0, width, color, dark, alpha);
    // Frayed: a few hairs where it broke.
    g.beginPath();
    for (const hair of [-0.5, -0.15, 0.2, 0.55]) {
      g.moveTo(end.x, end.y);
      g.lineTo(end.x + Math.cos(turn + hair) * width * 3.2, end.y + Math.sin(turn + hair) * width * 3.2);
    }
    g.lineWidth = width * 0.3;
    g.strokeStyle = fade(color, alpha);
    g.stroke();
  }
}
