import { besideFile, clamp, codeBeside, diff, easeBack, easeInOut, measure, middle, part, panel, shortName, terminal, typeOnly, write, type Box, type Brush, type FileState, type PanelStyle, type Point, type Scene, type Shot } from "@atogaki/stage";
import type { Station } from "./map.js";
import { inksOf, lineColor, plate, stroke, textOn } from "./print.js";
import { Service } from "./service.js";

/** What several animations share: signs, the display with the code, and where things are on the screen. */

/** `easeBack` for sizes: rounding can put its start a hair below zero, which no circle can have. */
export const pop = (k: number): number => Math.max(0, easeBack(k));

/** A small, stable number from 0 to 1 for a pair of whole numbers. */
export const noise = (a: number, b: number): number => ((Math.imul(a * 7919 + 13, b * 104729 + 7) >>> 0) % 1000) / 1000;

export const isCheck = (kind: string): boolean => ["test", "build", "lint"].includes(kind);

/** The timetable, if the film plays on this pack's map and not in another world. */
export const serviceOf = ({ course }: Scene): Service | undefined => (course instanceof Service ? course : undefined);

/** A place on the map, in pixels of the frame. */
export const onScreen = ({ camera, frame }: Scene, { x, y }: Point): Point => ({ x: (x - camera.x) * camera.zoom + frame.width / 2, y: (y - camera.y) * camera.zoom + frame.height / 2 });

/** Draws in the units of the map, for what has to lie exactly on a line. */
export function onMap(g: Brush, { camera, frame }: Scene, draw: () => void): void {
  g.save();
  g.translate(frame.width / 2, frame.height / 2);
  g.scale(camera.zoom, camera.zoom);
  g.translate(-camera.x, -camera.y);
  draw();
  g.restore();
}

/** Where the track of a station is on the screen. In other worlds, a file is where its middle is. */
export function stopOf(scene: Scene, file: FileState): Point {
  const station = serviceOf(scene)?.map.stations.get(file.path);
  return station ? onScreen(scene, station) : middle(file.view);
}

export const stationOf = (scene: Scene, file: FileState): Station | undefined => serviceOf(scene)?.map.stations.get(file.path);

/** The color of the line that a file is on. */
export const colorOf = (scene: Scene, file: FileState): string => lineColor(scene, serviceOf(scene)?.map.stations.get(file.path)?.line.group ?? file.group, inksOf(scene));

/** `limiter.ts  +64 −2`. */
export const summary = (path: string, { added, removed }: { added: number; removed: number }): string =>
  `${shortName(path)}  +${added.toLocaleString("en-US")}${removed ? ` −${removed.toLocaleString("en-US")}` : ""}`;

export interface SignStyle {
  size?: number;
  /** The color of the plate; dark unless given. */
  color?: string;
  alpha?: number;
  /** Which point of the sign sits at the given position. */
  anchor?: "left" | "center" | "right";
  weight?: 500 | 800;
}

/** A plate with text in the lettering of the map, kept inside the frame. Returns its box. */
export function sign(g: Brush, scene: Scene, words: string, at: Point, { size = 26, color, alpha = 1, anchor = "center", weight = 800 }: SignStyle = {}): Box {
  const { colors, fonts } = scene.theme;
  const text = typeOnly(words);
  const style = { size, weight, font: fonts.display, color: color ? textOn(color) : colors.onPanel } as const;
  const [w, h] = [measure(g, scene, text, style) + size * 1.1, size * 1.62];
  const left = at.x - (anchor === "center" ? w / 2 : anchor === "right" ? w : 0);
  const box = { x: clamp(left, 30, Math.max(30, scene.frame.width - 30 - w)), y: clamp(at.y - h / 2, scene.inset + 16, scene.frame.height - 30 - h), w, h };
  if (alpha <= 0) return box;
  g.save();
  g.globalAlpha *= clamp(alpha);
  plate(g, box, color ?? colors.panel);
  write(g, scene, text, box.x + size * 0.55, box.y + h / 2 + size * 0.04, style);
  g.restore();
  return box;
}

/** A line of text that is typed at the foot of the frame: a command, or what is searched for. */
export function line(g: Brush, scene: Scene, text: string, typed: number, out: number, options: { lines?: { text: string; color: string }[]; mark?: string; from?: string } = {}): Box {
  return terminal(g, scene, text, typed, { ...options, alpha: 1 - out });
}

/** The command of a step, with what it said once it is done. */
export function command(g: Brush, { data, p, out, scene, theme }: Pick<Shot<"run">, "data" | "p" | "out" | "scene" | "theme">): Box {
  const color = data.ok ? theme.colors.good : theme.colors.bad;
  const said = data.output.length > 0 || data.ok || data.exit === null ? data.output : [String(data.exit)];
  return line(g, scene, data.command, part(p, 0, 0.3), out, p > 0.42 ? { mark: color, lines: said.map((text) => ({ text, color })) } : {});
}

/** The display that the code of an edit is on, and the room above it that an animation may draw in. */
export interface Display {
  box: Box;
  /** A strip that belongs to the display. Empty unless it was asked for. */
  strip: Box;
  color: string;
  /** What `panel` and `diff` have to be called with to get the same size. */
  style: PanelStyle;
}

/** Height of the band in the color of the line, along the top of a display. */
const BAND = 9;

/**
 * Where the display of an edit goes. The camera leaves one side of the frame
 * to it, or the lower half of a square one. `strip` is the height of a
 * picture above the code.
 */
export function displayOf(shot: Pick<Shot<"edit">, "visits" | "data" | "scene">, strip = 0): Display | undefined {
  const { visits, data, scene } = shot;
  const file = visits[0]?.file;
  if (!file || scene.abstract || data.lines.length === 0) return undefined;
  const { frame, board, inset } = scene;
  const isWide = frame.width > frame.height;
  const title = summary(file.path, data);
  const shown = board ? 0 : strip;
  const style = { title, least: 24, most: isWide ? 38 : 34, wide: frame.width * (isWide ? 0.455 : 0.88), high: (isWide ? frame.height * 0.72 : frame.height * 0.45) - shown * (isWide ? 0.6 : 0.4) };
  const { w, h } = panel(scene, data.lines, style);
  const top = Math.max(36, inset + 20) + shown + BAND;
  const service = serviceOf(scene);
  const side = service?.aside(file.path) ?? 1;
  // Small ones are in the middle of their half of the frame, and large ones reach to its edge.
  const x = !isWide ? (frame.width - w) / 2 : side > 0 ? Math.min(frame.width - 56 - w, frame.width * 0.72 - w / 2) : Math.max(56, frame.width * 0.28 - w / 2);
  const at = board || !service ? besideFile(scene, file, { w, h }) : { x, y: isWide ? (frame.height - h + shown) / 2 : frame.height - h - 56 };
  const box = { x: clamp(at.x, 36, Math.max(36, frame.width - 36 - w)), y: clamp(at.y, Math.min(top, frame.height - 36 - h), frame.height - 36 - h), w, h };
  return { box, strip: { x: box.x, y: box.y - BAND - shown, w, h: shown }, color: colorOf(scene, file), style };
}

/**
 * Shows the code of an edit on a display like those on a platform: a dark
 * plate with a band in the color of the line. `draw` gets the strip above the
 * code, if there is one. Without code to read, the change is on a sign.
 */
export function display(g: Brush, shot: Shot<"edit">, strip = 0, draw?: (strip: Box, place: Display) => void): Box | undefined {
  const { visits, data, p, out, scene, theme } = shot;
  const file = visits[0]?.file;
  if (!file) return undefined;
  if (!serviceOf(scene) && !strip) return codeBeside(g, shot) ?? undefined;
  const place = displayOf(shot, strip);
  const show = easeInOut(part(p, 0, 0.12));
  if (!place) {
    const at = stopOf(scene, file);
    if (!scene.abstract) sign(g, scene, summary(file.path, data), { x: at.x, y: at.y + 70 }, { alpha: part(p, 0.08, 0.2) * (1 - out) });
    return undefined;
  }
  const { box, strip: room, color, style } = place;
  const all = { x: box.x, y: room.y, w: box.w, h: box.y + box.h - room.y };
  g.save();
  g.globalAlpha *= show * (1 - out);
  g.translate(0, (1 - show) * 24);
  plate(g, { x: all.x - 5, y: all.y - 5, w: all.w + 10, h: all.h + 10 }, inksOf(scene).paper, 14);
  plate(g, all, theme.colors.panel, 10);
  g.save();
  g.beginPath();
  g.roundRect(all.x, all.y, all.w, all.h, 10);
  g.clip();
  if (room.h > 0) draw?.(room, place);
  g.fillStyle = color;
  g.fillRect(box.x, box.y - BAND, box.w, BAND);
  g.restore();
  diff(g, scene, data.lines, box, (p - 0.1) / 0.7, style);
  g.restore();
  return box;
}

/** Whether several agents are at work, so that none of them can have the frame to itself. */
export const isShared = ({ steps, t, crew }: Scene): boolean => steps.filter(({ start, end }) => start <= t && t < end).length > 1 || (crew?.presence ?? 0) > 0.5;

/** A place next to a station for a picture of what happens there, for when it cannot have the whole frame. */
export function corner(scene: Scene, file: FileState): Box {
  const { frame, inset } = scene;
  const at = stopOf(scene, file);
  const [w, h] = [380, 236];
  const isLow = at.y > inset + (frame.height - inset) / 2;
  return { x: clamp(at.x - w / 2, 30, frame.width - 30 - w), y: clamp(isLow ? at.y - h - 44 : at.y + 44, inset + 20, frame.height - 150 - h), w, h };
}

/**
 * Keeps an animation off the code of edits that go on at the same time, when
 * several agents are at work. Everything it draws after this is cut out there.
 */
export function besideCode(g: Brush, scene: Scene): void {
  const { frame, steps, t } = scene;
  const boxes = steps.flatMap(({ step, start, end }) => {
    const file = step.action === "edit" && start <= t && t < end ? scene.file(step.data.path) : undefined;
    if (!file || step.action !== "edit") return [];
    if (scene.abstract) return isShared(scene) ? [corner(scene, file)] : [];
    const place = displayOf({ visits: [{ file, p: 0 }], data: step.data, scene });
    return place ? [place.box] : [];
  });
  if (boxes.length === 0) return;
  g.beginPath();
  g.rect(0, 0, frame.width, frame.height);
  for (const { x, y, w, h } of boxes) g.rect(x - 6, y - BAND - 6, w + 12, h + BAND + 12);
  g.clip("evenodd");
}

/** Lets the map step back behind something that is shown in front of it. */
export function veil(g: Brush, scene: Scene, alpha: number): void {
  if (alpha <= 0) return;
  g.save();
  g.globalAlpha *= alpha;
  g.fillStyle = inksOf(scene).paper;
  // The overview of a team stays as it is.
  g.fillRect(0, scene.inset, scene.frame.width, scene.frame.height - scene.inset);
  g.restore();
}

/** A line with turns of 45 degrees on the screen, drawn as far as `k`, with a rim of paper around it. */
export function route(g: Brush, scene: Scene, points: Point[], k: number, color: string, width: number): void {
  if (k <= 0 || points.length < 2) return;
  const long = points.slice(1).reduce((sum, { x, y }, index) => sum + Math.hypot(x - (points[index] as Point).x, y - (points[index] as Point).y), 0);
  const dash = k < 1 ? { dash: [long * k, long * 2] } : {};
  stroke(g, points, width + 7, inksOf(scene).paper, dash);
  stroke(g, points, width, color, dash);
}
