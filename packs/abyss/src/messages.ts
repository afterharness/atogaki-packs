import { clamp, contrast, defineAnimation, easeInOut, easeOut, fade, glyph, measure, mix, part, rounded, wrap, write, type Brush, type Point, type Scene, type Shot, type Theme } from "@atogaki/stage";
import { bubble, glowing, mote, noise } from "./kit.js";
import { isReef } from "./reef.js";
import { vessel } from "./vessel.js";

/** Prompts: what reaches the submarine from above. */

/** A word of a prompt, with its place. `x` is its left edge and `y` its middle. */
interface Word extends Point {
  text: string;
  w: number;
  head: boolean;
}

/**
 * Sets the text of a prompt. The first one has the dark water to itself. Later
 * ones get a glass at the top of the frame, and leave the reef in view.
 */
function set(g: Brush, { data, age, scene, frame, theme }: Shot<"prompt">): { first: boolean; size: number; words: Word[]; box: { x: number; y: number; w: number; h: number } } {
  const first = scene.t - age < 0.01;
  const isWide = frame.width > frame.height;
  const long = data.text.length;
  const size = first ? Math.round((long < 60 ? 68 : long < 130 ? 58 : long < 220 ? 46 : 38) * (isWide ? 1 : 0.84)) : 34;
  const wide = Math.min(frame.safe.w, frame.width * (first ? (isWide ? 0.62 : 0.84) : isWide ? 0.5 : 0.8));
  const style = { size, color: theme.colors.onPanel, weight: first ? 800 : 500, font: theme.fonts.display } as const;
  const lines = wrap(data.text, Math.floor(wide / (size * 0.55)));
  const row = size * 1.34;
  const head = data.commit ? 48 : 0;
  const high = lines.length * row + head;
  const y = first ? Math.max(70, frame.height * 0.32 - high / 2) : Math.max(52, scene.inset + 24) + 22;
  const widths = lines.map((line) => measure(g, scene, line, style));
  const space = measure(g, scene, "n n", style) - measure(g, scene, "nn", style);
  const words = lines.flatMap((line, index) => {
    let x = (frame.width - (widths[index] as number)) / 2;
    return line.split(" ").filter(Boolean).map((text): Word => {
      const w = measure(g, scene, text, style);
      const word = { text, w, x, y: y + head + (index + 0.5) * row, head: false };
      x += w + space;
      return word;
    });
  });
  if (data.commit) {
    const w = measure(g, scene, data.commit, { size: 26, color: theme.colors.agent });
    words.unshift({ text: data.commit, w, x: (frame.width - w) / 2, y: y + 18, head: true });
  }
  const most = Math.max(...widths, 200);
  return { first, size, words, box: { x: (frame.width - most) / 2 - 44, y: y - 24, w: most + 88, h: high + 48 } };
}

/** The glass that later prompts are on, as the reef behind them may be in full light. */
function glass(g: Brush, { theme }: Scene, box: { x: number; y: number; w: number; h: number }, alpha: number): void {
  g.fillStyle = fade(theme.colors.panel, 0.88 * alpha);
  rounded(g, box, 30);
  g.fill();
  g.lineWidth = 2;
  g.strokeStyle = fade(theme.colors.agent, 0.7 * alpha);
  g.stroke();
}

const inkOf = ({ theme }: Scene, { head }: Word): string => (head ? theme.colors.agent : theme.colors.onPanel);

function spell(g: Brush, scene: Scene, word: Word, size: number, first: boolean, alpha: number): void {
  write(g, scene, word.text, word.x, word.y, word.head ? { size: 26, color: inkOf(scene, word), alpha } : { size, color: inkOf(scene, word), weight: first ? 800 : 500, font: scene.theme.fonts.display, alpha });
}

/**
 * The submarine during the opening, when the stage does not show it yet. It
 * comes up out of the dark, and its lamp is all the light there is.
 */
function arrival(g: Brush, { agent, scene, p }: Shot<"prompt">): void {
  if (agent.presence >= 1 || !isReef(scene)) return;
  g.save();
  g.translate(0, 190 * (1 - easeOut(p * 0.9 + 0.12)));
  vessel(g, { ...agent, presence: 1 }, scene, 1 - agent.presence);
  g.restore();
}

/** Lines of the message are made of luminous plankton. It gathers into words, and lets go of them again. */
export const plankton = defineAnimation<"prompt">({
  id: "abyss/plankton",
  handles: "prompt",
  abstract: false,
  draw(g, shot) {
    const { p, out, scene, theme, agent } = shot;
    const { first, size, words, box } = set(g, shot);
    const { look, agent: warm } = theme.colors;
    const gone = first ? easeInOut(part(p, 0.84, 1)) : out;
    if (first) arrival(g, shot);
    if (gone >= 1) return;
    if (!first) glass(g, scene, box, part(p, 0, 0.14) * (1 - gone));
    for (const [nth, word] of words.entries()) {
      const from = (nth / words.length) * 0.4;
      // All of it can be made out from the first frame, which is the cover of the film.
      const k = part(p, from - 0.14, from + 0.08);
      const leave = clamp(gone * 1.5 - (0.5 * nth) / words.length);
      spell(g, scene, word, size, first, ((first ? 0.5 : 0) + (first ? 0.5 : 1) * easeOut(k)) * (1 - easeOut(leave * 1.4)));
      const count = clamp(Math.round(word.w / (size * 0.42)), 3, 14);
      for (let index = 0; index < count; index++) {
        const key = nth * 31 + index;
        const goal = { x: word.x + (word.w * (index + 0.5)) / count, y: word.y + (noise(key, 2) - 0.5) * size * 0.62 };
        const angle = noise(key, 3) * Math.PI * 2 + scene.t * 0.5;
        const far = (1 - easeInOut(k)) * (50 + 150 * noise(key, 4));
        const swim = { x: goal.x + Math.cos(angle) * far + Math.sin(scene.t * 1.1 + key) * 5, y: goal.y + Math.sin(angle) * far * 0.6 + Math.cos(scene.t * 0.9 + key) * 4 };
        // When the words are gone, their light goes down to the submarine.
        const pull = easeInOut(clamp(leave * 1.2 - 0.2 * noise(key, 6)));
        const at = { x: swim.x + (agent.x - swim.x) * pull, y: swim.y + (agent.y - swim.y) * pull };
        const shine = Math.max(1 - 0.72 * easeOut(part(k, 0.75, 1)), leave > 0 ? 1 - pull : 0);
        mote(g, at, (1.5 + 1.3 * noise(key, 5)) * (first ? 1 : 0.8), index % 4 ? look : warm, shine * (first ? 0.9 : part(p, 0, 0.1)) * (1 - pull ** 3));
      }
    }
  },
});

/** The submarine lets go of a bubble for every word. They rise, and leave the word where they burst. */
export const bubbles = defineAnimation<"prompt">({
  id: "abyss/bubbles",
  handles: "prompt",
  abstract: false,
  draw(g, shot) {
    const { p, out, scene, theme, agent } = shot;
    const { first, size, words, box } = set(g, shot);
    const color = glowing(scene, theme.colors.look, 0.2);
    const gone = first ? easeInOut(part(p, 0.86, 1)) : out;
    if (first) arrival(g, shot);
    if (gone >= 1) return;
    if (!first) glass(g, scene, box, part(p, 0, 0.14) * (1 - gone));
    for (const [nth, word] of words.entries()) {
      // The first words are there from the start, and the others are on their way.
      const from = ((nth + 0.5) / words.length) * 0.48 - (first ? 0.3 : 0.12);
      const k = part(p, from, from + 0.3);
      if (k <= 0) continue;
      const goal = { x: word.x + word.w / 2, y: word.y };
      const up = easeInOut(k);
      const sway = Math.sin(k * 7 + nth) * 34 * (1 - up);
      const at = { x: agent.x + (goal.x - agent.x) * easeOut(k) + sway, y: agent.y - 40 + (goal.y - agent.y + 40) * up };
      const grown = 0.3 + 0.7 * easeOut(k * 1.2);
      const drop = 46 * gone;
      g.save();
      g.globalAlpha *= (1 - gone) * Math.min(1, k * 4);
      g.translate(at.x, at.y - drop);
      g.scale(grown, grown);
      spell(g, scene, { ...word, x: -word.w / 2, y: 0 }, size, first, 1);
      g.restore();
      const burst = part(p, from + 0.27, from + 0.37);
      if (burst >= 1) continue;
      const r = { x: (word.w / 2 + size * 0.34) * grown * (1 + 0.1 * burst), y: size * 0.74 * grown * (1 + 0.16 * burst) };
      g.save();
      g.globalAlpha *= (1 - burst) * (1 - gone) * Math.min(1, k * 4);
      g.beginPath();
      g.roundRect(at.x - r.x, at.y - r.y, r.x * 2, r.y * 2, r.y);
      g.fillStyle = fade(color, 0.08);
      g.fill();
      g.lineWidth = 2;
      g.strokeStyle = fade(color, 0.7);
      if (burst > 0) g.setLineDash([size * 0.5 * (1 - burst) + 1, size * 0.5 * burst + 4]);
      g.stroke();
      g.setLineDash([]);
      // Light on its skin, at the top, where it cannot be taken for a part of the text.
      g.beginPath();
      g.moveTo(at.x - r.x + r.y, at.y - r.y * 0.78);
      g.lineTo(at.x - r.x + r.y + Math.min(r.x * 0.5, size * 0.7), at.y - r.y * 0.78);
      g.lineCap = "round";
      g.strokeStyle = fade("#ffffff", 0.8);
      g.stroke();
      g.restore();
      for (let drop = 0; drop < 3; drop++) bubble(g, { x: at.x + (noise(nth, drop) - 0.5) * r.x * 1.4, y: at.y + r.y + 12 + drop * 13 + 20 * k }, 3 + 3 * noise(nth, drop + 4), color, 0.7 * (1 - up) * (1 - gone));
    }
  },
});

/** The theme's colors that stand out from a dark panel. */
export const inks = ({ colors }: Theme): string[] => [colors.look, ...colors.files].filter((color) => contrast(colors.panel, color) >= 4.5);

/** One jellyfish, as large as `size`, with a sign in its bell. `beat` runs from 0 to 1 as it pushes itself upwards. */
function jelly(g: Brush, at: Point, size: number, color: string, beat: number, key: number, t: number, alpha: number): void {
  const squeeze = Math.sin(beat * Math.PI * 2) * 0.5 + 0.5;
  const [wide, high] = [size * (1.02 - 0.16 * squeeze), size * (0.86 + 0.18 * squeeze)];
  g.save();
  g.translate(at.x, at.y);
  g.rotate(Math.sin(t * 0.4 + key) * 0.1);
  g.lineCap = "round";
  // Long threads first, as they hang behind everything else.
  for (let index = 0; index < 7; index++) {
    const x = (index / 6 - 0.5) * 2 * wide * 0.82;
    const long = size * (1.5 + 0.9 * noise(key, index));
    g.beginPath();
    g.moveTo(x, high * 0.2);
    for (let step = 1; step <= 8; step++) {
      const share = step / 8;
      g.lineTo(x * (1 - 0.2 * share) + Math.sin(t * 1.5 - share * 4.2 + index * 0.8 + key) * size * 0.16 * share, high * 0.2 + long * share);
    }
    g.lineWidth = Math.max(1.2, size * 0.028);
    g.strokeStyle = fade(color, 0.42 * alpha);
    g.stroke();
  }
  for (const side of [-1, 0, 1]) {
    g.beginPath();
    g.moveTo(side * wide * 0.2, 0);
    g.bezierCurveTo(side * wide * 0.36 + Math.sin(t * 1.3 + side) * size * 0.12, size * 0.5, side * wide * 0.1 - Math.sin(t * 1.3 + side) * size * 0.14, size * 0.8, side * wide * 0.24, size * 1.25);
    g.lineWidth = size * 0.1;
    g.strokeStyle = fade(color, 0.3 * alpha);
    g.stroke();
  }
  const bell = (scale: number) => {
    g.beginPath();
    g.moveTo(-wide * scale, high * 0.16 * scale);
    g.bezierCurveTo(-wide * 1.02 * scale, -high * 1.05 * scale, wide * 1.02 * scale, -high * 1.05 * scale, wide * scale, high * 0.16 * scale);
    const folds = 6;
    for (let fold = 0; fold < folds; fold++) {
      const [a, b] = [1 - (2 * fold) / folds, 1 - (2 * (fold + 1)) / folds];
      g.quadraticCurveTo(((a + b) / 2) * wide * scale, high * (0.42 - 0.12 * squeeze) * scale, b * wide * scale, high * 0.16 * scale);
    }
    g.closePath();
  };
  bell(1.22);
  g.fillStyle = fade(color, 0.1 * alpha);
  g.fill();
  bell(1);
  g.fillStyle = fade(mix(color, "#000000", 0.5), 0.86 * alpha);
  g.fill();
  g.lineWidth = Math.max(1.6, size * 0.04);
  g.strokeStyle = fade(color, 0.95 * alpha);
  g.stroke();
  g.beginPath();
  g.ellipse(-wide * 0.42, -high * 0.36, wide * 0.1, high * 0.2, 0.6, 0, Math.PI * 2);
  g.fillStyle = fade("#ffffff", 0.45 * alpha);
  g.fill();
  glyph(g, { x: 0, y: -high * 0.2 }, size * 0.92, key, fade(mix(color, "#ffffff", 0.62), alpha));
  g.restore();
}

/** In abstract mode the message is a swarm of jellyfish. Every bell carries a sign, and they leave upwards when it has been received. */
export const medusae = defineAnimation<"prompt">({
  id: "abyss/medusae",
  handles: "prompt",
  abstract: true,
  draw(g, shot) {
    const { data, p, out, age, scene, theme, frame, rng } = shot;
    const first = scene.t - age < 0.01;
    const isWide = frame.width > frame.height;
    const palette = inks(theme);
    const count = first ? (isWide ? 9 : 7) : clamp(Math.round(data.text.length / 9), 3, 5);
    const top = Math.max(0, scene.inset);
    const leave = first ? easeInOut(part(p, 0.78, 1.02)) : out;
    if (first) arrival(g, shot);
    const all = Array.from({ length: count }, (_, index) => {
      const [x, y, size, key] = [rng(), rng(), rng(), Math.floor(rng() * 10000)];
      return { index, x, y, size, key };
    }).sort((a, b) => a.size - b.size);
    for (const { index, x, y, size, key } of all) {
      const near = 0.55 + 0.45 * size;
      const own = first ? 1 : easeOut(part(p, 0.04 * index, 0.3 + 0.04 * index));
      // Spread over the width, and in two heights, so that no two hide each other.
      const at = {
        x: frame.width * (0.5 + (isWide ? 0.84 : 0.8) * ((index + 0.5) / count - 0.5)) + (x - 0.5) * 40 + Math.sin(scene.t * 0.5 + key) * 12,
        y: first ? frame.height * ((index % 2 ? 0.2 : 0.44) + 0.08 * (y - 0.5)) - 34 * p : top + 120 + (index % 2) * 46 + 60 * (1 - own),
      };
      const beat = (scene.t * 0.62 + index * 0.37) % 1;
      const push = Math.sin(beat * Math.PI * 2) * 7;
      const high = frame.height * 0.95 * leave ** 1.6 * (0.75 + 0.5 * near);
      const alpha = own * (first ? 1 : 1 - out);
      jelly(g, { x: at.x, y: at.y - push - high }, (first ? 78 : 58) * near * (isWide ? 1 : 0.86), palette[index % palette.length] as string, beat, key, scene.t, alpha);
    }
  },
});
