import { clamp, crewStrip, easeOut, fade, measure, mix, part, shortName, stripRoom, tail, write, type Box, type Brush, type Crew, type FileState, type Scene, type World } from "@atogaki/stage";
import { GUTTER, LABEL, type Section } from "./grid.js";
import { folio, headline } from "./headline.js";
import { Page } from "./page.js";
import { caret, crownPiece, doubleRule, halftone, handRing, noise, penned, rule, shadow, stockOf, strike, traceHand, traceLines, type Stock } from "./paper.js";
import { editor } from "./tools.js";

/** The composing table, in front of a lamp that is brighter the further the work is. */
function backdrop(g: Brush, scene: Scene): void {
  const { width, height } = scene.frame;
  const { table, tableLit } = stockOf(scene);
  const light = g.createLinearGradient(0, 0, width * 0.4, height);
  light.addColorStop(0, tableLit);
  light.addColorStop(1, table);
  g.fillStyle = light;
  g.fillRect(0, 0, width, height);
}

/** How much of what nobody has touched is printed: every commit puts the page through the press. */
export function printed(scene: Scene): number {
  const passes = scene.steps.reduce((sum, { step, start, end }) => sum + (step.action === "commit" ? easeOut((scene.t - start - (end - start) * 0.25) / ((end - start) * 0.6)) : 0), 0);
  return clamp(0.25 * scene.light + 0.6 * Math.min(1, passes) + 0.25 * clamp(passes - 1));
}

/** A scale along an edge of the page, cut into the table, to lay out columns by. */
function scales(g: Brush, scene: Scene, { x, y, w, h }: Box): void {
  const { table, steel } = stockOf(scene);
  g.beginPath();
  for (let at = 0; at <= w; at += 10) {
    const long = at % 100 === 0 ? 13 : at % 50 === 0 ? 9 : 5;
    g.moveTo(x + at, y - 6);
    g.lineTo(x + at, y - 6 - long);
  }
  for (let at = 0; at <= h; at += 10) {
    const long = at % 100 === 0 ? 13 : at % 50 === 0 ? 9 : 5;
    g.moveTo(x - 6, y + at);
    g.lineTo(x - 6 - long, y + at);
  }
  g.lineWidth = 1.2;
  g.strokeStyle = mix(table, steel[2], 0.34);
  g.stroke();
}

/** The label of a section: a block in the color of its folder, its name, and a line over all of its columns. */
function label(g: Brush, scene: Scene, page: Page, { name, group, box, above, files }: Section, stock: Stock): void {
  const { theme, t } = scene;
  const first = above ? page.place(files[0] as FileState, t) : undefined;
  const { x, w } = box;
  const y = first ? first.y - LABEL : box.y;
  const here = Math.max(...files.map((file) => page.opened(file, t))) * page.laid(t);
  const reach = easeOut(here);
  const known = Math.max(0, ...files.map((file) => scene.file(file.path)?.seen ?? 0));
  const own = theme.colors.files[group % theme.colors.files.length] as string;
  const shade = mix(stock.pencil, stock.ink, Math.max(known, printed(scene) * 0.7));
  rule(g, { x, y: y + 4 }, { x: x + w * reach, y: y + 4 }, 1.3, shade);
  const parts = name.split("/").filter((item, index, all) => item !== "src" || all.length === 1);
  while (parts.length > 2) parts.shift();
  const text = parts.join("/");
  const style = { size: 15, weight: 800, color: shade, scenery: true } as const;
  const wide = text ? Math.min(w, measure(g, scene, text, style)) : 24;
  // The block grows out of the line as the section comes into use.
  g.fillStyle = mix(stock.pencil, own, 0.25 + 0.75 * known);
  g.fillRect(x, y + 3.4, wide * reach, 2 + 2.6 * known);
  if (text) write(g, scene, text, x, y + 18, { ...style, size: Math.min(15, (15 * w) / Math.max(w, measure(g, scene, text, style))), alpha: here });
}

/** The page without its articles: paper, ornaments, headline, and the rules between sections. */
function ground(g: Brush, scene: Scene): void {
  const page = scene.course;
  if (!(page instanceof Page)) return;
  const stock = stockOf(scene);
  const { page: paper, crown } = page.sheet;
  scales(g, scene, paper);
  shadow(g, paper, 16, 1.2);
  g.fillStyle = stock.paper;
  g.fillRect(paper.x, paper.y, paper.w, paper.h);
  const middle = { x: crown.x + crown.w / 2, y: crown.y + crown.h / 2 };
  const side = crown.w / 2 - 128;
  for (const x of [crown.x, crown.x + crown.w - side]) doubleRule(g, x, middle.y - 3, side, stock.ink, 5);
  crownPiece(g, middle, 9, stock.ink);
  headline(g, scene, page);
  folio(g, scene, page);
  const laid = page.laid(scene.t);
  if (laid <= 0) return;
  const { bands, stacks, sections } = page.makeup;
  const line = mix(stock.pencil, stock.ink, clamp(scene.light + 0.3 * printed(scene)));
  for (const band of bands.slice(1)) doubleRule(g, band.x, band.y - 11, band.w * easeOut(laid), line, 2.6);
  // A rule on the right of every stack, but for the ones at the edge of the page.
  for (const { x, y, w, h } of stacks) {
    if (x + w > paper.x + paper.w - 80) continue;
    const at = x + w + GUTTER / 2;
    rule(g, { x: at, y }, { x: at, y: y + h * easeOut(laid) }, 1, fade(line, 0.75));
  }
  for (const section of sections) label(g, scene, page, section, stock);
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
  const size = Math.max(Math.min(most, SMALL), Math.min(most, (box.w / wide) * 100));
  // A name that is too long even in the smallest type loses its beginning.
  const name = tail(full, Math.max(6, Math.floor((full.length * box.w * 100) / (wide * size))));
  const pitch = clamp(makeup.column / 34, 6.4, 9.5);
  const top = box.y + size * 1.1 + 7;
  const high = Math.max(0, box.y + box.h - top);
  // Only large articles have a picture, in the columns on their right.
  const hasPicture = span > 1 && high > 190;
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
  if (set.picture) picture(g, set.picture, key, known, press, stock, laid);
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
function picture(g: Brush, box: Box, key: number, known: number, press: number, stock: Stock, laid: number): void {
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
  halftone(g, box, key, clamp(box.w / 52, 4.4, 7), mix(stock.paper, stock.ink, 0.9 * strength));
  g.lineWidth = 1.6;
  g.strokeStyle = mix(stock.paper, stock.ink, strength);
  g.strokeRect(x + 0.8, y + 0.8, w - 1.6, h - 1.6);
  g.restore();
}

/** The corner of the room that the lamp does not reach, which gets smaller as it gets brighter. */
function dusk(g: Brush, scene: Scene, { x, y, w, h }: Box): void {
  const deep = 1 - scene.light;
  if (deep <= 0.02) return;
  const { table } = stockOf(scene);
  const far = Math.hypot(w, h);
  const shade = g.createRadialGradient(x + w * 0.36, y + h * 0.18, far * 0.2, x + w * 0.36, y + h * 0.18, far * 0.86);
  shade.addColorStop(0, fade(table, 0));
  shade.addColorStop(1, fade(table, 0.42 * deep));
  g.fillStyle = shade;
  g.fillRect(x, y, w, h);
}

/** The overview of a team: a slip of paper for everyone, with a rule in the color of their pencil. */
function desk(g: Brush, scene: Scene, crew: Crew): void {
  const { colors } = scene.theme;
  crewStrip(g, scene, crew, (box, { color, done }) => {
    shadow(g, box, 9);
    g.fillStyle = colors.panel;
    g.fillRect(box.x, box.y, box.w, box.h);
    g.fillStyle = mix(color, colors.panel, 0.4 * done);
    g.fillRect(box.x, box.y, box.w, 5);
    g.fillRect(box.x, box.y + 7.5, box.w, 1.2);
  });
}

/**
 * The world of this pack: one front page on the table of a composing room. It
 * begins as a sketch in pencil, under a weak lamp, and ends as a printed page
 * in daylight.
 */
export const world: World = {
  // The course has the places, as the page makes room for new articles.
  layout: (files) => files.map(() => ({ x: 0, y: 0, w: 60, h: 60 })),
  box: (place) => place,
  course: (plan) => new Page(plan),
  zoom: { near: 2, far: 0.4 },
  backdrop,
  ground,
  files(g, scene) {
    const page = scene.course;
    if (!(page instanceof Page)) return;
    const stock = stockOf(scene);
    if (page.laid(scene.t) > 0) for (const file of scene.files) story(g, scene, page, file, stock);
    dusk(g, scene, page.sheet.page);
  },
  agent: editor,
  crew: { room: stripRoom, draw: desk },
};
