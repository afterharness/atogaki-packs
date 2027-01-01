import { clamp, contrast, easeOut, fade, measure, mix, part, safeArea, safeBottom, shortName, tag, terminal, typeOnly, write, type Box, type Brush, type FileState, type Point, type Scene, type Shot } from "@atogaki/stage";
import { ripple } from "./rain.js";
import { COLUMN, ink, scatter, standing, type Sign } from "./signs.js";

/** Where a file stands in the water, on screen. In other worlds it is the middle of its lower edge. */
export const footOf = ({ view }: FileState): Point => ({ x: view.x + view.w / 2, y: view.y + view.h });

/** The top of a file, on screen. */
export const crestOf = ({ view }: FileState): Point => ({ x: view.x + view.w / 2, y: view.y });

/** Size of the signs in a file's column on screen, so that what falls into it has the same. */
export const signOf = ({ view }: FileState): number => clamp(view.w * COLUMN.sign, 13, 34);

/** How a streak of rain looks. */
export interface Streak {
  /** Signs in it. */
  long: number;
  size: number;
  /** Tells it from other streaks. */
  key: number;
  color: string;
  /** Color of its bright end. */
  head?: string;
  alpha?: number;
  /** How far it leans, as a slope. */
  lean?: number;
  /** Whether it rises, with its bright end at the top. */
  up?: boolean;
  /** Nothing is drawn below this height, which is where the water or a roof is. */
  stop?: number;
}

/** One streak of rain with its bright end at a point. */
export function streak(g: Brush, at: Point, { long, size, key, color, head, alpha = 1, lean = 0, up = false, stop }: Streak): void {
  if (alpha <= 0) return;
  const way = up ? 1 : -1;
  const signs: Sign[] = [];
  for (let nth = 0; nth < long; nth++) {
    const y = at.y + way * nth * size * 0.86;
    if (stop !== undefined && y > stop) continue;
    signs.push({ x: at.x + lean * nth * size * 0.86, y, key: Math.floor(scatter(key, nth) * 997), light: (1 - nth / long) ** 1.2 * alpha });
  }
  ink(g, signs.slice(1), size, (light) => fade(color, light));
  ink(g, signs.slice(0, 1), size, (light) => fade(head ?? mix(color, "#ffffff", 0.6), light));
}

/** A drop of rain as a shape, for the few that are more than a sign. Its point is up. */
export function bead(g: Brush, { x, y }: Point, size: number, color: string): void {
  if (size <= 0) return;
  g.beginPath();
  g.moveTo(x, y - size * 2.1);
  g.bezierCurveTo(x + size * 0.25, y - size, x + size * 0.92, y - size * 0.5, x + size * 0.92, y);
  g.arc(x, y, size * 0.92, 0, Math.PI);
  g.bezierCurveTo(x - size * 0.92, y - size * 0.5, x - size * 0.25, y - size, x, y - size * 2.1);
  g.fillStyle = color;
  g.fill();
}

/** What happens where something falls into the water: two rings, and a few small drops that jump up. `k` runs from 0 to 1. */
export function splash(g: Brush, at: Point, k: number, size: number, color: string, alpha = 1, key = 0): void {
  if (k <= 0 || k >= 1 || alpha <= 0) return;
  for (const [late, far] of [[0, 1], [0.22, 0.62]] as const) {
    const own = part(k, late, 1);
    ripple(g, at, size * far * easeOut(own), 2.4 * (1 - own) * (own > 0 ? 1 : 0), fade(color, alpha * (1 - own)));
  }
  const up = part(k, 0, 0.62);
  if (up >= 1) return;
  for (let nth = 0; nth < 6; nth++) {
    const way = (nth - 2.5) / 2.5 + (scatter(key, nth, 1) - 0.5) * 0.3;
    const high = size * (0.34 + 0.3 * scatter(key, nth, 2)) * (1 - 0.35 * Math.abs(way));
    bead(g, { x: at.x + way * size * 0.5 * up, y: at.y - high * 4 * up * (1 - up) }, 2.6 * (1 - up * 0.5), fade(color, alpha));
  }
}

/**
 * Darkens the picture behind something to read, without an edge: the rain
 * there is only harder to see.
 */
export function shade(g: Brush, scene: Scene, { x, y, w, h }: Box, strength: number): void {
  if (strength <= 0) return;
  const { panel, onPanel } = scene.theme.colors;
  const { sky } = scene.scenery;
  // The closer it is to the sky, the less it looks like a hole in it. Only a sky that is too bright for the text rules that out.
  const back = mix(panel, sky, 0.6 * clamp((contrast(onPanel, sky) - 6) / 4));
  g.save();
  g.translate(x + w / 2, y + h / 2);
  g.scale(w * 0.72, h * 0.95);
  const dark = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  dark.addColorStop(0, fade(back, 0.92 * strength));
  dark.addColorStop(0.55, fade(back, 0.74 * strength));
  dark.addColorStop(1, fade(back, 0));
  g.fillStyle = dark;
  g.fillRect(-1, -1, 2, 2);
  g.restore();
}

/**
 * Lights up a file's column between two heights, given as shares from its
 * foot, by drawing its signs again. Those of a broken file are on the move,
 * so they stay as they are.
 */
export function lit(g: Brush, scene: Scene, file: FileState, from: number, to: number, color: string, alpha: number): void {
  const { x, y, w, h } = file.view;
  const row = w * COLUMN.row;
  const signs: Sign[] = [];
  const strength = alpha * (1 - file.bad);
  for (const side of [-1, 1]) {
    for (let nth = 0; (nth + 0.5) * row < h; nth++) {
      const share = ((nth + 0.5) * row) / h;
      const near = part(share, from, from + 0.12) * (1 - part(share, to - 0.02, to + 0.02));
      if (near > 0) signs.push({ x: x + w / 2 + side * w * COLUMN.apart, y: y + h - (nth + 0.5) * row, key: standing(file.index, side, nth, scene.t).key, light: near * strength });
    }
  }
  ink(g, signs, w * COLUMN.sign, (light) => fade(color, light));
}

/** Names a file above its column, where nothing else is written. */
export function label(g: Brush, scene: Scene, text: string, file: FileState, alpha: number, color?: string): void {
  if (alpha <= 0) return;
  const { x, y } = crestOf(file);
  tag(g, scene, text, { x, y: y - 58 }, { size: 24, alpha, ...(color ? { color } : {}) });
}

/** Names a file next to the top of its column, for edits that come down on it from above. */
export function aside(g: Brush, scene: Scene, text: string, file: FileState, alpha: number): void {
  if (alpha <= 0) return;
  const style = { size: 24, color: scene.theme.colors.onPanel };
  const half = measure(g, scene, typeOnly(text), style) / 2 + 14;
  const { x, y } = crestOf(file);
  const way = x + file.view.w + half * 2 + 60 > scene.frame.width ? -1 : 1;
  tag(g, scene, text, { x: x + way * (file.view.w * 0.9 + half + 16), y: y + 62 }, { ...style, alpha });
}

const signed = (added: number, removed: number): string => [...(added ? [`+${added.toLocaleString("en-US")}`] : []), ...(removed ? [`−${removed.toLocaleString("en-US")}`] : [])].join(" ");

/** A file and how much it changes. */
export const summary = (path: string, { added, removed }: { added: number; removed: number }): string => `${shortName(path)}  ${signed(added, removed)}`;

/** Where what falls comes into sight: at the top of the frame, or below the overview of a team. */
export const skyOf = ({ crew, inset }: Scene): number => (crew ? inset : 0);

/** The command of a step, with what it said once it is done. */
export function command(g: Brush, { data, p, out, scene, theme }: Pick<Shot<"run">, "data" | "p" | "out" | "scene" | "theme">): void {
  const color = data.ok ? theme.colors.good : theme.colors.bad;
  terminal(g, scene, data.command, part(p, 0, 0.3), { alpha: 1 - out, ...(p > 0.42 ? { mark: color, lines: data.output.map((text) => ({ text, color })) } : {}) });
}

/**
 * What a search is for, and how many places it found: a drop with their
 * number, or an empty one if there are none.
 */
export function asked(g: Brush, { data, p, out, scene, theme }: Pick<Shot<"search">, "data" | "p" | "out" | "scene" | "theme">): void {
  const { look, panel, mutedOnPanel } = theme.colors;
  const alpha = clamp(1 - 3 * out);
  const box = terminal(g, scene, data.query, part(p, 0, 0.3), { alpha: 1 - out, from: "/", mark: look });
  const show = part(p, 0.5, 0.62) * alpha;
  if (data.hits === null || show <= 0) return;
  const text = data.hits.toLocaleString("en-US");
  const wide = 62 + text.length * 19;
  // It sits on the upper edge, as there may be no room next to it.
  const at = { x: Math.min(box.x + box.w, safeArea(scene.frame).x + safeArea(scene.frame).w) - wide, y: box.y - 62 };
  g.save();
  g.globalAlpha *= show;
  g.fillStyle = panel;
  g.beginPath();
  g.roundRect(at.x, at.y, wide, 52, 8);
  g.fill();
  const color = data.hits > 0 ? look : mutedOnPanel;
  bead(g, { x: at.x + 27, y: at.y + 32 }, 9, color);
  if (data.hits === 0) bead(g, { x: at.x + 27, y: at.y + 32.5 }, 5.6, panel);
  write(g, scene, text, at.x + 46, at.y + 27, { size: 30, color, weight: 800 });
  g.restore();
}

/** The numbers at the end of a film: a small column for the files, and the lines. */
export function totals(g: Brush, { data, p, scene, theme, frame }: Pick<Shot<"end">, "data" | "p" | "scene" | "theme" | "frame">): void {
  const show = part(p, 0.3, 0.42);
  if (data.files === 0 || show <= 0) return;
  const { panel, onPanel, good, bad } = theme.colors;
  const pieces = [
    { text: data.files.toLocaleString("en-US"), color: data.ok ? onPanel : bad },
    ...(data.added ? [{ text: `+${data.added.toLocaleString("en-US")}`, color: good }] : []),
    ...(data.removed ? [{ text: `−${data.removed.toLocaleString("en-US")}`, color: bad }] : []),
  ];
  const [size, gap] = [32, 26];
  const letter = size * 0.602;
  const wide = 34 + pieces.reduce((sum, { text }) => sum + text.length * letter + gap, -gap) + 44;
  const [x, y, high] = [(frame.width - wide) / 2, safeBottom(frame, 46) - 56, 56];
  g.save();
  g.globalAlpha *= show;
  g.fillStyle = panel;
  g.beginPath();
  g.roundRect(x, y, wide, high, 8);
  g.fill();
  ink(g, [0, 1, 2].map((row) => ({ x: x + 30, y: y + 15 + row * 13, key: 3 + row * 4, light: 1 })), 17, () => data.ok ? onPanel : bad);
  let at = x + 48;
  for (const { text, color } of pieces) {
    write(g, scene, text, at, y + high / 2 + 1, { size, color, weight: 800 });
    at += text.length * letter + gap;
  }
  g.restore();
}

/** The files that were changed until now, or all of them if none was. */
export function changed(scene: Scene): FileState[] {
  const paths = new Set(scene.steps.flatMap(({ step, start }) => (start > scene.t ? [] : [...(step.action === "edit" ? [step.data.path] : []), ...(step.also ?? []).map(({ path }) => path)])));
  const files = scene.files.filter((file) => file.born > 0.5);
  const own = files.filter((file) => paths.has(file.path));
  return own.length > 0 ? own : files;
}

/** Whether somebody else's code is being written at the moment, which nothing may run across. */
export const someoneWrites = ({ steps, t, abstract }: Scene): boolean =>
  !abstract && steps.some(({ step, start, end }) => step.action === "edit" && step.data.lines.length > 0 && start <= t && t < end + 0.3);

export const isCheck = (kind: string): boolean => ["test", "build", "lint"].includes(kind);
