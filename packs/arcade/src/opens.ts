import { clamp, defineOpening, easeBack, easeInOut, easeOut, fade, mix, part, safeArea, type Brush, type OpeningShot, type Point } from "@atogaki/stage";
import { BOSS, COIN, HERO, HURT, JUMP, STAR, burst, snap, sprite } from "./sprites.js";

/** The cold opens: what an old game would show on its box. Everything moves on a grid of large pixels. */

/** A stable number from 0 to 1 for a pair of whole numbers. */
const noise = (a: number, b: number): number => ((Math.imul(a * 7919 + 13, b * 104729 + 7) >>> 0) % 1000) / 1000;

/** Size of the large pixels: the shorter side of every frame has 180 of them. */
const PIXEL = 6;

/** The night sky in even steps, as there were only so many colors. */
function sky(g: Brush, { frame: { width, height }, theme }: OpeningShot, top: string, bottom: string): void {
  const steps = 14;
  for (let step = 0; step < steps; step++) {
    g.fillStyle = mix(top, bottom, step / (steps - 1));
    g.fillRect(0, snap((height * step) / steps), width, height / steps + PIXEL);
  }
  for (let star = 0; star < 60; star++) {
    g.fillStyle = fade(theme.colors.onPanel, 0.25 + 0.6 * noise(star, 3));
    g.fillRect(snap(noise(star, 1) * width), snap(noise(star, 2) * height * 0.62), PIXEL, PIXEL);
  }
}

/** The ground: a lit edge on top of earth with stones in it. */
function ground(g: Brush, { frame: { width, height }, theme }: OpeningShot, y: number, shift = 0): void {
  const { ground: earth, line } = theme.start;
  g.fillStyle = mix(earth, "#000000", 0.3);
  g.fillRect(0, y, width, height - y);
  g.fillStyle = line;
  g.fillRect(0, y, width, PIXEL * 2);
  g.fillStyle = mix(earth, "#000000", 0.05);
  for (let stone = 0; stone < 70; stone++) g.fillRect(snap((((noise(stone, 5) * width - shift) % width) + width) % width), y + PIXEL * 4 + snap(noise(stone, 6) * (height - y)), PIXEL * (2 + Math.floor(noise(stone, 7) * 3)), PIXEL * 2);
}

/**
 * Two eyes open in the dark above the hero. Lightning shows what they belong
 * to, and then it jumps.
 */
export const bossNight = defineOpening({
  id: "arcade/boss-night",
  alone: true,
  draw(g, shot) {
    const { p, age, frame, theme } = shot;
    const { width, height } = frame;
    const { colors, start } = theme;
    const area = safeArea(frame, 0);
    const short = Math.min(width, height);
    const floor = snap(area.y + area.h * (width > height ? 0.86 : 0.82));
    const flash = p >= 0.4 && p < 0.47 ? 1 : p >= 0.47 && p < 0.52 ? 0.35 : 0;
    const shown = part(p, 0.4, 0.44);
    const jump = part(p, 0.72, 1);
    const night = mix(start.sky, "#000000", 0.55 - 0.3 * shown);
    sky(g, shot, mix(night, "#ffffff", 0.8 * flash), mix(mix(start.horizon, "#000000", 0.45 - 0.35 * shown), "#ffffff", 0.9 * flash));

    // Lightning, in steps of the grid.
    if (flash > 0) {
      g.fillStyle = "#ffffff";
      for (const side of [0.13, 0.9]) {
        let x = width * side;
        for (let y = 0; y < floor; y += PIXEL * 6) {
          g.fillRect(snap(x), y, PIXEL * 2, PIXEL * 6);
          const next = x + (noise(y, side > 0.5 ? 3 : 4) - 0.5) * 130;
          g.fillRect(snap(Math.min(x, next)), y + PIXEL * 5, Math.abs(snap(next) - snap(x)) + PIXEL * 2, PIXEL * 2);
          x = next;
        }
      }
    }
    // Hills in front of the sky.
    for (const [far, tall, color] of [[1, 0.2, mix(start.horizon, "#000000", 0.55)], [2, 0.11, mix(start.ground, "#000000", 0.5)]] as const) {
      g.fillStyle = flash ? mix(color, "#000000", 0.5) : color;
      for (let x = 0; x < width; x += PIXEL * 2) g.fillRect(x, floor - snap(short * tall * (0.6 + 0.4 * Math.sin(x * 0.004 * far + far) * Math.sin(x * 0.011 + far * 2))), PIXEL * 2, height);
    }

    const pixel = (short * 0.68) / 22;
    const breathes = snap(Math.sin(age * 5) * 6);
    const big = pixel * (1 + 5.5 * jump ** 2.6);
    const at: Point = { x: snap(width * (width > height ? 0.6 : 0.55) + (width * 0.5 - width * 0.58) * jump), y: floor + PIXEL + breathes * (1 - jump) - Math.sin(jump * Math.PI) * short * 0.3 + jump ** 2.6 * short * 1.5 };
    ground(g, shot, floor);
    // The hero stands behind it once it jumps at the camera.
    const hero = { x: snap(width * (width > height ? 0.17 : 0.2)), y: floor + PIXEL / 2 };
    const isHit = p > 0.44;
    if (isHit) burst(g, 3, hero.x, hero.y, part(p, 0.44, 0.7), [colors.agent, colors.onPanel], 10, 90);
    sprite(g, theme, isHit ? HURT : HERO, hero.x - snap(short * 0.03 * easeOut(part(p, 0.44, 0.55))), hero.y, short / 105);
    if (shown > 0) sprite(g, theme, BOSS, at.x, at.y, big, flash === 1 ? { tint: mix(start.sky, "#000000", 0.6) } : {});
    else sprite(g, theme, BOSS, at.x, at.y, big, { tint: mix(start.sky, "#000000", 0.72) });
    // Its eyes, which are there before it is: a slit at first, and then wide open.
    if (shown < 1 || flash > 0) {
      const wide = clamp(Math.ceil(part(p, 0, 0.12) * 3), 1, 3);
      const isShut = p > 0.24 && p < 0.29;
      for (const side of [-1, 1]) {
        const x = at.x + side * big * 5.5;
        const y = at.y - big * 10.5;
        g.fillStyle = fade(colors.bad, 0.2);
        if (flash === 0) for (const reach of [3.2, 2.6]) g.fillRect(snap(x - big * reach), snap(y - big * reach * 0.8), snap(big * reach * 2), snap(big * reach * 1.6));
        if (isShut) continue;
        g.fillStyle = colors.bad;
        g.fillRect(x - big * 2, y - (big * wide) / 2, big * 4, big * wide);
        g.fillStyle = colors.onPanel;
        g.fillRect(x - big * (side > 0 ? 1.5 : 0.5) - big * 0.3, y - (big * Math.min(2, wide)) / 2, big * 1.3, big * Math.min(2, wide));
      }
    }
  },
  affect: ({ p }) => ({ shake: 20 * part(p, 0.4, 0.42) * (1 - part(p, 0.46, 0.66)) + 26 * part(p, 0.9, 1) }),
});

/**
 * The hero falls out of the sky like a comet, and the ground breaks up in a
 * wave around the place where it comes down.
 */
export const comet = defineOpening({
  id: "arcade/comet",
  alone: true,
  draw(g, shot) {
    const { p, age, frame, theme } = shot;
    const { width, height } = frame;
    const { colors, start } = theme;
    const area = safeArea(frame, 0);
    const short = Math.min(width, height);
    const floor = snap(area.y + area.h * 0.76);
    const lands = 0.4;
    const fall = part(p, -0.26, lands);
    const hit = part(p, lands, 1);
    const at: Point = { x: snap(width * (0.12 + 0.38 * fall)), y: snap(floor * (-0.05 + 1.05 * fall ** 1.25)) };
    const glare = p >= lands && p < lands + 0.05 ? 0.8 : 0;
    sky(g, shot, mix(start.sky, "#ffffff", glare), mix(start.horizon, "#ffffff", glare));
    const big = short / 62;
    if (hit <= 0) {
      // A tail of fire in large squares, which gets cooler towards its end.
      const heat = [colors.onPanel, colors.agent, mix(colors.agent, colors.bad, 0.6), colors.bad, mix(colors.bad, start.sky, 0.55)];
      for (let puff = 46; puff >= 0; puff--) {
        const back = puff / 46;
        const then = fall - back * 0.46;
        const size = snap((PIXEL * 30 * (1 - back) ** 0.7 + PIXEL * 3) * (0.75 + 0.5 * noise(puff, Math.floor(age * 30))));
        const aside = (noise(puff, Math.floor(age * 20) + 9) - 0.5) * short * 0.11 * back;
        g.fillStyle = heat[Math.min(4, Math.floor(back * 5))] as string;
        g.fillRect(snap(width * (0.12 + 0.38 * then) + aside - size / 2), snap(floor * (-0.05 + 1.05 * Math.sign(then) * Math.abs(then) ** 1.25) - big * 8 + aside - size / 2), size, size);
      }
      ground(g, shot, floor);
      sprite(g, theme, JUMP, at.x, at.y, big);
      return;
    }
    // The blocks of the ground rise one after another, further out and lower, as the blow reaches them.
    const block = PIXEL * 9;
    const wave = easeOut(hit) * width * 0.75;
    g.fillStyle = mix(start.ground, "#000000", 0.55);
    g.fillRect(0, floor, width, height - floor);
    for (let x = snap(width / 2) % block - block; x < width + block; x += block) {
      const far = Math.abs(x + block / 2 - width / 2);
      const since = part(wave - far, 0, short * 0.55);
      const up = since > 0 && since < 1 ? snap(Math.sin(since * Math.PI) * short * 0.24 * (1 - far / width)) : 0;
      const sunk = snap(PIXEL * 9 * clamp(1 - far / (short * 0.24)) * part(hit, 0, 0.1));
      for (let row = 0; row * block < height - floor + block; row++) {
        const y = floor + row * block - snap(up * Math.max(0, 1 - row * 0.3)) + sunk;
        g.fillStyle = mix(start.ground, row === 0 ? start.line : "#000000", row === 0 ? 0.35 : 0.2 + 0.06 * row);
        g.fillRect(x, y, block - PIXEL, block - PIXEL);
        if (row === 0) {
          g.fillStyle = up > 0 ? colors.agent : start.line;
          g.fillRect(x, y, block - PIXEL, PIXEL * 2);
        }
      }
    }
    for (const [late, seed, colorsOf, reach] of [[0, 5, [colors.agent, colors.onPanel, colors.bad], 0.62], [0.08, 9, [start.line, colors.agent], 0.42]] as const) burst(g, seed, width / 2, floor, part(hit, late, 0.8 + late), [...colorsOf], 46, short * reach);
    // A ring of squares that runs out over the ground.
    const ring = easeOut(part(hit, 0, 0.7));
    if (ring < 1) for (let dot = 0; dot < 40; dot++) {
      const a = (dot / 40) * Math.PI * 2;
      g.fillStyle = fade(colors.onPanel, 1 - ring);
      g.fillRect(snap(width / 2 + Math.cos(a) * ring * width * 0.55), snap(floor + Math.sin(a) * ring * short * 0.14), PIXEL * 3, PIXEL * 2);
    }
    const rises = part(hit, 0.35, 0.5);
    sprite(g, theme, rises > 0.5 ? HERO : JUMP, snap(width / 2), floor + PIXEL * 9 - snap(rises * PIXEL * 2), big * (1 + 0.5 * easeInOut(part(hit, 0.3, 1))));
  },
  affect: ({ p }) => ({ shake: 34 * part(p, 0.4, 0.41) * (1 - part(p, 0.44, 0.85)) }),
});

/** Through a tunnel of light at full speed, past stars and coins, towards a door of white light. */
export const warp = defineOpening({
  id: "arcade/warp",
  alone: true,
  draw(g, shot) {
    const { p, age, frame, theme } = shot;
    const { width, height } = frame;
    const { colors, start } = theme;
    const area = safeArea(frame, 0);
    const c = { x: width / 2, y: area.y + area.h * 0.5 };
    const short = Math.min(width, height);
    const gone = 9 * (0.3 * p + 0.7 * p ** 2);
    g.fillStyle = mix(start.sky, "#000000", 0.6);
    g.fillRect(0, 0, width, height);
    const bend = (z: number): Point => ({ x: Math.sin(z * 0.8 + p * 3) * short * 0.05 * z * 0.5, y: Math.cos(z * 0.6 + p * 2) * short * 0.03 * z * 0.5 });
    const tones = [colors.look, colors.files[2] as string, colors.files[5] as string, colors.agent, colors.good];
    for (let ring = 15; ring >= 0; ring--) {
      const z = ring - (gone % 1);
      if (z < 0.12) continue;
      const number = ring + Math.floor(gone);
      const r = (short * 0.62) / z;
      const m = bend(z);
      const thick = Math.max(PIXEL, snap(r * 0.09));
      const dots = 16;
      g.fillStyle = mix(tones[number % tones.length] as string, mix(start.sky, "#000000", 0.6), clamp(z / 15));
      for (let dot = 0; dot < dots; dot++) {
        const a = (dot / dots) * Math.PI * 2 + number * 0.2 + p * 1.3;
        const size = Math.max(PIXEL, snap(r * 0.3));
        g.fillRect(snap(c.x + m.x + Math.cos(a) * r - size / 2), snap(c.y + m.y + Math.sin(a) * r - size / 2), size, thick * 1.6);
      }
    }
    for (let star = 0; star < 90; star++) {
      const z = 0.25 + ((((noise(star, 1) * 9 - gone * 1.1) % 9) + 9) % 9);
      const a = noise(star, 2) * Math.PI * 2;
      const r = (short * (0.16 + 0.5 * noise(star, 3))) / z;
      const size = clamp(snap(20 / z), PIXEL, PIXEL * 5);
      g.fillStyle = fade(colors.onPanel, clamp(1.1 - z / 9));
      // Close to the camera they turn into streaks.
      for (let trail = 0; trail < (z < 2 ? 5 : 1); trail++) g.fillRect(snap(c.x + Math.cos(a) * r * (1 - trail * 0.07)), snap(c.y + Math.sin(a) * r * (1 - trail * 0.07)), size, size);
    }
    for (let prize = 0; prize < 7; prize++) {
      const z = 0.3 + ((((prize * 1.3 - gone * 1.15 + 2) % 9) + 9) % 9);
      if (z > 7) continue;
      const a = prize * 2.4 + 0.5;
      const r = (short * 0.33) / z;
      sprite(g, theme, prize % 3 === 2 ? STAR : COIN, snap(c.x + Math.cos(a) * r), snap(c.y + Math.sin(a) * r), Math.min(short / 50, short / 75 / z));
    }
    const door = part(p, 0.5, 1) ** 3;
    const open = short * (0.05 + 0.13 * p) + short * 0.75 * door;
    for (const [grow, color] of [[1.5, fade(colors.agent, 0.3)], [1.22, fade(colors.agent, 0.65)], [1, "#ffffff"]] as const) {
      g.fillStyle = color;
      g.fillRect(snap(c.x - (open * grow) / 2), snap(c.y - (open * grow) / 2), snap(open * grow), snap(open * grow));
    }
    const size = (short / 58) * (1 - 0.62 * easeInOut(part(p, 0.3, 1)));
    sprite(g, theme, JUMP, snap(c.x + Math.sin(age * 7) * short * 0.07 * (1 - p)), snap(c.y + short * 0.26 * (1 - 0.7 * p) + Math.cos(age * 9) * 12), size * easeBack(part(p, -0.4, 0.05)));
  },
});
