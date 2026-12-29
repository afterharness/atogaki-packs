import { createRng, easeOut, fade, mix, type Brush, type Theme } from "@atogaki/stage";

/**
 * Pixel art as text: one character per pixel. `.` is empty; the others are
 * theme colors, so sprites follow whatever theme the pack is used with. A
 * capital letter is the same color in the shade.
 */
const INKS: Record<string, keyof Theme["colors"]> = { w: "onPanel", y: "agent", r: "bad", g: "good", b: "look", m: "mutedOnPanel", k: "panel" };

function inkOf(theme: Theme, letter: string): string | undefined {
  const plain = INKS[letter];
  if (plain) return theme.colors[plain] as string;
  const lit = INKS[letter.toLowerCase()];
  return lit && mix(theme.colors[lit] as string, theme.colors.panel, 0.35);
}

/** How a sprite is drawn. `tint` paints all of it in one color. */
export interface Pose {
  flip?: boolean;
  tint?: string | undefined;
}

/**
 * Draws a sprite with its bottom center at a point. `pixel` is the size of
 * one of its pixels.
 */
export function sprite(g: Brush, theme: Theme, rows: string[], x: number, y: number, pixel: number, { flip = false, tint }: Pose = {}): void {
  if (pixel <= 0) return;
  const columns = Math.max(...rows.map((row) => row.length));
  const left = x - (columns * pixel) / 2;
  const top = y - rows.length * pixel;
  for (const [line, row] of rows.entries()) {
    for (let from = 0, to = 0; from < row.length; from = to) {
      while (to < row.length && row[to] === row[from]) to++;
      const ink = inkOf(theme, row[from] as string);
      if (!ink) continue;
      g.fillStyle = tint ?? ink;
      const column = flip ? columns - to : from;
      // Slightly larger than its pixels, so that no gaps show between them.
      g.fillRect(left + column * pixel, top + line * pixel, (to - from) * pixel + 0.6, pixel + 0.6);
    }
  }
}

/** Rounds to the grid, so that things move in steps like on an old screen. */
export const snap = (value: number, grid = 6) => Math.round(value / grid) * grid;

/** Square sparks flying apart, the same ones for the same `seed`. */
export function burst(g: Brush, seed: number, x: number, y: number, k: number, colors: string[], count = 18, reach = 220): void {
  if (k <= 0 || k >= 1) return;
  const rng = createRng(Math.round(seed), 23);
  for (let index = 0; index < count; index++) {
    const [angle, far, size, color] = [rng.between(0, Math.PI * 2), rng.between(0.35, 1) * reach, rng.pick([8, 12, 16]), rng.pick(colors)];
    const away = easeOut(k) * far;
    g.fillStyle = fade(color, 1 - k * k);
    g.fillRect(snap(x + Math.cos(angle) * away), snap(y + Math.sin(angle) * away + 160 * k * k), size, size);
  }
}

const HERO_TOP = [
  ".......kk.......",
  "......kyyk......",
  "..kkkkkkkkkkkk..",
  ".kwwwwwwwwwwwwk.",
  ".kwwkkkkkkkkkwk.",
  ".kwkkkkgkkkgkwk.",
  ".kwkkkkgkkkgkwk.",
  ".kmwkkkkkkkkkwk.",
  ".kmmwwwwwwwwwwk.",
  "..kkkkkkkkkkkk..",
];

/** The hero: a small robot with a cursor for a face. */
export const HERO = [
  ...HERO_TOP,
  "..kykyyyyyykyk..",
  "..kykyyyyyykyk..",
  "..kwkYYYYYYkwk..",
  "...kkkkkkkkkk...",
  "....kwk..kwk....",
  "....kwwk.kwwk...",
];

/** The hero running, one frame after another. */
export const RUN = [
  [...HERO_TOP, "..kyyyyyyyykyk..", ".kwkyyyyyyykykw.", ".kk.YYYYYYYkkkk.", "...kkkkkkkkkk...", "..kwwk....kwwk..", "..kkk......kkwk."],
  [...HERO_TOP, "..kykyyyyyykyk..", "..kykyyyyyykyk..", "..kwkYYYYYYkwk..", "...kkkkkkkkkk...", ".....kwkkwk.....", ".....kwwkkk....."],
  [...HERO_TOP, "..kykyyyyyyyyk..", ".wkykyyyyyyykwk.", ".kkkkYYYYYYY.kk.", "...kkkkkkkkkk...", "..kwwk...kwwk...", ".kwkk.....kkk..."],
  [...HERO_TOP, "..kykyyyyyykyk..", "..kykyyyyyykyk..", "..kwkYYYYYYkwk..", "...kkkkkkkkkk...", "......kwwk......", "......kkwwk....."],
];

/** The hero in the air, arms up. */
export const JUMP = [
  ...HERO_TOP.slice(0, 7),
  "kwkmwkkkkkkkkwkk",
  "kykmmwwwwwwwwwyk",
  "kyykkkkkkkkkkkyk",
  ".kkkyyyyyyyyykk.",
  "...kyyyyyyyyk...",
  "...kYYYYYYYYk...",
  "...kkwwkkkwwk...",
  "...kwwk..kkkk...",
  "...kkk..........",
];

/** The hero after a blow. */
export const HURT = [...HERO.slice(0, 5), ".kwkkrkrkrkrkwk.", ".kwkkkrkkkrkkwk.", ".kmwkrkrkrkrkwk.", ...HERO.slice(8)];

/** The boss: a bug the size of a house, let in by a failing check. */
export const BOSS = [
  "....kk..........kk....",
  "...kRk..........kRk...",
  "...krrk........krrk...",
  "...krrrkkkkkkkkrrrk...",
  "....krrrrrrrrrrrrk....",
  "...krrrrrrrrrrrrrrk...",
  "..krrkkrrrrrrrrkkrrk..",
  "..krrwwkkrrrrkkwwrrk..",
  "..krrwkkwrrrrwkkwrrk..",
  "..krrrwwwrrrrwwwrrrk..",
  ".kkrrrrrrrrrrrrrrrrkk.",
  "krkrrkkkkkkkkkkkkrrkrk",
  "krkrrkwkkwkkwkkwkrrkrk",
  "krkrrkkkkkkkkkkkkrrkrk",
  "kRkrrkkwkkwkkwkkkrrkRk",
  ".kkRRRkkkkkkkkkkRRRkk.",
  "..kRRRRRRRRRRRRRRRRk..",
  "...kkRRRkkkkkkRRRkk...",
  "....kkkk......kkkk....",
];

/** A small bug that walks into the hero's way. */
export const WALKER = [
  [".k........k.", "..k.kkkk.k..", "...krrrrk...", "..krrrrrrk..", ".krwkrrwkrk.", ".krwkrrwkrk.", ".krrrrrrrrk.", ".kRRRRRRRRk.", "..kkkkkkkk..", ".kk..kk..kk."],
  [".k........k.", "..k.kkkk.k..", "...krrrrk...", "..krrrrrrk..", ".krwkrrwkrk.", ".krwkrrwkrk.", ".krrrrrrrrk.", ".kRRRRRRRRk.", "..kkkkkkkk..", "...kk..kk..."],
];

/** A bug with wings. */
export const BAT = [
  ["kk..........kk", "krkk......kkrk", "krrrkkkkkkrrrk", ".krrrrrrrrrrk.", "..kkwkrrwkkk..", "...kwkrrwkk...", "...krrrrrrk...", "....kRRRRk....", ".....kkkk....."],
  ["..............", "....kkkkkk....", "...krrrrrrk...", "..kkwkrrwkkk..", ".krrwkrrwkrrk.", "krrrrrrrrrrrrk", "krrkkRRRRkkrrk", "krk..kkkk..krk", "kk..........kk"],
];

/** A plant that lives in a pipe. */
export const PLANT = ["..kkkkkk..", ".krrrrrrk.", "krwrrrrwrk", "krrkkkkrrk", "krkwkkwkrk", "krkkkkkkrk", "krkwkkwkrk", ".krrrrrrk.", "..kkggkk..", "...kggk...", "...kggk...", "...kggk..."];

export const COIN = ["..kkkk..", ".kyyyyk.", "kywwyyYk", "kywyyyYk", "kywyyyYk", "kyyyyyYk", ".kYYYYk.", "..kkkk.."];

export const GEM = ["..kkkk..", ".kwggGk.", "kwggggGk", "kggggGGk", ".kggGGk.", "..kGGk..", "...kk..."];

export const HEART = [".kk.kk.", "krrkrrk", "krwrrrk", "krrrrrk", ".krrrk.", "..krk..", "...k..."];

export const STAR = [".....k.....", "....kyk....", "....kyk....", "kkkkywykkkk", "kyyywyyyyyk", ".kyykykyyk.", "..kykykyk..", ".kyyyyyyyk.", ".kyyykyyyk.", "kyykk.kkyyk", "kkk.....kkk"];

export const CHEST = ["kkkkkkkkkkkk", "kyyyyyyyyyyk", "kyYYYYYYYYyk", "kkkkkwwkkkkk", "kyyykwwkyyyk", "kyYYYkkYYYyk", "kyYYYYYYYYyk", "kkkkkkkkkkkk"];

export const BIRD = ["kk........kk", "kbkk....kkbk", "kbbbkkkkbbbk", ".kbbbbbbbbk.", "..kkbwkbkky.", "....kbbk....", ".....kk....."];

export const BIRD_DOWN = ["............", ".....kk.....", "...kkbbkk...", ".kbbbwkbbky.", "kbbbbbbbbbbk", "kbbkkbbkkbbk", "kkk..kk..kkk"];

export const FIRE = [["..kkkkk...", ".kyyyrrkk.", "kywwyyrrrk", "kywwwyyrRk", "kywwyyrrrk", ".kyyyrrkk.", "..kkkkk..."], ["..kkkkkk..", ".kyyrrrRk.", "kywwyyrrk.", "kywwwyrrRk", "kywwyyrrk.", ".kyyrrrRk.", "..kkkkkk.."]];

/** One wing, for the right side of a block. */
export const WING = [["..kkkk", ".kwwwk", "kwwwk.", "kwwwwk", "kwwk..", "kkk..."], ["kkk...", "kwwk..", "kwwwwk", "kwwwk.", ".kwwwk", "..kkkk"]];

/** A sheet of paper with a folded corner: a file. */
export const PAGE = ["wwww..", "wwwmm.", "wwwwww", "wmmmmw", "wwwwww", "wmmmww", "wwwwww"];
