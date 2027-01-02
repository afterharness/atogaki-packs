import { clamp, defineOpening, easeInOut, easeOut, fade, glow, mix, part, safeArea, vignette, type Brush, type OpeningShot, type Point } from "@atogaki/stage";
import { bead, streak } from "./kit.js";
import { ripple } from "./rain.js";
import { ink, scatter, type Sign } from "./signs.js";

/** The cold opens: the same rain, when something happens in it. */

const TURN = Math.PI * 2;

/** Night over the water. `lit` is how much of a flash there is in the sky. */
function night(g: Brush, { frame: { width, height }, theme }: OpeningShot, horizon: number, lit = 0): void {
  const { start, colors } = theme;
  const sky = g.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, mix(start.sky, colors.look, 0.14 * lit));
  sky.addColorStop(1, mix(start.horizon, colors.look, 0.05 + 0.5 * lit));
  g.fillStyle = sky;
  g.fillRect(0, 0, width, horizon + 1);
  const sea = g.createLinearGradient(0, horizon, 0, height);
  sea.addColorStop(0, mix(start.horizon, colors.look, 0.04 + 0.34 * lit));
  sea.addColorStop(0.35, mix(start.ground, colors.look, 0.12 * lit));
  sea.addColorStop(1, mix(start.sky, "#000000", 0.4));
  g.fillStyle = sea;
  g.fillRect(0, horizon, width, height - horizon);
}

/** Heavy rain in front of the night, which falls into the water at many places. */
function pouring(g: Brush, { frame: { width, height }, theme: { start, colors } }: OpeningShot, clock: number, horizon: number, strength: number): void {
  for (let index = 0; index < Math.round(width / 11); index++) {
    const near = scatter(index, 1) ** 2;
    const size = 13 + 24 * near;
    const long = 10 + Math.floor(14 * scatter(index, 2));
    const rush = 700 + 900 * near;
    const lap = height * 1.3 + long * size;
    const way = clock * rush + scatter(index, 3) * lap;
    const turn = Math.floor(way / lap);
    const x = scatter(index, turn, 4) * width * 1.1 - width * 0.05;
    const land = horizon + (height - horizon) * (0.04 + 0.9 * near);
    const y = way - turn * lap;
    if (y < land) streak(g, { x, y }, { long, size, key: index + turn * 31, color: start.line, head: colors.agent, alpha: strength * (0.3 + 0.55 * (1 - near)), stop: land });
    else streak(g, { x, y }, { long, size, key: index + turn * 31, color: start.line, alpha: strength * 0.5, stop: land });
    const past = (y - land) / (height * 0.3);
    if (past > 0 && past < 1) ripple(g, { x, y: land }, (20 + 90 * near) * easeOut(past), 2, fade(start.line, 0.55 * strength * (1 - past)));
  }
}

/** When the lightning reaches the water. */
const STRUCK = 0.2;

/** Lightning made of signs comes down on the sea, and a ring as wide as the frame runs out from where it hit. */
export const struck = defineOpening({
  id: "downpour/struck",
  alone: true,
  draw(g, shot) {
    const { p, age, frame, theme } = shot;
    const { width, height } = frame;
    const { colors, start } = theme;
    const area = safeArea(frame, 0);
    const short = Math.min(width, height);
    const horizon = area.y + area.h * 0.52;
    const foot: Point = { x: width * 0.5, y: horizon + (height - horizon) * (width > height ? 0.34 : 0.22) };
    const hit = part(p, STRUCK, 1);
    const flash = p < STRUCK ? 0 : Math.max((1 - part(p, STRUCK, 0.46)) ** 1.4, p > 0.56 ? 0.8 * (1 - part(p, 0.56, 1.1)) : 0);
    night(g, shot, horizon, clamp(flash + 0.2));
    // Clouds, which are only there while they are lit.
    for (let cloud = 0; cloud < 9; cloud++) {
      const at = { x: width * (cloud / 8), y: horizon * 0.12 + 60 * scatter(cloud, 7) };
      glow(g, at, short * (0.3 + 0.25 * scatter(cloud, 8)), colors.look, 0.08 + 0.5 * flash * (1 - Math.abs(at.x - foot.x) / width));
    }
    pouring(g, shot, age, horizon, 0.75);

    const bolt = (from: Point, to: Point, steps: number, key: number, wild: number): Point[] => Array.from({ length: steps + 1 }, (_, step) => {
      const k = step / steps;
      const off = Math.sin(k * Math.PI) * wild * (scatter(key, step) - 0.5) * 2;
      return { x: from.x + (to.x - from.x) * k + off, y: from.y + (to.y - from.y) * k };
    });
    const main = bolt({ x: width * 0.58, y: -40 }, foot, 17, 3, short * 0.16);
    const branches = [[5, -0.3, 0.5, 11], [8, 0.34, 0.42, 12], [11, -0.2, 0.28, 13], [3, 0.3, 0.3, 14]].map(([at, dx, dy, key]) => {
      const from = main[at as number] as Point;
      return bolt(from, { x: from.x + short * (dx as number), y: from.y + Math.min(short * (dy as number), horizon - from.y) }, 9, key as number, short * 0.06);
    });
    const down = part(p, -0.1, STRUCK) ** 1.6;
    const fades = p < STRUCK ? 0.55 : p < 0.56 ? 1 - part(p, 0.36, 0.56) * 0.6 : 1 - part(p, 0.6, 1.15);
    const line = (points: Point[], k: number, width: number, color: string) => {
      const last = (points.length - 1) * clamp(k);
      if (last <= 0) return;
      g.beginPath();
      for (const [index, point] of points.entries()) {
        if (index > last + 1) break;
        const before = points[index - 1];
        const share = clamp(last - index + 1);
        if (before) g.lineTo(before.x + (point.x - before.x) * share, before.y + (point.y - before.y) * share);
        else g.moveTo(point.x, point.y);
      }
      g.lineWidth = width;
      g.lineJoin = "round";
      g.lineCap = "round";
      g.strokeStyle = color;
      g.stroke();
    };
    for (const [nth, points] of [main, ...branches].entries()) {
      const k = nth === 0 ? down : part(down, 0.35, 1);
      const thick = nth === 0 ? 1 : 0.5;
      const strong = fades * (nth === 0 ? 1 : 0.8);
      for (const [wide, alpha] of [[64, 0.08], [30, 0.16], [13, 0.4]] as const) line(points, k, wide * thick * (p < STRUCK ? 0.5 : 1), fade(colors.look, alpha * strong));
      if (p >= STRUCK) line(points, k, 7 * thick * fades, fade("#ffffff", strong));
      // The signs it is made of, which stay longer than its light.
      const signs: Sign[] = [];
      for (const [index, point] of points.slice(0, -1).entries()) {
        const next = points[index + 1] as Point;
        const many = Math.max(1, Math.round(Math.hypot(next.x - point.x, next.y - point.y) / (30 * thick + 6)));
        for (let sign = 0; sign < many; sign++) {
          const way = (index + sign / many) / (points.length - 1);
          if (way > k) break;
          signs.push({ x: point.x + ((next.x - point.x) * sign) / many, y: point.y + ((next.y - point.y) * sign) / many, key: Math.floor(scatter(nth, index, sign, Math.floor(age * 16)) * 997), light: strong });
        }
      }
      ink(g, signs, 34 * thick + 8, (light) => fade(mix(colors.agent, "#ffffff", 0.3), light));
    }
    if (hit > 0) {
      glow(g, foot, short * 1.1, colors.look, 1.5 * flash);
      glow(g, foot, short * 0.32, "#ffffff", 1.6 * (1 - part(p, STRUCK, 0.55)));
      for (let wave = 0; wave < 6; wave++) {
        const own = part(hit, wave * 0.1, 1.05 + wave * 0.06) ** 0.6;
        const far = own * width * (0.75 - wave * 0.085);
        ripple(g, foot, far, (11 - wave) * (1 - own) + 1.5, fade(wave % 2 ? start.line : colors.agent, 1 - own * 0.7));
        if (wave > 2) continue;
        const signs: Sign[] = Array.from({ length: 90 }, (_, index) => {
          const a = (index / 90) * TURN;
          return { x: foot.x + Math.cos(a) * far * 1.04, y: foot.y + Math.sin(a) * far * 0.25 - 16 * (1 - own), key: index * 7 + wave, light: 1 - own };
        });
        ink(g, signs, 26, (light) => fade(colors.agent, light));
      }
      for (let drop = 0; drop < 46; drop++) {
        const k = part(hit, 0, 0.45 + 0.5 * scatter(drop, 21));
        if (k >= 1) continue;
        const way = (scatter(drop, 22) - 0.5) * 2;
        const high = short * (0.2 + 0.5 * scatter(drop, 23)) * (1 - 0.6 * Math.abs(way));
        bead(g, { x: foot.x + way * short * 0.55 * k, y: foot.y - high * 4 * k * (1 - k) }, 3 + 7 * scatter(drop, 24), fade(mix(colors.look, "#ffffff", 0.5), 1 - k ** 3));
      }
    }
    vignette(g, frame, { x: foot.x, y: horizon }, mix(start.sky, "#000000", 0.6), 0.75);
  },
  affect: ({ p }) => ({ shake: 24 * part(p, STRUCK, STRUCK + 0.01) * (1 - part(p, STRUCK + 0.04, 0.8)) }),
});

/** When the drop reaches the surface. */
const LANDS = 0.34;

/** One drop falls in silence, and a crown made of signs stands up where it lands. */
export const crown = defineOpening({
  id: "downpour/crown",
  alone: true,
  draw(g, shot) {
    const { p, age, frame, theme } = shot;
    const { width, height } = frame;
    const { colors, start } = theme;
    const area = safeArea(frame, 0);
    const short = Math.min(width, height);
    const c: Point = { x: width / 2, y: area.y + area.h * 0.7 };
    const flat = 0.3;
    const horizon = area.y + area.h * 0.36;
    night(g, shot, horizon, 0.16);
    glow(g, { x: c.x, y: c.y - short * 0.1 }, short * 0.95, mix(start.line, colors.look, 0.4), 0.55);
    const hit = part(p, LANDS, 1);
    // Calm water: a few rings that were there before.
    for (let calm = 0; calm < 5; calm++) ripple(g, c, short * (0.5 + calm * 0.28 + 0.1 * p), 2, fade(start.line, 0.3 - calm * 0.05), flat);
    if (hit <= 0) {
      const fall = part(p, -0.16, LANDS) ** 1.4;
      const size = short * 0.055;
      const y = -size + (c.y - size * 0.6) * fall;
      streak(g, { x: c.x, y: y - size * 2.6 }, { long: 12, size: size * 0.8, key: 5, color: colors.look, head: colors.look, alpha: 0.5 });
      // Its picture in the water comes up to meet it.
      bead(g, { x: c.x, y: c.y + (c.y - y) * 0.3 + size }, size * 0.7, fade(colors.look, 0.25 * fall));
      glow(g, { x: c.x, y }, size * 5, colors.look, 1);
      bead(g, { x: c.x, y }, size, mix(colors.look, "#ffffff", 0.25));
      bead(g, { x: c.x - size * 0.26, y: y - size * 0.1 }, size * 0.34, fade("#ffffff", 0.9));
      ripple(g, c, size * 2.4 * fall, 3, fade(colors.agent, 0.5 * fall), flat);
      vignette(g, frame, c, mix(start.sky, "#000000", 0.6), 0.85);
      return;
    }
    const up = Math.sin(Math.PI * clamp(0.5 * easeOut(part(hit, 0, 0.42)) + 0.34 * part(hit, 0.42, 1)));
    const wide = short * (0.09 + 0.27 * easeOut(hit));
    const tall = short * 0.44 * up;
    for (let wave = 0; wave < 5; wave++) {
      const own = easeOut(part(hit, wave * 0.1, 1));
      ripple(g, c, wide + own * width * (0.55 - 0.07 * wave), 9 * (1 - own) + 1, fade(wave % 2 ? start.line : colors.agent, 0.9 * (1 - own)), flat);
    }
    glow(g, { x: c.x, y: c.y - tall * 0.35 }, short * 0.62, colors.look, 1.2 * (1 - 0.5 * hit));
    const points = 20;
    const rim = (a: number): number => tall * (0.62 + 0.38 * Math.abs(Math.cos((a * points) / 2)) ** 3 * (0.75 + 0.5 * scatter(Math.round((a / TURN) * points) % points, 31)));
    // The far wall of the crown, and then the near one.
    for (const isNear of [false, true]) {
      const from = isNear ? 0 : Math.PI;
      const at = (a: number, high: number): Point => ({ x: c.x + Math.cos(a) * wide * (1 + 0.42 * (high / Math.max(1, short * 0.44))), y: c.y + Math.sin(a) * wide * flat * (1 + 0.42 * (high / Math.max(1, short * 0.44))) - high });
      g.beginPath();
      const many = 120;
      for (let step = 0; step <= many; step++) {
        const a = from + (step / many) * Math.PI;
        const top = at(a, rim(a));
        g.lineTo(top.x, top.y);
      }
      const edge = new Path2D();
      for (let step = 0; step <= many; step++) {
        const a = from + (step / many) * Math.PI;
        const top = at(a, rim(a));
        edge.lineTo(top.x, top.y);
      }
      for (let step = many; step >= 0; step--) {
        const a = from + (step / many) * Math.PI;
        const low = at(a, 0);
        g.lineTo(low.x, low.y);
      }
      g.closePath();
      const wall = g.createLinearGradient(0, c.y - tall, 0, c.y + wide * flat);
      wall.addColorStop(0, fade(mix(colors.look, "#ffffff", 0.35), isNear ? 0.5 : 0.3));
      wall.addColorStop(1, fade(mix(start.line, start.sky, 0.3), isNear ? 0.42 : 0.5));
      g.fillStyle = wall;
      g.fill();
      const signs: Sign[] = [];
      for (let column = 0; column < 44; column++) {
        const a = from + ((column + 0.5) / 44) * Math.PI;
        const high = rim(a);
        for (let row = 0; row * 27 < high - 10; row++) {
          const spot = at(a, row * 27 + ((age * 90) % 27));
          signs.push({ ...spot, key: Math.floor(scatter(column, row, isNear ? 1 : 0) * 997), light: (isNear ? 1 : 0.5) * (0.35 + 0.65 * (row * 27) / Math.max(1, high)) });
        }
      }
      ink(g, signs, 23, (light) => fade(mix(start.line, colors.agent, light), light));
      g.lineWidth = isNear ? 5 : 3;
      g.strokeStyle = fade("#ffffff", isNear ? 0.95 : 0.6);
      g.stroke(edge);
      // From the points of its rim, drops fly off.
      for (let nth = 0; nth < points; nth++) {
        const a = (nth / points) * TURN;
        if (Math.sin(a) >= 0 !== isNear) continue;
        const k = part(hit, 0.1 + 0.1 * scatter(nth, 33), 1);
        const top = at(a, rim(a));
        const fly = short * (0.16 + 0.3 * scatter(nth, 34)) * easeOut(k);
        const size = (7 + 8 * scatter(nth, 35)) * (0.6 + 0.4 * (isNear ? 1 : 0.5));
        bead(g, { x: top.x + Math.cos(a) * fly * 0.8, y: top.y - fly + short * 0.42 * k * k }, size, mix(colors.look, "#ffffff", 0.55));
      }
    }
    const jet = part(hit, 0.45, 1);
    if (jet > 0) {
      const size = short * 0.03;
      const y = c.y - short * 0.62 * easeOut(jet);
      streak(g, { x: c.x, y: y + size * 2 }, { long: 16, size: size * 0.95, key: 9, color: colors.look, head: colors.agent, alpha: 0.9, up: true, stop: c.y });
      glow(g, { x: c.x, y }, size * 6, colors.agent, 1);
      bead(g, { x: c.x, y }, size, "#ffffff");
    }
    vignette(g, frame, { x: c.x, y: c.y - short * 0.15 }, mix(start.sky, "#000000", 0.6), 0.8);
  },
  affect: ({ p }) => ({ shake: 9 * part(p, LANDS, LANDS + 0.01) * (1 - part(p, LANDS + 0.03, 0.6)), lens: { zoom: 1.16 - 0.16 * easeInOut(p) } }),
});

/** How many streaks hang in the air. */
const HANGING = 420;

/** The rain stops in the air, the camera flies between the streaks, and then all of it comes down at once. */
export const held = defineOpening({
  id: "downpour/held",
  alone: true,
  draw(g, shot) {
    const { p, seconds, frame, theme } = shot;
    const { width, height } = frame;
    const { colors, start } = theme;
    const area = safeArea(frame, 0);
    const c: Point = { x: width / 2, y: area.y + area.h * 0.5 };
    const short = Math.min(width, height);
    // The clock of the rain runs down, rests, and then makes up for the lost time.
    const stops = 0.24;
    const clock = (p < stops ? stops * (1 - (1 - p / stops) ** 2) * 0.55 : stops * 0.55 + 1.7 * part(p, 0.82, 1) ** 2) * seconds;
    const still = part(p, 0.12, stops) * (1 - part(p, 0.8, 0.86));
    const flown = 4.4 * easeInOut(part(p, 0.06, 0.98));
    night(g, shot, height * 1.2, 0.05 + 0.1 * still);
    glow(g, c, short * 0.95, mix(start.line, colors.look, still), 0.3 + 0.3 * still);
    const depth = 5.5;
    const streaks = Array.from({ length: HANGING }, (_, index) => ({ index, z: 0.22 + ((((scatter(index, 1) * depth - flown) % depth) + depth) % depth) })).sort((a, b) => b.z - a.z);
    const turn = 0.16 * easeInOut(p) - 0.08;
    g.save();
    g.translate(c.x, c.y);
    g.rotate(turn);
    for (const { index, z } of streaks) {
      const near = 1 / z;
      const spread = Math.max(width, height);
      const [x, room] = [(scatter(index, 2) - 0.5) * spread * 2.4 * near, height * 2.8];
      const y = ((((scatter(index, 3) * room + clock * height * 2.1) % room) + room) % room) - room / 2;
      // Nothing flies into the eye: those on the way move aside.
      const way = Math.abs(x) < short * 0.05 * near ? Math.sign(x || 1) * short * 0.05 * near : x;
      const size = clamp(short * 0.036 * near, 7, 120);
      const long = 9 + Math.floor(9 * scatter(index, 4));
      const at = { x: way, y: y * near };
      if (Math.abs(at.x) > width || at.y < -height || at.y - long * size > height) continue;
      const clear = clamp((z - 0.22) * 2.6) * clamp((depth - z) / 1.5);
      const color = mix(start.line, colors.files[index % 8] as string, 0.5);
      streak(g, at, { long, size, key: index * 13, color: mix(color, colors.look, 0.35 * still), head: mix(colors.agent, "#ffffff", 0.5), alpha: clear * (0.62 + 0.38 * clamp(near)) });
      if (still > 0 && near > 0.35) {
        // While it is still, every streak has its drop hanging at the end, with the light in it.
        glow(g, { x: at.x, y: at.y + size * 1.1 }, size * 2.2, colors.look, still * clear * 0.9);
        bead(g, { x: at.x, y: at.y + size * 1.25 }, size * 0.34, fade(mix(colors.look, "#ffffff", 0.6), still * clear));
      }
    }
    g.restore();
    vignette(g, frame, c, mix(start.sky, "#000000", 0.6), 0.8);
  },
});
