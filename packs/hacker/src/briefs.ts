import { clamp, contrast, defineAnimation, easeInOut, easeOut, fade, glyph, measure, mix, part, wrap, write, type Brush, type Scene, type Shot } from "@atogaki/stage";
import { NORTH, TURN, curve, spot } from "./dial.js";
import { faceOf, noise } from "./kit.js";
import { ASKED } from "./vault.js";

/** The prompts: what the job is. They are decoded, and then turn into the vault. */

/** How far the opening prompt has turned into the vault, from 0 to 1. It is done as the vault itself appears. */
const folding = (p: number): number => easeInOut(part(p, ASKED - 0.18, ASKED + 0.04));

const isFirst = ({ scene, age }: Shot<"prompt">): boolean => scene.t - age < 0.01;

/** How fast signs turn into others while they are not decoded yet, per second. */
const RESTLESS = 11;

/** The size of a prompt's text. The first one has the frame to itself, and later ones leave the work in view. */
function typeSize({ data, frame }: Shot<"prompt">, first: boolean): number {
  const long = data.text.length;
  return Math.round(Math.max(24, (first ? (long < 60 ? 72 : long < 130 ? 62 : long < 230 ? 48 : 36) : 28) * (frame.width > frame.height ? 1 : 0.8)));
}

/** Wraps text into as few lines as it needs, and makes them about equally long, so that no word is left alone on the last one. */
function balanced(text: string, max: number): string[] {
  const count = wrap(text, max).length;
  let room = Math.floor(max);
  while (room > 12 && wrap(text, room - 1).length === count) room--;
  return wrap(text, room);
}

/** A scale of ticks. `bend` rolls it up from a straight line into a full circle that closes at the top. */
function scale(g: Brush, center: { x: number; y: number }, long: number, bend: number, done: number, [on, off]: [string, string]): void {
  const turn = bend * TURN;
  const r = turn > 0.01 ? long / turn : 0;
  const at = (share: number, up: number) => {
    const s = (share - 0.5) * long;
    if (r === 0) return { x: center.x + s, y: center.y - up };
    return { x: center.x + Math.sin(s / r) * (r - up), y: center.y - r + Math.cos(s / r) * (r - up) };
  };
  for (const lit of [false, true]) {
    g.beginPath();
    for (let tick = 0; tick <= 120; tick++) {
      if (tick / 120 <= done !== lit) continue;
      const [a, b] = [at(tick / 120, 1), at(tick / 120, tick % 10 === 0 ? 16 : 8)];
      g.moveTo(a.x, a.y);
      g.lineTo(b.x, b.y);
    }
    g.lineWidth = 1.8;
    g.strokeStyle = lit ? on : off;
    g.stroke();
  }
  g.beginPath();
  for (let step = 0; step <= 90; step++) {
    const { x, y } = at(step / 90, 0);
    step === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
  }
  g.lineWidth = 1.4;
  g.strokeStyle = off;
  g.stroke();
}

/**
 * The prompt is there from the start, but in signs, and is decoded as it is
 * read. The scale below it then rolls up into that of the vault, with what
 * was asked for as its core.
 */
export const decode = defineAnimation<"prompt">({
  id: "hacker/decode",
  handles: "prompt",
  abstract: false,
  draw(g, shot) {
    const { data, p, out, scene, theme, frame, age } = shot;
    const { colors, fonts } = theme;
    const first = isFirst(shot);
    const wide = frame.width > frame.height;
    const size = typeSize(shot, first);
    const style = { size, color: colors.onPanel, font: fonts.display };
    const room = first ? Math.min(frame.safe.w, frame.width * (wide ? 0.62 : 0.82)) : frame.width * (wide ? 0.5 : 0.76);
    const average = measure(g, scene, data.text, style) / Math.max(1, data.text.length);
    const lines = balanced(data.text, room / average);
    const most = Math.max(first ? 620 : 340, ...lines.map((text) => measure(g, scene, text, style)));
    const row = size * 1.42;
    const head = data.commit ? row : 0;
    const high = lines.length * row + head;
    const face = faceOf(scene);
    const fold = first ? folding(p) : 0;
    const top = first ? frame.height * 0.44 - high / 2 : Math.max(44, scene.inset + 10) + 18;
    const alpha = (first ? 1 : part(p, 0, 0.12)) * (1 - out);
    if (!first) {
      g.globalAlpha = alpha;
      g.fillStyle = fade(colors.panel, 0.95);
      g.fillRect((frame.width - most) / 2 - 30, top - 18, most + 60, high + 52);
    }
    const reach = clamp((first ? 0.16 : 0) + part(p, 0, 0.42));
    const line = { x: frame.width / 2, y: top + high + (first ? 46 : 32) };
    const r = face.size * face.zoom;
    // From here on, the scale is where the vault will have it.
    const goal = { x: face.x, y: face.y + r };
    const long = most + (TURN * r - most) * fold;
    const gone = part(p, ASKED + 0.06, ASKED + 0.16);
    scale(g, { x: line.x + (goal.x - line.x) * fold, y: line.y + (goal.y - line.y) * fold }, long, fold, reach, [fade(colors.agent, 0.9 * (1 - gone) * alpha), fade(colors.mutedOnPanel, 0.5 * (1 - gone) * alpha)]);
    if (fold >= 1) return;
    const shrink = 1 - 0.96 * fold;
    g.translate(frame.width / 2 + (face.x - frame.width / 2) * fold, top + high / 2 + (face.y - top - high / 2) * fold);
    g.scale(shrink, shrink);
    g.translate(-frame.width / 2, -(top + high / 2));
    g.globalAlpha = alpha * (1 - part(fold, 0.55, 0.95));
    const left = (frame.width - most) / 2;
    if (data.commit) write(g, scene, data.commit, left, top + row / 2, { size: Math.max(22, size * 0.7), color: colors.agent, weight: 800 });
    let before = 0;
    const total = lines.reduce((sum, text) => sum + text.length, 0);
    for (const [index, text] of lines.entries()) {
      const y = top + head + (index + 0.5) * row;
      const read = clamp(reach * (total + 9) - before, 0, text.length);
      const clear = Math.floor(read);
      write(g, scene, text.slice(0, clear), left, y, style);
      for (let at = clear; at < text.length; at++) {
        const sign = text[at] as string;
        if (sign === " ") continue;
        const x = left + measure(g, scene, text.slice(0, at), style) + measure(g, scene, sign, style) / 2;
        // The ones about to be read are turning, the rest waits.
        const near = clamp(1 - (at - read) / 9);
        const key = Math.floor(noise(before + at, near > 0 ? Math.floor(age * RESTLESS + at * 0.37) : 1) * 5000);
        glyph(g, { x, y }, size * 0.86, key, fade(mix(mix(colors.panel, colors.mutedOnPanel, 0.62), colors.agent, near), 1));
      }
      before += text.length;
    }
  },
});

/**
 * The prompt as a combination: every word is a wheel that turns until it has
 * come to rest. Then the wheels close, and what is left of them is the slot in
 * the middle of the vault.
 */
export const tumblers = defineAnimation<"prompt">({
  id: "hacker/tumblers",
  handles: "prompt",
  abstract: false,
  draw(g, shot) {
    const { data, p, out, scene, theme, frame } = shot;
    const { colors } = theme;
    const first = isFirst(shot);
    const wide = frame.width > frame.height;
    const size = Math.max(22, Math.round(typeSize(shot, first) * 0.8));
    const char = size * 0.6;
    const pad = size * 0.5;
    const most = Math.min(frame.safe.w, frame.width * (first ? (wide ? 0.66 : 0.84) : wide ? 0.5 : 0.78));
    const text = data.commit ? `${data.commit} ${data.text}` : data.text;
    const words = text.split(/\s+/).filter(Boolean).flatMap((word) => wrap(word, Math.floor((most - pad * 2) / char)));
    /** Sets the words in rows of a width. */
    const fill = (room: number): { word: string; x: number; w: number; nth: number }[][] => {
      const all: ReturnType<typeof fill> = [[]];
      let x = 0;
      for (const [nth, word] of words.entries()) {
        const w = word.length * char + pad * 2;
        if (x + w > room && x > 0) {
          all.push([]);
          x = 0;
        }
        all.at(-1)?.push({ word, x, w, nth });
        x += w;
      }
      return all;
    };
    let room = most;
    while (room > 160 && fill(room - 12).length === fill(most).length) room -= 12;
    const rows = fill(room);
    const count = rows.reduce((sum, row) => sum + row.length, 0);
    const face = faceOf(scene);
    const fold = first ? folding(p) : 0;
    const shut = part(fold, 0, 0.55);
    const gather = easeInOut(part(fold, 0.35, 1));
    const high = size * 1.7;
    const gap = size * 0.36;
    const all = rows.length * (high + gap) - gap;
    const top = first ? frame.height * 0.45 - all / 2 : Math.max(46, scene.inset + 12);
    const alpha = (first ? 1 : part(p, 0, 0.12)) * (1 - out) * (1 - part(p, ASKED + 0.06, ASKED + 0.16));
    g.globalAlpha = alpha;
    for (const [index, row] of rows.entries()) {
      const last = row.at(-1);
      if (!last) continue;
      const long = last.x + last.w;
      // Each drum closes to a line, and all lines come together as the slot of the core.
      const slot = face.core * face.zoom * 0.74;
      const w = long + (slot - long) * gather;
      const h = high * (1 - shut) + 7 * shut;
      const center = { x: frame.width / 2 + (face.x - frame.width / 2) * gather, y: top + index * (high + gap) + high / 2 };
      center.y += (face.y - center.y) * gather;
      const box = { x: center.x - w / 2, y: center.y - h / 2, w, h };
      g.fillStyle = mix(mix(colors.panel, colors.mutedOnPanel, 0.1), colors.agent, 0.76 * part(shut, 0.7, 1));
      g.fillRect(box.x, box.y, box.w, box.h);
      g.fillStyle = mix(colors.panel, colors.mutedOnPanel, 0.55);
      g.fillRect(box.x, box.y, box.w, 1.5);
      g.fillRect(box.x, box.y + box.h - 1.5, box.w, 1.5);
      if (shut >= 1) continue;
      g.save();
      g.beginPath();
      g.rect(box.x, box.y, box.w, box.h);
      g.clip();
      for (const { word, x: from, w: own, nth } of row) {
        const at = frame.width / 2 - long / 2 + from;
        // A third of them has come to rest already, as the first frame is the cover.
        const start = first ? -0.26 : 0.04;
        const k = part(p, start + (nth / count) * 0.36, start + 0.14 + (nth / count) * 0.36);
        const roll = (1 - easeOut(k)) * 4;
        const rest = part(k, 0.9, 1);
        if (nth !== row[0]?.nth) {
          g.fillStyle = mix(colors.panel, colors.mutedOnPanel, 0.4);
          g.fillRect(at - 0.75, box.y + 5, 1.5, box.h - 10);
        }
        write(g, scene, word, at + pad, center.y + roll * high * 0.9 + 1, { size, color: mix(colors.agent, colors.onPanel, rest) });
        for (let turn = 1; turn <= 4; turn++) {
          const y = center.y + (roll - turn) * high * 0.9;
          if (Math.abs(y - center.y) > high) continue;
          for (let sign = 0; sign < word.length; sign++) glyph(g, { x: at + pad + (sign + 0.5) * char, y }, size * 0.86, Math.floor(noise(nth * 31 + sign, turn) * 5000), mix(colors.panel, colors.mutedOnPanel, 0.75));
        }
        const click = k >= 1 ? 1 - part(p, start + 0.14 + (nth / count) * 0.36, start + 0.24 + (nth / count) * 0.36) : 0;
        g.fillStyle = fade(colors.agent, click);
        g.fillRect(at + 2, box.y + box.h - 4, own - 4, 3);
      }
      g.restore();
    }
  },
});

/** The theme's colors that stand out from a dark panel. */
const inks = ({ theme: { colors } }: Scene): string[] => [colors.agent, colors.look, ...colors.files].filter((color) => contrast(colors.panel, color) >= 4.5);

/**
 * For abstract mode: the prompt as a cipher disk. Rings of signs turn against
 * each other, notch by notch, until they line up, and then become the rings of
 * the vault. Later prompts run around the vault as one ring of signs.
 */
export const cipher = defineAnimation<"prompt">({
  id: "hacker/cipher",
  handles: "prompt",
  abstract: true,
  draw(g, shot) {
    const { data, p, out, scene, theme, frame } = shot;
    const { colors } = theme;
    const face = faceOf(scene);
    const palette = inks(scene);
    if (!isFirst(shot)) {
      // Only over the top, as the names are on both sides.
      const count = clamp(data.text.length, 12, 29);
      const r = face.size + 34;
      const alpha = 1 - out;
      const turn = easeInOut(part(p, 0, 0.6)) - 1;
      for (let index = 0; index < count; index++) {
        const k = easeOut(part(p, (index / count) * 0.5, (index / count) * 0.5 + 0.16));
        if (k <= 0) continue;
        const a = NORTH + ((index + 0.5) / count - 0.5) * (count * 0.07) + turn * (1 - index / count) * 0.8;
        const key = Math.floor(noise(index, 3) * 5000);
        glyph(g, spot(face, r + 30 * (1 - k), a), 30 * k, key, fade(palette[key % palette.length] as string, alpha * k));
      }
      const half = count * 0.035 + 0.03;
      for (const far of [-26, 26]) curve(g, face, r + far / face.zoom, NORTH - half, NORTH + half, 1.5, fade(colors.agent, 0.7 * alpha * part(p, 0, 0.2)));
      return;
    }
    const fold = folding(p);
    const gone = part(p, ASKED - 0.02, ASKED + 0.1);
    const full = Math.min(frame.width, frame.height);
    const home = { x: frame.width / 2 + (face.x - frame.width / 2) * fold, y: frame.height * 0.44 + (face.y - frame.height * 0.44) * fold, zoom: 1 };
    const rings = [0.1, 0.165, 0.23, 0.295];
    for (const [ring, share] of rings.entries()) {
      const end = (face.locks[Math.min(ring, face.locks.length - 1)] as number) * face.zoom;
      const r = share * full + (end - share * full) * fold;
      const size = 27 + ring * 3;
      const count = Math.floor((TURN * share * full) / (size * 1.15));
      // Every ring goes on by a notch at its own beat, and the last one brings all in line.
      const beats = 5;
      const beat = p / 0.62 * beats - ring * 0.18;
      const notches = clamp(Math.floor(beat) + easeOut(part(beat % 1, 0, 0.45)), 0, beats);
      const way = (ring % 2 ? 1 : -1) * (TURN / count) * (1 + ring);
      const turn = way * (notches - beats);
      const near = part(p, 0.5, 0.62);
      for (const edge of [-1, 1]) curve(g, home, r + edge * size * 0.72 * (1 - fold), 0, TURN, 1.3, fade(colors.mutedOnPanel, 0.4 * (1 - gone)));
      for (let index = 0; index < count; index++) {
        const a = NORTH + (index / count) * TURN + turn;
        const key = Math.floor(noise(index, ring * 7 + 1) * 5000);
        const own = index === 0 ? near : 0;
        const color = mix(mix(colors.panel, palette[key % palette.length] as string, 0.45 + 0.4 * noise(key, 2)), colors.agent, own);
        const at = spot(home, r, a);
        g.save();
        g.translate(at.x, at.y);
        g.rotate(a - NORTH);
        glyph(g, { x: 0, y: 0 }, size * (1 - 0.7 * fold), key, fade(color, 1 - gone));
        g.restore();
      }
    }
    // The window in which the signs have to line up.
    const [low, high] = [0.06 * full, 0.335 * full];
    const wide = 24;
    g.beginPath();
    for (const side of [-1, 1]) {
      g.moveTo(home.x + side * wide, home.y - low);
      g.lineTo(home.x + side * wide, home.y - high);
    }
    g.lineWidth = 2;
    g.strokeStyle = fade(colors.agent, (0.4 + 0.6 * part(p, 0.5, 0.62)) * (1 - part(fold, 0, 0.5)));
    g.stroke();
  },
});
