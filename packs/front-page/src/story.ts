import { clamp, easeOut, fade, measure, mix, part, shortName, tail, write, type Box, type Brush, type FileState, type Scene } from "@atogaki/stage";
import { GUTTER } from "./grid.js";
import type { Page } from "./page.js";
import { caret, halftone, handRing, noise, penned, stockOf, strike, traceHand, traceLines, type Stock } from "./paper.js";

/** The articles: how one is set in its place, and what it looks like in every state of its file. */

/** How much of what nobody has touched is printed: every commit puts the page through the press. */
export function printed(scene: Scene): number {
  const passes = scene.steps.reduce((sum, { step, start, end }) => sum + (step.action === "commit" ? easeOut((scene.t - start - (end - start) * 0.25) / ((end - start) * 0.6)) : 0), 0);
  return clamp(0.25 * scene.light + 0.6 * Math.min(1, passes) + 0.25 * clamp(passes - 1));
}

/** Smallest type for the name of a file on the page. Labels tell it in larger type when it matters. */
const SMALL = 12;

/** The parts of an article, in world units, for everything that is drawn on top of it. */
export interface Column {
  x: number;
  y: number;
  w: number;
  /** Lines that fit. */
  lines: number;
}

/** How an article is set: its name, its columns of text, and its picture, if it has one. */
export interface Setting {
  box: Box;
  size: number;
  name: string;
  pitch: number;
  columns: Column[];
  picture?: Box;
  /** Lines over all columns, how many of them have text, and how many of those are new. */
  room: number;
  filled: number;
  fresh: number;
}

/** Works out how an article is set. It always fills its place on the page to the foot. */
export function setting(g: Brush, scene: Scene, page: Page, file: FileState): Setting {
  const { makeup } = page;
  const box = file.place;
  const span = page.spanOf(file);
  const full = shortName(file.path);
  const wide = measure(g, scene, full, { size: 100, weight: 800, color: "#000000", font: scene.theme.fonts.display, scenery: true });
  const most = Math.min(makeup.title * (1 + 0.5 * (span - 1)), 64);
  // On a page that is crowded beyond reason, the height of the article is the limit, so that no name runs into the next.
  const size = Math.min(Math.max(Math.min(most, SMALL), Math.min(most, (box.w / wide) * 100)), Math.max(1, box.h * 0.8));
  // A name that is too long even in the smallest type loses its beginning.
  const name = tail(full, Math.max(6, Math.floor((full.length * box.w * 100) / (wide * size))));
  const pitch = clamp(makeup.column / 34, 6.4, 9.5);
  const top = box.y + size * 1.1 + 7;
  const high = Math.max(0, box.y + box.h - top);
  // Only large articles have a picture, in the columns on their right.
  const hasPicture = span > 1 && high > 150;
  const broad = span > 3 ? 2 : 1;
  const from = span - broad;
  const picture = hasPicture ? { x: box.x + from * (makeup.column + GUTTER), y: top, w: broad * makeup.column + (broad - 1) * GUTTER, h: Math.min(high * 0.52, (broad * makeup.column) / 1.35) } : undefined;
  const columns = Array.from({ length: span }, (_, index): Column => {
    const y = picture && index >= from ? picture.y + picture.h + 14 : top;
    return { x: box.x + index * (makeup.column + GUTTER), y, w: makeup.column, lines: Math.max(0, Math.floor((box.y + box.h - y) / pitch)) };
  });
  const room = columns.reduce((sum, column) => sum + column.lines, 0);
  const long = Math.max(file.before, file.after, file.lines, 1);
  const fresh = file.fresh > 0.5 ? Math.max(Math.min(3, file.fresh), (room * file.fresh) / long) : 0;
  return { box, size, name, pitch, columns, ...(picture ? { picture } : {}), room, filled: (room * file.lines) / long, fresh };
}

/** Adds the lines from `from` to `to` of an article to the current path, over all of its columns. */
export function traceStory(g: Brush, { columns, pitch }: Setting, key: number, from: number, to: number, weight?: number): void {
  let start = 0;
  for (const [index, { x, y, w, lines }] of columns.entries()) {
    const [a, b] = [Math.max(0, from - start), Math.min(lines, to - start)];
    if (b > a) traceLines(g, x, y, w, { key: key * 9 + index, pitch, from: Math.floor(a), to: b, ...(weight ? { weight } : {}) });
    start += lines;
  }
}

/** The marks of a proof reader around an article that a failing check points at. */
function marks(g: Brush, scene: Scene, file: FileState, set: Setting): void {
  const { bad } = scene.theme.colors;
  const { box, size, columns, pitch } = set;
  const k = file.bad;
  const key = file.index + 5;
  const wide = Math.min(box.w, measure(g, scene, set.name, { size, weight: 800, color: bad, font: scene.theme.fonts.display }));
  handRing(g, { x: box.x - 9, y: box.y - size * 0.22, w: wide + 20, h: size * 1.62 }, key, k, 2.6, bad);
  const first = columns[0];
  if (!first || first.lines < 3) return;
  const row = (nth: number) => first.y + (Math.min(nth, first.lines - 1) + 0.5) * pitch;
  strike(g, { x: first.x + first.w * 0.1, y: row(2) }, { x: first.x + first.w * (0.55 + 0.2 * noise(key, 1)), y: row(2) }, k, 2.4, bad, key);
  if (first.lines > 7) caret(g, { x: first.x + first.w * (0.3 + 0.4 * noise(key, 2)), y: row(6) }, pitch * 1.3, k, 2.4, bad);
  // A loose line down the margin, next to the lines that it is about.
  const [from, to] = [row(1), row(Math.min(first.lines - 1, 11))];
  g.beginPath();
  traceHand(g, Array.from({ length: 9 }, (_, index) => ({ x: first.x - 9 + Math.sin(index * 1.5) * 1.6, y: from + ((to - from) * index) / 8 })), key, 0.7);
  penned(g, to - from + 12, k, 2.4, bad);
}

/**
 * One article. Nobody has read it: pencil lines where the text will be. Once an
 * agent has been at it, it is set and inked from the top down. Lines that were
 * just written are black and heavy, and dry to the grey of the others.
 */
export function story(g: Brush, scene: Scene, page: Page, file: FileState, stock = stockOf(scene)): void {
  const open = page.opened(file, scene.t);
  const laid = page.laid(scene.t);
  const { theme } = scene;
  const { box } = file;
  if (open <= 0) {
    if (!page.hasHole(file)) return;
    hole(g, file.place, laid, stock);
    return;
  }
  const { x, y, w, h } = box;
  g.save();
  if (open < 1) {
    g.beginPath();
    g.rect(x - 16, y - 6, w + 32, h + 8);
    g.clip();
  }
  const set = setting(g, scene, page, file);
  const key = file.index + 11;
  const known = Math.max(file.seen, file.created ? file.born : 0);
  const press = file.idle ? printed(scene) : Math.max(known, printed(scene) * 0.8);
  const title = mix(stock.pencil, stock.ink, press);
  write(g, scene, set.name, x, y + set.size * 0.58, { size: set.size, weight: 800, color: title, font: theme.fonts.display, scenery: true, alpha: laid * (known > 0 ? 1 : 0.8 + 0.2 * press), line: file.index });
  const inked = Math.min(set.filled, set.room) * (known > 0 ? known : 1);
  // Guides for the text that is not there yet.
  const isPrinted = known > 0 || press > 0.25;
  const empty = isPrinted ? inked : 0;
  g.beginPath();
  let start = 0;
  for (const column of set.columns) {
    for (let line = 0; line < column.lines; line++) {
      if (start + line < empty) continue;
      const at = column.y + (line + 0.5) * set.pitch;
      g.moveTo(column.x, at);
      g.lineTo(column.x + column.w * easeOut(laid * 1.4 - (line / Math.max(1, column.lines)) * 0.4), at);
    }
    start += column.lines;
  }
  g.lineWidth = 1;
  g.strokeStyle = fade(stock.pencil, 0.42);
  g.stroke();
  const grey = known > 0 ? 0.6 + 0.16 * scene.light : 0.36 * part(press, 0.25, 1);
  if (isPrinted) {
    g.beginPath();
    traceStory(g, set, key, 0, known > 0 ? Math.max(0, inked - set.fresh) : inked);
    g.fillStyle = fade(stock.ink, grey);
    g.fill();
  }
  if (set.fresh > 0 && known > 0) {
    g.beginPath();
    traceStory(g, set, key, Math.max(0, Math.floor(inked - set.fresh)), inked, 0.56);
    g.fillStyle = stock.ink;
    g.fill();
  }
  if (set.picture) picture(g, set.picture, page.pictureOf(file), key, known, press, stock, laid);
  if (file.heat > 0.02) {
    // A strip in the margin says that somebody is at it, and whether to read or to write.
    const color = file.touch === "edit" ? theme.colors.agent : theme.colors.look;
    g.fillStyle = fade(color, file.heat);
    g.fillRect(x - 11, y + 3, 3.4, h - 5);
  }
  if (file.bad > 0.02) marks(g, scene, file, set);
  g.restore();
}

/** Room that is kept for something: a box with a cross in it, the way layouts are sketched. */
function hole(g: Brush, { x, y, w, h }: Box, k: number, stock: Stock): void {
  if (k <= 0) return;
  g.beginPath();
  traceHand(g, [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }, { x, y }], 7, 0.6);
  traceHand(g, [{ x, y }, { x: x + w, y: y + h }], 8, 0.8);
  traceHand(g, [{ x: x + w, y }, { x, y: y + h }], 9, 0.8);
  penned(g, 2 * (w + h), k, 1.3, fade(stock.pencil, 0.8));
}

/** The picture of a large article: a sketched box until the article is read, then dots of ink. */
function picture(g: Brush, box: Box, kind: number, key: number, known: number, press: number, stock: Stock, laid: number): void {
  const { x, y, w, h } = box;
  if (known < 1) hole(g, box, laid * (1 - known), stock);
  const strength = Math.max(known, press * 0.45);
  if (strength <= 0) return;
  g.save();
  g.beginPath();
  g.rect(x, y, w, h * (known > 0 ? known : 1));
  g.clip();
  g.fillStyle = mix(stock.paper, stock.ink, 0.05 * strength);
  g.fillRect(x, y, w, h);
  halftone(g, box, kind, key, clamp(box.w / 60, 4.6, 7), mix(stock.paper, stock.ink, 0.9 * strength));
  g.lineWidth = 1.6;
  g.strokeStyle = mix(stock.paper, stock.ink, strength);
  g.strokeRect(x + 0.8, y + 0.8, w - 1.6, h - 1.6);
  g.restore();
}
