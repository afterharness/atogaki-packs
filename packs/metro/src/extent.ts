import type { FileState, Scene } from "@atogaki/stage";
import type { Branch, Line, Station } from "./map.js";

/** How much of the network there is at a moment. Lines get longer as the session creates files, and open as they are visited. */

/** Stations together with the files that they are. */
export const filesAt = (scene: Scene, stations: Station[]): { station: Station; file: FileState }[] => stations.flatMap((station) => {
  const file = scene.file(station.path);
  return file ? [{ station, file }] : [];
});

/** How far along a branch there are stations right now, and how far they are open, measured from a point on the line. */
export function reachOf(scene: Scene, { stations }: Branch, from: number): { there: number; open: number } {
  let [there, open] = [0, 0];
  for (const { station, file } of filesAt(scene, stations)) {
    const far = Math.abs(station.s - from);
    there = Math.max(there, far * file.born);
    open = Math.max(open, far * Math.min(file.born, Math.max(file.seen, file.created ? 1 : 0)));
  }
  return { there, open };
}

/**
 * The parts of a line that exist and that are open, as distances along it.
 * The trunk is open all along its corridor from the beginning. Any other line
 * opens from its interchange outwards, as that is where trains come from.
 */
export function extentOf(scene: Scene, { branches, track, index, closed }: Line): { there: [number, number]; open: [number, number]; center: number } {
  const all: [number, number] = [0, track.length + (closed ? 6 : 0)];
  if (branches.length === 0) return { there: all, open: all, center: track.length / 2 };
  const first = branches.find(({ root, tip }) => tip < root);
  const last = branches.find(({ root, tip }) => tip > root);
  const [from, to] = [first?.root ?? 0, last?.root ?? track.length];
  const center = index === 0 || (first && last) ? (from + to) / 2 : first ? to : from;
  const ends = (kind: "there" | "open"): [number, number] => {
    const isWhole = index === 0 || kind === "there";
    return [
      first ? Math.min(isWhole ? from : center, (index === 0 ? from : center) - reachOf(scene, first, index === 0 ? from : center)[kind]) : isWhole ? 0 : center,
      last ? Math.max(isWhole ? to : center, (index === 0 ? to : center) + reachOf(scene, last, index === 0 ? to : center)[kind]) : isWhole ? track.length : center,
    ];
  };
  return { there: ends("there"), open: ends("open"), center };
}

/** Whether anything of a line exists at a moment, from 0 to 1. Nothing does if it only leads to files that are not there yet. */
export const isThere = (scene: Scene, line: Line): number => (line.index === 0 ? 1 : Math.min(1, Math.max(0, ...filesAt(scene, line.stations).map(({ file }) => file.born))));

/** The lines that there are at a moment. The trunk is always one of them. */
export const linesOf = (scene: Scene, lines: Line[]): Line[] => lines.filter((line) => isThere(scene, line) > 0.5);

/** How far a line goes from one of its points in both directions. On a loop, both ways meet on the other side. */
export function rangeOf(scene: Scene, line: Line, from: number): { way: -1 | 1; far: number }[] {
  const { closed, track } = line;
  const [low, high] = closed ? [from - track.length / 2, from + track.length / 2] : extentOf(scene, line).there;
  return [{ way: -1, far: Math.max(0, from - low) }, { way: 1, far: Math.max(0, high - from) }];
}
