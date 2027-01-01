import { clamp, defineAnimation, easeInOut, easeOut, fade, glyph, measure, mix, part, write, type Box, type Brush, type Scene, type Shot } from "@atogaki/stage";
import { onScreen, setHeadline, writeWord, type Word } from "./headline.js";
import { pageView, slip } from "./kit.js";
import { ASKED, LANDED, Page } from "./page.js";
import { diamond, noise, shadow, stockOf, swelledRule } from "./paper.js";
import { barrel, sort } from "./tools.js";

/** The prompts: three ways to set a headline. */

/** A headline while it is set, and where its words go afterwards. */
interface Setup {
  /** Whether it is the opening, which has the whole page to itself. */
  first: boolean;
  words: Word[];
  /** Its space on the screen. */
  box: Box;
  /** How far it is on its way to its place on the page, from 0 to 1. */
  away: number;
  alpha: number;
  ink: string;
}

/**
 * Sets the text of a prompt. The opening one is as large as the frame allows,
 * and moves to the head of the page once it has been read. Later ones are set
 * in that place right away, so that the page below stays in view. In worlds
 * that have no page, they lie on a slip of paper.
 */
function setUp(g: Brush, shot: Shot<"prompt">): Setup {
  const { scene, data, p, out, age, frame, theme } = shot;
  const first = scene.t - age < 0.01;
  const isWide = frame.width > frame.height;
  const target = onScreen(g, scene, data);
  const stock = stockOf(scene);
  const view = pageView(scene);
  const large: Box = first
    ? { x: view.x + view.w * 0.08, y: view.y + view.h * 0.17, w: view.w * 0.84, h: view.h * 0.62 }
    : { x: frame.width * 0.16, y: Math.max(60, scene.inset + 20), w: frame.width * 0.68, h: 190 };
  const away = first ? easeInOut(part(p, ASKED, LANDED)) : target ? 1 : 0;
  // What is printed on the page from here on is drawn by the world. So is the headline before, which has to be gone first.
  const alpha = scene.course instanceof Page ? (p < LANDED ? (first ? 1 : part(age, 0.14, 0.3)) : 0) : first ? 1 - away : 1 - out;
  const own = setHeadline(g, scene, data.text, large, { most: first ? (isWide ? 158 : 116) : 76, least: 22 });
  // Words leave one after another, from the first to the last, so that none runs into one that is still on its way.
  const leaves = (index: number) => (first ? ASKED + (LANDED - ASKED) * 0.5 * (index / Math.max(1, own.length - 1)) : 0);
  const words = target ? own.map((word, index): Word => blend(word, target[index] ?? word, first ? easeInOut(part(p, leaves(index), leaves(index) + (LANDED - ASKED) * 0.5)) : 1)) : own;
  const ink = target || first ? stock.ink : theme.colors.onPanel;
  const box = bounds(words, large);
  if (!first && !target && alpha > 0) {
    g.save();
    g.globalAlpha *= alpha * part(p, 0, 0.1);
    slip(g, scene, { x: box.x - 50, y: box.y - 36, w: box.w + 100, h: box.h + 72 }, 14);
    g.restore();
  }
  return { first, words, box, away: first ? away : 0, alpha, ink };
}

const blend = (a: Word, b: Word, k: number): Word => ({ text: a.text, x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, size: a.size + (b.size - a.size) * k, w: a.w + (b.w - a.w) * k });

/** The space that words take up. */
function bounds(words: Word[], fallback: Box): Box {
  if (words.length === 0) return fallback;
  const [x, y] = [Math.min(...words.map((word) => word.x)), Math.min(...words.map((word) => word.y - word.size * 0.55))];
  return { x, y, w: Math.max(...words.map((word) => word.x + word.w)) - x, h: Math.max(...words.map((word) => word.y + word.size * 0.55)) - y };
}

/** The ornaments around the opening, and the short name of the commit, if the session has one. They leave before the headline does. */
function frameOf(g: Brush, { scene, data, theme, p }: Shot<"prompt">, { first, box, ink, alpha }: Setup): void {
  const gone = 1 - part(p, ASKED - 0.06, ASKED + 0.06);
  if (!first || gone <= 0 || alpha <= 0) return;
  const middle = box.x + box.w / 2;
  const wide = Math.min(box.w, 420);
  const color = fade(ink, gone);
  swelledRule(g, { x: middle, y: box.y + box.h + 52 }, wide, 5, color);
  diamond(g, { x: middle, y: box.y + box.h + 52 }, 8, color);
  if (data.commit) write(g, scene, data.commit, middle, box.y - 46, { size: 28, color: theme.colors.agent, weight: 800, align: "center", alpha: gone });
}

/** A letter of a headline, with its own place in its word. */
interface Letter {
  text: string;
  x: number;
  y: number;
  w: number;
  size: number;
  nth: number;
}

/** Takes words apart into letters. They keep the places that they have in the word, so nothing moves when it is whole again. */
function lettersOf(g: Brush, scene: Scene, words: Word[]): Letter[] {
  let nth = 0;
  return words.flatMap((word) => {
    const style = { size: word.size, weight: 800, color: "#000000", font: scene.theme.fonts.display } as const;
    const letters = [...word.text];
    let before = 0;
    return letters.map((text, index): Letter => {
      const to = index === letters.length - 1 ? word.w : measure(g, scene, letters.slice(0, index + 1).join(""), style);
      const letter = { text, x: word.x + before, y: word.y, w: to - before, size: word.size, nth: nth++ };
      before = to;
      return letter;
    });
  });
}

/**
 * The headline in metal type: it is sketched in pencil first, and then one
 * piece of type after another drops onto its letter. When the line is full, it
 * is printed, and only the ink stays.
 */
export const typeset = defineAnimation<"prompt">({
  id: "front-page/typeset",
  handles: "prompt",
  abstract: false,
  draw(g, shot) {
    const { scene, p } = shot;
    const setup = setUp(g, shot);
    const { words, alpha, ink, first } = setup;
    if (alpha <= 0) return;
    g.globalAlpha = alpha;
    const stock = stockOf(scene);
    const end = first ? 0.46 : 0.6;
    const printed = part(p, end + 0.02, end + 0.14);
    if (p > end + 0.14) {
      for (const [index, word] of words.entries()) writeWord(g, scene, word, index, ink);
    } else {
      const letters = lettersOf(g, scene, words);
      // Some of it is set at once, as the first frame is the cover.
      const done = letters.length * (first ? 0.16 + 0.84 * part(p, 0, end) : part(p, 0.04, end));
      const style = { weight: 800, font: scene.theme.fonts.display } as const;
      for (const [index, word] of words.entries()) writeWord(g, scene, word, index, mix(stock.paper, stock.ink, 0.26));
      for (const { text, x, y, w, size, nth } of letters) {
        const k = part(done, nth, nth + 3.2);
        if (k <= 0) continue;
        const fall = (1 - easeOut(k)) * size * 0.5;
        const box = { x: x + 0.5, y: y - size * 0.55 - fall, w: w - 1, h: size * 1.08 };
        g.save();
        if (k < 1) {
          g.translate(box.x + w / 2, box.y + size / 2);
          g.rotate((noise(nth, 4) - 0.5) * 0.3 * (1 - k));
          g.translate(-box.x - w / 2, -box.y - size / 2);
        }
        g.globalAlpha = alpha * Math.min(1, k * 3) * (1 - printed);
        sort(g, scene, box, 3 + (1 - k) * 12);
        g.globalAlpha = alpha * Math.min(1, k * 3);
        write(g, scene, text, x, y - fall, { ...style, size, color: mix(ink, stock.steel[0], 0.12 * (1 - printed)), line: nth });
        g.restore();
      }
    }
    frameOf(g, shot, setup);
  },
});

/** The headline is pressed into the page without ink, and a roller that runs over it leaves it black. */
export const roller = defineAnimation<"prompt">({
  id: "front-page/roller",
  handles: "prompt",
  draw(g, shot) {
    const { scene, p, frame } = shot;
    const setup = setUp(g, shot);
    const { words, alpha, ink, first, box } = setup;
    if (alpha <= 0) return;
    g.globalAlpha = alpha;
    const stock = stockOf(scene);
    const k = easeInOut(part(p, first ? 0 : 0.08, first ? 0.5 : 0.72));
    const thick = clamp(box.h * 0.2, 46, 84);
    // It starts a little way in, so that the cover shows what it does.
    const from = first ? box.x + box.w * 0.14 : box.x - thick;
    const x = from + (Math.max(box.x + box.w + 60, first ? frame.width + thick : 0) - from) * k;
    const isDone = x > box.x + box.w + thick;
    for (const [index, word] of words.entries()) {
      // Each word is pale ahead of the roller, and black behind it.
      if (x > word.x + word.w) writeWord(g, scene, word, index, ink);
      else {
        writeWord(g, scene, word, index, mix(stock.paper, stock.ink, 0.24));
        if (x < word.x) continue;
        g.save();
        g.beginPath();
        g.rect(word.x - 10, word.y - word.size, x - word.x + 10, word.size * 2);
        g.clip();
        writeWord(g, scene, word, index, ink);
        g.restore();
      }
    }
    frameOf(g, shot, setup);
    if (isDone || k >= 1) return;
    const high = box.h + 44;
    const body = { x: x - thick / 2, y: box.y - 22, w: thick, h: high };
    shadow(g, body, 20);
    barrel(g, scene, body, true, mix(stock.ink, stock.steel[0], 0.3));
    // The fork that holds it, and its handle.
    const [dark, plain] = stock.steel;
    g.fillStyle = plain;
    for (const y of [body.y - 12, body.y + body.h]) g.fillRect(x - 9, y, 18, 12);
    g.fillStyle = dark;
    for (const y of [body.y - 12, body.y + body.h + 8]) g.fillRect(x - 5, y, thick * 0.9, 5);
    g.fillRect(x + thick * 0.9 - 10, body.y - 12, 6, high + 25);
    const grip = { x: x + thick * 0.9 - 4, y: body.y + high / 2 - 15, w: thick * 1.5, h: 30 };
    shadow(g, grip, 12);
    barrel(g, scene, grip, false, scene.theme.colors.look);
  },
});

/**
 * For hidden text: a case of type stands below the headline, and its signs fly
 * up into the lines. There is nothing to read, so it shows that it is written.
 */
export const typecase = defineAnimation<"prompt">({
  id: "front-page/typecase",
  handles: "prompt",
  abstract: true,
  draw(g, shot) {
    const { scene, p, theme, frame } = shot;
    const setup = setUp(g, shot);
    const { words, alpha, ink, first, box } = setup;
    if (alpha <= 0) return;
    g.globalAlpha = alpha;
    const stock = stockOf(scene);
    const colors = theme.colors.files;
    const [columns, rows] = [frame.width > frame.height ? 16 : 11, 3];
    const cell = Math.min(64, (box.w * 0.9) / columns);
    const stay = first ? 1 - easeInOut(part(p, 0.5, 0.64)) : 1 - part(p, 0.6, 0.75);
    const rest = first ? box.y + box.h + 96 : box.y + box.h + 130;
    const tray = { x: box.x + (box.w - columns * cell) / 2, y: rest + (1 - stay) * 160, w: columns * cell, h: rows * cell };
    const signs = words.flatMap((word, index) => Array.from({ length: Math.min(9, word.text.length) }, (_, nth) => ({ word, index, nth, of: Math.min(9, word.text.length) })));
    const done = (signs.length + 6) * (first ? 0.3 + 0.7 * part(p, 0, 0.5) : part(p, 0.05, 0.7));
    if (stay > 0) {
      g.save();
      g.globalAlpha = alpha * stay;
      shadow(g, { x: tray.x - 10, y: tray.y - 10, w: tray.w + 20, h: tray.h + 20 }, 16);
      g.fillStyle = mix(stock.ink, theme.colors.look, 0.28);
      g.fillRect(tray.x - 10, tray.y - 10, tray.w + 20, tray.h + 20);
      for (let at = 0; at < columns * rows; at++) {
        const room = { x: tray.x + (at % columns) * cell + 3, y: tray.y + Math.floor(at / columns) * cell + 3, w: cell - 6, h: cell - 6 };
        g.fillStyle = mix(stock.ink, "#000000", 0.35);
        g.fillRect(room.x, room.y, room.w, room.h);
        sort(g, scene, { x: room.x + 6, y: room.y + 6, w: room.w - 12, h: room.h - 12 }, 2);
        glyph(g, { x: room.x + room.w / 2, y: room.y + room.h / 2 }, cell * 0.56, at * 5 + 3, stock.ink);
      }
      g.restore();
    }
    for (const [index, word] of words.entries()) {
      const last = signs.findLastIndex((item) => item.index === index);
      const k = part(done, last + 1, last + 4);
      writeWord(g, scene, word, index, mix(stock.paper, ink, 0.24));
      if (k > 0) writeWord(g, scene, word, index, ink, k);
    }
    for (const [index, { word, nth, of }] of signs.entries()) {
      const k = part(done, index - 5, index + 1);
      const gone = part(done, index + 3, index + 6);
      if (k <= 0 || gone >= 1) continue;
      const slot = Math.floor(noise(index, 8) * columns * rows);
      const from = { x: tray.x + ((slot % columns) + 0.5) * cell, y: tray.y + (Math.floor(slot / columns) + 0.5) * cell };
      const to = { x: word.x + (word.w * (nth + 0.5)) / of, y: word.y };
      const way = easeInOut(k);
      const at = { x: from.x + (to.x - from.x) * way, y: from.y + (to.y - from.y) * way - Math.sin(way * Math.PI) * 40 };
      const size = cell * 0.7 + (word.size * 0.95 - cell * 0.7) * way;
      g.globalAlpha = alpha * (1 - gone);
      sort(g, scene, { x: at.x - size * 0.3, y: at.y - size * 0.5, w: size * 0.6, h: size }, 4 + 16 * Math.sin(way * Math.PI));
      glyph(g, at, size * 0.9, slot * 5 + 3, mix(stock.ink, colors[index % colors.length] as string, 0.5 * (1 - way)));
    }
    g.globalAlpha = alpha;
    frameOf(g, shot, setup);
  },
});
