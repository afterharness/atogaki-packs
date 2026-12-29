import { clamp, createRng, easeInOut, easeOut, fade, glow, part, streamed, streamLines, wrapped, write, type Box, type Brush, type Point, type Scene, type Theme } from "@atogaki/stage";
import { fill, hash, shades } from "./ui.js";

type Lines = Extract<Scene["steps"][number]["step"], { action: "edit" }>["data"]["lines"];

/** What an editor window shows of an edit. */
export interface Edited {
  path: string;
  lines: Lines;
  added: number;
}

const WORDS = new Set(
  "abstract as async await break case catch class const continue def default defer del do elif else enum export extends false final finally fn for from func function go if impl implements import in interface is lambda let match mod mut namespace new nil None not null or and package private protected pub public raise return self static struct super switch this throw trait true True False try type typeof undefined union use var void where while with yield".split(" "),
);

const TOKENS = /(\/\/.*|\/\*.*|#\s.*)|("(?:[^"\\]|\\.)*"?|'(?:[^'\\]|\\.)*'?|`(?:[^`\\]|\\.)*`?)|(\b\d[\w.]*)|([A-Za-z_$][\w$]*)|(\s+)|(█+|.)/g;

/** Writes a line of code in color. The colors come from the theme's file colors. */
function code(g: Brush, scene: Scene, text: string, x: number, y: number, size: number): void {
  const { colors } = scene.theme;
  const shade = (index: number) => colors.files[index % colors.files.length] as string;
  for (const token of text.matchAll(TOKENS)) {
    const [whole, comment, string, number, word, space] = token;
    if (space) continue;
    const next = text[token.index + whole.length];
    const color = comment ? colors.mutedOnPanel
      : string ? shade(2)
      : number ? shade(3)
      : word ? (WORDS.has(word) ? shade(1) : next === "(" ? shade(0) : /^[A-Z]/.test(word) ? shade(4) : colors.onPanel)
      : /█/.test(whole) ? colors.onPanel
      : colors.mutedOnPanel;
    write(g, scene, whole, x + token.index * size * 0.6, y, { size, color, scenery: true });
  }
}

/**
 * Bars in place of code, for a file whose text the transcript does not have.
 * The same file always has the same bars, and `from` scrolls through them.
 */
function bars(g: Brush, theme: Theme, path: string, area: Box, row: number, from: number, total: number, alpha: number): void {
  const { colors } = theme;
  const rng = createRng(hash(path));
  let depth = 0;
  for (let index = 0; index < Math.min(total, 400); index++) {
    const [turn, blank, parts] = [rng(), rng(), 1 + Math.floor(rng() * 4)];
    depth = clamp(depth + (turn < 0.25 ? 1 : turn > 0.72 ? -1 : 0), 0, 4);
    let x = area.x + depth * row * 0.8;
    const y = area.y + (index - from + 0.5) * row;
    for (let piece = 0; piece < parts; piece++) {
      const width = rng.between(1, 6.5) * row;
      const color = rng.pick([colors.onPanel, colors.mutedOnPanel, ...colors.files.slice(0, 5)]);
      if (blank > 0.14 && y > area.y && y < area.y + area.h - row * 0.3 && x + width < area.x + area.w) fill(g, { x, y: y - row * 0.17, w: width, h: row * 0.34 }, fade(color, alpha));
      x += width + row * 0.4;
    }
  }
}

/** Room for a minimap at the right of an area, if it is wide enough to have one. */
const mapWidth = (area: Box) => (area.w > 900 ? 118 : 0);

/**
 * The whole file in miniature at the right edge.
 *
 * @param view the part of the file that the window shows, as shares of it.
 * @param mark a part that is lit up: what has been read, or was changed.
 */
function minimap(g: Brush, scene: Scene, area: Box, path: string, total: number, view: { from: number; to: number }, mark?: { at: number; size: number; color: string }): void {
  const { colors } = scene.theme;
  const tone = shades(scene.theme);
  const x = area.x + area.w - mapWidth(area);
  const rows = clamp(Math.round(total), 3, 150);
  const row = Math.min(5, (area.h - 16) / rows);
  const high = rows * row;
  fill(g, { x, y: area.y, w: area.x + area.w - x, h: area.h }, tone.side);
  const window = clamp(view.to) - clamp(view.from);
  fill(g, { x, y: area.y + 8 + clamp(view.from) * high, w: area.x + area.w - x, h: window * high }, tone.bar);
  const rng = createRng(hash(path), 3);
  let depth = 0;
  for (let index = 0; index < rows; index++) {
    const [turn, blank, width, hue] = [rng(), rng(), rng.between(12, 66), rng()];
    depth = clamp(depth + (turn < 0.25 ? 1 : turn > 0.72 ? -1 : 0), 0, 4);
    if (blank < 0.14) continue;
    const at = index / rows;
    const lit = mark && at >= mark.at && at < mark.at + mark.size;
    const color = lit ? mark.color : hue < 0.5 ? colors.mutedOnPanel : (colors.files[Math.floor(hue * 10) - 5] as string);
    fill(g, { x: x + 12 + depth * 6, y: area.y + 8 + index * row, w: width, h: row * 0.6 }, fade(color, lit ? 0.9 : 0.35));
  }
}

/** Rows without text, marked the way editors do it. */
export function blank(g: Brush, scene: Scene, area: Box, y: number, row: number, size: number): void {
  for (let at = y + row / 2; at < area.y + area.h - row * 0.3; at += row) write(g, scene, "~", area.x + 16, at, { size, color: shades(scene.theme).faint, scenery: true });
}

/** An open file that is being looked at. `p` moves down through it. */
export function reading(g: Brush, scene: Scene, area: Box, path: string, lines: number, p: number, active: boolean): void {
  const row = 34;
  const visible = Math.floor(area.h / row);
  const total = clamp(Math.round(lines), 3, 400);
  const from = Math.max(0, Math.min(total - visible, 60)) * easeInOut(p);
  g.save();
  g.beginPath();
  g.rect(area.x, area.y, area.w, area.h);
  g.clip();
  const gutter = 70;
  const { look } = scene.theme.colors;
  const cursor = easeInOut(p) * (Math.min(total, visible) - 1);
  const map = mapWidth(area);
  const text = { ...area, x: area.x + gutter, w: area.w - gutter - map };
  // The lines come in from the top, quickly, as when a file opens.
  bars(g, scene.theme, path, { ...text, h: area.h * easeOut(p / 0.25) }, row, from, total, active ? 0.3 : 0.4);
  if (active) {
    // What the beam has passed lights up behind it.
    const beam = area.y + (cursor + 1) * row;
    const trail = Math.min(row * 6, beam - area.y);
    g.save();
    g.beginPath();
    g.rect(area.x, area.y, area.w, beam - area.y);
    g.clip();
    bars(g, scene.theme, path, text, row, from, total, 0.6);
    g.restore();
    const light = g.createLinearGradient(0, beam - trail, 0, beam);
    light.addColorStop(0, fade(look, 0));
    light.addColorStop(1, fade(look, 0.3));
    g.fillStyle = light;
    g.fillRect(area.x, beam - trail, area.w - map, trail);
    fill(g, { x: area.x, y: beam - 3, w: area.w - map, h: 3 }, look);
  }
  if (map) minimap(g, scene, area, path, total, { from: from / total, to: (from + visible) / total }, active ? { at: 0, size: (from + cursor + 1) / total, color: look } : undefined);
  for (let at = 0; at < Math.min(visible, total); at++) {
    const away = Math.abs(Math.round(at - cursor));
    write(g, scene, String(away), area.x + gutter - 18, area.y + (at + 0.5) * row, { size: 20, color: shades(scene.theme).faint, align: "right", scenery: true });
  }
  if (total < visible) blank(g, scene, area, area.y + total * row, row, 22);
  g.restore();
}

/**
 * An edit as it happens in an editor: the old lines are selected and vanish,
 * and the new ones stream in at the cursor. Line numbers count from the
 * cursor, as the transcript does not say where in the file it is. What the
 * storyboard leaves out follows as bars. So does the rest of a file that was
 * there before, above and below the edit.
 *
 * @param before lines the file had before the edit, or 0 to leave the rest out.
 * @param k how much of the edit has been written, from 0 to 1.
 * @param most largest text size.
 */
export function editing(g: Brush, scene: Scene, area: Box, { path, lines: whole, added }: Edited, k: number, most = 34, before = 0): void {
  const { theme } = scene;
  const { colors } = theme;
  const tone = shades(theme);
  const gutter = 78;
  const longest = Math.max(30, ...whole.map((line) => line.text.length));
  const above = whole.length > 0 && whole.length <= 8 && before >= 12 ? 3 : 0;
  const map = most <= 34 ? mapWidth(area) : 0;
  // Long code scrolls instead of shrinking until nobody can read it.
  const size = clamp(Math.min((area.w - gutter - 40 - map) / ((longest + 1) * 0.6), area.h / ((whole.length + above + 1.6) * 1.5)), area.w > 900 ? 25 : 20, most);
  const room = Math.floor((area.w - gutter - map) / (size * 0.6)) - 1;
  const lines = wrapped(whole, room);
  const row = size * 1.5;
  g.save();
  g.beginPath();
  g.rect(area.x, area.y, area.w, area.h);
  g.clip();
  const rest = added - whole.filter((line) => line.op === "+").length;
  const total = Math.max(1, before + added * k);
  // Where in the file it happens is not known, but the same file always gives the same place.
  const place = above ? 0.15 + ((hash(path) % 97) / 97) * 0.5 : 0;
  const side = () => {
    if (map) minimap(g, scene, area, path, total, { from: place - 0.05, to: place + Math.max(0.12, (area.h / row) / total) }, { at: place, size: Math.max(0.02, (added * k) / total), color: colors.good });
  };
  if (lines.length === 0) {
    const shown = Math.max(1, Math.min(added, Math.floor(area.h / row)) * k);
    fill(g, { x: area.x, y: area.y, w: area.w, h: shown * row }, fade(colors.good, 0.1));
    fill(g, { x: area.x, y: area.y, w: 7, h: shown * row }, colors.good);
    bars(g, theme, path, { ...area, x: area.x + gutter, w: area.w - gutter - map, h: shown * row }, row, 0, added, 0.62);
    blank(g, scene, area, area.y + shown * row, row, size);
    side();
    g.restore();
    return;
  }
  const progress = streamLines(lines, k);
  const current = progress.findIndex((done) => done < 1);
  const at = current < 0 ? lines.findLastIndex((line) => line.op !== "-") : current;
  const quiet = { x: area.x + gutter, w: area.w - gutter - map };
  const heights = lines.map((line, index) => {
    const done = progress[index] as number;
    return line.op === "-" ? 1 - easeInOut(part(done, 0.5, 1)) : line.op === "+" ? easeOut(done / 0.12) : 1;
  });
  // Follows the cursor before it gets to where other windows float. Both move smoothly, as lines open up gradually.
  const reached = heights.slice(0, at + 1).reduce((sum, height) => sum + height, above) * row;
  const scroll = Math.max(0, reached - area.h * 0.6);
  if (above && scroll < above * row) bars(g, theme, path, { ...quiet, y: area.y + 4 - scroll, h: above * row }, row, 20, 400, 0.24);
  let y = area.y + 8 + above * row - scroll;
  let cursor: Point | undefined;
  for (const [index, line] of lines.entries()) {
    const height = (heights[index] as number) * row;
    if (height < 1) continue;
    if (y + height < area.y) {
      y += height;
      continue;
    }
    if (y > area.y + area.h) break;
    const middle = y + height / 2;
    const color = line.op === "+" ? colors.good : colors.bad;
    if (line.op !== " ") {
      fill(g, { x: area.x, y, w: area.w, h: height }, fade(color, line.op === "+" ? 0.1 : 0.22));
      fill(g, { x: area.x, y, w: 7, h: height }, color);
    } else if (index === at) fill(g, { x: area.x, y, w: area.w, h: height }, tone.bar);
    g.save();
    g.beginPath();
    g.rect(area.x, y, area.w, height);
    g.clip();
    const [low, high] = [Math.min(index, at), Math.max(index, at)];
    const away = heights.slice(low + 1, high + 1).filter((value, nth) => value > 0.5 && !lines[low + 1 + nth]?.more).length;
    if (!line.more) write(g, scene, String(away), area.x + gutter - 20, middle, { size: size * 0.8, color: index === at ? colors.agent : tone.faint, align: "right", scenery: true });
    const text = line.op === "+" ? streamed(line.text, progress[index] as number) : line.text;
    code(g, scene, text, area.x + gutter, middle, size);
    g.restore();
    if (index === at) cursor = { x: area.x + gutter + text.length * size * 0.6, y: middle };
    y += height;
  }
  // What the storyboard leaves out pours in when the visible code is written.
  const pour = easeOut(part(k, 0.9, 1));
  if (rest > 0 && y < area.y + area.h) {
    const high = Math.min(rest * row, area.y + area.h - y) * pour;
    fill(g, { x: area.x, y, w: area.w, h: high }, fade(colors.good, 0.05));
    fill(g, { x: area.x, y, w: 7, h: high }, fade(colors.good, 0.5));
    bars(g, theme, path, { ...quiet, y, h: high }, row, 40, 40 + rest, 0.4);
    y += high;
  }
  if (before > 0 && y < area.y + area.h) {
    const high = Math.min(before * row, area.y + area.h - y);
    bars(g, theme, path, { ...quiet, y, h: high }, row, 30, 30 + before, 0.24);
    y += high;
  }
  blank(g, scene, area, y, row, size);
  side();
  if (cursor) {
    const busy = k > 0 && k < 1;
    if (busy) glow(g, cursor, size * 3.5, colors.agent, 0.5);
    g.globalAlpha = busy || scene.t % 1 < 0.55 ? 1 : 0.25;
    fill(g, { x: cursor.x + 2, y: cursor.y - size * 0.6, w: size * 0.6, h: size * 1.2 }, colors.agent);
  }
  g.restore();
}
