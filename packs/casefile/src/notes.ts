import { clamp, createRng, defineAnimation, easeInOut, easeOut, fade, glyph, measure, middle, mix, part, wrap, write, type Box, type Brush, type Point, type Scene, type Shot } from "@atogaki/stage";
import { Case, FILED, READ } from "./case.js";
import { strips } from "./cards.js";
import { blend, boxBetween, briefAt, pop } from "./kit.js";
import { cord, grease, noise, onPaper, pasted, pin, sheet, tonesOf } from "./material.js";

/** The prompts: the case comes in on paper, is read, and is pinned to the corner of the board where its string begins. */

/** Height of the frame that stays free for the credit. */
const CREDIT = 130;

/** The text of a prompt, broken into lines that fit, in the font for it. The first prompt is large, and later ones leave the board in view. */
function lay(g: Brush, { data, age, scene, frame }: Shot<"prompt">, large: number): { first: boolean; size: number; wide: number; lines: string[] } {
  const first = scene.t - age < 0.01;
  const isWide = frame.width > frame.height;
  const size = Math.max(26, (first ? (data.text.length < 90 ? 56 : data.text.length < 170 ? 49 : 38) * large : 30) * (isWide ? 1 : 0.78));
  const wide = Math.min(frame.safe.w, first ? frame.width * (isWide ? 0.7 : 0.88) : Math.min(860, frame.width * 0.74));
  const style = { size, color: scene.theme.colors.onPanel, font: scene.theme.fonts.display };
  const letter = Math.max(measure(g, scene, data.text, style) / Math.max(1, data.text.length), size * 0.3);
  const lines = wrap(data.text, Math.floor(((wide - size * 2.6) / letter) * 0.95));
  // A later one is only as wide as it has to be.
  const longest = Math.max(...[...lines, data.commit ?? ""].map((line) => measure(g, scene, line, style)));
  return { first, size, wide: first ? wide : Math.min(wide, longest + size * 2.9), lines };
}

/**
 * Takes the sheet with a prompt to its place on the board. What is on it fades
 * into the strokes that it has there, so that the world can go on drawing it.
 * `content` draws on the sheet, with its corner at 0, 0.
 */
function file(g: Brush, { p, out, scene, agent, theme }: Shot<"prompt">, home: Box, key: number, content: () => void, color = theme.colors.panel): void {
  const k = easeInOut(part(p, READ, FILED - 0.05));
  const ours = scene.course instanceof Case;
  if (ours && p >= FILED) return;
  const tones = tonesOf(scene);
  const goal = briefAt(scene, agent);
  const box = boxBetween(home, goal, k);
  g.save();
  g.globalAlpha *= (ours ? 1 : 1 - part(k, 0.7, 1)) * (1 - out);
  g.translate(box.x + box.w / 2, box.y);
  g.rotate((ours ? -0.025 : 0) * k);
  g.translate(-box.w / 2, 0);
  sheet(g, scene, { x: 0, y: 0, w: box.w, h: box.h }, { key, color: mix(color, tones.paper, k), lift: blend(30, 7, k), rough: blend(1.8, 1.4, k) });
  const shown = 1 - part(k, 0.5, 0.85);
  if (shown > 0) {
    g.save();
    g.globalAlpha *= shown;
    g.scale(box.w / home.w, box.w / home.w);
    content();
    g.restore();
  }
  if (k > 0.6 && ours && scene.course instanceof Case) {
    const { note } = scene.course.layout;
    g.save();
    g.globalAlpha *= part(k, 0.6, 0.95);
    g.scale(box.w / note.w, box.h / note.h);
    strips(g, tones, note);
    g.restore();
  }
  const pinned = part(p, FILED - 0.09, FILED - 0.02);
  if (ours && pinned > 0) pin(g, { x: box.w / 2, y: (9 / 128) * box.h }, 6.5 * scene.camera.zoom, mix(theme.colors.agent, tones.ink, 0.2), tones.dark, 1 - easeOut(pinned));
  g.restore();
}

/** How many letters of a prompt are there. Some are from the start, as the first frame is the cover of the film. */
const reached = (lines: string[], p: number): number => Math.round(lines.join("").length * clamp(0.25 + part(p, 0, 0.44)));

/** The round mark of an office and the waves that cancel a stamp, without any letters. */
function postmark(g: Brush, at: Point, r: number, color: string): void {
  g.beginPath();
  for (const share of [1, 0.9, 0.52]) {
    g.moveTo(at.x + r * share, at.y);
    g.arc(at.x, at.y, r * share, 0, Math.PI * 2);
  }
  for (let mark = 0; mark < 22; mark++) {
    const turn = (mark / 22) * Math.PI * 2;
    const from = 0.62 + 0.05 * (mark % 2);
    g.moveTo(at.x + Math.cos(turn) * r * from, at.y + Math.sin(turn) * r * from);
    g.lineTo(at.x + Math.cos(turn) * r * 0.8, at.y + Math.sin(turn) * r * 0.8);
  }
  for (const bar of [-0.16, 0, 0.16]) {
    g.moveTo(at.x - r * 0.34, at.y + r * bar);
    g.lineTo(at.x + r * 0.34, at.y + r * bar);
  }
  for (let wave = 0; wave < 4; wave++) {
    const y = at.y + (wave - 1.5) * r * 0.42;
    g.moveTo(at.x + r * 1.12, y);
    for (let step = 1; step <= 5; step++) g.quadraticCurveTo(at.x + r * (1.12 + (step - 0.5) * 0.44), y + (step % 2 ? -1 : 1) * r * 0.22, at.x + r * (1.12 + step * 0.44), y);
  }
  g.lineWidth = 2.4;
  g.strokeStyle = color;
  g.stroke();
}

/** The prompt as a telegram: strips of type come out of the wire one after another, and are pasted on a form. */
export const telegram = defineAnimation<"prompt">({
  id: "casefile/telegram",
  handles: "prompt",
  abstract: false,
  draw(g, shot) {
    const { data, p, scene, theme, frame } = shot;
    const { colors, fonts } = theme;
    const tones = tonesOf(scene);
    const { first, size, wide, lines } = lay(g, shot, 1);
    const all = data.commit ? [data.commit, ...lines] : lines;
    const row = size * 1.5 + 13;
    const head = first ? 128 : 30;
    const high = head + all.length * row + (first ? 66 : 26);
    const top = first ? frame.safe.y + Math.max(40, (frame.safe.h - CREDIT - high) / 2) : Math.max(54, scene.inset + 10);
    const come = first ? 1 : easeOut(part(p, 0, 0.16));
    const home = { x: (frame.width - wide) / 2, y: top - (1 - come) * (high + 120), w: wide, h: high };
    file(g, shot, home, 401, () => {
      const rule = fade(colors.look, 0.45);
      if (first) {
        // A form has boxes to fill in. What was filled in is too far gone to read.
        g.beginPath();
        for (const y of [22, 100]) {
          g.moveTo(26, y);
          g.lineTo(wide - 26, y);
        }
        for (const share of [0.2, 0.46]) {
          g.moveTo(26 + (wide - 52) * share, 22);
          g.lineTo(26 + (wide - 52) * share, 100);
        }
        g.moveTo(26, high - 34);
        g.lineTo(wide - 26, high - 34);
        g.lineWidth = 2;
        g.strokeStyle = rule;
        g.stroke();
        g.fillStyle = rule;
        for (const [share, long] of [[0, 84], [0.2, 128], [0.46, 62]] as const) g.fillRect(38 + (wide - 52) * share, 34, Math.min(long, (wide - 52) * 0.16), 6);
        g.fillStyle = fade(colors.onPanel, 0.5);
        for (const [share, long] of [[0, 104], [0.2, 190], [0.46, 120]] as const) g.fillRect(38 + (wide - 52) * share, 66, Math.min(long, (wide - 52) * 0.17), 10);
        postmark(g, { x: wide - 190, y: 74 }, 52, fade(mix(colors.look, colors.onPanel, 0.3), 0.42));
      }
      let left = reached(all, p);
      for (const [index, line] of all.entries()) {
        const shown = line.slice(0, Math.max(0, left));
        left -= line.length;
        if (shown === "") continue;
        const isHead = data.commit !== undefined && index === 0;
        const style = { size, color: isHead ? colors.agent : colors.onPanel, font: fonts.display } as const;
        const w = measure(g, scene, shown, style) + size * 1.1;
        g.save();
        g.translate(size * 0.75 + (noise(index, 61) - 0.5) * 14, head + index * row + size * 0.75);
        g.rotate((noise(index, 62) - 0.5) * 0.011);
        sheet(g, scene, { x: 0, y: -size * 0.75, w, h: size * 1.5 }, { key: 410 + index, color: pasted(theme), lift: 3, rough: 1.1 });
        write(g, scene, shown, size * 0.5, size * 0.06, style);
        g.restore();
      }
    });
  },
});

/** The roller, the knobs, and the body of a typewriter, with the paper's edge at `y`. `at` is where it types. */
function machine(g: Brush, { scene, frame }: Shot<"prompt">, paper: Box, y: number, at: number, age: number): void {
  const { ink, dark, paper: pale } = tonesOf(scene);
  const steel = mix(mix(ink, "#000000", 0.3), pale, 0.07);
  const bar = (box: Box, radius: number, color: string) => {
    g.beginPath();
    g.roundRect(box.x, box.y, box.w, box.h, radius);
    g.fillStyle = color;
    g.fill();
  };
  const [left, right] = [paper.x - 70, paper.x + paper.w + 70];
  for (const [x, w] of [[left - 44, 50], [right - 6, 50]] as const) {
    bar({ x, y: y - 12, w, h: 76 }, 10, steel);
    for (let groove = 0; groove < 6; groove++) bar({ x, y: y - 6 + groove * 12, w, h: 3 }, 1, mix(steel, pale, 0.16));
  }
  bar({ x: left, y, w: right - left, h: 52 }, 20, steel);
  bar({ x: left + 12, y: y + 8, w: right - left - 24, h: 9 }, 4, mix(steel, pale, 0.2));
  // The body, with the arms in their basket, and a spool of ribbon on both sides.
  const middle = frame.width / 2;
  g.beginPath();
  g.moveTo(left + 20, frame.height);
  g.lineTo(left + 20, y + 120);
  g.quadraticCurveTo(left + 24, y + 62, left + 110, y + 60);
  g.lineTo(right - 110, y + 60);
  g.quadraticCurveTo(right - 24, y + 62, right - 20, y + 120);
  g.lineTo(right - 20, frame.height);
  g.closePath();
  g.fillStyle = mix(steel, pale, 0.05);
  g.fill();
  g.lineWidth = 3;
  g.strokeStyle = mix(steel, pale, 0.26);
  g.stroke();
  // The uppermost row of keys just comes into view.
  for (let key = 0; key < 13; key++) {
    const spot = { x: middle + (key - 6) * Math.min(88, paper.w / 14), y: frame.height - 14 };
    for (const [r, color] of [[30, mix(steel, dark, 0.5)], [26, mix(steel, pale, 0.5)], [22, mix(steel, "#000000", 0.2)]] as const) {
      g.beginPath();
      g.arc(spot.x, spot.y, r, 0, Math.PI * 2);
      g.fillStyle = color;
      g.fill();
    }
  }
  const spool = Math.min(300, paper.w * 0.34);
  for (const side of [-1, 1]) {
    const center = { x: middle + side * spool, y: y + 128 };
    for (const [r, color] of [[50, mix(steel, pale, 0.14)], [44, steel], [20, mix(steel, pale, 0.24)], [7, steel]] as const) {
      g.beginPath();
      g.arc(center.x, center.y, r, 0, Math.PI * 2);
      g.fillStyle = color;
      g.fill();
    }
    g.beginPath();
    for (let spoke = 0; spoke < 3; spoke++) {
      const turn = age * 0.9 * side + (spoke / 3) * Math.PI * 2;
      g.moveTo(center.x + Math.cos(turn) * 20, center.y + Math.sin(turn) * 20);
      g.lineTo(center.x + Math.cos(turn) * 42, center.y + Math.sin(turn) * 42);
    }
    g.strokeStyle = mix(steel, pale, 0.2);
    g.stroke();
    // The ribbon goes up to the guide, and moves along with it.
    g.beginPath();
    g.moveTo(center.x - side * 20, center.y - 46);
    g.lineTo(at + side * 26, y - 18);
    g.lineWidth = 7;
    g.strokeStyle = mix(ink, "#000000", 0.5);
    g.stroke();
  }
  g.beginPath();
  for (let arm = 0; arm <= 24; arm++) {
    const turn = Math.PI * (1.14 + (arm / 24) * 0.72);
    g.moveTo(middle + Math.cos(turn) * 64, y + 236 + Math.sin(turn) * 40);
    g.lineTo(middle + Math.cos(turn) * 168, y + 236 + Math.sin(turn) * 128);
  }
  g.lineWidth = 3.5;
  g.strokeStyle = mix(steel, pale, 0.3);
  g.stroke();
  // The guide: two prongs beside the letter that is struck.
  for (const side of [-1, 1]) {
    g.beginPath();
    g.moveTo(at + side * 30, y - 2);
    g.lineTo(at + side * 30, y - 30);
    g.lineTo(at + side * 17, y - 42);
    g.lineWidth = 6;
    g.lineJoin = "round";
    g.strokeStyle = mix(steel, pale, 0.42);
    g.stroke();
  }
}

/** The prompt in a typewriter: every line pushes the paper up, and then it is pulled out and taken to the board. */
export const typescript = defineAnimation<"prompt">({
  id: "casefile/typescript",
  handles: "prompt",
  abstract: false,
  draw(g, shot) {
    const { data, p, scene, theme, frame, age } = shot;
    const { colors, fonts } = theme;
    const { first, size, wide, lines } = lay(g, shot, 1.04);
    const all = data.commit ? [data.commit, ...lines] : lines;
    const row = size * 1.55;
    const letters = reached(all, p);
    let [line, column, left] = [0, 0, letters];
    while (line < all.length - 1 && left >= (all[line] as string).length) left -= (all[line++] as string).length;
    column = left;
    // The paper moves up as a line begins, not in one jump.
    const up = line - (line > 0 ? 1 - easeOut(part(column, 0, 5)) : 0);
    const roller = frame.height * (frame.width > frame.height ? 0.665 : 0.64);
    const last = roller - size * 1.45;
    const margin = size * 1.5;
    const gone = easeInOut(part(p, READ - 0.06, READ + 0.1));
    const pages = first ? up : all.length - 1;
    const high = (pages + 1) * row + margin + size * 1.1;
    const slide = first ? 1 : easeOut(part(p, 0, 0.16));
    const top = first ? last - pages * row - margin : Math.max(54, scene.inset + 10) - (1 - slide) * (high + 120);
    const home = { x: (frame.width - wide) / 2, y: top, w: wide, h: first ? roller + 24 - top : high };
    const style = (isHead: boolean) => ({ size, color: isHead ? colors.agent : colors.onPanel, font: fonts.display }) as const;
    const at = home.x + size * 1.3 + measure(g, scene, (all[line] as string).slice(0, column), style(false));
    file(g, shot, home, 402, () => {
      let rest = letters;
      for (const [index, text] of all.entries()) {
        const shown = text.slice(0, Math.max(0, rest));
        rest -= text.length;
        write(g, scene, shown, size * 1.3, margin + index * row, style(data.commit !== undefined && index === 0));
      }
      if (!first && p < 0.5) {
        g.fillStyle = colors.agent;
        g.fillRect(at - home.x + 4, margin + line * row - size * 0.5, size * 0.42, size);
      }
    });
    if (!first || gone >= 1) return;
    g.save();
    g.translate(0, gone * (frame.height - roller + 80));
    machine(g, shot, home, roller, at, age);
    g.restore();
  },
});

/** One ring of a wheel of signs: paper, a mark between every two signs, and the signs themselves. */
function wheel(g: Brush, scene: Scene, at: Point, r: number, inner: number, turn: number, count: number, key: number, lit: number, color: string): void {
  const tones = tonesOf(scene);
  const disc = (radius: number, fill: string) => {
    g.beginPath();
    g.arc(at.x, at.y, radius, 0, Math.PI * 2);
    g.fillStyle = fill;
    g.fill();
  };
  g.save();
  for (const [far, strength] of [[6, 0.2], [14, 0.13], [24, 0.08]] as const) {
    g.save();
    g.translate(far * 0.45, far);
    disc(r, fade(tones.dark, strength));
    g.restore();
  }
  disc(r, color);
  g.beginPath();
  for (let mark = 0; mark < count; mark++) {
    const angle = turn + ((mark + 0.5) / count) * Math.PI * 2;
    g.moveTo(at.x + Math.cos(angle) * r, at.y + Math.sin(angle) * r);
    g.lineTo(at.x + Math.cos(angle) * (r - (r - inner) * 0.3), at.y + Math.sin(angle) * (r - (r - inner) * 0.3));
  }
  for (const radius of [r - 3, inner + 3]) {
    g.moveTo(at.x + radius, at.y);
    g.arc(at.x, at.y, radius, 0, Math.PI * 2);
  }
  g.lineWidth = Math.max(1.2, r / 180);
  g.strokeStyle = fade(tones.ink, 0.45);
  g.stroke();
  const size = (r - inner) * 0.66;
  for (let sign = 0; sign < count; sign++) {
    const angle = turn + (sign / count) * Math.PI * 2;
    const off = Math.abs(Math.atan2(Math.sin(angle + Math.PI / 2), Math.cos(angle + Math.PI / 2)));
    const near = clamp(1 - off / (Math.PI / count)) * lit;
    g.save();
    g.translate(at.x + Math.cos(angle) * ((r + inner) / 2 - size * 0.08), at.y + Math.sin(angle) * ((r + inner) / 2 - size * 0.08));
    g.rotate(angle + Math.PI / 2);
    glyph(g, { x: 0, y: 0 }, size * (1 + 0.2 * near), key + sign * 7, mix(tones.ink, onPaper(scene.theme, scene.theme.colors.agent), near));
    g.restore();
  }
  g.restore();
}

/** The prompt as a message in cipher: two wheels of signs turn against each other, and sign after sign is written down. */
export const cipher = defineAnimation<"prompt">({
  id: "casefile/cipher",
  handles: "prompt",
  abstract: true,
  draw(g, shot) {
    const { p, out, age, scene, theme, frame } = shot;
    const first = scene.t - age < 0.01;
    const tones = tonesOf(scene);
    const { colors } = theme;
    const r = first ? Math.min(frame.width, frame.height) * 0.27 : 118;
    const size = first ? 50 : 30;
    const count = first ? 15 : 11;
    const enter = first ? 1 : easeOut(part(p, 0, 0.16));
    const top = first ? frame.safe.y + frame.safe.h * 0.05 : Math.max(40, scene.inset + 8) - (1 - enter) * 420;
    const at = { x: frame.width / 2, y: top + r + 10 };
    const wide = count * size * 0.92 + size * 1.5;
    const strip = { x: (frame.width - wide) / 2, y: at.y + r + (first ? 46 : 26), w: wide, h: size * 1.9 };
    // Some of it is known from the start, as the first frame is the cover.
    const known = count * clamp((first ? 0.3 : 0) + part(p, 0, 0.56));
    const step = Math.floor(known) + easeInOut(part(known % 1, 0, 0.6));
    const put = part(p, READ, READ + 0.14);
    g.save();
    g.globalAlpha *= 1 - out;
    if (put < 1) {
      g.save();
      g.globalAlpha *= 1 - put;
      g.translate(0, -put * 60);
      // It always stops with two signs in line.
      const turn = (sign: number) => (Math.round((noise(sign, 71) - 0.5) * 10) / 12) * Math.PI * 2;
      const from = turn(Math.floor(step));
      const angle = from + (turn(Math.floor(step) + 1) - from) * (step % 1);
      const still = 1 - Math.sin((step % 1) * Math.PI);
      wheel(g, scene, at, r, r * 0.74, -Math.PI / 2 - angle * 0.5, 24, 300, still, mix(tones.leaf, tones.ink, 0.06));
      wheel(g, scene, at, r * 0.73, r * 0.47, -Math.PI / 2 + angle, 24, 900, still, tones.leaf);
      // A window over both rings, where the pair stands that is read.
      g.beginPath();
      g.roundRect(at.x - r * 0.1, at.y - r * 1.03, r * 0.2, r * 0.58, r * 0.04);
      g.lineWidth = Math.max(3, r * 0.022);
      g.strokeStyle = colors.agent;
      g.stroke();
      pin(g, at, r * 0.07, mix(colors.agent, tones.ink, 0.1), tones.dark);
      g.restore();
    }
    g.restore();
    const rng = createRng(61, Math.round(scene.duration * 10));
    const keys = Array.from({ length: count }, () => Math.floor(rng() * 10000));
    file(g, shot, strip, 403, () => {
      for (const [index, key] of keys.entries()) {
        const k = clamp(known - index);
        if (k <= 0) continue;
        glyph(g, { x: size * 1.2 + index * size * 0.92, y: strip.h / 2 }, size * (1.35 - 0.35 * easeOut(k)), key, mix(tones.ink, onPaper(theme, colors.agent), 1 - part(known - index, 0.6, 2.4)));
      }
      const end = { x: size * 1.2 + Math.min(count - 0.4, known) * size * 0.92, y: strip.h * 0.8 };
      grease(g, Array.from({ length: 12 }, (_, step) => ({ x: size * 0.8 + ((end.x - size * 0.8) * step) / 11, y: strip.h * 0.84 + Math.sin(step * 1.4) * 1.5 })), 4, onPaper(theme, colors.look), 1, 0.75);
    }, tones.leaf);
    const tied = middle(strip);
    if (put < 1 && known > 1) cord(g, { x: at.x, y: at.y }, { x: tied.x, y: strip.y + 6 }, 0, 3, colors.agent, tones.dark, (1 - put) * (1 - out) * pop(part(known, 1, 2)));
  },
});
