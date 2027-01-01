import { clamp, defineOpening, easeBack, easeInOut, easeOut, fade, glow, measure, mix, part, rounded, safeArea, vignette, type Box, type Brush, type OpeningShot, type Point } from "@atogaki/stage";

/** The cold opens: the editor late at night, from much too close. */

/** A stable number from 0 to 1 for a pair of whole numbers, with no pattern in rows of them. */
function chance(a: number, b: number): number {
  let value = Math.imul((a + 11) * 7919 + 13, (b + 5) * 104729 + 7);
  value = Math.imul(value ^ (value >>> 15), 0x2c1b3c6d);
  return ((value ^ (value >>> 12)) >>> 0) / 4294967296;
}

/** Keys from left to right, each with what is on it and how many keys wide it is. */
const ROWS: [string, number][][] = [
  [["esc", 1], ..."1234567890-=".split("").map((key): [string, number] => [key, 1]), ["del", 2]],
  [["tab", 1.5], ..."QWERTYUIOP[]".split("").map((key): [string, number] => [key, 1]), ["\\", 1.5]],
  [["ctrl", 1.8], ..."ASDFGHJKL;'".split("").map((key): [string, number] => [key, 1]), ["enter", 2.2]],
  [["shift", 2.3], ..."ZXCVBNM,./".split("").map((key): [string, number] => [key, 1]), ["shift", 2.7]],
  [["fn", 1.2], ["alt", 1.2], ["cmd", 1.4], ["", 6.4], ["cmd", 1.4], ["alt", 1.2], ["fn", 1.1], ["", 1.1]],
];

interface Key extends Point {
  w: number;
  name: string;
  row: number;
}

const KEYS: Key[] = ROWS.flatMap((keys, row) => {
  let x = 0;
  return keys.map(([name, w]): Key => {
    const key = { x: x + w / 2 - 7.5, y: row - 2, w, name, row };
    x += w;
    return key;
  });
});
const ENTER = KEYS.find(({ name }) => name === "enter") as Key;

/** When the last key goes down. */
const SENT = 0.64;

/** Across a keyboard in the dark, whose keys light up faster and faster, until the large one goes down. */
export const keys = defineOpening({
  id: "terminal/keys",
  alone: true,
  draw(g, shot) {
    const { p, scene, frame, theme } = shot;
    const { width, height } = frame;
    const { colors, start } = theme;
    const area = safeArea(frame, 0);
    const c = { x: width / 2, y: area.y + area.h * 0.5 };
    const short = Math.min(width, height);
    const black = mix(start.sky, "#000000", 0.62);
    g.fillStyle = black;
    g.fillRect(0, 0, width, height);
    const goes = easeInOut(part(p, -0.1, SENT));
    const sent = part(p, SENT, 1);
    // The camera flies low over the keys, from the left to the key at the right.
    const eye = { x: -5.6 + (ENTER.x - 0.5 + 5.6) * goes, y: 0.25 + 0.15 * goes };
    const turn = -0.3 + 0.2 * goes;
    const unit = short * (0.215 + 0.02 * goes - 0.05 * easeOut(sent));
    const lean = 0.62;
    const project = (x: number, y: number, z = 0): Point & { near: number } => {
      const [dx, dy] = [x - eye.x, y - eye.y];
      const [rx, ry] = [dx * Math.cos(turn) - dy * Math.sin(turn), dx * Math.sin(turn) + dy * Math.cos(turn)];
      const near = 1 / Math.max(0.25, 1 - ry * 0.125 - z * 0.05);
      return { x: c.x + rx * unit * near, y: c.y + (ry * lean - z * 0.78) * unit * near, near };
    };
    const beats = 9;
    /** How much a key glows now, and how far it is down. */
    const stateOf = (key: Key, index: number): { lit: number; down: number; color: string } => {
      const color = colors.files[Math.floor(chance(index, 1) * 8)] as string;
      if (key === ENTER) return { lit: sent > 0 ? 1 : 0.12 + 0.2 * part(p, 0.4, SENT), down: sent > 0 ? 1 - 0.55 * part(sent, 0.25, 0.5) : 0, color: colors.agent };
      let lit = 0;
      for (let beat = 0; beat < beats; beat++) {
        // What is typed is always close to where the camera is.
        const when = -0.03 + (SENT - 0.06) * (beat / beats) ** 0.86;
        const where = -5.6 + (ENTER.x - 0.5 + 5.6) * easeInOut(part(when, -0.1, SENT));
        const isHit = Math.abs(key.x - where - 0.4) < 1.9 && chance(index, beat + 20) > 0.62;
        if (isHit && p >= when) lit = Math.max(lit, 1 - part(p, when + 0.05, when + 0.3) * 0.85);
      }
      const away = Math.hypot(key.x - ENTER.x, key.y - ENTER.y);
      const wave = sent > 0 ? clamp(1 - Math.abs(away - sent * 15) * 0.42) : 0;
      return { lit: Math.max(lit, wave, sent > 0 ? 0.5 * part(sent * 15 - away, 0, 3) : 0), down: lit > 0.85 ? (lit - 0.85) / 0.15 : wave * 0.4, color: wave > 0.5 ? mix(color, colors.agent, 0.35) : color };
    };
    const order = KEYS.map((key, index) => ({ key, ...stateOf(key, index) })).sort((a, b) => project(a.key.x, a.key.y).y - project(b.key.x, b.key.y).y);
    for (const { key, lit, color } of order) {
      // Light falls out between the keys, onto the plate below them.
      if (lit < 0.05) continue;
      const at = project(key.x, key.y, -0.1);
      glow(g, at, unit * 1.25 * at.near * (0.7 + 0.3 * key.w), color, 1.05 * lit);
    }
    for (const { key, lit, down, color } of order) {
      const z = 0.34 - 0.26 * down;
      const [hw, hh] = [key.w / 2 - 0.055, 0.445];
      const low = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([x, y]) => project(key.x + (x as number), key.y + (y as number), 0));
      const inset = 0.09;
      const high = [[-hw + inset, -hh + inset * 0.6], [hw - inset, -hh + inset * 0.6], [hw - inset, hh - inset * 1.3], [-hw + inset, hh - inset * 1.3]].map(([x, y]) => project(key.x + (x as number), key.y + (y as number), z));
      if (low.every(({ x }) => x < -50) || low.every(({ x }) => x > width + 50)) continue;
      const cap = mix(mix(colors.panel, "#000000", 0.25), color, 0.1 + 0.62 * lit);
      const side = (a: number, b: number, tone: string): void => {
        g.beginPath();
        for (const { x, y } of [low[a], low[b], high[b], high[a]] as Point[]) g.lineTo(x, y);
        g.closePath();
        g.fillStyle = tone;
        g.fill();
      };
      side(3, 0, mix(cap, "#000000", 0.5));
      side(1, 2, mix(cap, "#000000", 0.56));
      side(2, 3, mix(cap, "#000000", 0.38));
      g.beginPath();
      // The corners of the top are a little round.
      for (let corner = 0; corner < 4; corner++) {
        const [before, at, after] = [high[(corner + 3) % 4], high[corner], high[(corner + 1) % 4]] as [Point, Point, Point];
        const k = 0.1;
        g.lineTo(at.x + (before.x - at.x) * k, at.y + (before.y - at.y) * k);
        g.quadraticCurveTo(at.x, at.y, at.x + (after.x - at.x) * k, at.y + (after.y - at.y) * k);
      }
      g.closePath();
      g.fillStyle = cap;
      g.fill();
      g.lineWidth = 1.6;
      g.strokeStyle = fade(mix(color, "#ffffff", 0.3), 0.16 + 0.7 * lit);
      g.stroke();
      if (!key.name) continue;
      const [o, right, below] = [project(key.x, key.y - 0.05, z), project(key.x + 0.1, key.y - 0.05, z), project(key.x, key.y + 0.05, z)];
      g.save();
      g.transform((right.x - o.x) / 10, (right.y - o.y) / 10, (below.x - o.x) / 10, (below.y - o.y) / 10, o.x, o.y);
      const size = key.name.length > 1 ? 27 : 44;
      measure(g, scene, key.name, { size, color, weight: 800, font: theme.fonts.code });
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillStyle = mix(colors.mutedOnPanel, "#ffffff", 0.75 * lit);
      g.fillText(key.name, 0, 0);
      g.restore();
    }
    if (sent > 0) {
      const at = project(ENTER.x, ENTER.y, 0.2);
      glow(g, at, short * (0.5 + 0.7 * sent), colors.agent, 1.5 * (1 - sent) ** 1.5);
    }
    vignette(g, frame, c, black, 0.9);
  },
  affect: ({ p }) => ({ shake: 2 + 20 * part(p, SENT, SENT + 0.01) * (1 - part(p, SENT + 0.03, 0.95)) }),
});

/** Rows of code as bars, in the colors of a syntax. Nothing in it can be read. */
function code(g: Brush, { theme: { colors } }: OpeningShot, { x, y, w, h }: Box, key: number, shift: number, size: number, alpha = 1): void {
  const pitch = size * 1.7;
  const first = Math.floor(shift / pitch);
  for (let line = first; (line - first) * pitch < h + pitch; line++) {
    const top = y + line * pitch - shift;
    if (top < y - pitch || top > y + h) continue;
    if (chance(key, line) < 0.12) continue;
    let at = x + size * 1.4 * Math.floor(chance(key + 1, line) * 4);
    for (let word = 0; word < 7 && at < x + w - size; word++) {
      const wide = size * (1 + 5.5 * chance(key + line * 17, word + 3));
      if (word > 2 && chance(key + line, word + 30) < 0.4) break;
      const kind = Math.floor(chance(key + line * 7, word + 50) * 6);
      g.fillStyle = fade([colors.files[1], colors.files[0], colors.onPanel, colors.good, colors.mutedOnPanel, colors.files[3]][kind] as string, alpha);
      g.fillRect(at, top + size * 0.3, Math.min(wide, x + w - at), size * 0.72);
      at += wide + size * 0.7;
    }
  }
}

/** One pane splits in two, and both of them again, until the screen is full of work that is going on. */
export const splits = defineOpening({
  id: "terminal/splits",
  alone: true,
  draw(g, shot) {
    const { p, age, frame, theme } = shot;
    const { width, height } = frame;
    const { colors, start } = theme;
    const short = Math.min(width, height);
    const black = mix(start.sky, "#000000", 0.5);
    g.fillStyle = black;
    g.fillRect(0, 0, width, height);
    const done = part(p, 0.74, 0.9);
    const most = 6;
    /** When the panes of a depth come apart: every time a little sooner after the last. */
    const splitAt = (depth: number): number => 0.03 + 0.6 * (1 - (1 - depth / most) ** 1.55);
    const draw = (box: Box, depth: number, key: number): void => {
      const late = 0.03 * chance(key, 2);
      const k = depth < most ? easeBack(part(p, splitAt(depth) + late, splitAt(depth) + late + 0.11)) : 0;
      if (k > 0) {
        const isAcross = box.w > box.h * 1.15;
        const share = 1 - (0.36 + 0.28 * chance(key, 3)) * k;
        const [a, b]: [Box, Box] = isAcross
          ? [{ ...box, w: box.w * share }, { ...box, x: box.x + box.w * share, w: box.w * (1 - share) }]
          : [{ ...box, h: box.h * share }, { ...box, y: box.y + box.h * share, h: box.h * (1 - share) }];
        draw(a, depth + 1, key * 2);
        draw(b, depth + 1, key * 2 + 1);
        return;
      }
      const gap = short * 0.0045;
      const pane = { x: box.x + gap, y: box.y + gap, w: box.w - gap * 2, h: box.h - gap * 2 };
      if (pane.w < 6 || pane.h < 6) return;
      const fresh = depth === 0 ? 0 : 1 - part(p, splitAt(depth - 1) + 0.04, splitAt(depth - 1) + 0.24);
      const color = colors.files[key % 8] as string;
      const away = Math.hypot(pane.x + pane.w / 2 - width / 2, pane.y + pane.h / 2 - height / 2) / Math.hypot(width / 2, height / 2);
      const good = part(done, away * 0.7, away * 0.7 + 0.3);
      const edge = mix(mix(start.line, color, 0.35 + 0.65 * fresh), colors.good, good);
      rounded(g, pane, short * 0.008);
      g.fillStyle = mix(mix(colors.panel, color, 0.04 + 0.26 * fresh), colors.good, 0.3 * good);
      g.fill();
      g.save();
      g.clip();
      const size = Math.max(short * 0.0125, short * 0.03 * 0.8 ** depth);
      code(g, shot, { x: pane.x + size * 1.2, y: pane.y + size * 1.2, w: pane.w - size * 2, h: pane.h }, key * 13, age * size * (22 + 40 * chance(key, 4)) * (1 - good), size, 0.85 - 0.45 * good);
      if (good > 0 && Math.min(pane.w, pane.h) > short * 0.03) {
        const s = Math.min(pane.w, pane.h) * 0.24 * easeBack(good);
        const m = { x: pane.x + pane.w / 2, y: pane.y + pane.h / 2 };
        g.beginPath();
        g.moveTo(m.x - s, m.y);
        g.lineTo(m.x - s * 0.25, m.y + s * 0.72);
        g.lineTo(m.x + s, m.y - s * 0.72);
        g.lineWidth = s * 0.34;
        g.lineCap = "round";
        g.lineJoin = "round";
        g.strokeStyle = mix(colors.good, "#ffffff", 0.35);
        g.stroke();
      }
      g.restore();
      rounded(g, pane, short * 0.008);
      g.lineWidth = short * (0.0022 + 0.004 * fresh);
      g.strokeStyle = edge;
      g.stroke();
    };
    draw({ x: 0, y: 0, w: width, h: height }, 0, 1);
    vignette(g, frame, { x: width / 2, y: height / 2 }, black, 0.6);
  },
  affect: ({ p }) => ({ shake: 6 * part(p, 0.1, 0.6) * (p < 0.7 ? 1 : 0), lens: { zoom: 1.14 - 0.14 * easeInOut(p) } }),
});

/** Down a shaft whose four walls are code, towards the one cursor at the end of it. */
export const shaft = defineOpening({
  id: "terminal/shaft",
  alone: true,
  draw(g, shot) {
    const { p, age, frame, theme } = shot;
    const { width, height } = frame;
    const { colors, start } = theme;
    const area = safeArea(frame, 0);
    const c = { x: width / 2, y: area.y + area.h * 0.5 };
    const short = Math.min(width, height);
    const black = mix(start.sky, "#000000", 0.6);
    g.fillStyle = black;
    g.fillRect(0, 0, width, height);
    const gone = 26 * (0.2 * p + 0.8 * p ** 2.1);
    const turn = 0.5 * p ** 1.5 - 0.1;
    const [wide, high] = [width > height ? 0.92 : 0.56, width > height ? 0.56 : 0.92];
    const deepest = 9;
    g.save();
    g.translate(c.x, c.y);
    g.rotate(turn);
    const pitch = 0.17;
    const tones = [colors.files[1], colors.files[0], colors.onPanel, colors.good, colors.mutedOnPanel, colors.files[3], colors.look] as string[];
    const first = Math.ceil((gone + 0.16) / pitch);
    for (let line = first + Math.ceil(deepest / pitch); line >= first; line--) {
      const z = line * pitch - gone;
      const [near, far] = [1 / z, 1 / (z + pitch * 0.52)];
      const light = clamp(1.15 - z / deepest) ** 1.4 * clamp(z * 5);
      if (light <= 0.02) continue;
      for (let wall = 0; wall < 4; wall++) {
        if (chance(line, wall) < 0.14) continue;
        const isFlat = wall % 2 === 0;
        const sign = wall < 2 ? 1 : -1;
        const [reach, off] = isFlat ? [wide, high] : [high, wide];
        const put = (along: number, near: number): [number, number] => (isFlat ? [along * near * short, sign * off * near * short] : [sign * off * near * short, along * near * short]);
        let at = -reach + 0.09 * Math.floor(chance(line, wall + 10) * 5);
        for (let word = 0; word < 9 && at < reach; word++) {
          const long = Math.min(reach - at, 0.05 + 0.3 * chance(line * 5 + wall, word + 20));
          g.beginPath();
          g.moveTo(...put(at, near));
          g.lineTo(...put(at + long, near));
          g.lineTo(...put(at + long, far));
          g.lineTo(...put(at, far));
          g.closePath();
          g.fillStyle = mix(black, tones[Math.floor(chance(line * 3 + wall, word + 40) * 7)] as string, light);
          g.fill();
          at += long + 0.04;
        }
      }
    }
    // The cursor at the end comes closer, and is as bright as all of the walls together.
    const comes = part(p, 0.35, 1);
    const size = short * (0.045 + 0.02 * p + 0.42 * comes ** 3.4);
    const isOn = Math.floor(age * 5.2) % 2 === 0 || p > 0.55;
    glow(g, { x: 0, y: 0 }, short * 0.3 + size * 2.6, colors.agent, isOn ? 1.25 : 0.35);
    if (isOn) {
      g.rotate(-turn);
      g.fillStyle = mix(colors.agent, "#ffffff", 0.18);
      g.fillRect(-size * 0.28, -size * 0.55, size * 0.56, size * 1.1);
    }
    g.restore();
    vignette(g, frame, c, black, 0.6);
  },
  affect: ({ p }) => ({ shake: 2 + 9 * p ** 2 }),
});
