import { clamp, defineAnimation, easeInOut, easeOut, glyph, measure, mix, part, safeBottom, wrap, write, type Brush, type Point, type Scene, type Shot } from "@atogaki/stage";
import { noise, onScreen, pop, serviceOf, veil } from "./kit.js";
import { capsule, disc, inksOf, lineColor, plate, stroke, textOn } from "./print.js";
import { ASKED } from "./service.js";
import { WIDTH } from "./shapes.js";
import { liveryOf, looseTrain } from "./trains.js";

/** Prompts: what a passenger would read before the journey. The first one has the frame to itself, and makes way for the map. */

/** Whether a prompt is the one that the film opens with. */
const isFirst = ({ scene, age }: Shot<"prompt">): boolean => scene.t - age < 0.01;

/** Room at the foot of the frame that the opening leaves for the credit. */
const FOOT = 150;

/** Where the map grows from: the interchange that trains start at. */
function origin(scene: Scene): Point {
  const service = serviceOf(scene);
  return service?.depot ? onScreen(scene, service.depot) : { x: scene.frame.width / 2, y: scene.frame.height / 2 };
}

/** How the letters of a departure board fit: the largest cells that hold all of the text. */
function cellsOf(text: string, width: number, height: number, most: number): { wide: number; high: number; columns: number; rows: string[] } {
  for (let wide = most; ; wide -= 1) {
    const [columns, high] = [Math.floor(width / wide), Math.round(wide * 1.66)];
    const rows = wrap(text, columns);
    if (rows.length * high <= height || wide <= 17) return { wide, high, columns: Math.min(columns, Math.max(14, ...rows.map((row) => row.length))), rows };
  }
}

/** Times that a flap turns before it shows its letter. */
const TURNS = 3;

/**
 * A departure board. Flap after flap turns until the prompt stands there. On
 * its way, each shows a few other letters of the same text. At the end of the
 * opening the whole board closes like one of its flaps, down to a line that
 * runs to where the map begins.
 */
export const departures = defineAnimation<"prompt">({
  id: "metro/departures",
  handles: "prompt",
  draw(g, shot) {
    const { data, p, out, scene, theme, frame } = shot;
    const { colors } = theme;
    const first = isFirst(shot);
    const isWide = frame.width > frame.height;
    const text = data.commit ? `${data.commit} ${data.text}` : data.text;
    const pad = first ? 34 : 20;
    const badge = first ? 1.5 : 1.3;
    const room = { w: Math.min(frame.safe.w, frame.width * (first ? (isWide ? 0.84 : 0.88) : isWide ? 0.62 : 0.88)) - pad * 2, h: (first ? frame.safe.h - FOOT - 130 : frame.safe.h * 0.3) - pad * 2 };
    const fit = cellsOf(text, room.w * 0.94, room.h, first ? 62 : 36);
    const { wide, high, columns, rows } = fit;
    const shown = first ? Math.max(rows.length, Math.min(4, Math.floor(room.h / high))) : rows.length;
    const box = { w: columns * wide + wide * badge + pad * 2, h: shown * high + pad * 2, x: 0, y: 0 };
    box.x = (frame.width - box.w) / 2;
    box.y = first ? frame.safe.y + (frame.safe.h - FOOT - box.h) / 2 + 20 : Math.max(44, scene.inset + 24);
    const middle = { x: frame.width / 2, y: box.y + box.h / 2 };
    const open = first ? 1 - easeInOut(part(p, ASKED - 0.02, ASKED + 0.12)) : easeOut(part(p, 0, 0.14));
    const trunk = lineColor(scene, serviceOf(scene)?.map.lines[0]?.group ?? 0, inksOf(scene));
    if (first) {
      // What is left of the closed board is a line, which runs to where the map begins.
      const run = easeInOut(part(p, ASKED + 0.08, ASKED + 0.24));
      const goal = origin(scene);
      const line = WIDTH * scene.camera.zoom;
      const at = { x: middle.x + (goal.x - middle.x) * run, y: middle.y + (goal.y - middle.y) * run };
      const long = box.w * (1 - run);
      if (open < 0.3 && run < 1) plate(g, { x: at.x - long / 2, y: at.y - line / 2, w: long, h: line }, trunk, line / 2);
    }
    if (open <= 0.01) return;
    g.save();
    g.globalAlpha *= 1 - out;
    g.translate(0, middle.y);
    g.scale(1, open);
    g.translate(0, -middle.y);
    plate(g, { x: box.x - 6, y: box.y - 6, w: box.w + 12, h: box.h + 12 }, inksOf(scene).paper, 20);
    plate(g, box, colors.panel, 15);
    const letters = [...text].filter((letter) => letter !== " ");
    const total = Math.max(1, rows.join("").length);
    const [cell, seam] = [mix(colors.panel, colors.onPanel, 0.1), mix(colors.panel, "#000000", 0.35)];
    const size = wide * 1.24;
    let order = 0;
    for (let row = 0; row < shown; row++) {
      const words = rows[row] ?? "";
      const y = box.y + pad + row * high;
      const isOn = part(p, 0.02 + (row / shown) * 0.3, 0.08 + (row / shown) * 0.3);
      const own = theme.colors.files[row % theme.colors.files.length] as string;
      plate(g, { x: box.x + pad, y: y + high * 0.2, w: wide * (badge - 0.5), h: high * 0.6 }, mix(cell, own, words ? isOn : 0.12), high * 0.12);
      for (let column = 0; column < columns; column++) {
        const letter = words[column] ?? " ";
        const x = box.x + pad + wide * (badge + column);
        const tile = { x: x + 1.5, y: y + 2, w: wide - 3, h: high - 4 };
        plate(g, tile, cell, wide * 0.09);
        if (letter !== " ") {
          const from = (first ? 0.02 : 0.08) + (order / total) * (first ? 0.34 : 0.3) + noise(row, column) * 0.03;
          const turn = part(p, from, from + 0.1) * TURNS;
          const isStill = turn >= TURNS;
          const seen = isStill ? letter : (letters[Math.floor(noise(order + 3, Math.floor(turn) + 1) * letters.length)] as string);
          if (turn > 0) write(g, scene, seen, x + wide / 2, y + high / 2, { size, weight: 800, color: data.commit && order < data.commit.length ? colors.agent : colors.onPanel, align: "center", line: order });
          if (!isStill && turn > 0) {
            // The flap on its way down: it covers the upper half first and then the lower one.
            const fall = Math.cos((turn % 1) * Math.PI);
            g.fillStyle = mix(cell, colors.onPanel, 0.16);
            g.fillRect(tile.x, fall > 0 ? y + high / 2 - (tile.h / 2) * fall : y + high / 2, tile.w, (tile.h / 2) * Math.abs(fall));
          }
        }
        g.fillStyle = seam;
        g.fillRect(tile.x, y + high / 2 - 1, tile.w, 2);
        order++;
      }
    }
    g.restore();
  },
});

interface Word {
  text: string;
  x: number;
  w: number;
  nth: number;
}

/** Breaks text into rows of words that are no wider than a limit. */
function rowsOf(g: Brush, scene: Scene, text: string, width: number, size: number): { rows: Word[][]; widest: number } {
  const style = { size, weight: 800, font: scene.theme.fonts.display, color: "#000000" } as const;
  const rows: Word[][] = [[]];
  let [x, widest] = [0, 0];
  for (const [nth, word] of text.split(/\s+/).entries()) {
    const w = measure(g, scene, word, style);
    if (x > 0 && x + w > width) {
      rows.push([]);
      x = 0;
    }
    (rows.at(-1) as Word[]).push({ text: word, x, w, nth });
    widest = Math.max(widest, x + w);
    x += w + size * 0.27;
  }
  return { rows, widest };
}

/** Sets text in the lettering of the map, as large as it fits, and in rows of about the same length. */
function setLarge(g: Brush, scene: Scene, text: string, width: number, height: number, { most, least, pitch }: { most: number; least: number; pitch: number }): { size: number; rows: Word[][] } {
  for (let size = most; ; size -= 2) {
    const { rows, widest } = rowsOf(g, scene, text, width, size);
    if ((rows.length * size * pitch > height || widest > width) && size > least) continue;
    let best = rows;
    for (let share = 0.97; share > 0.5; share -= 0.03) {
      const tighter = rowsOf(g, scene, text, width * share, size);
      if (tighter.rows.length > rows.length || tighter.widest > width * share) break;
      best = tighter.rows;
    }
    return { size, rows: best };
  }
}

/** Every row of the prompt is a line of the network, and every word a stop, which is there once the train has passed. Then the lines run out of the frame. */
export const allStops = defineAnimation<"prompt">({
  id: "metro/all-stops",
  handles: "prompt",
  draw(g, shot) {
    const { data, p, out, scene, theme, frame } = shot;
    const first = isFirst(shot);
    const isWide = frame.width > frame.height;
    const inks = inksOf(scene);
    const pitch = 1.78;
    const left = Math.max(frame.safe.x, frame.width * (isWide ? 0.12 : 0.09));
    const text = data.commit ? `${data.commit} ${data.text}` : data.text;
    const room = { w: frame.width - left * 2, h: first ? frame.safe.h - FOOT - 130 : frame.safe.h * 0.62 };
    const { size, rows } = setLarge(g, scene, text, room.w, room.h, { most: isWide ? 92 : 76, least: 26, pitch });
    const top = (safeBottom(frame, 0) - (first ? FOOT - 50 : 0) + scene.inset - rows.length * size * pitch) / 2;
    const away = first ? easeInOut(part(p, ASKED, ASKED + 0.2)) : 0;
    g.globalAlpha = 1 - out;
    if (!first) veil(g, scene, 0.93 * part(p, 0, 0.14));
    const width = clamp(size * 0.17, 7, 15);
    for (const [index, words] of rows.entries()) {
      const y = top + (index + 0.42) * size * pitch;
      const rail = y + size * 0.74;
      const last = words.at(-1) as Word;
      const end = left + last.x + last.w + size * 0.5;
      const from = (index / rows.length) * 0.2;
      // They come in at full speed and brake at the end of their row.
      const head = -60 + (end + 60) * easeOut(part(p, from, from + 0.32));
      const color = lineColor(scene, index, inks);
      const start = -160 + (frame.width + 400) * away;
      const front = head + (frame.width + 400) * easeInOut(part(p, ASKED - 0.03, ASKED + 0.15)) * (first ? 1 : 0);
      if (front > start) stroke(g, [{ x: start, y: rail }, { x: front, y: rail }], width, color);
      for (const word of words) {
        const middle = left + word.x + word.w / 2;
        const there = part(head, middle - 30, middle + 50);
        if (there <= 0) continue;
        const gone = part(start, middle - 120, middle + 20);
        const alpha = there * (1 - gone);
        write(g, scene, word.text, left + word.x, y + (1 - easeOut(there)) * size * 0.24, { size, weight: 800, font: theme.fonts.display, color: inks.ink, alpha, line: word.nth });
        const r = width * 0.92 * pop(there) * (1 - gone);
        if (r > 2) capsule(g, { x: middle - r, y: rail - r, w: r * 2, h: r * 2 }, mix(inks.paper, "#ffffff", 0.6), inks.ink, width * 0.26);
      }
      const livery = liveryOf(scene, { id: "main" });
      if (front > -100 && front < frame.width + 200) looseTrain(g, scene, { x: front, y: rail }, 0, width / 9.5, livery);
    }
  },
});

/** A ticket for what nobody may read: signs are printed on it, it is punched, and the stub is torn off. */
export const ticket = defineAnimation<"prompt">({
  id: "metro/ticket",
  handles: "prompt",
  abstract: true,
  draw(g, shot) {
    const { data, p, out, scene, theme, frame } = shot;
    const { colors } = theme;
    const first = isFirst(shot);
    const isWide = frame.width > frame.height;
    const inks = inksOf(scene);
    const [w, h] = [Math.min(frame.safe.w, frame.width * (isWide ? 0.64 : 0.9)), frame.safe.h * (isWide ? 0.5 : 0.42)];
    const come = easeOut(part(p, 0, 0.16));
    const gone = first ? easeInOut(part(p, ASKED, ASKED + 0.2)) : 0;
    const torn = easeInOut(part(p, 0.6, 0.72));
    const x = (frame.width - w) / 2;
    const y = (safeBottom(frame, 0) - (first ? 100 : 0) + scene.inset - h) / 2 + (1 - come) * (frame.height * 0.7) - gone * frame.height;
    const stub = w * 0.24;
    const dark = colors.panel;
    g.globalAlpha = 1 - out;
    if (!first) veil(g, scene, 0.9 * part(p, 0, 0.14));
    /** A part of the ticket, with round bites out of the edge it is torn along. */
    const sheet = (box: { x: number; y: number; w: number; h: number }, side: -1 | 1) => {
      plate(g, { x: box.x - 6, y: box.y - 6, w: box.w + 12, h: box.h + 12 }, inks.paper, 28);
      plate(g, box, colors.agent, 22);
      const edge = side > 0 ? box.x + box.w : box.x;
      for (const at of [box.y, box.y + box.h]) disc(g, { x: edge, y: at }, 24, inks.paper);
      stroke(g, [{ x: edge, y: box.y + 32 }, { x: edge, y: box.y + box.h - 30 }], 5, inks.paper, { dash: [13, 11] });
    };
    const main = { x, y, w: w - stub, h };
    const rest = { x: x + w - stub + torn * 34, y: y + torn * 16, w: stub, h };
    sheet(main, 1);
    sheet(rest, -1);
    const pad = h * 0.13;
    const { size, rows } = setLarge(g, scene, data.text, main.w - pad * 2, h * 0.62, { most: 62, least: 24, pitch: 1.5 });
    for (const [index, words] of rows.entries()) {
      for (const word of words) {
        const k = part(p, 0.12 + (word.nth % 40) * 0.008, 0.2 + (word.nth % 40) * 0.008);
        write(g, scene, word.text, main.x + pad + word.x, y + pad + (index + 0.6) * size * 1.5, { size, weight: 800, font: theme.fonts.display, color: dark, alpha: k, line: word.nth });
      }
    }
    // A strip of bars, as wide as the words are long, and one large sign on the stub.
    let at = main.x + pad;
    for (const [index, word] of data.text.split(" ").slice(0, 24).entries()) {
      const wide = 3 + (word.length % 5) * 2.4;
      if (at > main.x + main.w - pad - wide) break;
      g.fillStyle = mix(colors.agent, dark, part(p, 0.2 + index * 0.008, 0.28 + index * 0.008));
      g.fillRect(at, y + h - pad * 1.5, wide, pad * 0.8);
      at += wide + 9;
    }
    const mark = { x: rest.x + rest.w * 0.52, y: rest.y + h * 0.36 };
    plate(g, { x: mark.x - h * 0.16, y: mark.y - h * 0.16, w: h * 0.32, h: h * 0.32 }, dark, h * 0.05);
    glyph(g, mark, h * 0.36, data.text.length, mix(dark, textOn(dark), part(p, 0.2, 0.3)));
    for (let hole = 0; hole < 3; hole++) {
      const k = part(p, 0.42 + hole * 0.05, 0.45 + hole * 0.05);
      if (k > 0) disc(g, { x: rest.x + rest.w * (0.27 + hole * 0.25), y: rest.y + h * 0.76 }, 17 * pop(k), inks.paper);
      const fall = part(p, 0.44 + hole * 0.05, 0.62 + hole * 0.05);
      if (fall > 0 && fall < 1) disc(g, { x: rest.x + rest.w * (0.27 + hole * 0.25) + 50 * fall * (hole - 0.6), y: rest.y + h * 0.76 + 420 * fall * fall }, 17, mix(colors.agent, dark, 0.15));
    }
  },
});
