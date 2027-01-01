import { mix, type Frame, type Scene } from "@atogaki/stage";

/** Width of a character of a monospaced font, as a share of its size. */
export const CHAR = 0.6;

/** A step of the film, as the storyboard has it. */
export type Step = Scene["steps"][number]["step"];

/**
 * The measures that everything on screen keeps to.
 *
 * There is one edge at which all text begins, and one at which all answers
 * end. Signs hang in the margin to the left of the first, so nothing ever
 * pushes text away from its edge. That alignment is all the decoration that
 * this pack has.
 */
export interface Grid {
  width: number;
  height: number;
  /** Upper and lower end of the part of the frame in which everything can be seen. Older lines go on above it. */
  head: number;
  foot: number;
  /** Text size and the height of a line. */
  size: number;
  row: number;
  /** Where text begins, and where answers end. */
  left: number;
  right: number;
  /** The middle of the column of signs. */
  sign: number;
  /** Characters in a line. */
  cols: number;
  /** Room above the first line of a page. */
  top: number;
  /** Room above the lines that stay at the top while a team is at work. */
  pin: number;
  /** Where the line at work comes to rest: low enough to show what led to it. */
  rest: number;
  /** The smallest text for long code and large repos. */
  least: number;
}

export function gridOf({ width, height, safe }: Frame): Grid {
  const wide = width > height;
  const tall = width < height;
  const [size, row, cols] = wide ? [36, 56, 70] : [32, 50, tall ? 42 : 47];
  const left = wide ? 216 : tall ? 160 : 112;
  return {
    width, height, head: safe.y, foot: safe.y + safe.h, size, row, cols, left, right: left + cols * size * CHAR, sign: left - size * (wide ? 1.5 : 1.42),
    top: wide ? 92 : tall ? safe.y + 16 : 84, pin: tall ? safe.y + 8 : 30, rest: safe.y + safe.h * 0.8, least: wide ? 26 : tall ? 21 : 24,
  };
}

/** Shades between the ground and the text. The ground comes from the panel, so that text is readable in every theme, and gets a little lighter as the work goes on. */
export function shades({ theme, scenery }: Pick<Scene, "theme" | "scenery">) {
  const { panel, onPanel, mutedOnPanel } = theme.colors;
  const ground = mix(panel, scenery.sky, 0.1);
  // A hair off the theme's own color, as hidden words in exactly that one come out in many colors.
  const text = mix(onPanel, panel, 0.02);
  return { ground, text, quiet: mutedOnPanel, faint: mix(ground, onPanel, 0.34), rule: mix(ground, onPanel, 0.17) };
}

/** Breaks a text into lines of at most `cols` characters, after a space if there is one. All of them begin at the same edge. */
export function fold(text: string, cols: number): string[] {
  const lines: string[] = [];
  let left = text.replace(/\s+/g, " ").trim();
  while (left.length > cols) {
    const space = left.lastIndexOf(" ", cols);
    const at = space > cols * 0.4 ? space : cols;
    lines.push(left.slice(0, at).trimEnd());
    left = left.slice(at).trimStart();
  }
  return [...lines, left];
}

/** Shortens text from the end. */
export const crop = (text: string, max: number): string => (text.length <= max ? text : `${text.slice(0, Math.max(1, max - 1))}…`);

/**
 * Shortens a path by whole folders, from the front, as in `…/handlers/login.ts`.
 * If the name alone is too long, its middle goes, since names are told apart
 * by how they begin and end.
 */
export function shorten(path: string, max: number): string {
  if (path.length <= max) return path;
  const parts = path.split("/");
  while (parts.length > 1) {
    parts.shift();
    const rest = `…/${parts.join("/")}`;
    if (rest.length <= max) return rest;
  }
  const name = parts[0] as string;
  if (name.length <= max) return name;
  const back = Math.min(9, Math.floor(max / 2));
  return `${name.slice(0, Math.max(1, max - back - 1))}…${name.slice(-back)}`;
}

/** `1,284` */
export const count = (value: number): string => Math.round(value).toLocaleString("en-US");

/** `+64 −2`, or nothing without a change. */
export const change = (added: number, removed: number): string => [added >= 0.5 ? `+${count(added)}` : "", removed >= 0.5 ? `−${count(removed)}` : ""].filter(Boolean).join(" ");
