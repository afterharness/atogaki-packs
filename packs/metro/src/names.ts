import { shortName } from "@atogaki/stage";

/** What is written on the map, and how much room it takes. Widths are for the widest font that a theme may bring. */

/** Size of the names of stations, and how far they are from the middle of their line. */
export const TYPE = 15;
export const NAME = 21;

/** Distance between the two rows of a long name. */
export const LEADING = 16;

/** Size of the names of lines, which are on a plate at their ends, and the height of that plate. */
export const PLATE = 13;
export const PLATE_HIGH = 23;

/** Width of a letter as a share of its size. */
const LETTER = 0.61;

/** Letters in a row of a name. Longer names take two rows. */
const ROW = 17;

/**
 * A name as it is set on the map: in one row, or in two that break where a
 * word ends. What is too long even for that loses its middle.
 */
export function nameRows(path: string): string[] {
  const name = shortName(path);
  if (name.length <= ROW) return [name];
  const isBreak = (at: number) => at > 2 && (/[-_./ ]/.test(name[at - 1] as string) || (/[A-Z]/.test(name[at] as string) && /[a-z]/.test(name[at - 1] as string)));
  const breaks = Array.from({ length: name.length }, (_, at) => at).filter(isBreak);
  const fits = breaks.filter((at) => at <= ROW && name.length - at <= ROW);
  const best = fits.sort((a, b) => Math.abs(a - name.length / 2) - Math.abs(b - name.length / 2))[0];
  if (best !== undefined) return [name.slice(0, best), name.slice(best)];
  const cut = breaks.findLast((at) => at <= ROW) ?? ROW;
  const rest = name.slice(cut);
  return [name.slice(0, cut), rest.length <= ROW ? rest : `…${rest.slice(1 - ROW)}`];
}

/** The last parts of a folder's path, as its line is called. */
export function lineName(dir: string): string {
  const parts = dir.split("/").filter((part, _, all) => part !== "src" || all.length === 1);
  while (parts.length > 2 || (parts.length > 1 && parts.join("/").length > ROW)) parts.shift();
  const name = parts.join("/");
  return name.length <= ROW ? name : `${name.slice(0, ROW - 1)}…`;
}

/** The most room that some rows of text can take. */
export const wide = (rows: string[], size = TYPE): number => Math.max(0, ...rows.map((row) => row.length)) * size * LETTER;

/** The width of the plate with the name of a line. A folder without a name has a plate without text. */
export const plateWide = (name: string): number => Math.max(34, wide([name], PLATE) + 16);
