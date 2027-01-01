import { clamp, defineOpening, easeInOut, easeOut, fade, glow, mix, part, ring, safeArea, vignette, type Brush, type OpeningShot, type Point } from "@atogaki/stage";
import { meshing, piercingFor } from "./gears.js";
import { around, hand, noise } from "./kit.js";
import { bevel, button, cast, jewel, paintWheel, ruby, sheen, wheelPath } from "./metal.js";

/** The cold opens: the inside of the watch, from closer than anybody should get while it runs. */

const TURN = Math.PI * 2;
const ORIGIN: Point = { x: 0, y: 0 };

/** The dark of the case, with a little light in the middle of it. */
function dark(g: Brush, { frame: { width, height }, theme }: OpeningShot, at: Point): void {
  g.fillStyle = mix(theme.start.sky, "#000000", 0.4);
  g.fillRect(0, 0, width, height);
  glow(g, at, Math.hypot(width, height) * 0.6, theme.start.horizon, 0.9);
}

/** One wheel at any size. It is painted at a fixed size and scaled, so that its edges keep their proportions. */
function wheel(g: Brush, { theme: { colors } }: OpeningShot, at: Point, r: number, teeth: number, phase: number, key: number, shade = 0): void {
  if (r < 2) return;
  const unit = teeth * 2.5;
  const metal = mix(colors.files[key % colors.files.length] as string, "#000000", shade);
  const look = { teeth, phase, metal, piercing: piercingFor(key, teeth), polish: 1 - shade * 0.6, pivot: { steel: mix(colors.mutedOnPanel, "#000000", shade), ...(key % 2 ? { ruby: { gold: mix(colors.files[0] as string, "#000000", shade), stone: mix(ruby(colors), "#000000", shade), set: 1 } } : {}) } };
  g.save();
  g.translate(at.x, at.y);
  g.scale(r / unit, r / unit);
  const path = wheelPath(ORIGIN, unit, look);
  cast(g, path, 7, 0.45, "evenodd");
  paintWheel(g, ORIGIN, unit, look, r / unit, path);
  g.restore();
}

/** The balance: a heavy ring on two arms, with screws in its rim, and the spring that breathes under it. `swing` is its angle. */
function balance(g: Brush, { theme: { colors } }: OpeningShot, at: Point, r: number, swing: number): void {
  const gold = colors.files[0] as string;
  const steel = mix(colors.look, "#ffffff", 0.35);
  // The spring gets tighter and wider with every swing.
  const coils = 7;
  for (const [off, width, color] of [[r * 0.02, r * 0.02, "rgba(0,0,0,0.5)"], [0, r * 0.016, mix(colors.look, "#000000", 0.15)], [-r * 0.004, r * 0.006, steel]] as const) {
    g.beginPath();
    for (let step = 0; step <= 260; step++) {
      const k = step / 260;
      const far = r * (0.1 + 0.56 * k * (1 + 0.1 * Math.sin(swing) * (1 - k)));
      const spot = around(at, far, k * coils * TURN + swing * (1 - k));
      g.lineTo(spot.x + off, spot.y + off);
    }
    g.lineWidth = width;
    g.lineJoin = "round";
    g.strokeStyle = color;
    g.stroke();
  }
  const path = new Path2D();
  path.arc(at.x, at.y, r, 0, TURN);
  path.moveTo(at.x + r * 0.84, at.y);
  path.arc(at.x, at.y, r * 0.84, 0, TURN);
  const arms = new Path2D();
  for (const side of [0, Math.PI]) {
    const [a, b, c, d] = [around(at, r * 0.1, swing + side - 0.9), around(at, r * 0.87, swing + side - 0.075), around(at, r * 0.87, swing + side + 0.075), around(at, r * 0.1, swing + side + 0.9)];
    arms.moveTo(a.x, a.y);
    for (const point of [b, c, d]) arms.lineTo(point.x, point.y);
    arms.closePath();
  }
  cast(g, arms, r * 0.03, 0.4);
  cast(g, path, r * 0.03, 0.4, "evenodd");
  bevel(g, arms, gold, r * 0.008);
  for (let nut = 0; nut < 14; nut++) {
    const a = swing + ((nut + 0.5) / 14) * TURN;
    const spot = around(at, r * 1.03, a);
    button(g, spot, r * 0.045, mix(gold, "#ffffff", 0.15), r * 0.006);
  }
  bevel(g, path, gold, r * 0.01, "evenodd");
  sheen(g, at, r * 0.84, r, 1.3);
  jewel(g, at, r * 0.12, gold, ruby(colors));
}

/** Down into the movement, past one layer of turning wheels after another, to the heart of it. */
export const descent = defineOpening({
  id: "clockwork/descent",
  alone: true,
  draw(g, shot) {
    const { p, age, frame, theme } = shot;
    const { width, height } = frame;
    const area = safeArea(frame, 0);
    const c = { x: width / 2, y: area.y + area.h * 0.5 };
    const short = Math.min(width, height);
    const far = Math.hypot(width, height);
    const layers = 7;
    const sunk = (0.25 * p + 0.75 * easeInOut(p)) * (layers - 0.35);
    dark(g, shot, c);
    const size = (z: number) => (short * 0.52) / z;
    const floor = layers + 0.55 - sunk;
    glow(g, c, size(floor) * 2.4, theme.colors.agent, 0.9);
    balance(g, shot, c, size(floor) * 0.62, Math.sin(age * 11) * 2.1);
    for (let layer = layers - 1; layer >= 0; layer--) {
      const z = layer + 0.62 - sunk;
      if (z < 0.1) continue;
      const k = size(z);
      const teeth = [30, 24, 36, 28, 32, 24, 30][layer] as number;
      const lean = layer * 0.55 + p * 0.5;
      const shade = clamp(0.06 + (z / layers) * 0.82);
      let phase = age * (layer % 2 ? 1.7 : -1.7) * (30 / teeth);
      g.save();
      // What is right at the eye passes out of focus, so it only fades.
      g.globalAlpha = part(z, 0.1, 0.34);
      for (let index = 0; index < 6; index++) {
        const a = lean + (index / 6) * TURN;
        const at = around(c, k, a);
        if (at.x > -k && at.x < width + k && at.y > -k && at.y < height + k && k < far * 2.2) wheel(g, shot, at, k * 0.5, teeth, phase, layer * 3 + index, shade);
        phase = meshing(teeth, phase, a + TURN / 3, teeth);
      }
      g.restore();
    }
    vignette(g, frame, c, "#000000", 0.75);
  },
});

/** When both hands are on twelve. */
const STRIKES = 0.6;

/** The hands race around the dial and hit twelve together, and the whole watch rings. */
export const midnight = defineOpening({
  id: "clockwork/midnight",
  alone: true,
  draw(g, shot) {
    const { p, frame, theme } = shot;
    const { width, height } = frame;
    const { colors } = theme;
    const area = safeArea(frame, 0);
    const short = Math.min(width, height);
    const c = { x: width / 2, y: area.y + area.h * 0.5 };
    const r = short * 0.47;
    const rush = part(p, 0, STRIKES);
    const hit = part(p, STRIKES, 1);
    const left = 1 - (0.35 * rush + 0.65 * rush ** 2.2);
    const shiver = hit > 0 ? Math.sin(hit * 46) * 0.035 * (1 - hit) ** 2 : 0;
    dark(g, shot, c);
    glow(g, c, r * 1.9, colors.files[0] as string, 0.25 + 1.1 * (1 - hit) * (hit > 0 ? 1 : 0));
    // The movement behind the open dial runs as fast as the hands do.
    const turned = left * 9;
    const big = { at: around(c, r * 0.3, 2.3), r: r * 0.4 };
    wheel(g, shot, big.at, big.r, 40, turned, 1, 0.5);
    for (const [index, [a, teeth]] of ([[-0.5, 26], [1.15, 22], [3.9, 24]] as const).entries()) {
      const own = (big.r * teeth) / 40;
      wheel(g, shot, around(big.at, big.r + own, a), own, teeth, meshing(40, turned, a, teeth), index + 3, 0.55);
    }
    const dial = new Path2D();
    dial.arc(c.x, c.y, r, 0, TURN);
    dial.moveTo(c.x + r * 0.7, c.y);
    dial.arc(c.x, c.y, r * 0.7, 0, TURN);
    cast(g, dial, r * 0.03, 0.5, "evenodd");
    bevel(g, dial, mix(colors.panel, colors.look, 0.12), r * 0.008, "evenodd");
    sheen(g, c, r * 0.7, r, 0.55);
    for (let minute = 0; minute < 60; minute++) {
      const a = (minute / 60) * TURN - Math.PI / 2;
      const isHour = minute % 5 === 0;
      const lit = isHour && minute === 0 ? 1 : 0;
      for (const side of minute === 0 ? [-0.035, 0.035] : [0]) {
        const mark = new Path2D();
        const wide = isHour ? 0.014 : 0.004;
        const [from, to] = isHour ? [0.76, 0.93] : [0.9, 0.94];
        for (const [far, across] of [[from, -wide], [to, -wide], [to, wide], [from, wide]] as const) mark.lineTo(c.x + Math.cos(a) * far * r - Math.sin(a) * (across + side) * r, c.y + Math.sin(a) * far * r + Math.cos(a) * (across + side) * r);
        mark.closePath();
        if (isHour) bevel(g, mark, mix(mix(colors.files[0] as string, "#000000", 0.1), colors.agent, hit > 0 ? (1 - hit) * 0.7 + 0.3 * lit : 0), 2);
        else {
          g.fillStyle = fade(colors.mutedOnPanel, 0.9);
          g.fill(mark);
        }
      }
    }
    // The hands leave a fan of light where they have just been.
    const minutes = -Math.PI / 2 - left * TURN * 3.15 + shiver;
    const hours = -Math.PI / 2 - left * 1.25 + shiver * 0.6;
    const speed = hit > 0 ? 0 : 0.25 + rush * 1.15;
    for (let trail = 12; trail > 0; trail--) {
      g.beginPath();
      g.moveTo(c.x, c.y);
      g.arc(c.x, c.y, r * 0.9, minutes - (speed * trail) / 12, minutes);
      g.closePath();
      g.fillStyle = fade(colors.agent, 0.022);
      g.fill();
    }
    const steel = mix(colors.agent, colors.look, 0.25);
    g.save();
    g.translate(c.x, c.y);
    g.scale(1.9, 1.9);
    hand(g, ORIGIN, hours, (r * 0.56) / 1.9, colors.files[0] as string, 8);
    hand(g, ORIGIN, minutes, (r * 0.9) / 1.9, steel, 12);
    g.restore();
    button(g, c, r * 0.065, colors.files[0] as string, r * 0.008);
    jewel(g, c, r * 0.04, colors.files[0] as string, ruby(colors));
    if (hit > 0) {
      const out = easeOut(hit);
      const top = { x: c.x, y: c.y - r * 0.86 };
      glow(g, top, r * 0.9, colors.agent, 1.5 * (1 - hit) ** 1.5);
      for (const [late, strong] of [[0, 1], [0.12, 0.6], [0.24, 0.35]] as const) {
        const own = easeOut(part(hit, late, 1));
        ring(g, c, r * (1 + own * 1.1), 12 * strong * (1 - own), fade(colors.agent, strong * (1 - own)));
      }
      g.lineCap = "round";
      for (let spark = 0; spark < 44; spark++) {
        const a = -Math.PI / 2 + (noise(spark, 3) - 0.5) * 3.6;
        const long = r * (0.25 + 0.8 * noise(spark, 5)) * out;
        const [from, to] = [around(top, long * 0.82, a), around(top, long, a)];
        g.beginPath();
        g.moveTo(from.x, from.y + long * hit * 0.4);
        g.lineTo(to.x, to.y + long * hit * 0.45);
        g.lineWidth = 4 * (1 - hit);
        g.strokeStyle = fade(spark % 3 ? (colors.files[4] as string) : colors.agent, 1 - hit);
        g.stroke();
      }
    }
    vignette(g, frame, c, "#000000", 0.7);
  },
  affect: ({ p }) => ({ shake: 26 * part(p, STRIKES, STRIKES + 0.01) * (1 - part(p, STRIKES + 0.04, 0.95)), lens: { zoom: 1 + 0.12 * (1 - part(p, 0, STRIKES)) } }),
});

/** When the balance is let go. */
const FREE = 0.26;

/** A watch that stands still. Its balance jumps, and the start of it runs out through all wheels. */
export const firstTick = defineOpening({
  id: "clockwork/first-tick",
  alone: true,
  draw(g, shot) {
    const { p, seconds, frame, theme } = shot;
    const { width, height } = frame;
    const { colors } = theme;
    const area = safeArea(frame, 0);
    const c = { x: width / 2, y: area.y + area.h * 0.5 };
    const short = Math.min(width, height);
    const far = Math.hypot(width, height) / 2;
    const free = Math.max(0, p - FREE) * seconds;
    const wave = part(p, FREE, 0.72);
    dark(g, shot, c);
    const unit = short * 0.0135;
    // A train around the balance: every wheel meshes with the one that it was placed at.
    const placed: { at: Point; teeth: number; key: number; way: 1 | -1; phase: number }[] = [{ at: c, teeth: 34, key: 0, way: 1, phase: 0 }];
    for (const [from, a, teeth] of [
      [0, 0.25, 26], [0, 1.5, 22], [0, 2.75, 28], [0, 3.75, 20], [0, 5.1, 24],
      [1, 1.05, 30], [1, -0.72, 24], [3, 2.1, 24], [3, 3.55, 30], [5, -1.9, 30], [5, -0.5, 18],
      [2, 1.9, 34], [6, 0.05, 26], [7, 0.2, 28], [8, 2.9, 28], [9, 2.95, 24], [4, 4.6, 26], [11, 0.9, 30], [10, -1.3, 30],
    ] as const) {
      const before = placed[from] as (typeof placed)[number];
      placed.push({ at: around(before.at, ((before.teeth + teeth) * unit) / 2, a), teeth, key: placed.length, way: before.way === 1 ? -1 : 1, phase: meshing(before.teeth, before.phase, a, teeth) });
    }
    for (const { at, teeth, key, way, phase } of placed.slice(1).reverse()) {
      const r = (teeth * unit) / 2;
      if (at.x < -r || at.x > width + r || at.y < -r || at.y > height + r) continue;
      const away = Math.hypot(at.x - c.x, at.y - c.y) / far;
      const woke = part(wave, away * 0.75, away * 0.75 + 0.2);
      // All of them turn by the same teeth, in the beat of the balance: a step, and a rest.
      const beats = free * 7;
      const steps = Math.floor(beats) + easeOut(clamp((beats % 1) * 2.6));
      const turned = woke > 0 ? (way * steps * 1.5 * TURN) / teeth : 0;
      if (woke > 0) glow(g, at, r * 2, colors.files[key % 8] as string, 0.7 * woke * (1 - 0.55 * part(wave, away, 1)));
      wheel(g, shot, at, r, teeth, phase + turned, key, 0.8 - 0.68 * woke);
    }
    const swing = p < FREE ? -1.5 - 0.06 * Math.sin(p * 90) * part(p, 0.1, FREE) : -1.5 * Math.cos(free * 11) * 1.25;
    const burst = part(p, FREE, 0.8);
    glow(g, c, short * 0.5, colors.agent, 0.55 + 1.3 * (burst > 0 ? (1 - burst) ** 2 : 0));
    balance(g, shot, c, short * 0.215, swing);
    if (burst > 0) ring(g, c, short * 0.2 + easeOut(burst) * far, 16 * (1 - burst), fade(colors.agent, 0.8 * (1 - burst)));
    vignette(g, frame, c, "#000000", 0.75 - 0.25 * wave);
  },
  affect: ({ p }) => ({ shake: 12 * part(p, FREE, FREE + 0.01) * (1 - part(p, FREE + 0.03, 0.6)), lens: { zoom: 1.5 - 0.5 * easeInOut(part(p, 0, 0.9)) } }),
});
