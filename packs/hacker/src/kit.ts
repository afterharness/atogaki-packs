import { besideFile, clamp, contrast, diff, fade, keepInside, measure, middle, mix, panel, part, safeBottom, shortName, tag, terminal, typeOnly, write, type Box, type Brush, type FileState, type Point, type Scene, type Shot, type Theme } from "@atogaki/stage";
import { NORTH, spot, type Dial, type Way } from "./dial.js";
import { Vault } from "./vault.js";

/** What the world and the animations share: the sizes of plates and pins, where they are on screen, and the texts. */

type DiffLine = Parameters<typeof diff>[2][number];

/** A small, stable number from 0 to 1 for a pair of whole numbers. */
export function noise(a: number, b: number): number {
  let state = Math.imul(a + 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35);
  state = Math.imul(state ^ (state >>> 15), 0x2c1b3c6d);
  return ((state ^ (state >>> 13)) >>> 0) / 4294967296;
}

/** Thickness of a plate. It grows ever slower, so that long files stay on their ring. */
export const depth = (lines: number, most: number): number => 9 + (most - 9) * (1 - Math.exp(-Math.max(0, lines) / 240));

/** Room for one pin, along the ring. */
export const PIN = 9.5;

/** How many pins a file has: more for more lines, as far as they fit on its plate. */
export const pinsFor = (lines: number, long: number): number => Math.max(2, Math.min(2 + 0.62 * Math.sqrt(Math.max(0, lines)), Math.floor((long - 8) / PIN)));

/** Length of a pin, which makes every plate look like a key of its own. */
export const pinLength = (file: { index: number }, pin: number): number => 5 + 8 * noise(file.index + 3, pin + 1);

/** The color of a file's folder. */
export const paint = ({ theme }: Scene, { group }: Pick<FileState, "group">): string => theme.colors.files[group % theme.colors.files.length] as string;

/**
 * The theme's colors for what is drawn on the vault itself. They are made to
 * be read on a dark panel, and in some themes the surroundings get bright, so
 * there they come out darker.
 */
export function engraved({ theme, scenery }: Scene): Theme["colors"] {
  const { colors } = theme;
  const bright = clamp(0.5 + (contrast(scenery.horizon, colors.panel) - contrast(scenery.horizon, colors.onPanel)) * 0.5);
  if (bright <= 0) return colors;
  const ink = (color: string, amount: number) => mix(color, colors.panel, amount * bright);
  return {
    ...colors,
    onPanel: ink(colors.onPanel, 0.9), mutedOnPanel: ink(colors.mutedOnPanel, 0.6),
    agent: ink(colors.agent, 0.4), look: ink(colors.look, 0.45), good: ink(colors.good, 0.45), bad: ink(colors.bad, 0.25),
  };
}

export const isCheck = (kind: string): boolean => ["test", "build", "lint"].includes(kind);

/** The vault on screen: its middle, and the sizes that the animations go by, in units of the dial. */
export interface Face extends Dial {
  size: number;
  core: number;
  /** Distances of the lanes and of the bars, from the inside out. */
  lanes: number[];
  locks: number[];
  vault?: Vault;
}

/**
 * The vault as it is on screen right now. Animations may also join a film in
 * another world, which has none. There they draw one in the middle of the frame.
 */
export function faceOf(scene: Scene): Face {
  const { frame: { width, height }, camera, course } = scene;
  if (course instanceof Vault) {
    const { size, core, lanes, locks } = course.floor;
    return { x: width / 2 - camera.x * camera.zoom, y: height / 2 - camera.y * camera.zoom, zoom: camera.zoom, size, core, lanes, locks: [...locks].reverse(), vault: course };
  }
  const size = Math.min(width, height) * 0.38;
  return { x: width / 2, y: height * 0.46, zoom: 1, size, core: size * 0.12, lanes: [0.3, 0.5, 0.7, 0.9].map((share) => share * size), locks: [0.4, 0.6, 0.8, 0.95].map((share) => share * size) };
}

/** The plate of a file on screen: a piece of a ring of `dial`, with its middle at `r` and `a`. */
export interface Seat {
  dial: Dial;
  r: number;
  a: number;
  half: number;
  tall: number;
}

/** Where the plate of a file is. In other worlds, it is a piece of a ring over whatever stands for the file there. */
export function seatOf(scene: Scene, file: FileState): Seat {
  const face = faceOf(scene);
  const plate = face.vault?.floor.plates.get(file.path);
  if (face.vault && plate) return { dial: face, r: plate.r, a: plate.a, half: plate.half, tall: depth(file.lines, face.vault.floor.thick) };
  const at = middle(file.view);
  return { dial: { x: at.x, y: file.view.y + 290, zoom: 1 }, r: 300, a: NORTH, half: clamp(file.view.w, 60, 170) / 600, tall: 20 };
}

/** A line through a list of points, which something can move along. */
export type Track = Point[];

/** A way over the dial as a track on screen. */
export function toTrack(dial: Dial, way: Way): Track {
  return way.flatMap((to, index) => {
    const from = way[index - 1];
    if (!from || from.a === to.a) return [spot(dial, to.r, to.a)];
    const steps = Math.max(1, Math.ceil(Math.abs(to.a - from.a) / 0.06));
    return Array.from({ length: steps }, (_, step) => spot(dial, to.r, from.a + ((to.a - from.a) * (step + 1)) / steps));
  });
}

/** The point at `k` of a track, from 0 to 1. */
export function onTrack(track: Track, k: number): Point {
  const long = track.slice(1).map((to, index) => Math.hypot(to.x - (track[index] as Point).x, to.y - (track[index] as Point).y));
  let left = clamp(k) * long.reduce((sum, length) => sum + length, 0);
  for (const [index, length] of long.entries()) {
    const [a, b] = [track[index] as Point, track[index + 1] as Point];
    if (left <= length && length > 0) return { x: a.x + ((b.x - a.x) * left) / length, y: a.y + ((b.y - a.y) * left) / length };
    left -= length;
  }
  return track.at(-1) ?? { x: 0, y: 0 };
}

/** Draws a track from its beginning to `k`, or from `from` on. */
export function strokeTrack(g: Brush, track: Track, from: number, to: number, width: number, color: string): void {
  if (to <= from || track.length < 2) return;
  const long = track.slice(1).map((next, index) => Math.hypot(next.x - (track[index] as Point).x, next.y - (track[index] as Point).y));
  const total = long.reduce((sum, length) => sum + length, 0);
  const [start, end] = [onTrack(track, from), onTrack(track, to)];
  g.beginPath();
  g.moveTo(start.x, start.y);
  let done = 0;
  for (const [index, length] of long.entries()) {
    done += length;
    if (done > from * total && done < to * total) g.lineTo((track[index + 1] as Point).x, (track[index + 1] as Point).y);
  }
  g.lineTo(end.x, end.y);
  g.lineWidth = width;
  g.lineCap = "butt";
  g.lineJoin = "miter";
  g.strokeStyle = color;
  g.stroke();
}

/**
 * A line from the edge of a code panel to the plate of a file: level or
 * upright to the rim, and then through the lanes and cuts of the vault.
 */
export function feed(scene: Scene, file: FileState, box: Box): Track {
  const face = faceOf(scene);
  const seat = seatOf(scene, file);
  const goal = spot(seat.dial, seat.r, seat.a);
  const beside = box.x > face.x;
  const far = (face.size + 4) * face.zoom;
  // Below the vault it starts off to the side, where there is some room between the two.
  const from = beside ? { x: box.x, y: clamp(face.y, box.y + 20, box.y + box.h - 20) } : { x: face.x + (goal.x < face.x ? -0.55 : 0.55) * far, y: box.y };
  if (!face.vault) return [from, beside ? { x: goal.x, y: from.y } : { x: from.x, y: goal.y }, goal];
  const a = beside ? Math.asin(clamp((from.y - face.y) / far, -0.9, 0.9)) : Math.acos(clamp((from.x - face.x) / far, -0.9, 0.9));
  return [from, ...toTrack(face, face.vault.wayIn(file.path, a))];
}

/**
 * Adds a cell of two by four marks to one of two paths: a byte, with a mark
 * for every bit that is set. It looks like data, and nothing can be read off it.
 */
export function traceByte(on: Path2D, off: Path2D, at: Point, size: number, code: number): void {
  const dot = size * 0.17;
  for (let bit = 0; bit < 8; bit++) {
    const x = at.x + ((bit % 2) - 0.5) * size * 0.34;
    const y = at.y + (Math.floor(bit / 2) - 1.5) * size * 0.27;
    ((code >> bit) & 1 ? on : off).rect(x - dot / 2, y - dot / 2, dot, dot);
  }
}

/** The bytes of a change, line by line, each with what happens to its line. Hidden text has none of its own, so it gets others. */
export function bytesOf(lines: DiffLine[], most: number): { code: number; op: DiffLine["op"] }[] {
  const all = lines.flatMap(({ op, text }, row) => (op === " " ? [] : [...text.trim()].map((sign, column) => ({ op, code: sign === "█" ? Math.floor(noise(row + 5, column + 2) * 256) : sign.charCodeAt(0) & 255 }))));
  if (all.length <= most) return all;
  return Array.from({ length: most }, (_, index) => all[Math.floor((index * all.length) / most)] as (typeof all)[number]);
}

/** The lines of a change, as in `+64 −2`. */
const counts = ({ added, removed }: { added: number; removed: number }): string => `+${Math.round(added).toLocaleString("en-US")}${removed ? ` −${Math.round(removed).toLocaleString("en-US")}` : ""}`;

/**
 * Writes the name of a file large, in place of its name beside the vault. It
 * grows out of that one and back into it, so the two are never seen at once.
 * In other worlds, which have no names there, it is below the file.
 */
export function caption(g: Brush, scene: Scene, file: FileState, show: number, color: string, change?: { added: number; removed: number }): void {
  if (show <= 0.02) return;
  const name = typeOnly(shortName(file.path));
  const end = change ? ` ${counts(change)}` : "";
  const face = faceOf(scene);
  const note = face.vault?.floor.notes.find(({ path }) => path === file.path);
  const last = note?.bends.at(-1);
  if (!note || !last) {
    tag(g, scene, name + end, { x: middle(file.view).x, y: file.view.y + file.view.h + 16 }, { size: 24, anchor: "top", alpha: show, color });
    return;
  }
  const at = { x: face.x + last.x * face.zoom, y: face.y + last.y * face.zoom };
  // A long name gets smaller, and then it ends where the frame does, so that it never goes back over the vault.
  const room = (note.side > 0 ? scene.frame.width - at.x : at.x) - 20 - 20 * face.zoom;
  const small = note.size * face.zoom;
  const large = clamp(room / ((name.length + end.length) * 0.602), 20, 25);
  const size = small + (large - small) * clamp(show);
  const most = Math.floor(room / (size * 0.602)) - end.length;
  const words = (name.length <= most ? name : `${name.slice(0, Math.max(3, most - 1))}…`) + end;
  const style = { size, color: mix(scene.theme.colors.mutedOnPanel, color, show), weight: show > 0.5 ? 800 : 500, scenery: size < 20 } as const;
  const w = measure(g, scene, words, style) + 20 * face.zoom;
  const box = keepInside(scene, { x: note.side > 0 ? at.x - 2 : at.x + 2 - w, y: at.y + 1 - size * 0.66, w, h: size * 1.32 }, 20);
  g.fillStyle = fade(scene.theme.colors.panel, 0.96);
  g.fillRect(box.x, box.y, box.w, box.h);
  g.fillStyle = fade(color, show);
  g.fillRect(note.side > 0 ? box.x : box.x + box.w - 3, box.y, 3, box.h);
  write(g, scene, words, box.x + 10 * face.zoom, box.y + box.h / 2 + 1, style);
}

/**
 * The code of an edit, in the middle of its part of the frame, under a scale
 * that fills up as it is written. Without any code to read it is the name of
 * the file with the number of its lines. Returns the panel, if there is one.
 */
export function script(g: Brush, shot: Shot<"edit">, options: { most?: number; from?: number } = {}): Box | null {
  const { visits, data, p, out, scene, theme } = shot;
  const file = visits[0]?.file;
  if (!file) return null;
  const { from = 0.1, most = 30 } = options;
  const show = part(p, from - 0.1, from) * (1 - out);
  if (scene.abstract || data.lines.length === 0) {
    const k = part(p, from, 0.78);
    caption(g, scene, file, show, theme.colors.good, { added: data.added * k, removed: data.removed * k });
    return null;
  }
  if (show <= 0) return null;
  const style = { title: `${shortName(file.path)}  ${counts(data)}`, most, least: 22 };
  const { w, h } = panel(scene, data.lines, style);
  const { board, frame } = scene;
  const at = board ? { x: board.x + (board.w - w) / 2, y: board.y + (frame.width > frame.height ? (board.h - h) / 2 : 0) } : besideFile(scene, file, { w, h });
  const typed = part(p, from, 0.79);
  const box = diff(g, scene, data.lines, at, typed, { ...style, alpha: show });
  g.fillStyle = fade(theme.colors.mutedOnPanel, 0.35 * show);
  g.fillRect(box.x, box.y - 8, box.w, 2);
  g.fillStyle = fade(theme.colors.agent, show);
  g.fillRect(box.x, box.y - 8, box.w * typed, 2);
  return box;
}

/** The command of a step, with what it said once it is done. */
export function command(g: Brush, { data, p, out, scene, theme }: Shot<"run">): void {
  const color = data.ok ? theme.colors.good : theme.colors.bad;
  terminal(g, scene, data.command, part(p, 0, 0.3), { alpha: 1 - out, ...(p > 0.45 ? { mark: color, lines: data.output.map((text) => ({ text, color })) } : {}) });
}

/** The numbers at the end of a film. The files are counted with the sign of a plate, as there is no word for them. */
export function totals(g: Brush, { data, p, scene, theme, frame }: Shot<"end">): void {
  if (data.files === 0) return;
  const { colors } = theme;
  const size = 32;
  const count = (value: number) => value.toLocaleString("en-US");
  const pieces = [
    { text: count(data.files), color: data.ok ? colors.onPanel : colors.bad },
    { text: `+${count(data.added)}`, color: data.ok ? colors.good : colors.bad },
    ...(data.removed ? [{ text: `−${count(data.removed)}`, color: colors.mutedOnPanel }] : []),
  ];
  const wide = pieces.map(({ text, color }) => measure(g, scene, text, { size, color, weight: 800 }));
  const w = wide.reduce((sum, width) => sum + width + 26, 0) + 72;
  const box = { x: (frame.width - w) / 2, y: safeBottom(frame, 48) - 58, w, h: 58 };
  const alpha = part(p, 0.3, 0.42);
  g.save();
  g.globalAlpha *= alpha;
  g.fillStyle = colors.panel;
  g.fillRect(box.x, box.y, box.w, box.h);
  g.beginPath();
  g.arc(box.x + 38, box.y + 62, 34, NORTH - 0.5, NORTH + 0.5);
  g.lineWidth = 10;
  g.strokeStyle = pieces[0]?.color ?? colors.onPanel;
  g.stroke();
  let x = box.x + 68;
  for (const [index, { text, color }] of pieces.entries()) {
    write(g, scene, text, x, box.y + box.h / 2 + 1, { size, color, weight: 800 });
    x += (wide[index] as number) + 26;
  }
  g.restore();
}
