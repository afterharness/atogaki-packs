import { clamp, defineOpening, easeInOut, easeOut, fade, glow, mix, part, rounded, safeArea, vignette, type Brush, type OpeningShot, type Point } from "@atogaki/stage";
import { cord, grease, loop, noise, outline, pin, tonesOf } from "./material.js";

/** The cold opens: a dark office at night, and somebody who is close to the answer. */

/** The cork of the board, as far as a lamp reaches it. */
function cork(g: Brush, { frame: { width, height }, theme }: OpeningShot, lamp: Point, reach: number, strength: number): void {
  const { start } = theme;
  g.fillStyle = mix(start.ground, "#000000", 0.5);
  g.fillRect(-width, -height, width * 3, height * 3);
  for (let grain = 0; grain < 900; grain++) {
    g.fillStyle = fade(grain % 3 ? start.line : start.horizon, 0.22 + 0.3 * noise(grain, 1));
    g.fillRect(width * (noise(grain, 2) * 1.6 - 0.3), height * (noise(grain, 3) * 1.6 - 0.3), 3 + 7 * noise(grain, 4), 2 + 4 * noise(grain, 5));
  }
  glow(g, lamp, reach, mix(start.horizon, theme.colors.files[0] as string, 0.5), strength);
}

/** A sheet on the board with something on it that can be told from afar: lines of type, or the picture of a place. */
function evidence(g: Brush, { scene, theme }: OpeningShot, at: Point, w: number, key: number): void {
  const { ink, dark } = tonesOf(scene);
  const isPhoto = key % 3 === 0;
  const h = w * (isPhoto ? 0.84 : 1.24);
  const paper = mix(theme.colors.panel, isPhoto ? "#ffffff" : (theme.colors.files[key % 8] as string), isPhoto ? 0.35 : 0.2 * noise(key, 1));
  g.save();
  g.translate(at.x, at.y);
  g.rotate((noise(key, 2) - 0.5) * 0.3);
  g.translate(-w / 2, -h * 0.12);
  for (const [dx, color] of [[w * 0.05, fade(dark, 0.5)], [0, paper]] as const) {
    g.save();
    g.translate(dx, dx * 1.3);
    outline(g, w, h, key, w * 0.006);
    g.fillStyle = color;
    g.fill();
    g.restore();
  }
  if (isPhoto) {
    const [pw, ph] = [w * 0.88, h * 0.72];
    g.save();
    g.translate(w * 0.06, w * 0.06);
    g.beginPath();
    g.rect(0, 0, pw, ph);
    g.clip();
    g.fillStyle = mix(paper, ink, 0.62);
    g.fillRect(0, 0, pw, ph);
    g.fillStyle = mix(paper, ink, 0.3);
    g.beginPath();
    g.moveTo(pw * 0.3, ph);
    g.lineTo(pw * 0.48, ph * 0.42);
    g.lineTo(pw * 0.56, ph * 0.42);
    g.lineTo(pw * 0.95, ph);
    g.fill();
    g.fillStyle = mix(paper, ink, 0.86);
    for (let house = 0; house < 6; house++) g.fillRect((pw * house) / 6, ph * (0.1 + 0.3 * noise(key, house + 10)), pw / 6 + 1, house === 2 || house === 3 ? ph * 0.34 : ph);
    g.fillStyle = mix(paper, theme.colors.files[0] as string, 0.4);
    for (let light = 0; light < 7; light++) g.fillRect(pw * noise(key, light + 20), ph * (0.3 + 0.4 * noise(key, light + 30)), w * 0.03, w * 0.04);
    g.restore();
  } else {
    g.fillStyle = fade(ink, 0.72);
    for (let row = 0; row < 11; row++) g.fillRect(w * 0.1, h * (0.17 + row * 0.07), w * (row % 4 === 3 ? 0.3 : 0.55 + 0.25 * noise(key, row + 40)), h * 0.022);
    if (key % 3 === 1) {
      g.fillStyle = fade(ink, 0.95);
      g.fillRect(w * 0.1, h * 0.38, w * 0.62, h * 0.05);
    }
  }
  g.restore();
}

/** The one photograph that everything leads to: somebody whose face cannot be made out. `r` is half of its width. */
function suspect(g: Brush, { scene, theme }: OpeningShot, at: Point, r: number): void {
  const { ink, dark } = tonesOf(scene);
  const paper = mix(theme.colors.panel, "#ffffff", 0.45);
  const [w, h] = [r * 2, r * 2.5];
  g.save();
  g.translate(at.x - w / 2, at.y - r * 0.3);
  g.rotate(-0.035);
  g.save();
  g.translate(r * 0.07, r * 0.1);
  outline(g, w, h, 5, r * 0.01);
  g.fillStyle = fade(dark, 0.6);
  g.fill();
  g.restore();
  outline(g, w, h, 5, r * 0.01);
  g.fillStyle = paper;
  g.fill();
  const [pw, ph] = [w * 0.88, h * 0.78];
  g.translate(w * 0.06, w * 0.06);
  g.beginPath();
  g.rect(0, 0, pw, ph);
  g.clip();
  const back = g.createLinearGradient(0, 0, pw, ph);
  back.addColorStop(0, mix(paper, ink, 0.36));
  back.addColorStop(1, mix(paper, ink, 0.74));
  g.fillStyle = back;
  g.fillRect(0, 0, pw, ph);
  // Light through a blind falls across whoever it is.
  g.fillStyle = mix(ink, "#000000", 0.45);
  g.beginPath();
  g.moveTo(pw * 0.06, ph);
  g.bezierCurveTo(pw * 0.08, ph * 0.72, pw * 0.34, ph * 0.72, pw * 0.4, ph * 0.64);
  g.lineTo(pw * 0.6, ph * 0.64);
  g.bezierCurveTo(pw * 0.66, ph * 0.72, pw * 0.92, ph * 0.72, pw * 0.94, ph);
  g.fill();
  g.beginPath();
  g.ellipse(pw * 0.5, ph * 0.47, pw * 0.175, ph * 0.215, 0, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.ellipse(pw * 0.5, ph * 0.345, pw * 0.34, ph * 0.045, -0.05, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.moveTo(pw * 0.31, ph * 0.35);
  g.bezierCurveTo(pw * 0.32, ph * 0.14, pw * 0.45, ph * 0.2, pw * 0.5, ph * 0.19);
  g.bezierCurveTo(pw * 0.55, ph * 0.2, pw * 0.67, ph * 0.12, pw * 0.69, ph * 0.35);
  g.fill();
  g.fillStyle = fade(paper, 0.16);
  for (let slat = 0; slat < 9; slat++) {
    g.save();
    g.transform(1, -0.16, 0, 1, 0, pw * 0.16);
    g.fillRect(0, ph * (slat * 0.115 - 0.05), pw, ph * 0.045);
    g.restore();
  }
  g.restore();
}

/** Where the pins are, in shares of the frame, in the order in which the string gets to them. The last one is the suspect. */
const PINS = [[0.1, 0.16], [0.34, 0.08], [0.17, 0.5], [0.08, 0.84], [0.38, 0.9], [0.66, 0.86], [0.92, 0.9], [0.84, 0.52], [0.93, 0.14], [0.65, 0.07], [0.5, 0.36]] as const;

/** Red string races from pin to pin. Seen from further away, all of it leads to one photograph. */
export const redString = defineOpening({
  id: "casefile/red-string",
  alone: true,
  draw(g, shot) {
    const { p, scene, frame, theme } = shot;
    const { width, height } = frame;
    const { colors } = theme;
    const { dark } = tonesOf(scene);
    const area = safeArea(frame, 0);
    const short = Math.min(width, height);
    const pins = PINS.map(([x, y]): Point => ({ x: x * width, y: area.y + (0.02 + y * 0.94) * area.h }));
    const aim = pins.at(-1) as Point;
    const runs = pins.slice(1).map((to, index) => Math.hypot(to.x - (pins[index] as Point).x, to.y - (pins[index] as Point).y));
    const all = runs.reduce((sum, long) => sum + long, 0);
    let left = all * (0.12 + 0.88 * easeInOut(part(p, -0.12, 0.62)));
    let head = pins[0] as Point;
    const strings: [Point, Point, number][] = [];
    for (const [index, long] of runs.entries()) {
      if (left <= 0) break;
      const [a, b] = [pins[index] as Point, pins[index + 1] as Point];
      const k = clamp(left / long);
      head = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
      strings.push([a, head, k < 1 ? 0 : 10]);
      left -= long;
    }
    const back = easeInOut(part(p, 0.4, 0.72));
    const closes = easeInOut(part(p, 0.7, 1.05));
    const zoom = 2.5 - 1.5 * back + 0.75 * closes;
    const eye = { x: head.x * (1 - back) + (width / 2) * back * (1 - closes) + aim.x * closes * back, y: head.y * (1 - back) + (area.y + area.h / 2) * back * (1 - closes) + (aim.y + short * 0.13) * closes * back };
    g.save();
    g.translate(width / 2, area.y + area.h / 2);
    g.rotate(-0.1 * (1 - back));
    g.scale(zoom, zoom);
    g.translate(-eye.x, -eye.y);
    cork(g, shot, { x: eye.x, y: eye.y }, (Math.hypot(width, height) * 0.62) / zoom ** 0.6, 1.5);
    const w = short * 0.17;
    for (let extra = 0; extra < 9; extra++) evidence(g, shot, { x: width * (0.04 + 0.92 * noise(extra, 71)), y: area.y + area.h * noise(extra, 72) }, w * 0.8, extra + 30);
    for (const [index, at] of pins.slice(0, -1).entries()) evidence(g, shot, at, w, index + 1);
    suspect(g, shot, aim, short * 0.145);
    const red = mix(colors.agent, "#ff0000", 0.12);
    // At last every pin gets a string of its own to the middle.
    for (const [index, at] of pins.slice(0, -2).entries()) {
      const k = easeOut(part(p, 0.6 + index * 0.016, 0.7 + index * 0.016));
      if (k > 0) cord(g, at, { x: at.x + (aim.x - at.x) * k, y: at.y + (aim.y - at.y) * k }, 6 * Math.sin(p * 90 + index) * (1 - part(p, 0.7, 0.9)) + 5, 4.5, red, dark);
    }
    for (const [a, b, sag] of strings) cord(g, a, b, sag, 5.5, red, dark);
    for (const [index, at] of pins.entries()) {
      const isLast = index === pins.length - 1;
      pin(g, at, isLast ? 15 : 11, isLast ? red : (colors.files[index % 8] as string), dark);
    }
    const ring = part(p, 0.76, 0.95);
    if (ring > 0) grease(g, loop({ x: aim.x - short * 0.15, y: aim.y - short * 0.02, w: short * 0.3, h: short * 0.33 }, 4, short * 0.045), 11, red, ring);
    g.restore();
    vignette(g, frame, { x: width / 2, y: area.y + area.h / 2 }, mix(theme.start.sky, "#000000", 0.6), 0.95);
  },
});

/** When the match is burning. */
const LIT = 0.24;

/** A match is struck in the dark, and its light shows a wall that is full of evidence. */
export const match = defineOpening({
  id: "casefile/match",
  alone: true,
  draw(g, shot) {
    const { p, age, scene, frame, theme } = shot;
    const { width, height } = frame;
    const { colors, start } = theme;
    const { dark } = tonesOf(scene);
    const area = safeArea(frame, 0);
    const short = Math.min(width, height);
    const aim = { x: width * 0.5, y: area.y + area.h * 0.28 };
    const strike = part(p, -0.14, LIT);
    const run = Math.min(short * 0.5, width * 0.36);
    const burns = easeOut(part(p, LIT - 0.03, 0.62));
    const end = { x: width * 0.5, y: area.y + area.h * 0.62 };
    const moved = easeInOut(part(p, LIT, 0.95));
    const tip: Point = p < LIT ? { x: end.x - run * (1 - strike ** 1.5), y: end.y + short * 0.2 * (1 - strike ** 1.5) } : { x: end.x + short * 0.16 * moved, y: end.y - short * 0.1 * moved };
    const flicker = 1 + 0.07 * Math.sin(age * 43) + 0.05 * Math.sin(age * 71 + 1);
    const gone = part(p, 0.93, 0.97);

    g.save();
    const zoom = 1.18 - 0.14 * easeInOut(p);
    g.translate(tip.x, tip.y);
    g.scale(zoom, zoom);
    g.translate(-tip.x, -tip.y);
    cork(g, shot, tip, short * 1.1, 0.9);
    const columns = Math.round(width / (short * 0.2));
    const rows = Math.round(height / (short * 0.21));
    for (let index = 0; index < columns * rows; index++) {
      const spot = { x: (((index % columns) + 0.5 + (noise(index, 81) - 0.5) * 0.6) / columns) * width, y: ((Math.floor(index / columns) + 0.3 + (noise(index, 82) - 0.5) * 0.5) / rows) * height };
      if (Math.hypot(spot.x - aim.x, (spot.y - aim.y - short * 0.12) * 0.8) < short * 0.2) continue;
      evidence(g, shot, spot, short * (0.12 + 0.06 * noise(index, 83)), index + 1);
      if (index % 2) cord(g, spot, { x: aim.x, y: aim.y }, 12, 4, colors.agent, dark);
      pin(g, spot, 9, colors.files[index % 8] as string, dark);
    }
    suspect(g, shot, aim, short * 0.17);
    pin(g, aim, 14, colors.agent, dark);
    g.restore();

    // The dark, with a hole in it where the light is.
    const reach = short * (p < LIT ? 0.15 + 0.1 * strike : 0.16 + 0.95 * burns) * flicker * (1 - gone);
    const night = g.createRadialGradient(tip.x, tip.y, 0, tip.x, tip.y, Math.max(1, reach));
    const black = mix(start.sky, "#000000", 0.72);
    night.addColorStop(0, fade(black, 0));
    night.addColorStop(0.45, fade(black, 0.3));
    night.addColorStop(1, fade(black, 0.985));
    g.fillStyle = night;
    g.fillRect(0, 0, width, height);
    const fire = mix(colors.files[0] as string, "#ffb040", 0.6);

    // The stick: wood, which gets black behind the flame.
    const lean = 0.42;
    const long = short * 0.62;
    const thick = short * 0.021;
    g.save();
    g.translate(tip.x, tip.y);
    g.rotate(lean);
    const seen = p < LIT ? 0.35 + 0.4 * strike : 1 - 0.9 * gone;
    const wood = g.createLinearGradient(0, 0, 0, long);
    wood.addColorStop(0, mix(black, "#000000", 0.4));
    wood.addColorStop(0.1 + 0.16 * burns, mix(black, fire, 0.1));
    wood.addColorStop(0.16 + 0.18 * burns, mix(black, "#e8c48c", seen));
    wood.addColorStop(1, mix(black, "#e8c48c", seen * 0.35));
    g.fillStyle = wood;
    g.fillRect(-thick / 2, 0, thick, long);
    g.beginPath();
    g.ellipse(0, 0, thick * 0.85, thick * 1.3, 0, 0, Math.PI * 2);
    g.fillStyle = burns > 0 ? mix(black, fire, 0.35 * (1 - gone)) : mix(colors.agent, "#000000", 0.25);
    g.fill();
    g.restore();

    if (p < LIT + 0.16) {
      // Sparks along the way of the head, and a burst when it catches.
      for (let spark = 0; spark < 70; spark++) {
        const born = noise(spark, 91) * LIT;
        const k = part(p, born, born + 0.16);
        if (k <= 0 || k >= 1) continue;
        const way = part(born, -0.14, LIT) ** 1.5;
        const from = { x: end.x - run * (1 - way), y: end.y + short * 0.2 * (1 - way) };
        const a = noise(spark, 92) * Math.PI * 2;
        const far = short * (0.05 + 0.24 * noise(spark, 93)) * easeOut(k);
        const at = { x: from.x + Math.cos(a) * far, y: from.y + Math.sin(a) * far + short * 0.14 * k * k };
        g.beginPath();
        g.moveTo(at.x, at.y);
        g.lineTo(at.x - Math.cos(a) * 20 * (1 - k), at.y - Math.sin(a) * 20 * (1 - k));
        g.lineWidth = 4 * (1 - k);
        g.lineCap = "round";
        g.strokeStyle = fade(mix(fire, "#ffffff", 0.5 * (1 - k)), 1 - k);
        g.stroke();
      }
      glow(g, tip, short * (0.16 + 0.14 * strike), fire, 1.2 * strike);
    }
    if (burns > 0 && gone < 1) {
      const pop = 1 + 1.1 * (1 - part(p, LIT, LIT + 0.16)) * part(p, LIT - 0.03, LIT);
      const size = short * 0.07 * pop * flicker * (0.35 + 0.65 * burns) * (1 - gone);
      glow(g, { x: tip.x, y: tip.y - size }, size * 7, fire, 1.25);
      const sway = Math.sin(age * 17) * 0.16 + Math.sin(age * 29) * 0.08 - 0.25 * (1 - moved);
      for (const [scale, color, alpha] of [[1, mix(fire, colors.bad, 0.5), 0.85], [0.76, fire, 0.95], [0.48, mix(fire, "#ffffff", 0.72), 1]] as const) {
        const [w, h] = [size * scale, size * 2.9 * scale];
        g.beginPath();
        g.moveTo(tip.x, tip.y + size * 0.5 * scale);
        g.bezierCurveTo(tip.x - w * 1.25, tip.y + size * 0.2, tip.x - w * 0.72, tip.y - h * 0.48, tip.x + sway * w * 1.4, tip.y - h);
        g.bezierCurveTo(tip.x + w * 0.56, tip.y - h * 0.5, tip.x + w * 1.25, tip.y + size * 0.1, tip.x, tip.y + size * 0.5 * scale);
        g.fillStyle = fade(color, alpha);
        g.fill();
      }
    }
  },
});

/** Somebody comes up to a door of frosted glass. All there is to see is their shadow, and then the handle turns. */
export const shadow = defineOpening({
  id: "casefile/shadow",
  alone: true,
  draw(g, shot) {
    const { p, age, frame, theme } = shot;
    const { width, height } = frame;
    const { start, colors } = theme;
    const area = safeArea(frame, 0);
    const short = Math.min(width, height);
    const black = mix(start.sky, "#000000", 0.62);
    const wood = mix(start.ground, "#000000", 0.68);
    const warm = mix(start.horizon, colors.files[0] as string, 0.55);
    const c = { x: width / 2, y: area.y + area.h * 0.5 };
    const comes = easeInOut(part(p, -0.1, 0.62));
    const turns = easeInOut(part(p, 0.66, 0.8));
    const opens = part(p, 0.8, 1) ** 2;
    const tall = Math.min(area.h * 1.02, width * 1.5);
    const [w, h] = [tall * 0.52, tall * 0.7];
    const zoom = 1 + 0.1 * easeInOut(p) + 0.12 * opens;
    g.fillStyle = black;
    g.fillRect(0, 0, width, height);
    g.save();
    g.translate(c.x, c.y);
    g.scale(zoom, zoom);

    // What is behind the door shows first as a line of light, and then as a wedge of it.
    const far = w * 0.66;
    const gap = opens * w * 0.5;
    if (gap > 0) {
      g.fillStyle = mix(warm, "#ffffff", 0.35);
      g.fillRect(far - gap, -height, gap, height * 2);
      glow(g, { x: far - gap / 2, y: 0 }, short * 0.9, warm, 1.5 * opens);
    }
    g.save();
    // The door turns on its hinges at the left, so it gets narrower.
    g.transform(1 - gap / (far * 2), 0, 0, 1, -gap / 2, 0);
    g.fillStyle = wood;
    g.fillRect(-far, -height, far * 2, height * 2);
    g.fillStyle = mix(wood, "#000000", 0.35);
    g.fillRect(-far * 0.86, h * 0.56, far * 1.72, height);
    const pane = { x: -w / 2, y: -h / 2, w, h };
    g.save();
    g.beginPath();
    g.rect(pane.x, pane.y, pane.w, pane.h);
    g.clip();
    const flicker = p > 0.3 && p < 0.34 ? 0.55 : 1;
    const light = g.createRadialGradient(0, -h * 0.28, 0, 0, -h * 0.1, h * 0.95);
    light.addColorStop(0, mix(black, mix(warm, "#ffffff", 0.45), flicker));
    light.addColorStop(0.5, mix(black, warm, 0.8 * flicker));
    light.addColorStop(1, mix(black, warm, 0.28 * flicker));
    g.fillStyle = light;
    g.fillRect(pane.x, pane.y, pane.w, pane.h);
    // The closer they are to the glass, the darker and the sharper the shadow is.
    const size = h * (0.2 + 0.62 * comes);
    const step = Math.sin(age * 9) * (1 - part(p, 0.5, 0.62));
    const at = { x: step * size * 0.03, y: h * 0.5 - size * 0.16 * (1 - comes) + Math.abs(step) * size * 0.012 };
    const layers = 7;
    for (let layer = 0; layer < layers; layer++) {
      const blur = (1 - comes) * 0.1 + 0.028;
      const grow = 1 + blur * (1 - (layer + 1) / layers) * 2;
      const s = size * grow;
      g.beginPath();
      g.moveTo(at.x - s * 0.36, h);
      g.lineTo(at.x - s * 0.35, at.y - s * 0.42);
      g.bezierCurveTo(at.x - s * 0.34, at.y - s * 0.6, at.x - s * 0.12, at.y - s * 0.6, at.x - s * 0.085, at.y - s * 0.68);
      g.lineTo(at.x + s * 0.085, at.y - s * 0.68);
      g.bezierCurveTo(at.x + s * 0.12, at.y - s * 0.6, at.x + s * 0.34, at.y - s * 0.6, at.x + s * 0.35, at.y - s * 0.42);
      g.lineTo(at.x + s * 0.36, h);
      g.closePath();
      g.moveTo(at.x + s * 0.13, at.y - s * 0.79);
      g.ellipse(at.x, at.y - s * 0.79, s * 0.13, s * 0.165, 0, 0, Math.PI * 2);
      g.moveTo(at.x + s * 0.27, at.y - s * 0.87);
      g.ellipse(at.x, at.y - s * 0.87, s * 0.27, s * 0.034, -0.04, 0, Math.PI * 2);
      g.moveTo(at.x - s * 0.145, at.y - s * 0.87);
      g.bezierCurveTo(at.x - s * 0.14, at.y - s * 1.06, at.x - s * 0.05, at.y - s * 1.03, at.x, at.y - s * 1.015);
      g.bezierCurveTo(at.x + s * 0.05, at.y - s * 1.03, at.x + s * 0.14, at.y - s * 1.06, at.x + s * 0.145, at.y - s * 0.87);
      g.fillStyle = fade(black, (0.16 + 0.3 * comes) * (layer === layers - 1 ? 1.5 : 0.75));
      g.fill();
    }
    // The grain of the glass.
    for (let grain = 0; grain < 700; grain++) {
      g.fillStyle = fade(grain % 2 ? "#ffffff" : black, 0.05 + 0.05 * noise(grain, 61));
      g.fillRect(pane.x + w * noise(grain, 62), pane.y + h * noise(grain, 63), 3 + 5 * noise(grain, 64), 6 + 16 * noise(grain, 65));
    }
    g.restore();
    g.lineWidth = tall * 0.014;
    g.strokeStyle = mix(wood, "#000000", 0.5);
    g.strokeRect(pane.x, pane.y, pane.w, pane.h);
    g.lineWidth = tall * 0.004;
    g.strokeStyle = fade(warm, 0.55);
    g.strokeRect(pane.x + tall * 0.005, pane.y + tall * 0.005, pane.w - tall * 0.01, pane.h - tall * 0.01);
    // The handle catches the light of the lamp on this side.
    const knob = { x: far * 0.87, y: h * 0.34 };
    const brass = mix(colors.files[0] as string, "#000000", 0.25);
    g.fillStyle = mix(brass, "#000000", 0.45);
    rounded(g, { x: knob.x - tall * 0.017, y: knob.y - tall * 0.05, w: tall * 0.034, h: tall * 0.13 }, tall * 0.012);
    g.fill();
    glow(g, knob, tall * 0.13, warm, 0.5 * part(p, 0.55, 0.7));
    g.save();
    g.translate(knob.x, knob.y);
    g.rotate(turns * 0.75);
    rounded(g, { x: -tall * 0.105, y: -tall * 0.0125, w: tall * 0.118, h: tall * 0.025 }, tall * 0.012);
    g.fillStyle = brass;
    g.fill();
    g.fillStyle = fade(mix(brass, "#ffffff", 0.7), 0.8);
    g.fillRect(-tall * 0.095, -tall * 0.008, tall * 0.095, tall * 0.005);
    g.restore();
    g.restore();
    g.restore();
    vignette(g, frame, c, black, 0.9);
  },
});
