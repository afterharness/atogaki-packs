import { clamp, fade, mix, part, rounded, type Box, type Brush, type Point, type Scene } from "@atogaki/stage";
import type { Desk } from "./desk.js";
import type { Song } from "./song.js";

/** The machine that the song is recorded on, drawn flat: reels, level meters, lamps, and the handles of the agents. */

/** Colors of the machine. They are as dark as a panel in every theme, so that what is written on them stays readable. */
export function paint({ theme, scenery }: Scene) {
  const { panel, onPanel } = theme.colors;
  return {
    /** The column with the names, and the deck below. */
    column: mix(panel, scenery.horizon, 0.45),
    deck: mix(panel, scenery.ground, 0.5),
    edge: mix(mix(panel, scenery.ground, 0.5), onPanel, 0.14),
    metal: mix(panel, onPanel, 0.34),
    dark: mix(panel, "#000000", 0.35),
    cream: mix(onPanel, panel, 0.12),
  };
}

export function disc(g: Brush, { x, y }: Point, radius: number, color: string): void {
  if (radius <= 0) return;
  g.beginPath();
  g.arc(x, y, radius, 0, Math.PI * 2);
  g.fillStyle = color;
  g.fill();
}

export function plate(g: Brush, box: Box, radius: number, color: string): void {
  rounded(g, box, Math.min(radius, Math.max(0, box.h) / 2, Math.max(0, box.w) / 2));
  g.fillStyle = color;
  g.fill();
}

export function line(g: Brush, points: Point[], width: number, color: string): void {
  g.beginPath();
  for (const [index, { x, y }] of points.entries()) index === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
  g.lineWidth = width;
  g.lineCap = "round";
  g.lineJoin = "round";
  g.strokeStyle = color;
  g.stroke();
}

/** One reel. The tape on it is as thick as what is left, and it turns as fast as the tape runs, which is faster when it is nearly empty. */
export function reel(g: Brush, scene: Scene, { x, y, r }: { x: number; y: number; r: number }, full: number, turn: number): void {
  const { metal, dark, deck } = paint(scene);
  const { agent, panel } = scene.theme.colors;
  disc(g, { x, y }, r, mix(deck, metal, 0.35));
  disc(g, { x, y }, r * (0.44 + 0.46 * clamp(full)), mix(panel, agent, 0.24));
  // Three windows in the flange, through which the tape shows.
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  for (let arm = 0; arm < 3; arm++) {
    g.rotate((Math.PI * 2) / 3);
    g.beginPath();
    g.arc(0, 0, r * 0.94, -0.3, 0.3);
    g.arc(0, 0, r * 0.3, 0.55, -0.55, true);
    g.closePath();
    g.fillStyle = mix(deck, metal, 0.62);
    g.fill();
  }
  disc(g, { x: 0, y: 0 }, r * 0.34, mix(deck, metal, 0.9));
  disc(g, { x: 0, y: 0 }, r * 0.13, dark);
  for (let arm = 0; arm < 3; arm++) {
    g.rotate((Math.PI * 2) / 3);
    plate(g, { x: r * 0.1, y: -r * 0.035, w: r * 0.14, h: r * 0.07 }, 1, dark);
  }
  g.restore();
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.lineWidth = 2;
  g.strokeStyle = mix(metal, scene.theme.colors.onPanel, 0.25);
  g.stroke();
}

/** Both reels with the tape that runs between them, over the head in the middle. */
export function transport(g: Brush, scene: Scene, desk: Desk, song: Song): void {
  const [left, right] = desk.reels as [Desk["reels"][number], Desk["reels"][number]];
  const { metal, dark } = paint(scene);
  const { agent, panel, bad } = scene.theme.colors;
  const head = song.head(scene.t);
  const done = clamp(head / song.length);
  const halted = song.halted(scene.t);
  const middle = (left.x + right.x) / 2;
  const low = left.y + left.r + 9;
  // A tape that has stopped hangs loose.
  const slack = 9 * halted;
  g.beginPath();
  g.moveTo(left.x - left.r * 0.6, left.y + left.r * 0.7);
  g.quadraticCurveTo(left.x - left.r * 0.2, low + slack, left.x + left.r * 0.5, low + slack * 0.6);
  g.lineTo(middle, low - 2);
  g.lineTo(right.x - right.r * 0.5, low + slack * 0.6);
  g.quadraticCurveTo(right.x + right.r * 0.2, low + slack, right.x + right.r * 0.6, right.y + right.r * 0.7);
  g.lineWidth = 3;
  g.strokeStyle = mix(panel, agent, 0.42);
  g.stroke();
  reel(g, scene, left, 1 - done, -head * 2.1 - 0.4);
  reel(g, scene, right, done, -head * 2.1);
  plate(g, { x: middle - 11, y: low - 20, w: 22, h: 21 }, 4, metal);
  plate(g, { x: middle - 4, y: low - 15, w: 8, h: 10 }, 2, halted > 0.02 ? mix(dark, bad, halted) : mix(dark, agent, scene.t > 0 && song.tape(scene.t) > 0 ? 0.9 : 0.1));
}

/** A meter with a needle. The last quarter of its scale is red, and only failures get there. `lamp` is how bright the lamp behind its face is, from 0 to 1. */
export function dial(g: Brush, scene: Scene, box: Box, level: number, lamp = 0): void {
  const { colors } = scene.theme;
  const { cream, metal, dark } = paint(scene);
  const shade = 0.42 - 0.2 * scene.light;
  const face = mix(mix(cream, colors.agent, 0.35 - 0.2 * lamp), dark, shade * (1 - 0.9 * lamp));
  if (lamp > 0) plate(g, { x: box.x - 9, y: box.y - 9, w: box.w + 18, h: box.h + 18 }, 16, fade(mix(cream, colors.agent, 0.35), 0.3 * lamp));
  const lit = scene.mood < 0 ? mix(face, colors.bad, -0.42 * scene.mood) : mix(face, colors.good, 0.4 * scene.mood);
  plate(g, { x: box.x - 4, y: box.y - 4, w: box.w + 8, h: box.h + 8 }, 11, dark);
  plate(g, box, 8, lit);
  const pivot = { x: box.x + box.w / 2, y: box.y + box.h * 0.99 };
  const reach = box.h * 0.74;
  const angle = (k: number) => -Math.PI / 2 + (k - 0.5) * 1.62;
  const on = (k: number, far: number): Point => ({ x: pivot.x + Math.cos(angle(k)) * far, y: pivot.y + Math.sin(angle(k)) * far });
  const scale = (from: number, to: number, width: number, color: string) => {
    g.beginPath();
    g.arc(pivot.x, pivot.y, reach, angle(from), angle(to));
    g.lineWidth = width;
    g.lineCap = "butt";
    g.strokeStyle = color;
    g.stroke();
  };
  scale(0, 0.75, 2, dark);
  scale(0.75, 1, 6, mix(colors.bad, dark, 0.15));
  for (let tick = 0; tick <= 8; tick++) line(g, [on(tick / 8, reach), on(tick / 8, reach + (tick % 2 ? 5 : 9))], 2, tick > 6 ? mix(colors.bad, dark, 0.15) : dark);
  line(g, [on(level, box.h * 0.2), on(level, reach + 4)], 2.5, mix(dark, colors.bad, part(level, 0.75, 0.95)));
  // The needle comes out from under a cover.
  g.save();
  rounded(g, box, 8);
  g.clip();
  g.beginPath();
  g.ellipse(pivot.x, box.y + box.h + 6, box.w * 0.27, box.h * 0.27, 0, 0, Math.PI * 2);
  g.fillStyle = mix(metal, dark, 0.6);
  g.fill();
  g.restore();
}

/** Lights that stand on top of each other. `level` says how many of them are on. */
export function ladder(g: Brush, box: Box, level: number, on: string, off: string): void {
  const count = clamp(Math.floor(box.h / 7), 1, 12);
  const each = box.h / count;
  const lit = Math.ceil(clamp(level) * count - 0.05);
  for (const [from, to, color] of [[lit, count, off], [0, lit, on]] as const) {
    if (to <= from) continue;
    g.beginPath();
    for (let index = from; index < to; index++) g.rect(box.x, box.y + box.h - (index + 1) * each + 1, box.w, Math.max(1, each - 2));
    g.fillStyle = color;
    g.fill();
  }
}

/**
 * The knob of a track, with its lamp in the middle. The ring around it shows
 * how long the file is, on a scale on which ten times the lines is one third
 * more.
 */
export function knob(g: Brush, scene: Scene, at: Point, radius: number, lines: number, color: string, lamp: string, glowing: number): void {
  const { metal, dark } = paint(scene);
  const from = Math.PI * 0.75;
  const turn = Math.PI * 1.5;
  const k = clamp(Math.log10(1 + lines) / 3.2);
  g.lineCap = "round";
  for (const [end, ink] of [[1, fade(metal, 0.55)], [k, color]] as const) {
    if (end <= 0) continue;
    g.beginPath();
    g.arc(at.x, at.y, radius, from, from + turn * end);
    g.lineWidth = Math.max(1.5, radius * 0.24);
    g.strokeStyle = ink;
    g.stroke();
  }
  disc(g, at, radius * 0.56, mix(dark, lamp, 0.12 + 0.88 * glowing));
}

/**
 * The handle of an agent: the cap of a fader that rides on the playhead, from
 * track to track. That of the main agent is larger than those of its helpers.
 */
export function cap(g: Brush, scene: Scene, { x, y }: Point, color: string, size: number): void {
  if (size <= 0) return;
  const { dark } = paint(scene);
  const [w, h] = [46 * size, 27 * size];
  plate(g, { x: x - w / 2 - 2, y: y - h / 2 - 2, w: w + 4, h: h + 5 }, 7 * size, fade(dark, 0.75));
  plate(g, { x: x - w / 2, y: y - h / 2, w, h }, 5 * size, color);
  plate(g, { x: x - w / 2, y: y + h * 0.26, w, h: h * 0.24 }, 4 * size, mix(color, dark, 0.28));
  plate(g, { x: x - w / 2 + 4 * size, y: y - 1.5 * size, w: w - 8 * size, h: 3 * size }, 1, mix(color, dark, 0.8));
}
