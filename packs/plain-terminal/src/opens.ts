import { defineOpening, fade, glow, measure, mix, part, safeArea, vignette, write, type Brush, type OpeningShot } from "@atogaki/stage";

/** The cold opens: nothing but characters and a cursor, which is all this terminal has. */

const TURN = Math.PI * 2;

/** A stable number from 0 to 1 for a pair of whole numbers, with no pattern in rows of them. */
function chance(a: number, b: number): number {
  let value = Math.imul((a + 11) * 7919 + 13, (b + 5) * 104729 + 7);
  value = Math.imul(value ^ (value >>> 15), 0x2c1b3c6d);
  return ((value ^ (value >>> 12)) >>> 0) / 4294967296;
}

const clear = (g: Brush, { frame: { width, height }, theme }: OpeningShot): void => {
  g.fillStyle = mix(theme.start.sky, "#000000", 0.3);
  g.fillRect(0, 0, width, height);
};

/** Signs that say nothing when they stand in a row. */
const SIGNS = "{}[]()<>/|=+-*;:.,&%#$01";

/** A row of signs in groups, like a line of output that runs by too fast to read. */
function row(key: number, most: number): string {
  let text = " ".repeat(2 * Math.floor(chance(key, 1) * 4));
  const long = most * (0.25 + 0.75 * chance(key, 2));
  for (let group = 0; text.length < long; group++) {
    const many = 1 + Math.floor(9 * chance(key, group + 10));
    for (let nth = 0; nth < many; nth++) text += SIGNS[Math.floor(chance(key * 31 + group, nth + 60) * SIGNS.length)];
    text += " ";
  }
  return text.slice(0, most).trimEnd();
}

/** When the cursor starts to come closer. */
const RUSHES = 0.3;

/** One cursor blinks in the dark. Then it comes closer, and there is a whole world of signs in it. */
export const cursor = defineOpening({
  id: "plain-terminal/cursor",
  alone: true,
  draw(g, shot) {
    const { p, scene, frame, theme } = shot;
    const { width, height } = frame;
    const { colors } = theme;
    const area = safeArea(frame, 0);
    const c = { x: width / 2, y: area.y + area.h * 0.5 };
    const short = Math.min(width, height);
    clear(g, shot);
    const isOn = p < 0.1 || p > 0.2;
    if (!isOn) return;
    const comes = part(p, RUSHES, 1);
    const first = short * 0.085;
    // It gets larger by the same share every moment, until there is nothing beside it.
    const high = first * (Math.hypot(width, height) * 2.1 / first) ** (comes ** 1.5);
    const wide = high * 0.52;
    const turn = 0.5 * Math.sin(comes * Math.PI) * (1 - comes);
    g.save();
    g.translate(c.x, c.y);
    g.rotate(turn);
    glow(g, { x: 0, y: 0 }, high * 1.5, colors.agent, 0.8);
    for (let trail = 5; trail > 0 && comes > 0; trail--) {
      const k = 1 - trail * 0.1 * (1 - comes);
      g.fillStyle = fade(colors.agent, 0.09);
      g.fillRect((-wide / 2) * (2 - k) * 1.06, (-high / 2) * (2 - k) * 1.06, wide * (2 - k) * 1.06, high * (2 - k) * 1.06);
    }
    g.beginPath();
    g.rect(-wide / 2, -high / 2, wide, high);
    g.fillStyle = mix(colors.agent, "#000000", 0.62 * part(comes, 0.25, 0.8));
    g.fill();
    g.clip();
    // Up close, its color is made of rows and rows of signs, and more of them behind those.
    for (const [deep, rows, alpha] of [[0.34, 60, 0.35], [1, 26, 1]] as const) {
      const size = (high * (0.55 + 0.45 * deep)) / rows;
      const shown = part(size, 5, 13) * alpha;
      if (shown <= 0) continue;
      const style = { size, color: mix(colors.agent, "#ffffff", 0.35 * deep), weight: 800, font: theme.fonts.code, scenery: true } as const;
      const em = measure(g, scene, "0", style);
      const most = Math.ceil(wide / em) + 1;
      for (let line = 0; line < rows * 2; line++) {
        const y = (line - rows) * size * 1.06 + size * 0.5;
        if (Math.abs(y) > height * 0.85 + size || Math.abs(y) > high / 2 + size) continue;
        write(g, scene, row(line + deep * 400, most), -wide / 2 + em * 0.5, y, { ...style, alpha: shown * (0.45 + 0.55 * chance(line, 5)) });
      }
    }
    g.restore();
    const light = part(comes, 0.2, 1);
    glow(g, c, short * (0.2 + 0.9 * light), mix(colors.agent, "#ffffff", 0.5), 0.9 * light);
    vignette(g, frame, c, "#000000", 0.55 * light);
  },
  affect: ({ p }) => ({ shake: 10 * part(p, 0.6, 1) }),
});

/** When the output stops. */
const HALTS = 0.68;

/** Output floods up the screen, faster and faster, and stops dead at one line. */
export const flood = defineOpening({
  id: "plain-terminal/flood",
  alone: true,
  draw(g, shot) {
    const { p, scene, frame, theme } = shot;
    const { width, height } = frame;
    const { colors } = theme;
    const area = safeArea(frame, 0);
    const short = Math.min(width, height);
    const size = short * 0.04;
    const style = { size, color: colors.onPanel, weight: 500, font: theme.fonts.code, scenery: true } as const;
    clear(g, shot);
    const em = measure(g, scene, "0", style);
    const most = Math.floor((width * 0.92) / em);
    const left = (width - most * em) / 2;
    const k = part(p, 0, HALTS);
    const total = 16 + 150 * (0.12 * k + 0.88 * k ** 2.6);
    const halted = part(p, HALTS, HALTS + 0.05);
    const pitch = size * 1.32;
    const here = area.y + area.h * 0.56;
    const jolt = halted > 0 ? Math.sin((p - HALTS) * 120) * size * 0.35 * (1 - part(p, HALTS, 0.86)) : 0;
    const speed = halted > 0 ? 0 : k ** 2;
    const last = Math.ceil(total + (height - here) / pitch) + 1;
    for (let line = Math.max(0, Math.floor(total - here / pitch) - 1); line <= last; line++) {
      const offset = line - (halted > 0 ? Math.round(total) : total);
      const y = here + offset * pitch + jolt;
      const isIt = halted > 0 && offset === 0;
      if (isIt) continue;
      const text = row(line, most);
      const isLoud = chance(line, 7) > 0.86;
      const tone = isLoud ? (chance(line, 8) > 0.5 ? colors.good : colors.agent) : colors.onPanel;
      const alpha = (0.3 + 0.6 * chance(line, 9)) * (1 - 0.86 * halted);
      // A row that moves this fast leaves some of itself where it was.
      for (let ghost = Math.round(speed * 3); ghost > 0; ghost--) write(g, scene, text, left, y + ghost * pitch * 0.3 * speed, { ...style, color: tone, alpha: alpha * 0.22 });
      write(g, scene, text, left, y, { ...style, color: tone, alpha: alpha * (1 - 0.35 * speed) });
    }
    if (halted > 0) {
      const bright = { ...style, size: size * 1.9, weight: 800 } as const;
      const wide = em * 1.9;
      const typed = Math.floor(part(p, HALTS + 0.06, 0.94) * 13);
      const x = left + em * 2 + (width > height ? width * 0.12 : 0);
      g.fillStyle = fade(colors.agent, 0.13 * halted);
      g.fillRect(0, here - pitch * 1.2, width, pitch * 2.4);
      glow(g, { x: x + wide * (typed + 2.5), y: here }, short * 0.3, colors.agent, 0.8 * halted);
      write(g, scene, ">", x, here, { ...bright, color: colors.agent });
      write(g, scene, ".".repeat(typed), x + wide * 2, here, { ...bright, color: colors.onPanel });
      g.fillStyle = colors.agent;
      g.fillRect(x + wide * (2 + typed), here - size * 1.18, wide, size * 2.36);
    }
    vignette(g, frame, { x: width / 2, y: here }, "#000000", 0.5 + 0.3 * halted);
  },
  affect: ({ p }) => ({ shake: 9 * part(p, 0.2, HALTS) * (p < HALTS ? 1 : 0) + 18 * part(p, HALTS, HALTS + 0.01) * (1 - part(p, HALTS + 0.03, 0.9)) }),
});

/** From the least light to the most. */
const LIGHTS = ".,-~:;=!*#$@";

/** The old demo that every terminal has run once: a ring that is made of characters, and turns. */
export const torus = defineOpening({
  id: "plain-terminal/torus",
  alone: true,
  draw(g, shot) {
    const { p, scene, frame, theme } = shot;
    const { width, height } = frame;
    const { colors } = theme;
    const area = safeArea(frame, 0);
    const c = { x: width / 2, y: area.y + area.h * 0.5 };
    const short = Math.min(width, height);
    clear(g, shot);
    const size = short / 38;
    const style = { size, color: colors.onPanel, weight: 800, font: theme.fonts.code, scenery: true } as const;
    const em = measure(g, scene, "0", style);
    const [columns, rows] = [Math.ceil(width / em) + 1, Math.ceil(height / size) + 1];
    const spins = 0.3 * p + 0.7 * p ** 2;
    const [a, b] = [0.95 + spins * 5.2, 0.35 + spins * 3.1];
    const [cosA, sinA, cosB, sinB] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)];
    // At last the camera goes through the hole.
    const zoom = short * (0.82 + 0.2 * p + 1.1 * part(p, 0.7, 1) ** 2.4);
    const depths = new Float32Array(columns * rows);
    const lights = new Int8Array(columns * rows).fill(-1);
    const fine = zoom > short * 1.2 ? 2 : 1;
    for (let around = 0; around < TURN; around += 0.035 / fine) {
      const [cosT, sinT] = [Math.cos(around), Math.sin(around)];
      const ring = 2 + cosT;
      for (let along = 0; along < TURN; along += 0.014 / fine) {
        const [cosP, sinP] = [Math.cos(along), Math.sin(along)];
        const x = ring * (cosB * cosP + sinA * sinB * sinP) - sinT * cosA * sinB;
        const y = ring * (sinB * cosP - sinA * cosB * sinP) + sinT * cosA * cosB;
        const near = 1 / (5.2 + cosA * ring * sinP + sinT * sinA);
        const column = Math.floor((c.x + zoom * 0.78 * x * near) / em);
        const line = Math.floor((c.y - zoom * 0.78 * y * near) / size);
        if (column < 0 || line < 0 || column >= columns || line >= rows) continue;
        const spot = line * columns + column;
        if (near <= (depths[spot] as number)) continue;
        depths[spot] = near;
        const light = cosP * cosT * sinB - cosA * cosT * sinP - sinA * sinT + cosB * (cosA * sinT - cosT * sinA * sinP);
        lights[spot] = Math.max(0, Math.floor(light * 8));
      }
    }
    glow(g, c, short * 0.85, colors.agent, 0.32 + 0.2 * p);
    // All characters of one light are drawn together, as the color changes only between them.
    measure(g, scene, "0", style);
    g.textBaseline = "middle";
    g.textAlign = "left";
    for (let light = 0; light < LIGHTS.length; light++) {
      const k = light / (LIGHTS.length - 1);
      g.fillStyle = k < 0.55 ? mix(mix(theme.start.sky, colors.agent, 0.4), colors.agent, k / 0.55) : mix(colors.agent, colors.onPanel, (k - 0.55) / 0.45);
      for (let spot = 0; spot < lights.length; spot++) {
        if (lights[spot] !== light) continue;
        g.fillText(LIGHTS[light] as string, (spot % columns) * em, (Math.floor(spot / columns) + 0.5) * size);
      }
    }
    g.fillStyle = fade(colors.mutedOnPanel, 0.2);
    for (let spot = 0; spot < lights.length; spot++) if (lights[spot] === -1 && chance(spot % columns, Math.floor(spot / columns) + 3) > 0.93) g.fillText(chance(spot, 4) > 0.5 ? "." : "+", (spot % columns) * em, (Math.floor(spot / columns) + 0.5) * size);
    vignette(g, frame, c, "#000000", 0.6);
  },
});
