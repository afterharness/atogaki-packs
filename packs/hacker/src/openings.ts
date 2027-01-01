import { clamp, defineOpening, easeBack, easeOut, fade, fitText, glow, glyph, headline, measure, mix, part, safeArea, write, type Brush, type OpeningShot } from "@atogaki/stage";
import { NORTH, TURN, curve, cut } from "./dial.js";
import { faceOf, noise } from "./kit.js";

/** The cold opens: the alarm goes off, the vault is blown open, or the last number is about to be found. */

const SHADE = "rgba(8,2,12,0.95)";

/** Lets the edges of the frame sink into a color. */
function edges(g: Brush, { frame: { width, height } }: OpeningShot, color: string, strength: number): void {
  const light = g.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.3, width / 2, height / 2, Math.hypot(width, height) * 0.52);
  light.addColorStop(0, fade(color, 0));
  light.addColorStop(1, fade(color, strength));
  g.fillStyle = light;
  g.fillRect(0, 0, width, height);
}

/**
 * The alarm has gone off. A beam turns around the vault, and whatever it runs over is lit for a moment.
 */
export const alarm = defineOpening({
  id: "hacker/alarm",
  alone: true,
  draw(g, shot) {
    const { p, tone, frame, scene, theme, picture } = shot;
    const { x, y } = faceOf(scene);
    const far = Math.hypot(frame.width, frame.height);
    const pulse = 0.5 + 0.5 * Math.cos(p * TURN * 2);
    g.fillStyle = fade(mix(theme.colors.panel, tone, 0.12), 0.82);
    g.fillRect(0, 0, frame.width, frame.height);
    const turn = NORTH - 0.5 + p * TURN * 0.9;
    for (const side of [0, Math.PI]) {
      const a = turn + side;
      g.save();
      g.beginPath();
      g.moveTo(x, y);
      g.arc(x, y, far, a - 0.34, a + 0.34);
      g.closePath();
      g.clip();
      g.drawImage(picture, 0, 0);
      const light = g.createRadialGradient(x, y, 0, x, y, far * 0.6);
      light.addColorStop(0, fade(mix(tone, "#ffffff", 0.35), 0.85));
      light.addColorStop(1, fade(tone, 0.3));
      g.fillStyle = light;
      g.fillRect(0, 0, frame.width, frame.height);
      g.restore();
    }
    edges(g, shot, tone, 0.35 + 0.5 * pulse);
    headline(g, shot, { color: "#ffffff", most: 200, shade: SHADE });
  },
  affect: ({ p, scene }) => ({ shake: 7 * (1 - p), lens: { zoom: 1.25 + 0.2 * p, at: faceOf(scene) } }),
});

/** How many pieces the vault breaks into. */
const PIECES = 9;

/**
 * The vault is blown open. The picture itself breaks into pieces around the
 * core, which fly apart, and the words are what is behind it.
 */
export const breach = defineOpening({
  id: "hacker/breach",
  alone: true,
  draw(g, shot) {
    const { p, tone, frame, scene, theme, picture } = shot;
    const { width, height } = frame;
    const { x, y } = faceOf(scene);
    const far = Math.hypot(width, height);
    const gone = 0.2 + 0.8 * easeOut(p);
    g.fillStyle = mix(theme.colors.panel, "#000000", 0.35);
    g.fillRect(0, 0, width, height);
    const light = g.createRadialGradient(x, y, 0, x, y, far * 0.62);
    light.addColorStop(0, fade(mix(tone, "#ffffff", 0.3), 0.95 - 0.45 * p));
    light.addColorStop(0.45, fade(tone, 0.5 - 0.2 * p));
    light.addColorStop(1, fade(tone, 0));
    g.fillStyle = light;
    g.fillRect(0, 0, width, height);
    for (let index = 0; index < PIECES; index++) {
      const from = NORTH + ((index + 0.3 * noise(index, 5)) / PIECES) * TURN;
      const to = NORTH + ((index + 1 + 0.3 * noise((index + 1) % PIECES, 5)) / PIECES) * TURN;
      const a = (from + to) / 2;
      const push = (Math.min(width, height) * (0.34 + 0.26 * noise(index, 8))) * gone;
      g.save();
      g.translate(x + Math.cos(a) * push, y + Math.sin(a) * push);
      g.rotate((noise(index, 2) - 0.5) * 0.7 * gone);
      g.scale(1 + 0.3 * gone, 1 + 0.3 * gone);
      g.translate(-x, -y);
      g.beginPath();
      g.moveTo(x, y);
      g.arc(x, y, far * 1.2, from, to);
      g.closePath();
      g.lineWidth = 7;
      g.strokeStyle = fade(mix(tone, "#ffffff", 0.5), 0.9 * (1 - 0.6 * p));
      g.stroke();
      g.clip();
      g.drawImage(picture, 0, 0);
      g.fillStyle = fade(theme.colors.panel, 0.12 + 0.2 * p);
      g.fillRect(-width, -height, width * 3, height * 3);
      g.restore();
    }
    headline(g, shot, { color: "#ffffff", most: 200, shade: SHADE });
  },
  affect: ({ p, scene }) => ({ shake: 24 * (1 - part(p, 0, 0.45)), lens: { zoom: 1.08, at: faceOf(scene), turn: 0.03 * (1 - easeOut(p)) } }),
});

/** The rings of the dial that fills the frame: how large each is, its number of ticks, and how many turns it still has to go. */
const RINGS = [[0.36, 60, 0.9], [0.5, 90, -0.7], [0.66, 120, 0.5], [0.84, 180, -0.36]] as const;

/** When every ring has come to rest. */
const LOCKED = 0.66;

/**
 * A dial as large as the frame races towards the last number. The words are
 * being decoded at the same speed, and both are done at once.
 */
export const lastNumber = defineOpening({
  id: "hacker/last-number",
  alone: true,
  draw(g, shot) {
    const { p, age, tone, frame, scene, theme, words, note } = shot;
    const { colors, fonts } = theme;
    const short = Math.min(frame.width, frame.height);
    const area = safeArea(frame, 70);
    const dial = { x: frame.width / 2, y: area.y + area.h / 2, zoom: 1 };
    const rest = (1 - part(p, 0, LOCKED)) ** 2;
    const lock = part(p, LOCKED, LOCKED + 0.05);
    g.fillStyle = fade(colors.panel, 0.84);
    g.fillRect(0, 0, frame.width, frame.height);
    for (const [index, [share, ticks, turns]] of RINGS.entries()) {
      const r = short * share * (frame.width < frame.height ? 1.25 : 1.12);
      const spin = NORTH + rest * turns * TURN;
      curve(g, dial, r + 24, 0, TURN, 62, fade(index % 2 ? colors.look : colors.agent, 0.1));
      for (const isLong of [false, true]) {
        g.beginPath();
        for (let tick = 0; tick < ticks; tick++) if ((tick % 10 === 0) === isLong) cut(g, dial, spin + (tick / ticks) * TURN, r, r + (isLong ? 48 : 24));
        g.lineWidth = isLong ? 9 : 3.5;
        g.strokeStyle = fade(isLong ? mix(colors.agent, tone, lock) : colors.mutedOnPanel, isLong ? 1 : 0.75);
        g.stroke();
      }
      // The gap in every ring that has to be at the top.
      curve(g, dial, r + 24, spin - 0.09, spin + 0.09, 62, mix(colors.agent, tone, lock));
      if (index === RINGS.length - 1 && lock > 0 && p < 0.98) curve(g, dial, r * (1 + 0.5 * easeOut(part(p, LOCKED, 1))), 0, TURN, 16 * (1 - part(p, LOCKED, 1)), fade(tone, 0.9));
    }
    const text = fitText(g, scene, words, { w: area.w, h: area.h * 0.55 }, { most: 190, weight: 800, font: fonts.display });
    const top = area.y + (area.h - text.h) / 2;
    if (lock > 0) glow(g, dial, short * 0.6, tone, 0.7 * lock * (1 - 0.5 * part(p, LOCKED, 1)));
    // The words keep clear of the rings by a shadow of their own.
    g.shadowColor = SHADE;
    g.shadowBlur = text.size * 0.5;
    // Most of it can be read from the start, and the rest is signs that have not come to rest.
    const open = 0.18 * (1 - part(p, 0, LOCKED));
    const style = { size: text.size, weight: 800, font: fonts.display, color: mix(colors.onPanel, "#ffffff", lock) } as const;
    let count = 0;
    for (const [index, line] of text.lines.entries()) {
      const y = top + (index + 0.5) * text.row;
      const wide = measure(g, scene, line, style);
      const left = dial.x - wide / 2;
      if (/█/.test(line)) {
        write(g, scene, line, left, y, { ...style, line: index });
        continue;
      }
      for (const [at, sign] of [...line].entries()) {
        const x = left + measure(g, scene, line.slice(0, at), style);
        const own = count++;
        if (sign === " " || noise(own, 3) >= open) write(g, scene, sign, x, y, style);
        else glyph(g, { x: x + measure(g, scene, sign, style) / 2, y }, text.size * 0.9, Math.floor(noise(own, Math.floor(age * 14)) * 5000), mix(colors.agent, tone, 0.3));
      }
    }
    if (!note) return;
    const size = clamp(text.size * 0.3, 34, 46);
    write(g, scene, note.slice(0, Math.floor(area.w / (size * 0.65))), dial.x, top + text.h + size * 1.1, { size, weight: 800, color: mix(tone, "#ffffff", 0.3), align: "center", line: 9 });
  },
  affect: ({ p }) => ({ shake: 16 * part(p, LOCKED, LOCKED + 0.02) * (1 - part(p, LOCKED + 0.03, 0.9)), lens: { zoom: 1 + 0.2 * easeBack(p) } }),
});
