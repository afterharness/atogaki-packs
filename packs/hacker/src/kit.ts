import { type FileState, type Scene } from "@atogaki/stage";

/** What the world and the animations share: the sizes of plates and pins, and small helpers. */

/** A small, stable number from 0 to 1 for a pair of whole numbers. */
export const noise = (a: number, b: number): number => ((Math.imul(a * 7919 + 13, b * 104729 + 7) >>> 0) % 1000) / 1000;

/** Thickness of a plate. It grows ever slower, so that long files stay on their ring. */
export const depth = (lines: number, most: number): number => 9 + (most - 9) * (1 - Math.exp(-Math.max(0, lines) / 240));

/** Room for one pin, along the ring. */
export const PIN = 9.5;

/** How many pins a file has: more for more lines, as far as they fit on its plate. */
export const pinsFor = (lines: number, long: number): number => Math.max(2, Math.min(2 + 0.62 * Math.sqrt(Math.max(0, lines)), Math.floor((long - 8) / PIN)));

/** Length of a pin, which makes every plate look like a key of its own. */
export const pinLength = (file: { index: number }, pin: number): number => 5 + 8 * noise(file.index + 3, pin + 1);

/** The color of a file's folder. */
export const paint = ({ theme }: Scene, { group }: Pick<FileState, "group">): string => theme.colors.files[group % theme.colors.files.length] as string;
