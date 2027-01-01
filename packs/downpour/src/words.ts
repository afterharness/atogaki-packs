import { clamp, defineAnimation, easeInOut, easeOut, fade, measure, mix, part, wrap, write, type Brush, type Point, type Scene, type Shot } from "@atogaki/stage";
import { bead, shade, splash } from "./kit.js";
import { gleam, horizonOf, ripple } from "./rain.js";
import { ink, outline, scatter, type Sign } from "./signs.js";

/** Prompts: what somebody asked for comes with the rain, and goes back into the water. */

/** A prompt laid out in the middle of the frame, line by line. */
interface Page {
  lines: { text: string; x: number; y: number; w: number }[];
  size: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Breaks a prompt into lines that fit, in letters as large as its length allows. */
function page(g: Brush, scene: Scene, text: string, middle: number): Page {
  const { width, height, safe } = scene.frame;
  const isWide = width > height;
  const most = isWide ? 70 : 58;
  const room = Math.min(safe.w, width * (isWide ? 0.72 : 0.84));
  let size = most;
  let lines: string[] = [];
  for (; size >= 34; size -= 4) {
    // The display font is narrower than a code font, by about this much.
    lines = wrap(text, room / (size * 0.54));
    if (lines.length * size * 1.34 <= safe.h * 0.36) break;
  }
  // Lines of about the same length, so that no word is left alone on the last one.
  for (let max = Math.floor(room / (size * 0.54)) - 1; max > 12; max--) {
    const tighter = wrap(text, max);
    if (tighter.length > lines.length) break;
    lines = tighter;
  }
  const row = size * 1.34;
  const shown = lines.slice(0, Math.floor((safe.h * 0.42) / row));
  if (shown.length < lines.length) shown.push(`${shown.pop() ?? ""}…`);
  const widths = shown.map((line) => measure(g, scene, line, styleOf(scene, size)));
  const [w, h] = [Math.max(...widths), shown.length * row];
  const top = Math.max(scene.inset + 30, middle - h / 2);
  return { size, x: (width - w) / 2, y: top, w, h, lines: shown.map((line, index) => ({ text: line, x: (width - (widths[index] as number)) / 2, y: top + (index + 0.5) * row, w: widths[index] as number })) };
}

const styleOf = (scene: Scene, size: number) => ({ size, weight: 500 as const, color: scene.theme.colors.onPanel, font: scene.theme.fonts.display });

/** How far a prompt is on its way out, from 0 to 1. It takes the same time in a long step and in a short one. */
const leaving = ({ age, seconds }: Pick<Shot, "age" | "seconds">): number => part(age, seconds - 0.5, seconds + 0.3);

/**
 * The prompt condenses out of the rain. Signs fall into the places of its
 * letters and turn into them, and in the end every letter is a sign again
 * that falls into the water.
 */
export const condense = defineAnimation<"prompt">({
  id: "downpour/condense",
  handles: "prompt",
  abstract: false,
  draw(g, { data, p, age, seconds, scene, theme, frame }) {
    const { onPanel, agent } = theme.colors;
    const text = page(g, scene, data.text, frame.height * 0.43);
    const style = styleOf(scene, text.size);
    const away = leaving({ age, seconds });
    const water = Math.max(horizonOf(scene) + 40, text.y + text.h + 90);
    shade(g, scene, { x: text.x - 60, y: text.y - 50, w: text.w + 120, h: text.h + 100 }, part(p, 0, 0.16) * (1 - part(away, 0.3, 1)));
    const falling: Sign[] = [];
    const size = text.size * 0.74;
    for (const [row, line] of text.lines.entries()) {
      let at = 0;
      for (const [nth, word] of (line.text.match(/\S+\s*/g) ?? []).entries()) {
        const left = line.x + measure(g, scene, line.text.slice(0, at), style);
        const own = scatter(row, nth);
        // It is read from the start, so the first words are there first.
        const turn = (row + (left - line.x) / Math.max(1, text.w)) / text.lines.length;
        const from = 0.02 + 0.3 * turn + 0.05 * own;
        const there = part(p, from + 0.1, from + 0.15);
        const gone = part(away, 0.34 * own, 0.34 * own + 0.14);
        write(g, scene, word.trimEnd(), left, line.y, { ...style, alpha: there * (1 - gone), color: mix(agent, onPanel, part(p, from + 0.14, from + 0.3)) });
        for (let letter = 0; letter < word.trimEnd().length; letter++) {
          const x = left + measure(g, scene, word.slice(0, letter), style) + text.size * 0.27;
          const late = 0.045 * scatter(row, nth, letter);
          const k = part(p, from - 0.06 + late, from + 0.085 + late);
          const sink = part(away, 0.34 * own + 0.1 * scatter(letter, nth, row), 0.34 * own + 0.1 * scatter(letter, nth, row) + 0.5);
          const key = row * 131 + nth * 17 + letter;
          if (k > 0 && there < 1) falling.push({ x, y: line.y - (1 - easeOut(k)) * (line.y * 0.55 + 120), key: key + (k < 1 ? Math.floor(k * 4) : 0), light: Math.min(1, k * 2.5) * (1 - there) ** 2 });
          const y = line.y + (water + 30 * own - line.y) * sink ** 2;
          if (sink > 0 && sink < 1) falling.push({ x, y, key, light: 1 - 0.6 * sink });
          if (letter % 3 === 0) splash(g, { x, y: water + 30 * own }, part(away, 0.34 * own + 0.1 * scatter(letter, nth, row) + 0.48, 1.2), 30, scene.scenery.line, 0.8, key);
        }
        at += word.length;
      }
    }
    ink(g, falling, size, (light) => fade(mix(theme.colors.good, agent, 0.25 + 0.6 * light), light));
  },
});

/** The prompt stands on still water: it rises out of it, is mirrored in it, and goes down again. */
export const surface = defineAnimation<"prompt">({
  id: "downpour/surface",
  handles: "prompt",
  abstract: false,
  draw(g, { data, p, age, seconds, scene, theme, frame }) {
    const { onPanel, panel } = theme.colors;
    const shine = gleam(scene);
    const first = page(g, scene, data.text, frame.height * 0.36);
    // It stands on the horizon, unless that is too high or too low in the frame.
    const far = horizonOf(scene) - (first.y + first.h + first.size * 0.3);
    const text = Math.abs(far) < frame.height * 0.16 && first.y + far > scene.inset + 30 ? page(g, scene, data.text, frame.height * 0.36 + far) : first;
    const style = styleOf(scene, text.size);
    const line = text.y + text.h + text.size * 0.3;
    const away = easeInOut(leaving({ age, seconds }));
    const show = part(p, 0, 0.14) * (1 - away);
    shade(g, scene, { x: text.x - 60, y: text.y - 60, w: text.w + 120, h: (text.h + 60) * 1.9 }, show * 0.95);
    // Lines come up one after another, the last one first, as it is the closest to the water.
    const rise = (row: number) => easeOut(part(p, 0.03 + 0.07 * (text.lines.length - 1 - row), 0.3 + 0.07 * (text.lines.length - 1 - row))) * (1 - away);
    const block = (row: number) => (1 - rise(row)) * (line - text.y + text.size);
    g.save();
    g.beginPath();
    g.rect(0, 0, frame.width, line);
    g.clip();
    for (const [row, { text: words, x, y }] of text.lines.entries()) write(g, scene, words, x, y + block(row), style);
    g.restore();
    // The mirror image is flatter, as the water is seen from above, and it sways.
    g.save();
    g.beginPath();
    g.rect(0, line, frame.width, frame.height);
    g.clip();
    for (const [row, { text: words, x, y }] of text.lines.entries()) {
      const deep = (line - y - block(row)) * 0.72;
      if (deep < -text.size) continue;
      g.save();
      g.translate(x + Math.sin(scene.t * 1.6 + row) * 3, line + deep);
      g.transform(1, 0, Math.sin(scene.t * 1.1 + row) * 0.03, -0.72, 0, 0);
      write(g, scene, words, 0, 0, { ...style, color: mix(onPanel, scene.scenery.line, 0.5), alpha: 0.3 * (1 - clamp(deep / (text.h * 1.1))) });
      g.restore();
    }
    g.restore();
    const wide = (text.w / 2 + 70) * easeOut(part(p, 0, 0.16)) * (1 - 0.4 * away);
    const light = g.createLinearGradient(frame.width / 2 - wide, 0, frame.width / 2 + wide, 0);
    for (const [at, alpha] of [[0, 0], [0.2, 0.9], [0.8, 0.9], [1, 0]] as const) light.addColorStop(at, fade(mix(shine, panel, 0.15), alpha * show));
    g.fillStyle = light;
    g.fillRect(frame.width / 2 - wide, line - 1, wide * 2, 2);
    for (const late of [0, 0.12, 0.24]) {
      const k = part(p, 0.02 + late, 0.42 + late);
      ripple(g, { x: frame.width / 2, y: line }, (text.w / 2 + 120) * easeOut(k), 1.6 * (1 - k) * (k > 0 ? 1 : 0), fade(shine, 0.5 * (1 - k)), 0.1);
    }
  },
});

/**
 * For a prompt that is hidden: the rain falls into the shape of a few large
 * signs, which stand in the sky for a while and then pour down. All that is
 * left of them is one bright drop.
 */
export const omens = defineAnimation<"prompt">({
  id: "downpour/omens",
  handles: "prompt",
  abstract: true,
  draw(g, { data, p, age, seconds, scene, theme, frame, agent }) {
    const { good, files } = theme.colors;
    const shine = gleam(scene);
    const { width, height } = frame;
    const away = leaving({ age, seconds });
    const words = data.text.split(/\s+/).filter(Boolean).length;
    const count = clamp(Math.round(words / 4), 1, width > height ? 4 : 3);
    const big = Math.min((width * 0.8) / count / 0.56, height * (count > 2 ? 0.62 : 0.72));
    const top = Math.max(scene.inset + 30, height * 0.4 - big * 0.32);
    const water = Math.max(horizonOf(scene) + 60, height * 0.7);
    shade(g, scene, { x: width * 0.08, y: top - 40, w: width * 0.84, h: big * 0.62 + 80 }, 0.7 * part(p, 0, 0.2) * (1 - away));
    const size = big * 0.052 + 8;
    for (let nth = 0; nth < count; nth++) {
      const center: Point = { x: width / 2 + (nth - (count - 1) / 2) * big * 0.56, y: top + big * 0.31 };
      const points = outline(data.text.length * 7 + nth * 5, center, big, size * 0.66);
      const color = mix(good, files[nth % files.length] as string, 0.5);
      const signs: Sign[] = [];
      for (const [index, point] of points.entries()) {
        const own = scatter(nth, index);
        const from = 0.02 + nth * 0.05 + 0.24 * own;
        const k = easeOut(part(p, from, from + 0.16));
        const sink = part(away, 0.4 * own, 0.4 * own + 0.5);
        const y = point.y - (1 - k) * (point.y + 60) + (water + 70 * scatter(index, 3) - point.y) * sink ** 2;
        // A light runs down over them while they stand there.
        const sweep = Math.max(0, 1 - Math.abs((point.y - top) / big - (p * 2.6 - 1.1)) * 6);
        signs.push({ x: point.x, y, key: index * 7 + nth + (own > 0.7 ? Math.floor(scene.t * 2 + own * 9) : 0), light: k * (sink >= 1 ? 0 : 1) * (0.62 + 0.2 * own + 0.4 * sweep + 0.4 * sink) });
        if (index % 5 === 0) splash(g, { x: point.x, y: water + 70 * scatter(index, 3) }, part(away, 0.4 * own + 0.48, 1.1), 40, color, 0.8, index);
      }
      ink(g, signs, size, (light) => fade(mix(color, shine, clamp(light * 1.5 - 0.75)), light));
    }
    if (agent.presence < 1) bead(g, agent, 11 * part(away, 0.1, 0.5) * (1 - agent.presence), shine);
  },
});
