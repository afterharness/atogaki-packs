import { contrast, fade, mix, type Box, type Brush, type Point, type Scene } from "@atogaki/stage";

/** What the page is made of: paper, ink, pencil, and metal, and the marks that are made with them. */

/** The colors of the materials at one moment. */
export interface Stock {
  /** The page. */
  paper: string;
  /** Paper that is new: brighter than the page, so that it stands out on it. */
  fresh: string;
  /** What is printed on both. */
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
  const metal = mix(scenery.line, "#ffffff", light ? 0.42 : 0.18);
  return {
    paper, ink,
    fresh: mix(paper, "#ffffff", light ? 0.62 : 0.1),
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

/** How dark a picture is at a place in it, from 0 to 1. `u` and `v` go from 0 to 1, and `wide` is its width compared to its height. */
type Motif = (u: number, v: number, wide: number, key: number) => number;

/** From 0 to 1 over a soft edge, so that the dots on it get smaller and do not leave teeth. */
const edge = (value: number, soft: number): number => Math.min(1, Math.max(0, value / soft + 0.5));

/** Hills, one behind the other, with a low sun over them. */
const hills: Motif = (u, v, wide, key) => {
  const sun = Math.hypot((u - 0.3 - 0.4 * noise(key, 91)) * wide, v - 0.36);
  let dark = (0.16 + 0.42 * (1 - v)) * edge(sun - 0.19, 0.05);
  for (let nth = 0; nth < 3; nth++) {
    const ridge = 0.48 + nth * 0.15 + 0.09 * Math.sin(u * (4 + nth * 2.4) + noise(key, 50 + nth) * 6) + 0.03 * Math.sin(u * 13 + nth * 2);
    const on = edge(v - ridge, 0.04);
    dark += (0.5 + nth * 0.16 - (v - ridge) * 0.7 - dark) * on;
  }
  return dark;
};

/** The roofs of a town against a bright sky, with a few lit windows. */
const town: Motif = (u, v, wide, key) => {
  let dark = 0.08 + 0.3 * (1 - v);
  for (let nth = 0; nth < 2; nth++) {
    const count = wide * (nth ? 4.4 : 6.4);
    const house = Math.floor(u * count + nth * 0.4);
    const within = (u * count + nth * 0.4) % 1;
    const peak = noise(key + nth, house) < 0.4 ? 0.1 * (1 - Math.abs(within - 0.5) * 2) : 0;
    const eaves = 0.3 + nth * 0.2 + 0.3 * noise(key + nth * 7, house + 20);
    const roof = eaves - peak;
    // Windows are in rows below the eaves, two in each house.
    const [across, down] = [within * 2, (v - eaves) * 7];
    const isPane = Math.abs((across % 1) - 0.5) < 0.2 && Math.abs((down % 1) - 0.55) < 0.24 && down > 0;
    const isLit = nth === 1 && isPane && noise(house * 9 + Math.floor(across), Math.floor(down) + key) < 0.45;
    dark += ((isLit ? 0.1 : nth ? 0.92 : 0.5) - dark) * edge(v - roof, 0.03);
  }
  return dark;
};

/** A boat on a calm sea. */
const sea: Motif = (u, v, wide, key) => {
  const at = { x: (u - 0.35 - 0.3 * noise(key, 92)) * wide, y: v };
  const water = edge(v - 0.66, 0.03);
  let dark = 0.1 + 0.34 * (1 - v);
  dark += (0.46 + 0.22 * Math.sin(v * 64 + Math.sin(u * 9 + key) * 2) - dark) * water;
  const mast = (at.y - 0.16) * 0.52;
  const sails = Math.min(edge(mast - Math.abs(at.x), 0.03), edge(0.58 - at.y, 0.03)) * (at.x > 0.015 || at.x < -0.015 ? 1 : 0);
  dark += ((at.x > 0 ? 0.72 : 0.9) - dark) * sails;
  const hull = Math.min(edge(0.3 - (at.y - 0.62) * 0.9 - Math.abs(at.x), 0.03), edge(at.y - 0.62, 0.03), edge(0.73 - at.y, 0.03));
  return dark + (1 - dark) * hull;
};

const MOTIFS = [hills, town, sea];

/** A printed picture: a grid of dots on the slant that are larger where it is darker. `kind` tells what it shows, and `key` how it looks. */
export function halftone(g: Brush, box: Box, kind: number, key: number, pitch: number, color: string): void {
  const motif = MOTIFS[kind % MOTIFS.length] as Motif;
  const rows = Math.ceil((box.h / pitch) * 2);
  const columns = Math.ceil(box.w / pitch);
  g.beginPath();
  for (let row = 0; row <= rows; row++) {
    for (let column = 0; column <= columns; column++) {
      const at = { x: (column + (row % 2) / 2) * pitch, y: (row * pitch) / 2 };
      const dark = motif(at.x / box.w, at.y / box.h, box.w / box.h, key);
      const r = pitch * 0.53 * Math.sqrt(Math.max(0, dark));
      if (r < 0.35) continue;
      g.moveTo(box.x + at.x + r, box.y + at.y);
      g.arc(box.x + at.x, box.y + at.y, r, 0, Math.PI * 2);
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
