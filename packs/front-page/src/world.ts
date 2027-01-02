import { clamp, crewStrip, easeOut, fade, measure, mix, phaseShares, stripRoom, write, type Box, type Brush, type Crew, type Scene, type World } from "@atogaki/stage";
import { GUTTER, LABEL, type Section } from "./grid.js";
import { folio, headline } from "./headline.js";
import { Page } from "./page.js";
import { crownPiece, doubleRule, rule, shadow, stockOf, type Stock } from "./paper.js";
import { printed, story } from "./story.js";
import { editor } from "./tools.js";

/** The composing table. Most of it is under the page, so a plain color has to do, which is also quick to draw. */
function backdrop(g: Brush, scene: Scene): void {
  const { width, height } = scene.frame;
  const { table, tableLit } = stockOf(scene);
  g.fillStyle = mix(table, tableLit, 0.45);
  g.fillRect(0, 0, width, height);
}

/** The bare table, with the light of the lamp on it, for when the page is taken off it at the end. `k` is how much of the light is there. */
export function clearTable(g: Brush, scene: Scene, k: number): void {
  const { width, height } = scene.frame;
  const { table, tableLit } = stockOf(scene);
  backdrop(g, scene);
  const light = g.createLinearGradient(0, 0, width * 0.4, height);
  light.addColorStop(0, fade(tableLit, k));
  light.addColorStop(1, fade(table, k));
  g.fillStyle = light;
  g.fillRect(0, 0, width, height);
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
  const first = files[0];
  const { x, w } = box;
  // A section that shares a column with others moves along with its first article.
  const high = above && first ? page.labelAbove(first) : LABEL;
  const y = above && first ? page.place(first, t).y - high : box.y;
  const thin = Math.min(1, high / LABEL);
  const here = Math.max(...files.map((file) => page.opened(file, t))) * page.laid(t);
  const reach = easeOut(here);
  const known = Math.max(0, ...files.map((file) => scene.file(file.path)?.seen ?? 0));
  const own = theme.colors.files[group % theme.colors.files.length] as string;
  const shade = mix(stock.pencil, stock.ink, Math.max(known, printed(scene) * 0.7));
  rule(g, { x, y: y + 4 * thin }, { x: x + w * reach, y: y + 4 * thin }, 1.3, shade);
  const parts = name.split("/").filter((item, _, all) => item !== "src" || all.length === 1);
  while (parts.length > 2) parts.shift();
  const text = parts.join("/");
  const style = { size: 15, weight: 800, color: shade, scenery: true } as const;
  const wide = text ? Math.min(w, measure(g, scene, text, style)) : 24;
  // The block grows out of the line as the section comes into use.
  g.fillStyle = mix(stock.pencil, own, 0.25 + 0.75 * known);
  g.fillRect(x, y + 3.4 * thin, wide * reach, (2 + 2.6 * known) * thin);
  // Without room for its name, a section has only its color.
  if (text && high > 13) write(g, scene, text, x, y + Math.min(18, high * 0.68), { ...style, size: Math.min(15, high * 0.62, (15 * w) / Math.max(w, measure(g, scene, text, style))), alpha: here });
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

/** Seconds that exploring has to last for the lamp to be pulled down. */
const CLOSE = 2;

/** While the editor looks for what the story is about, the lamp is pulled down over the pencil, and the rest of the page lies in the shade. */
function lamp(g: Brush, scene: Scene, { x, y, w, h }: Box): void {
  const close = phaseShares(scene, { least: CLOSE, fade: 0.7 }).explore;
  const main = scene.agents.find(({ id }) => id === "main");
  if (close <= 0 || !main || scene.crew) return;
  const { camera, frame } = scene;
  const at = { x: camera.x + (main.x - frame.width / 2) / camera.zoom, y: camera.y + (main.y - frame.height / 2) / camera.zoom };
  const reach = Math.min(frame.width, frame.height) / camera.zoom;
  const { table } = stockOf(scene);
  const shade = g.createRadialGradient(at.x, at.y, reach * 0.3, at.x, at.y, reach * 0.95);
  shade.addColorStop(0, fade(table, 0));
  shade.addColorStop(0.5, fade(table, 0.22 * close));
  shade.addColorStop(1, fade(table, 0.42 * close));
  g.fillStyle = shade;
  g.fillRect(x, y, w, h);
}

/** How far a mark of the second color is off, in world units, until it is known that the page is right. */
const OFF = 7;

/**
 * Register marks in the corners of the page, or of what is in view of it, as
 * printers have them to see whether the colors lie on top of each other. They
 * are there while the agent checks its work, with the second color a little
 * off. It falls into place when the check passes, and stays off when it fails.
 */
function register(g: Brush, scene: Scene, page: Box): void {
  const shown = phaseShares(scene, { fade: 0.2 }).verify;
  if (shown <= 0) return;
  const { mood, t, theme: { colors } } = scene;
  const { ink, paper } = stockOf(scene);
  const { camera, frame: { width, height, safe }, inset } = scene;
  const top = Math.max(safe.y, inset);
  const world = (px: number, py: number) => ({ x: camera.x + (px - width / 2) / camera.zoom, y: camera.y + (py - height / 2) / camera.zoom });
  const [low, high] = [world(0, top), world(width, safe.y + safe.h)];
  const [left, right] = [Math.max(page.x, low.x) + 25, Math.min(page.x + page.w, high.x) - 25];
  const [upper, lower] = [Math.max(page.y, low.y) + 25, Math.min(page.y + page.h, high.y) - 25];
  const off = OFF * (1 - clamp(mood * 1.6));
  const loose = clamp(1 - Math.abs(mood) * 2);
  const second = mood > 0 ? mix(colors.look, colors.good, clamp(mood * 1.6)) : mix(colors.look, colors.bad, clamp(-mood * 1.6));
  const mark = (at: { x: number; y: number }, color: string, width: number) => {
    g.beginPath();
    g.moveTo(at.x - 17, at.y);
    g.lineTo(at.x + 17, at.y);
    g.moveTo(at.x, at.y - 17);
    g.lineTo(at.x, at.y + 17);
    g.moveTo(at.x + 9.5, at.y);
    g.arc(at.x, at.y, 9.5, 0, Math.PI * 2);
    g.lineWidth = width;
    g.lineCap = "butt";
    g.strokeStyle = fade(color, shown);
    g.stroke();
  };
  for (const [index, [cx, cy]] of ([[left, upper], [right, upper], [left, lower], [right, lower]] as const).entries()) {
    // Articles may lie below it when the camera is close.
    g.fillStyle = fade(paper, 0.92 * shown);
    g.beginPath();
    g.arc(cx, cy, 21, 0, Math.PI * 2);
    g.fill();
    mark({ x: cx + off + 1.5 * loose * Math.sin(t * 7 + index), y: cy + off * 0.6 + 1.5 * loose * Math.cos(t * 6 + index * 2) }, second, 3.2);
    mark({ x: cx, y: cy }, ink, 1.7);
  }
}

/** The corner of the room that the lamp does not reach, which gets smaller as it gets brighter. */
function dusk(g: Brush, scene: Scene, { x, y, w, h }: Box): void {
  const deep = 1 - scene.light;
  if (deep <= 0.02) return;
  const { table } = stockOf(scene);
  const far = Math.hypot(w, h);
  const shade = g.createRadialGradient(x + w * 0.36, y + h * 0.18, far * 0.2, x + w * 0.36, y + h * 0.18, far * 0.86);
  shade.addColorStop(0, fade(table, 0));
  shade.addColorStop(1, fade(table, 0.36 * deep));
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
    lamp(g, scene, page.sheet.page);
    register(g, scene, page.sheet.page);
  },
  agent: editor,
  crew: { room: stripRoom, draw: desk },
};
