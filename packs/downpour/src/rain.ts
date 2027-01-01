import { clamp, contrast, easeOut, fade, mix, part, type Brush, type Point, type Scene } from "@atogaki/stage";
import { ink, scatter, type Sign } from "./signs.js";
import { Weather } from "./weather.js";

/** Rain at one distance. Everything is in screen pixels, for a wide frame. */
interface Sheet {
  /** How many streaks it has when it rains the hardest. */
  count: number;
  size: number;
  /** Pixels a second. */
  speed: number;
  /** Signs in a streak, at least and at most. */
  long: [number, number];
  light: number;
  /** Where its drops reach the water, between the horizon at 0 and the edge of the frame at 1. */
  land: [number, number];
  /** How much it moves along with the camera. */
  drift: number;
}

/** From far away to close by. The closest streaks are few, large, and faint, like something out of focus. */
const SHEETS: Sheet[] = [
  { count: 190, size: 15, speed: 230, long: [14, 30], light: 0.5, land: [0.02, 0.22], drift: 0.35 },
  { count: 105, size: 23, speed: 340, long: [12, 24], light: 0.85, land: [0.22, 0.66], drift: 0.7 },
  { count: 16, size: 42, speed: 520, long: [8, 13], light: 0.17, land: [0.8, 1.15], drift: 1.25 },
];

/** Where the water begins on screen. In worlds without water it is low in the frame. */
export function horizonOf(scene: Scene): number {
  const { camera, course, frame } = scene;
  return course instanceof Weather ? (course.shore.horizon - camera.y) * camera.zoom + frame.height / 2 : frame.height * 0.72;
}

/**
 * Of a light and a dark color, the one that can be seen on a third, with a
 * smooth change in between. In a theme whose days are bright, what shines by
 * night has to be dark by the end of the film.
 */
const seenOn = (back: string, light: string, dark: string): string => mix(dark, light, 0.5 + (contrast(back, light) - contrast(back, dark)) / 2);

/** The color of whatever is the brightest in the air and on the water, such as the head of a streak. */
export const gleam = ({ scenery, theme: { colors } }: Scene): string => seenOn(scenery.horizon, colors.agent, colors.panel);

/** The color of names on the water. */
export const lettering = ({ scenery, theme: { colors } }: Scene): string => seenOn(scenery.ground, colors.onPanel, colors.panel);

/** How much flatter a ring on the water is than it is wide. */
export const FLAT = 0.24;

/** An ellipse on the water, as a ring looks from the shore. */
export function ripple(g: Brush, at: Point, radius: number, width: number, color: string, flat = FLAT): void {
  if (radius <= 0 || width <= 0) return;
  g.beginPath();
  g.ellipse(at.x, at.y, radius, radius * flat, 0, 0, Math.PI * 2);
  g.lineWidth = width;
  g.strokeStyle = color;
  g.stroke();
}

/**
 * The rain behind everything. A streak falls to its own spot on the water,
 * sinks in, leaves a ring, and begins again somewhere else. Where it is
 * depends only on the rain's clock, so when the clock runs backwards, rings
 * close and drops rise out of them.
 */
export function rain(g: Brush, scene: Scene, weather: Weather): void {
  const { frame: { width, height }, scenery, light, camera, t } = scene;
  const { clock, pace, wind, hush, dry } = weather.at(t);
  // Heavy at first. It thins out as the sky gets lighter, and stops at the end.
  const heavy = (1 - 0.68 * light) * (1 - dry);
  const line = horizonOf(scene);
  const wide = width * 1.3;
  const head = gleam(scene);
  // In a rain that falls up, the bright end of a streak is the upper one.
  const up = part(-pace, 0.05, 0.5);
  for (const [layer, sheet] of SHEETS.entries()) {
    const { size, speed, light: strength } = sheet;
    const count = Math.round(sheet.count * Math.sqrt(width / 1920));
    const step = size * 0.86;
    const signs: Sign[] = [];
    const heads: Sign[] = [];
    for (let index = 0; index < count; index++) {
      const here = clamp((heavy - index / count) * 7);
      if (here <= 0) continue;
      const own = (key: number) => scatter(layer, index, key);
      const long = Math.round(sheet.long[0] + (sheet.long[1] - sheet.long[0]) * own(1));
      const rush = speed * (0.8 + 0.4 * own(2));
      // The whole way of a streak: down from above the frame, and then the time that its ring takes.
      const fall = height * 1.12;
      const lap = fall + long * step + rush * 1.1;
      const way = clock * rush + own(3) * lap;
      const turn = Math.floor(way / lap);
      const at = way - turn * lap;
      const x = ((((scatter(layer, index, turn, 4) * wide - camera.x * sheet.drift) % wide) + wide) % wide) - width * 0.15;
      const depth = sheet.land[0] + (sheet.land[1] - sheet.land[0]) * scatter(layer, index, turn, 5);
      const land = line + 5 + depth * (height - line);
      const past = at - fall;
      for (let nth = 0; nth < long; nth++) {
        const y = land + past - nth * step;
        if (y > land - size * 0.3 || y < -size) continue;
        const tail = nth / long;
        const shine = (1 - tail) ** 1.3 * (1 - up) + tail ** 1.3 * up;
        // What sinks in fades just above the water, as does everything in the mist far up.
        const still = scatter(layer, index, turn, nth);
        const key = Math.floor(still * 997) + (still > 0.8 ? Math.floor(clock * 1.4 + still * 9) : 0);
        const sign = { x: x + (land - y) * wind, y, key, light: here * shine * (0.7 + 0.3 * still) };
        const first = up > 0.5 ? nth === long - 1 : nth === 0;
        (first ? heads : signs).push(sign);
      }
      if (past > 0 && layer < 2) {
        const k = past / (long * step + rush * 1.1);
        const far = (14 + 74 * depth) * (0.8 + 0.5 * own(6));
        ripple(g, { x, y: land }, far * easeOut(k), 1 + depth, fade(mix(scenery.line, head, 0.35), 0.42 * here * (1 - k) ** 1.5 * (1 - 0.6 * hush)));
      }
    }
    const dim = strength * (1 - 0.62 * hush);
    ink(g, signs, size, (shine) => fade(scenery.line, shine * dim));
    ink(g, heads, size, (shine) => fade(mix(scenery.line, head, 0.8), Math.min(1, shine * dim * 1.35)));
  }
}
