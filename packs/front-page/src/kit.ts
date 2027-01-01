import { besideFile, clamp, diff, fade, measure, mix, panel, part, safeArea, safeBottom, shortName, tag, terminal, write, type Box, type Brush, type FileState, type Point, type Scene, type Shot } from "@atogaki/stage";
import { setHeadline, writeWord } from "./headline.js";
import { BROAD, Page, PROOF_GAP } from "./page.js";
import { diamond, doubleRule, rule, shadow, stockOf } from "./paper.js";
import { setting, type Setting } from "./story.js";

/** What several animations share: slips of paper with text on them, and where things are on the screen. */

const grown = ({ x, y, w, h }: Box, by: number): Box => ({ x: x - by, y: y - by, w: w + by * 2, h: h + by * 2 });

/** Draws in the units of the page, for what has to lie exactly on it. */
export function onPage(g: Brush, { camera, frame }: Scene, draw: () => void): void {
  g.save();
  g.translate(frame.width / 2, frame.height / 2);
  g.scale(camera.zoom, camera.zoom);
  g.translate(-camera.x, -camera.y);
  draw();
  g.restore();
}

/** The paper of the whole page on the screen, or most of the frame in worlds without one. */
export function pageView(scene: Scene): Box {
  const { frame, camera, course } = scene;
  if (!(course instanceof Page)) return { x: frame.width * 0.06, y: Math.max(frame.height * 0.04, scene.inset), w: frame.width * 0.88, h: frame.safe.h * 0.92 - (scene.inset - frame.safe.y) };
  const { x, y, w, h } = course.sheet.page;
  return { x: (x - camera.x) * camera.zoom + frame.width / 2, y: (y - camera.y) * camera.zoom + frame.height / 2, w: w * camera.zoom, h: h * camera.zoom };
}

/** Where the articles begin on the screen. What is shown in front of the page goes below it, so that the headline can always be read. */
export function belowHeadline(scene: Scene): number {
  const { camera, frame, course, inset } = scene;
  const y = course instanceof Page ? (course.sheet.folio.y - camera.y) * camera.zoom + frame.height / 2 : 0;
  return Math.max(inset + 20, y);
}

/**
 * How an article is set, in screen pixels. In worlds without a page, a file
 * counts as an article of a single column.
 */
export function article(g: Brush, scene: Scene, file: FileState): Setting {
  const { camera, frame, course } = scene;
  if (!(course instanceof Page)) {
    const { view } = file;
    const pitch = 11;
    const box = { x: view.x + view.w / 2 - Math.max(view.w, 150) / 2, y: view.y, w: Math.max(view.w, 150), h: Math.max(view.h, 120) };
    const lines = Math.floor((box.h - 34) / pitch);
    return { box, size: 24, name: shortName(file.path), pitch, columns: [{ x: box.x, y: box.y + 34, w: box.w, lines }], room: lines, filled: lines, fresh: Math.min(3, file.fresh) };
  }
  const set = setting(g, scene, course, file);
  const k = camera.zoom;
  const at = (box: Box): Box => ({ x: (box.x - camera.x) * k + frame.width / 2, y: (box.y - camera.y) * k + frame.height / 2, w: box.w * k, h: box.h * k });
  return {
    ...set,
    box: at(set.box),
    size: set.size * k,
    pitch: set.pitch * k,
    columns: set.columns.map((column) => ({ ...at({ ...column, h: 0 }), lines: column.lines })),
    ...(set.picture ? { picture: at(set.picture) } : {}),
  };
}

/** The place of a line of an article, counted over all of its columns. */
export function lineAt({ columns, pitch }: Setting, line: number): Box {
  let left = Math.max(0, line);
  for (const column of columns) {
    if (left < column.lines) return { x: column.x, y: column.y + left * pitch, w: column.w, h: pitch };
    left -= column.lines;
  }
  const last = columns.at(-1) ?? { x: 0, y: 0, w: 0, lines: 0 };
  return { x: last.x, y: last.y + Math.max(0, last.lines - 1) * pitch, w: last.w, h: pitch };
}

/** A plain sheet with a fine edge, which lies `high` pixels above the page. Text goes on it. */
export function slip(g: Brush, scene: Scene, box: Box, high = 10): void {
  shadow(g, box, high);
  g.fillStyle = scene.theme.colors.panel;
  g.fillRect(box.x, box.y, box.w, box.h);
  g.lineWidth = 1;
  g.strokeStyle = fade(scene.theme.colors.onPanel, 0.35);
  g.strokeRect(box.x + 0.5, box.y + 0.5, box.w - 1, box.h - 1);
}

/** A small label on a slip of paper. */
export function ticket(g: Brush, scene: Scene, text: string, at: Point, { size = 24, color, alpha = 1, anchor = "center" }: { size?: number; color?: string; alpha?: number; anchor?: "center" | "top" | "bottom" } = {}): Box {
  const style = { size, anchor, ...(color ? { color } : {}) };
  const box = tag(g, scene, text, at, { ...style, alpha: 0 });
  if (alpha <= 0) return box;
  g.save();
  g.globalAlpha *= clamp(alpha);
  slip(g, scene, grown(box, 3), 7);
  tag(g, scene, text, at, style);
  g.restore();
  return box;
}

/**
 * Names the file of an article, if its headline on the page is too small to
 * read from here. Where it is large enough, a label would only say it twice.
 */
export function nameOf(g: Brush, scene: Scene, file: FileState, alpha: number): void {
  const set = article(g, scene, file);
  const isReadable = scene.course instanceof Page && file.born > 0.5 && set.size >= 23 && set.name === shortName(file.path) && set.box.y > scene.inset;
  if (isReadable || alpha <= 0) return;
  ticket(g, scene, shortName(file.path), { x: set.box.x + set.box.w / 2, y: set.box.y - 8 }, { alpha, anchor: "bottom" });
}

/** `limiter.ts  +64 −2`, as the title of a change. */
export const summary = ({ path, added, removed }: { path: string; added: number; removed: number }): string =>
  `${shortName(path)}  +${added.toLocaleString("en-US")}${removed ? ` −${removed.toLocaleString("en-US")}` : ""}`;

/** The command of a step on a slip at the foot of the frame, with what it said once it is done. */
export function command(g: Brush, { data, p, out, scene, theme }: Pick<Shot<"run">, "data" | "p" | "out" | "scene" | "theme">): void {
  const color = data.ok ? theme.colors.good : theme.colors.bad;
  const said = data.output.length > 0 || data.ok || data.exit === null ? data.output : [String(data.exit)];
  const options = p > 0.42 ? { mark: color, lines: said.map((text) => ({ text, color })) } : {};
  line(g, scene, data.command, part(p, 0, 0.3), out, options);
}

/** A line that is typed on a slip at the foot of the frame: a command, or what is searched for. */
export function line(g: Brush, scene: Scene, text: string, typed: number, out: number, options: { lines?: { text: string; color: string }[]; mark?: string; from?: string } = {}): Box {
  const box = terminal(g, scene, text, typed, { ...options, alpha: 0 });
  const alpha = clamp(1 - 3 * out);
  if (alpha <= 0) return box;
  g.save();
  g.globalAlpha *= alpha;
  slip(g, scene, grown(box, 5), 12);
  terminal(g, scene, text, typed, options);
  g.restore();
  return box;
}

/** A sentence in large type between two rules at the foot of the frame, for the subject of a commit. */
export function notice(g: Brush, scene: Scene, text: string, k: number, alpha: number): void {
  if (alpha <= 0) return;
  const { frame, theme } = scene;
  const room = { x: 0, y: 0, w: Math.min(frame.width - 150, frame.safe.w, 1250), h: 96 };
  const words = setHeadline(g, scene, text, room, { most: 46, least: 24 });
  const [left, right] = [Math.min(...words.map(({ x }) => x)), Math.max(...words.map(({ x, w }) => x + w))];
  const [up, down] = [Math.min(...words.map(({ y, size }) => y - size * 0.6)), Math.max(...words.map(({ y, size }) => y + size * 0.6))];
  const box = { x: 0, y: 0, w: right - left + 84, h: down - up + 42 };
  box.x = (frame.width - box.w) / 2;
  box.y = safeBottom(frame, 52) - box.h;
  g.save();
  g.globalAlpha *= clamp(alpha);
  slip(g, scene, box, 12);
  doubleRule(g, box.x + 14, box.y + 12, box.w - 28, theme.colors.onPanel, 3);
  doubleRule(g, box.x + 14, box.y + box.h - 12, box.w - 28, theme.colors.onPanel, 3, -1);
  const shown = clamp(k) * words.length;
  // Hidden words in the plain color of text would come out in many colors, and this is black print.
  const ink = mix(theme.colors.onPanel, theme.colors.panel, 0.02);
  for (const [index, word] of words.entries()) writeWord(g, scene, { ...word, x: word.x + box.x + 42 - left, y: word.y + box.y + 21 - up }, index, ink, clamp(shown - index));
  g.restore();
}

/**
 * Where the slip of an edit begins. Next to a very wide article there is no
 * room, so it goes on the left, as the lines that are written are at its end.
 */
function slipX({ frame, course, board }: Scene, file: FileState, x: number, w: number): number {
  const isBroad = !board && frame.width > frame.height && course instanceof Page && file.place.w > course.sheet.page.w * BROAD;
  return isBroad ? 36 : clamp(x, safeArea(frame).x, Math.max(safeArea(frame).x, safeArea(frame).x + safeArea(frame).w - w));
}

/**
 * The code of an edit on a galley proof: a long slip of paper beside its
 * article, as it comes out of the press before the page is made up. Returns
 * its place, or nothing when there is no code to read.
 */
export function galley(g: Brush, { visits, data, p, out, scene }: Shot<"edit">): Box | null {
  const file = visits[0]?.file;
  const show = part(p, 0, 0.12);
  if (!file || scene.abstract || data.lines.length === 0) return null;
  const title = summary({ ...data, path: file.path });
  const size = panel(scene, data.lines, { title });
  const at = besideFile(scene, file, size, PROOF_GAP);
  const { frame } = scene;
  // The same place as the panel gets, so that the slip is right under it.
  const box = { x: slipX(scene, file, at.x, size.w), y: clamp(at.y, Math.max(36, scene.inset), Math.max(36, scene.inset, safeBottom(frame) - size.h)), w: size.w, h: size.h };
  g.save();
  g.globalAlpha *= show * (1 - out);
  g.translate(0, (1 - show) * 26);
  const paper = { x: box.x - 12, y: box.y - 16, w: box.w + 24, h: box.h + 26 };
  slip(g, scene, paper, 14);
  doubleRule(g, paper.x + 10, paper.y + 9, paper.w - 20, scene.theme.colors.onPanel, 3.4);
  diff(g, scene, data.lines, box, (p - 0.1) / 0.7, { title });
  g.restore();
  return paper;
}

/** Calls `draw` with the article of an edit, then shows its code, or its numbers if there is none. */
export function setWork(g: Brush, shot: Shot<"edit">, draw: (set: Setting, file: FileState) => void): Box | null {
  const { visits, scene, p, out, data } = shot;
  const file = visits[0]?.file;
  if (!file) return null;
  const set = article(g, scene, file);
  g.save();
  g.globalAlpha *= 1 - out;
  draw(set, file);
  g.restore();
  const box = galley(g, shot);
  if (!box) {
    const { x, y, w, h } = set.box;
    ticket(g, scene, summary({ ...data, path: file.path }), { x: x + w / 2, y: y + h + 20 }, { size: 26, anchor: "top", alpha: part(p, 0.1, 0.25) * (1 - out) });
  }
  return box;
}

/** A small picture of a page with text on it: a count of files needs no word this way. */
function leaf(g: Brush, x: number, y: number, size: number, color: string): void {
  g.lineWidth = 2.4;
  g.strokeStyle = color;
  g.strokeRect(x, y - size / 2, size * 0.78, size);
  g.fillStyle = color;
  g.fillRect(x + size * 0.14, y - size * 0.34, size * 0.5, size * 0.16);
  for (const nth of [0, 1, 2]) g.fillRect(x + size * 0.14, y - size * 0.06 + nth * size * 0.15, size * (nth === 2 ? 0.3 : 0.5), 2.2);
}

/** The numbers at the end of a film, as a table between rules. Its foot is at `bottom`. */
export function ledger(g: Brush, { data, scene, theme }: Pick<Shot<"end">, "data" | "scene" | "theme">, bottom: number, alpha: number): void {
  if (data.files === 0 || alpha <= 0) return;
  const { onPanel, good, bad } = theme.colors;
  const style = { size: 44, weight: 800, font: theme.fonts.display } as const;
  const cells = [
    { text: data.files.toLocaleString("en-US"), color: data.ok ? onPanel : bad, lead: 44 },
    { text: `+${data.added.toLocaleString("en-US")}`, color: good, lead: 0 },
    ...(data.removed ? [{ text: `−${data.removed.toLocaleString("en-US")}`, color: bad, lead: 0 }] : []),
  ].map((cell) => ({ ...cell, w: measure(g, scene, cell.text, { ...style, color: cell.color }) + cell.lead + 56 }));
  const w = cells.reduce((sum, cell) => sum + cell.w, 0);
  const h = 84;
  const box = { x: (scene.frame.width - w) / 2, y: bottom - h, w, h };
  g.save();
  g.globalAlpha *= clamp(alpha);
  slip(g, scene, grown(box, 8), 12);
  doubleRule(g, box.x, box.y + 4, w, onPanel, 3.4);
  doubleRule(g, box.x, box.y + h - 4, w, onPanel, 3.4, -1);
  let x = box.x;
  for (const [index, { text, color, lead, w: wide }] of cells.entries()) {
    if (index > 0) rule(g, { x, y: box.y + 18 }, { x, y: box.y + h - 18 }, 1.2, fade(onPanel, 0.6));
    if (lead) leaf(g, x + 26, box.y + h / 2, 34, color);
    write(g, scene, text, x + 28 + lead, box.y + h / 2, { ...style, color });
    x += wide;
  }
  g.restore();
}

/** A small picture of the page as a whole, with the same columns as the large one. */
export function thumbnail(g: Brush, scene: Scene, box: Box, ink = 1): void {
  const { fresh, ink: black } = stockOf(scene);
  const shade = fade(black, 0.5 * ink);
  const dark = fade(black, ink);
  g.fillStyle = fresh;
  g.fillRect(box.x, box.y, box.w, box.h);
  const page = scene.course instanceof Page ? scene.course : undefined;
  const sheet = page?.sheet.page ?? { x: 0, y: 0, w: 100, h: 100 };
  const [u, v] = [box.w / sheet.w, box.h / sheet.h];
  const at = ({ x, y, w, h }: Box): Box => ({ x: box.x + (x - sheet.x) * u, y: box.y + (y - sheet.y) * v, w: w * u, h: h * v });
  const stacks = page?.makeup.stacks.map(at) ?? [0, 1, 2, 3].map((nth) => at({ x: 6 + nth * 23, y: 34, w: 19, h: 58 }));
  const head = at(page?.sheet.headline ?? { x: 6, y: 9, w: 88, h: 16 });
  const crown = at(page?.sheet.crown ?? { x: 6, y: 4, w: 88, h: 2 });
  g.fillStyle = dark;
  g.fillRect(crown.x, crown.y + crown.h / 2, crown.w * 0.42, Math.max(1, box.h * 0.005));
  g.fillRect(crown.x + crown.w * 0.58, crown.y + crown.h / 2, crown.w * 0.42, Math.max(1, box.h * 0.005));
  diamond(g, { x: crown.x + crown.w / 2, y: crown.y + crown.h / 2 }, box.h * 0.012, dark);
  g.fillRect(head.x + head.w * 0.08, head.y + head.h * 0.16, head.w * 0.84, head.h * 0.26);
  g.fillRect(head.x + head.w * 0.16, head.y + head.h * 0.58, head.w * 0.68, head.h * 0.26);
  const pitch = Math.max(3.2, box.h * 0.014);
  for (const stack of stacks) {
    g.fillStyle = dark;
    g.fillRect(stack.x, stack.y, stack.w * 0.55, pitch * 0.9);
    g.fillStyle = shade;
    for (let y = stack.y + pitch * 2, nth = 0; y < stack.y + stack.h - pitch * 0.4; y += pitch, nth++) g.fillRect(stack.x, y, stack.w * (nth % 6 === 5 ? 0.5 : 1), pitch * 0.42);
  }
}
