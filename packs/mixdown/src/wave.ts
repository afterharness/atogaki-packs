import { clamp, type Brush } from "@atogaki/stage";

/** Seconds of tape between two notes that a waveform can have, and notes until its pattern starts over. */
const STEP = 0.125;
const NOTES = 16;

/** What makes a track sound like itself: how hard each note of its pattern is hit, and how long notes ring. */
export interface Motif {
  notes: number[];
  ring: number;
}

/** A whole number for a text, the same everywhere. */
export function hash(text: string): number {
  let value = 0x811c9dc5;
  for (let index = 0; index < text.length; index++) value = Math.imul(value ^ text.charCodeAt(index), 0x01000193) >>> 0;
  return value;
}

/** A small, stable number from 0 to 1 for a pair of whole numbers. */
export const noise = (a: number, b: number): number => {
  const mixed = Math.imul(a ^ (b + 0x9e3779b9), 0x85ebca6b);
  return ((mixed ^ (mixed >>> 15)) >>> 0) / 4294967296;
};

/**
 * Makes up the pattern of a track from its name. Real parts are neither even
 * nor random: they lean on the beat, leave notes out, and repeat. So the
 * notes on a beat are mostly there, and those in between only sometimes.
 */
export function motifOf(name: string): Motif {
  const key = hash(name);
  const busy = 0.4 + 0.55 * noise(key, 99);
  const notes = Array.from({ length: NOTES }, (_, index) => {
    const own = noise(key, index);
    const chance = index === 0 ? 1 : index % 4 === 0 ? 0.95 : index % 2 === 0 ? busy : busy * 0.5;
    return noise(key, index + 40) < chance ? (index % 4 === 0 ? 0.7 : 0.36) + 0.3 * own : 0;
  });
  return { notes, ring: 0.08 + 0.3 * noise(key, 7) ** 1.4 };
}

/**
 * How loud a track is at a place on the tape, from 0 to 1. Every note rises
 * at once and rings out, with a fine ripple on top, the way strings and
 * drums look when they are recorded.
 */
export function loudness({ notes, ring }: Motif, at: number): number {
  const now = Math.floor(at / STEP);
  let level = 0.07;
  for (let back = 0; back < 9; back++) {
    const hit = notes[(((now - back) % NOTES) + NOTES) % NOTES] as number;
    const age = at - (now - back) * STEP;
    level = Math.max(level, hit * Math.min(1, 0.25 + age / 0.016) * Math.exp(-age / ring));
  }
  return level * (0.86 + 0.14 * Math.sin(at * 263) * Math.sin(at * 31));
}

/** Seconds of tape from one point of an outline to the next. It only changes in leaps, so outlines do not shimmer as the tape moves or the view widens. */
export const grain = (pixels: number): number => 2 ** Math.round(Math.log2(2 / pixels));

/**
 * Traces a waveform around a middle line, ready to fill.
 *
 * @param x turns a place on the tape into pixels.
 * @param level how far it reaches at a place, from 0 to 1.
 */
export function traceWave(g: Brush, x: (at: number) => number, from: number, to: number, middle: number, half: number, level: (at: number) => number): void {
  if (to <= from) return;
  const step = grain((x(to) - x(from)) / (to - from));
  const points: [number, number][] = [[x(from), level(from)]];
  for (let at = (Math.floor(from / step) + 1) * step; at < to; at += step) points.push([x(at), level(at)]);
  points.push([x(to), level(to)]);
  g.beginPath();
  for (const [index, [left, reach]] of points.entries()) index === 0 ? g.moveTo(left, middle - half * reach) : g.lineTo(left, middle - half * reach);
  // What swings up swings down a little less.
  for (const [left, reach] of points.reverse()) g.lineTo(left, middle + half * clamp(reach * 0.9 + 0.01));
  g.closePath();
}
