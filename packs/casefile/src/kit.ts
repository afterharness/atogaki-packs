import { besideFile, clamp, diff, easeBack, easeInOut, easeOut, fade, keepInside, measure, middle, mix, panel, part, safeArea, safeBottom, shortName, typeOnly, write, type Box, type Brush, type FileState, type PanelStyle, type Point, type Scene, type Shot } from "@atogaki/stage";
import { Case } from "./case.js";
import { back, face, fromPin, lean } from "./cards.js";
import { PIN } from "./layout.js";
import { grease, noise, outline, sheet, tape, tonesOf } from "./material.js";

/** What the animations share: labels, the slip with the command, the sheet with the code, and things that are held in a hand. */

/** `easeBack` for sizes: rounding can put its start a hair below zero, which no circle can have. */
export const pop = (k: number): number => Math.max(0, easeBack(k));

export const blend = (a: number, b: number, k: number): number => a + (b - a) * k;

export const between = (a: Point, b: Point, k: number): Point => ({ x: blend(a.x, b.x, k), y: blend(a.y, b.y, k) });

/** A box on its way from one to another. */
export const boxBetween = (a: Box, b: Box, k: number): Box => ({ ...between(a, b, k), w: blend(a.w, b.w, k), h: blend(a.h, b.h, k) });

export const isCheck = (kind: string): boolean => ["test", "build", "lint"].includes(kind);

/** `limiter.ts  +64 −2`. */
export const summary = (path: string, { added, removed }: { added: number; removed: number }): string =>
  `${shortName(path)}  +${Math.ceil(added).toLocaleString("en-US")}${removed ? ` −${Math.ceil(removed).toLocaleString("en-US")}` : ""}`;

/** Where something that hangs on the board is on screen. */
export function onScreen({ camera, frame }: Scene, { x, y, w, h }: Box): Box {
  return { x: (x - camera.x) * camera.zoom + frame.width / 2, y: (y - camera.y) * camera.zoom + frame.height / 2, w: w * camera.zoom, h: h * camera.zoom };
}

/** Where the pin of a file is on screen, which is where string is tied to it. */
export const pinAt = ({ view }: FileState, { camera }: Scene): Point => ({ x: view.x + view.w / 2, y: view.y + PIN * camera.zoom });

/** Where the prompt hangs on the board, or a place at the agent in the world of another pack. */
export function briefAt(scene: Scene, agent: Point): Box {
  return scene.course instanceof Case ? onScreen(scene, scene.course.layout.note) : { x: agent.x - 40, y: agent.y - 26, w: 80, h: 52 };
}

/** The files that were changed until now, or all of them if none was. */
export function changedFiles(scene: Scene): FileState[] {
  const paths = new Set(scene.steps.flatMap(({ step, start }) => (start > scene.t ? [] : [...(step.action === "edit" ? [step.data.path] : []), ...(step.also ?? []).map(({ path }) => path)])));
  const files = scene.files.filter((file) => file.born > 0.5);
  const own = files.filter((file) => paths.has(file.path));
  return own.length > 0 ? own : files;
}

/** A small paper label with something typed on it. `at` is the middle of its upper edge. */
export function label(g: Brush, scene: Scene, words: string, at: Point, { size = 24, color, alpha = 1, key = 7 }: { size?: number; color?: string; alpha?: number; key?: number } = {}): Box {
  const text = typeOnly(words);
  const style = { size, color: color ?? scene.theme.colors.onPanel } as const;
  const w = measure(g, scene, text, style) + size * 1.1;
  const box = keepInside(scene, { x: at.x - w / 2, y: at.y, w, h: size * 1.65 }, 30);
  if (alpha <= 0) return box;
  g.save();
  g.globalAlpha *= clamp(alpha);
  sheet(g, scene, box, { key, lift: 6, rough: 1.1 });
  write(g, scene, text, box.x + size * 0.55, box.y + box.h / 2 + 1, style);
  g.restore();
  return box;
}

/** Names a file below its sheet, as long as the view is too wide for the name that is on the sheet itself. */
export function name(g: Brush, scene: Scene, file: FileState, alpha: number): void {
  const small = scene.course instanceof Case ? 1 - part(scene.camera.zoom, 1, 1.06) : 1;
  label(g, scene, shortName(file.path), { x: middle(file.view).x, y: file.view.y + file.view.h + 12 }, { alpha: alpha * small, key: file.index + 20 });
}

/** Text on paper without a label around it, with its middle at a point. Returns how wide it is. */
export function plain(g: Brush, scene: Scene, text: string, x: number, y: number, size: number, color = scene.theme.colors.onPanel): number {
  const style = { size, color, align: "center" } as const;
  write(g, scene, text, x, y, style);
  return measure(g, scene, text, style);
}

/** What is on a slip besides its text. */
export interface SlipStyle {
  /** Progress of the step, by which it comes in. */
  p: number;
  alpha?: number;
  /** The sign in front of the text. */
  from?: string;
  /** The color of that sign and of the edge. */
  mark?: string;
  lines?: { text: string; color: string }[];
  /** Pixels that stay free at its right end. */
  spare?: number;
}

/**
 * A strip of paper at the bottom of the frame on which a command is typed. It
 * is the size of the stage's own, but held by tape. Returns its box.
 */
export function slip(g: Brush, scene: Scene, text: string, typed: number, { p, alpha = 1, from = "$", mark, lines = [], spare = 0 }: SlipStyle): Box {
  const { width } = scene.frame;
  const { colors } = scene.theme;
  const size = 32;
  const inner = Math.min(width - 200, safeArea(scene.frame).w - 64);
  const room = Math.floor((inner - spare) / (size * 0.6)) - 2;
  const shown = text.length > room ? `${text.slice(0, room - 1)}…` : text;
  const said = lines.map((line) => ({ ...line, text: line.text.slice(0, Math.floor(inner / (26 * 0.6))) }));
  const wide = Math.max((shown.length + 2) * size * 0.6 + spare, ...said.map((line) => line.text.length * 26 * 0.6)) + 64;
  const high = 72 + said.length * 40 + (said.length ? 8 : 0);
  const come = easeOut(part(p, 0, 0.1));
  const box = { x: (width - wide) / 2, y: safeBottom(scene.frame, 54) - high + 26 * (1 - come), w: wide, h: high };
  const solid = clamp(1 - 3 * (1 - alpha)) * come;
  if (solid <= 0) return box;
  const sign = mark ?? colors.mutedOnPanel;
  const clear = mix(colors.panel, scene.scenery.ground, 0.38);
  g.save();
  g.globalAlpha *= solid;
  sheet(g, scene, box, { key: text.length + 30, lift: 13, rough: 1.8 });
  tape(g, { x: box.x + 10, y: box.y + 9 }, 74, 24, -0.62, clear, 0.72);
  tape(g, { x: box.x + box.w - 10, y: box.y + 9 }, 74, 24, 0.62, clear, 0.72);
  write(g, scene, from, box.x + 34, box.y + 37, { size, color: sign, weight: 800 });
  const letters = Math.round(clamp(typed) * shown.length);
  write(g, scene, shown.slice(0, letters), box.x + 34 + size * 1.2, box.y + 37, { size, color: colors.onPanel });
  if (typed < 1) {
    g.fillStyle = colors.agent;
    g.fillRect(box.x + 36 + size * 1.2 + letters * size * 0.6, box.y + 20, size * 0.5, 34);
  }
  for (const [index, line] of said.entries()) write(g, scene, line.text, box.x + 34, box.y + 92 + index * 40, { size: 26, color: line.color, line: index + 1 });
  g.restore();
  return box;
}

/** The command of a step, with what it said once it is done. A failure that says nothing gets a cross. */
export function command(g: Brush, { data, p, out, scene, theme }: Pick<Shot<"run">, "data" | "p" | "out" | "scene" | "theme">, spare = 0): Box {
  const color = data.ok ? theme.colors.good : theme.colors.bad;
  const silent = !data.ok && data.output.length === 0;
  const box = slip(g, scene, data.command, part(p, 0, 0.3), { p, alpha: 1 - out, spare: silent ? 78 : spare, ...(p > 0.42 ? { mark: color, lines: data.output.map((text) => ({ text, color })) } : {}) });
  if (silent) {
    const [at, arm] = [{ x: box.x + box.w - 56, y: box.y + box.h / 2 }, 17];
    for (const [index, side] of [1, -1].entries()) grease(g, [-1, -0.3, 0.3, 1].map((step) => ({ x: at.x + step * arm, y: at.y + step * arm * side })), 6, color, easeOut(part(p, 0.44 + index * 0.07, 0.52 + index * 0.07)), clamp(1 - 3 * out));
  }
  return box;
}

/** The code of an edit on its sheet, and where on the board and in time it is. */
export interface Draft {
  /** The sheet, which is a little larger than the panel with the code. */
  sheet: Box;
  panel: Box;
  /** How far the code is written. */
  typed: number;
  fit: ReturnType<typeof panel>;
  title: string;
  alpha: number;
}

/** Whether a slip is at the bottom of the frame at some point of an edit. */
function crowded({ scene, age, seconds, step }: Shot<"edit">): boolean {
  const from = scene.t - age;
  return scene.steps.some((slot) => slot.step.id !== step.id && ["run", "search", "commit"].includes(slot.step.action) && slot.start < from + seconds - 0.05 && from + 0.05 < slot.end);
}

/** Space between the code and the edge of its sheet. */
const PAD = 12;

/**
 * The changed lines, typed on a sheet that comes off the board and toward the
 * viewer. It is opaque in every shape of the frame, as dark letters would
 * drown in what is behind them. `below` draws what lies under the sheet, and
 * `above` what holds it, such as tape. Returns nothing when there is no code to read.
 */
export function codeSheet(g: Brush, shot: Shot<"edit">, { from = 0.1, to = 0.82, style = {}, below, above }: { from?: number; to?: number; style?: PanelStyle; below?: (draft: Draft) => void; above?: (draft: Draft) => void } = {}): Draft | null {
  const { visits, data, p, out, scene } = shot;
  const file = visits[0]?.file;
  if (!file || scene.abstract || data.lines.length === 0) return null;
  const title = summary(file.path, data);
  const options = { title, ...style };
  const fit = panel(scene, data.lines, options);
  const beside = keepInside(scene, { ...besideFile(scene, file, fit, 110), w: fit.w, h: fit.h }, 40);
  // Somebody else may type a command at the same time, whose slip needs the bottom of the frame.
  const own = crowded(shot) ? { ...beside, y: Math.max(40, scene.inset + 12, Math.min(beside.y, safeBottom(scene.frame, 0) - 180 - fit.h)) } : beside;
  const come = easeOut(part(p, 0, 0.13));
  const goal = { x: own.x - PAD, y: own.y - PAD, w: own.w + PAD * 2, h: own.h + PAD * 2 };
  const draft: Draft = { sheet: boxBetween(file.view, goal, come), panel: own, typed: part(p, from, to), fit, title, alpha: 1 - out };
  below?.(draft);
  if (p <= 0) return draft;
  g.save();
  g.globalAlpha *= clamp(come * 3) * (1 - out);
  sheet(g, scene, draft.sheet, { key: file.index + 60, lift: 8 + 10 * come, rough: 1.3 });
  g.restore();
  diff(g, scene, data.lines, own, draft.typed, { ...options, alpha: part(p, 0.08, 0.15) * (1 - out) });
  if (!above) return draft;
  g.save();
  g.globalAlpha *= part(p, 0.1, 0.16) * (1 - out);
  above(draft);
  g.restore();
  return draft;
}

/** The sheet of a file, held in front of the board: `at` is its middle, and `size` how many pixels a unit takes. */
export function held(g: Brush, scene: Scene, file: FileState, at: Point, size: number, tilt: number, alpha = 1, lift = 14): void {
  if (!(scene.course instanceof Case) || alpha <= 0) return;
  const spot = scene.course.spot(file.path);
  // Close to the eye it is as bright as paper gets, however dark the board is.
  const own = tonesOf(scene);
  const tones = { ...own, paper: mix(own.paper, own.leaf, 0.5) };
  const { w, h } = file.box;
  g.save();
  g.globalAlpha *= clamp(alpha);
  g.translate(at.x, at.y);
  g.rotate(tilt);
  g.scale(size, size);
  g.translate(-w / 2, -h / 2);
  for (const [far, strength] of [[0.5, 0.2], [1.1, 0.14], [1.9, 0.09]] as const) {
    g.save();
    g.translate((lift * far * 0.4) / size, (lift * far) / size);
    outline(g, w, h, file.index, 1.2);
    g.fillStyle = fade(tones.dark, strength);
    g.fill();
    g.restore();
  }
  face(g, scene, file, spot, tones);
  g.restore();
}

/** Every sheet that is at a place on screen, as it would be seen `size` times as large around `at`. For what lies under a lens. */
export function magnified(g: Brush, scene: Scene, files: FileState[], at: Point, size: number): void {
  if (!(scene.course instanceof Case)) return;
  const { camera, frame, course } = { ...scene, course: scene.course };
  const own = tonesOf(scene);
  const tones = { ...own, paper: own.leaf };
  g.save();
  g.translate(at.x, at.y);
  g.scale(size, size);
  g.translate(-at.x, -at.y);
  g.translate(frame.width / 2, frame.height / 2);
  g.scale(camera.zoom, camera.zoom);
  g.translate(-camera.x, -camera.y);
  for (const file of files) {
    const spot = course.spot(file.path);
    g.save();
    g.translate(file.box.x + file.box.w / 2, file.box.y + PIN);
    g.rotate(lean(spot, file));
    // It is turned over under the lens as well.
    if (!file.created) g.scale(Math.max(0.03, Math.abs(Math.cos(Math.PI * file.seen))), 1);
    fromPin(g, file.box.w);
    if (file.seen > 0.5 || file.created) face(g, scene, file, spot, tones);
    else back(g, scene, file, spot, tones);
    g.restore();
  }
  g.restore();
}

/** A pencil with its tip at `tip`, seen from above. `turn` is the direction from the tip to its end. */
export function pencil(g: Brush, scene: Scene, tip: Point, color: string, { turn = -0.85, size = 1, alpha = 1 }: { turn?: number; size?: number; alpha?: number } = {}): void {
  if (alpha <= 0) return;
  const { paper, ink, dark } = tonesOf(scene);
  const shape = (fill: string, ...points: [number, number][]) => {
    g.beginPath();
    for (const [index, [x, y]] of points.entries()) index === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
    g.closePath();
    g.fillStyle = fill;
    g.fill();
  };
  g.save();
  g.globalAlpha *= clamp(alpha);
  g.save();
  g.translate(tip.x + 5 * size, tip.y + 12 * size);
  g.rotate(turn + 0.07);
  g.scale(size, size);
  shape(fade(dark, 0.26), [0, 0], [30, -8], [188, -8], [188, 8], [30, 8]);
  g.restore();
  g.translate(tip.x, tip.y);
  g.rotate(turn);
  g.scale(size, size);
  shape(mix(paper, ink, 0.24), [0, 0], [32, -9], [32, 9]);
  shape(color, [0, 0], [11, -3.2], [11, 3.2]);
  shape(mix(color, "#000000", 0.25), [32, -9], [182, -9], [182, -3], [32, -3]);
  shape(color, [30, -3], [182, -3], [182, 4], [30, 4]);
  shape(mix(color, "#ffffff", 0.25), [32, 4], [182, 4], [182, 9], [32, 9]);
  shape(mix(paper, ink, 0.45), [182, -9], [196, -9], [196, 9], [182, 9]);
  g.restore();
}

/** Counting strokes as somebody makes them with a pencil, in bundles of five. Returns how wide they are. */
export function tally(g: Brush, at: Point, count: number, size: number, color: string, k: number): number {
  const done = count * clamp(k);
  g.beginPath();
  let x = at.x;
  for (let index = 0; index < count; index++) {
    const long = clamp(done - index);
    const lean = (noise(index, 12) - 0.5) * size * 0.16;
    if (index % 5 === 4) {
      if (long > 0) {
        g.moveTo(x - size * 1.24, at.y + size * 0.3);
        g.lineTo(x - size * 1.24 + size * 1.34 * long, at.y + size * 0.3 - size * 0.66 * long);
      }
      x += size * 0.34;
      continue;
    }
    if (long > 0) {
      g.moveTo(x + lean, at.y - size * 0.5);
      g.lineTo(x + lean * 0.4, at.y - size * 0.5 + size * long);
    }
    x += size * 0.3;
  }
  g.lineWidth = Math.max(2.4, size * 0.11);
  g.lineCap = "round";
  g.strokeStyle = color;
  g.stroke();
  return x - at.x;
}

/** A check mark as a pencil draws it, as far as `k`. */
export function tick(g: Brush, at: Point, size: number, k: number, color: string, width = size * 0.16): void {
  if (k <= 0) return;
  const down = clamp(k / 0.35);
  const up = easeInOut(part(k, 0.35, 1));
  g.beginPath();
  g.moveTo(at.x - size * 0.5, at.y - size * 0.02);
  g.lineTo(at.x - size * 0.5 + size * 0.36 * down, at.y - size * 0.02 + size * 0.44 * down);
  if (up > 0) g.quadraticCurveTo(at.x - size * 0.14 + size * 0.2 * up, at.y + size * 0.42 - size * 0.62 * up, at.x - size * 0.14 + size * 0.78 * up, at.y + size * 0.42 - size * 1.02 * up);
  g.lineWidth = width;
  g.lineCap = "round";
  g.lineJoin = "round";
  g.strokeStyle = color;
  g.stroke();
}

/** The numbers at the end of a film on a label: how many sheets, and the lines that came and went. */
export function totals(g: Brush, { data, p, scene, theme, frame }: Pick<Shot<"end">, "data" | "p" | "scene" | "theme" | "frame">): void {
  const alpha = part(p, 0.3, 0.42);
  if (data.files === 0 || alpha <= 0) return;
  const { onPanel, good, bad } = theme.colors;
  const size = 34;
  const count = (value: number) => value.toLocaleString("en-US");
  const pieces = [
    { text: count(data.files), color: data.ok ? onPanel : bad },
    { text: `+${count(data.added)}`, color: good },
    ...(data.removed ? [{ text: `−${count(data.removed)}`, color: bad }] : []),
  ];
  const [icon, gap] = [34, 30];
  const wide = pieces.reduce((sum, { text }) => sum + text.length * size * 0.6 + gap, 52 + icon + 14 - gap);
  const box = { x: (frame.width - wide) / 2, y: safeBottom(frame, 46) - 64, w: wide, h: 64 };
  g.save();
  g.globalAlpha *= alpha;
  sheet(g, scene, box, { key: 77, lift: 10 });
  let x = box.x + 26;
  const y = box.y + box.h / 2;
  // Three sheets on top of each other, in place of the word.
  for (const off of [8, 4, 0]) {
    g.fillStyle = theme.colors.panel;
    g.fillRect(x + off, y - 17 + 8 - off, 22, 26);
    g.lineWidth = 2.4;
    g.strokeStyle = pieces[0]?.color ?? onPanel;
    g.strokeRect(x + off, y - 17 + 8 - off, 22, 26);
  }
  x += icon + 14;
  for (const { text, color } of pieces) {
    write(g, scene, text, x, y + 1, { size, color, weight: 800 });
    x += text.length * size * 0.6 + gap;
  }
  g.restore();
}
