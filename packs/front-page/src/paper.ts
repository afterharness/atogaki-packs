import { contrast, fade, mix, type Box, type Brush, type Point, type Scene } from "@atogaki/stage";

/** What the page is made of: paper, ink, pencil, and metal, and the marks that are made with them. */

/** The colors of the materials at one moment. */
export interface Stock {
  /** The page. */
  paper: string;
  /** What is printed on it. */
  ink: string;
  /** The layout sketch, and everything that is not printed yet. */
  pencil: string;
  /** The table below the page, away from the light and near it. */
  table: string;
  tableLit: string;
  /** Type, rollers, and rulers, from their dark side to their bright one. */
  steel: [string, string, string];
  /** Whether the paper is light, as it is in most themes. */
  isLight: boolean;
}

const isLight = (color: string): boolean => contrast(color, "#000000") > contrast(color, "#ffffff");

/**
 * Takes the materials from a theme. Whether the paper is light is decided once,
 * by its color at the end of the film. Otherwise a theme whose ground goes from
 * dark to light would turn it over in the middle, and with it the ink.
 */
export function stockOf({ theme, scenery }: Scene): Stock {
  const { start, finish, colors } = theme;
  const light = isLight(finish.ground);
  const paper = isLight(start.ground) === light ? scenery.ground : mix(finish.ground, scenery.ground, 0.28);
  const ink = mix(contrast(colors.onPanel, finish.ground) > contrast(colors.panel, finish.ground) ? colors.onPanel : colors.panel, paper, 0.03);
  const metal = mix(scenery.line, light ? "#ffffff" : "#8f97a0", light ? 0.42 : 0.3);
  return {
    paper, ink,
    pencil: mix(paper, isLight(scenery.line) === light ? ink : scenery.line, 0.62),
    table: scenery.sky, tableLit: scenery.horizon,
    steel: [mix(metal, "#000000", 0.45), metal, mix(metal, "#ffffff", 0.55)],
    isLight: light,
  };
}

/** A small, stable number from 0 to 1 for a pair of whole numbers. */
export const noise = (a: number, b: number): number => {
  let state = Math.imul(a + 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35);
  state = Math.imul(state ^ (state >>> 15), 0x2c1b3c6d);
  state = Math.imul(state ^ (state >>> 12), 0x297a2d39);
  return ((state ^ (state >>> 15)) >>> 0) / 4294967296;
};

/** The shadow of something flat that lies `high` pixels above what is below it. All light comes from the top left. */
export function shadow(g: Brush, { x, y, w, h }: Box, high: number, strength = 1): void {
  if (w <= 0 || h <= 0) return;
  for (const [far, dark] of [[1, 0.1], [0.55, 0.12], [0.2, 0.16]] as const) {
    g.fillStyle = fade("#000000", dark * strength);
    g.fillRect(x + high * far * 0.5, y + high * far, w, h);
  }
}

/** A sheet of paper that lies on something. */
export function sheet(g: Brush, scene: Scene, box: Box, high = 8, color = scene.theme.colors.panel): void {
  shadow(g, box, high);
  g.fillStyle = color;
  g.fillRect(box.x, box.y, box.w, box.h);
}

/** A straight line, as thin as it is wanted. */
export function rule(g: Brush, a: Point, b: Point, width: number, color: string): void {
  g.beginPath();
  g.moveTo(a.x, a.y);
  g.lineTo(b.x, b.y);
  g.lineWidth = width;
  g.lineCap = "butt";
  g.strokeStyle = color;
  g.stroke();
}

/** A heavy line with a fine one next to it. `way` is −1 to have the fine one above. */
export function doubleRule(g: Brush, x: number, y: number, w: number, color: string, heavy = 4, way: 1 | -1 = 1): void {
  g.fillStyle = color;
  g.fillRect(x, y - heavy / 2, w, heavy);
  g.fillRect(x, y + way * (heavy / 2 + 3) - 0.6, w, 1.2);
}

/** A line that swells towards its middle and ends in points, as printers use to part one thing from the next. */
export function swelledRule(g: Brush, at: Point, w: number, high: number, color: string): void {
  g.beginPath();
  g.moveTo(at.x - w / 2, at.y);
  g.quadraticCurveTo(at.x, at.y - high, at.x + w / 2, at.y);
  g.quadraticCurveTo(at.x, at.y + high, at.x - w / 2, at.y);
  g.fillStyle = color;
  g.fill();
}

/** A diamond standing on its point. */
export function diamond(g: Brush, at: Point, size: number, color: string): void {
  g.beginPath();
  g.moveTo(at.x, at.y - size);
  g.lineTo(at.x + size, at.y);
  g.lineTo(at.x, at.y + size);
  g.lineTo(at.x - size, at.y);
  g.closePath();
  g.fillStyle = color;
  g.fill();
}

/**
 * The ornament at the head of the page, where a paper has its name: a diamond
 * between two swelled lines, with a small one on either side.
 */
export function crownPiece(g: Brush, at: Point, size: number, color: string): void {
  diamond(g, at, size, color);
  for (const side of [-1, 1]) {
    diamond(g, { x: at.x + side * size * 2.1, y: at.y }, size * 0.42, color);
    swelledRule(g, { x: at.x + side * size * 7.2, y: at.y }, size * 7.6, size * 0.36, color);
  }
}

/** Lines of text as they look from too far away to read. */
export interface Lines {
  /** Tells one text from another. */
  key: number;
  /** Distance between two lines. */
  pitch: number;
  /** Which lines of the text to draw, from `from` up to `to`. The last one may be written only in part. */
  from?: number;
  to: number;
  /** How thick the words are, as a share of the pitch. */
  weight?: number;
}

/**
 * Adds a column of set text to the current path: words as thin bars, which end
 * flush on both sides, with an indent where a paragraph begins and a short line
 * where it ends. It stands for text and never spells anything.
 */
export function traceLines(g: Brush, x: number, y: number, w: number, { key, pitch, from = 0, to, weight = 0.4 }: Lines): void {
  const thick = pitch * weight;
  let [start, nth] = [0, 0];
  let long = 3 + Math.floor(noise(key, 0) * 5);
  for (let line = 0; line < to; line++) {
    while (line >= start + long) {
      start += long;
      nth++;
      long = 3 + Math.floor(noise(key, nth) * 5);
    }
    if (line < from) continue;
    const isFirst = line === start;
    const isLast = line === start + long - 1;
    const end = x + w * (isLast ? 0.3 + 0.55 * noise(key + 3, line) : 1) * Math.min(1, to - line);
    let at = x + (isFirst ? pitch * 1.3 : 0);
    for (let word = 0; at < end - 1; word++) {
      const wide = pitch * (0.7 + 2.3 * noise(key * 31 + line, word) ** 1.4);
      // What would leave a stump at the end of the line goes up to it.
      const stop = at + wide + pitch * 1.3 > end ? end : at + wide;
      g.rect(at, y + line * pitch + (pitch - thick) / 2, stop - at, thick);
      at = stop + pitch * 0.46;
    }
  }
}

/**
 * A printed picture: a grid of dots that are larger where it is darker. What
 * is in it is a view over hills with a low sun, which is different on every one.
 */
export function halftone(g: Brush, box: Box, key: number, pitch: number, color: string): void {
  const [columns, rows] = [Math.floor(box.w / pitch), Math.floor(box.h / pitch)];
  const sun = { x: 0.25 + 0.5 * noise(key, 91), y: 0.34, r: 0.2 };
  g.beginPath();
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const shift = row % 2 ? 0.5 : 0;
      const [u, v] = [(column + shift + 0.25) / columns, (row + 0.5) / rows];
      const ridge = (nth: number) => 0.46 + nth * 0.15 + 0.1 * Math.sin(u * (4 + nth * 2.4) + noise(key, 50 + nth) * 6) + 0.05 * Math.sin(u * 11 + nth * 2 + key);
      const near = Math.hypot((u - sun.x) * (box.w / box.h), v - sun.y);
      let dark = near < sun.r ? 0 : 0.2 + 0.34 * (1 - v);
      for (let nth = 0; nth < 3; nth++) if (v > ridge(nth)) dark = 0.5 + nth * 0.2 - (v - ridge(nth)) * 0.5;
      const r = pitch * 0.66 * Math.sqrt(Math.max(0, dark));
      if (r < 0.3) continue;
      const at = { x: box.x + (column + shift + 0.25) * pitch, y: box.y + (row + 0.5) * pitch };
      g.moveTo(at.x + r, at.y);
      g.arc(at.x, at.y, r, 0, Math.PI * 2);
    }
  }
  g.fillStyle = color;
  g.fill();
}

/**
 * Adds a line drawn by hand to the current path, through the given points,
 * with a slight tremble that is always the same for a `key`.
 */
export function traceHand(g: Brush, points: Point[], key: number, loose = 1.5): void {
  for (const [index, point] of points.entries()) {
    const at = { x: point.x + (noise(key, index * 2) - 0.5) * loose * 2, y: point.y + (noise(key, index * 2 + 1) - 0.5) * loose * 2 };
    const before = points[index - 1];
    if (!before) g.moveTo(at.x, at.y);
    else g.lineTo(at.x, at.y);
  }
}

/** Draws the current path only up to `k` of its length, as it is when a pen is still at it. */
export function penned(g: Brush, long: number, k: number, width: number, color: string): void {
  if (k <= 0) return;
  g.setLineDash([long * k, long * 2]);
  g.lineWidth = width;
  g.lineCap = "round";
  g.lineJoin = "round";
  g.strokeStyle = color;
  g.stroke();
  g.setLineDash([]);
}

/** A ring drawn around something by hand, which passes its own start and does not quite meet it. */
export function handRing(g: Brush, { x, y, w, h }: Box, key: number, k: number, width: number, color: string): void {
  const points = Array.from({ length: 34 }, (_, index) => {
    const angle = -2.3 + (index / 33) * Math.PI * 2.22;
    const grow = 1 + 0.05 * (index / 33) + 0.03 * Math.sin(index * 0.7 + key);
    return { x: x + w / 2 + (Math.cos(angle) * w * grow) / 2, y: y + h / 2 + (Math.sin(angle) * h * grow) / 2 };
  });
  g.beginPath();
  traceHand(g, points, key, Math.min(1.2, w * 0.008));
  penned(g, Math.PI * (w + h) * 0.62, k, width, color);
}

/** The mark of something to go in: a small roof with its point up. */
export function caret(g: Brush, at: Point, size: number, k: number, width: number, color: string): void {
  g.beginPath();
  g.moveTo(at.x - size * 0.6, at.y + size);
  g.lineTo(at.x, at.y);
  g.lineTo(at.x + size * 0.6, at.y + size);
  penned(g, size * 2.4, k, width, color);
}

/** The mark of something to be taken out: a line through it that ends in a loop. */
export function strike(g: Brush, a: Point, b: Point, k: number, width: number, color: string, key = 1): void {
  const long = Math.hypot(b.x - a.x, b.y - a.y);
  const loop = Math.min(16, long * 0.2);
  const points = Array.from({ length: 9 }, (_, index) => ({ x: a.x + ((b.x - a.x) * index) / 8, y: a.y + ((b.y - a.y) * index) / 8 + Math.sin(index * 1.3 + key) * 1.2 }));
  const curl = Array.from({ length: 11 }, (_, index) => {
    const angle = Math.PI / 2 - (index / 10) * Math.PI * 1.9;
    return { x: b.x + Math.cos(angle) * loop * 0.8 + loop * 0.3, y: b.y - loop * 0.7 + Math.sin(angle) * loop * 0.7 };
  });
  g.beginPath();
  traceHand(g, [...points, ...curl], key, 0.8);
  penned(g, long + loop * 5.4, k, width, color);
}

/** A check mark, drawn by hand as far as `k`. */
export function check(g: Brush, at: Point, size: number, k: number, width: number, color: string): void {
  g.beginPath();
  g.moveTo(at.x - size * 0.5, at.y + size * 0.02);
  g.quadraticCurveTo(at.x - size * 0.3, at.y + size * 0.16, at.x - size * 0.14, at.y + size * 0.48);
  g.quadraticCurveTo(at.x + size * 0.12, at.y - size * 0.2, at.x + size * 0.72, at.y - size * 0.66);
  penned(g, size * 2.2, k, width, color);
}
