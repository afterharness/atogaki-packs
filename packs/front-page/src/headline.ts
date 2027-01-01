import { easeOut, fade, measure, write, type Box, type Brush, type Point, type Scene } from "@atogaki/stage";
import { Page } from "./page.js";
import { diamond, rule, stockOf } from "./paper.js";

/** The prompt as the headline of the page, and the bar below it with what was committed last. */

/** One word of a headline, with its middle at `y`. */
export interface Word extends Point {
  text: string;
  size: number;
  /** Width in pixels, or in world units for a headline on the page. */
  w: number;
}

/** The space between two lines of a headline, as a share of its size. */
const LEADING = 1.1;

/** Puts words on lines that are no longer than `room`, as indexes. */
function breakLines(words: { text: string; w: number }[], space: number, room: number): number[][] {
  const lines: number[][] = [];
  let used = Infinity;
  for (const [index, { w }] of words.entries()) {
    if (used + space + w > room) {
      lines.push([]);
      used = -space;
    }
    (lines.at(-1) as number[]).push(index);
    used += space + w;
  }
  return lines;
}

/**
 * Sets a headline: the largest size at which all of it fits in a box, centered,
 * with lines of about the same length, so that no word is left alone on the last one.
 */
export function setHeadline(g: Brush, scene: Scene, text: string, box: Box, { most, least = 12, align = "center" }: { most: number; least?: number; align?: "center" | "left" }): Word[] {
  const texts = text.split(/\s+/).filter(Boolean);
  const style = { size: 100, weight: 800, color: "#000000", font: scene.theme.fonts.display } as const;
  // Everything is measured once and scaled, as letters keep their proportions.
  const space = measure(g, scene, "n n", style) - measure(g, scene, "nn", style);
  const full = texts.map((item) => ({ text: item, w: measure(g, scene, item, style) }));
  const widest = Math.max(1, ...full.map(({ w }) => w));
  let size = most;
  let lines: number[][] = [];
  for (; size >= least; size *= 0.96) {
    lines = breakLines(full, space, (box.w / size) * 100);
    if (lines.length * size * LEADING <= box.h && (widest * size) / 100 <= box.w) break;
  }
  // The narrowest measure that still gives the same number of lines makes them even.
  let [low, high] = [widest, (box.w / size) * 100];
  for (let step = 0; step < 10 && lines.length > 1; step++) {
    const middle = (low + high) / 2;
    const tried = breakLines(full, space, middle);
    if (tried.length > lines.length) low = middle;
    else [high, lines] = [middle, tried];
  }
  const k = size / 100;
  const top = box.y + (box.h - lines.length * size * LEADING) / 2;
  return lines.flatMap((line, row) => {
    const wide = (line.reduce((sum, index) => sum + (full[index]?.w ?? 0), 0) + space * (line.length - 1)) * k;
    let x = align === "center" ? box.x + (box.w - wide) / 2 : box.x;
    return line.map((index): Word => {
      const { text: word, w } = full[index] as { text: string; w: number };
      const placed = { text: word, x, y: top + (row + 0.5) * size * LEADING, size, w: w * k };
      x += (w + space) * k;
      return placed;
    });
  });
}

/**
 * Writes one word of a headline. `nth` keeps hidden words apart. Their signs
 * stand still, unlike those of other hidden text: what is set in type or
 * printed does not change. They are drawn around the origin, as the stage picks
 * the signs of scenery by where they are, and a word may move.
 */
export function writeWord(g: Brush, scene: Scene, word: Word, nth: number, color: string, alpha = 1): void {
  const isHidden = word.text.includes("█");
  g.save();
  g.translate(word.x, word.y);
  write(g, scene, word.text, 0, 0, { size: word.size, weight: 800, color, font: scene.theme.fonts.display, alpha, line: nth, scenery: isHidden || word.size < 20 });
  g.restore();
}

/** The largest that a headline on the page gets. Short ones would shout otherwise. */
const LARGEST = 96;

/** Where the words of a prompt are once they are on the page, in world units. */
export function pressed(g: Brush, scene: Scene, page: Page, prompt: { text: string; commit?: string }): Word[] {
  return setHeadline(g, scene, prompt.text, page.sheet.headline, { most: LARGEST });
}

/** The same in screen pixels, or nothing in worlds without a page. */
export function onScreen(g: Brush, scene: Scene, prompt: { text: string; commit?: string }): Word[] | undefined {
  if (!(scene.course instanceof Page)) return undefined;
  const { camera, frame } = scene;
  return pressed(g, scene, scene.course, prompt).map((word) => ({
    ...word,
    x: (word.x - camera.x) * camera.zoom + frame.width / 2,
    y: (word.y - camera.y) * camera.zoom + frame.height / 2,
    size: word.size * camera.zoom,
    w: word.w * camera.zoom,
  }));
}

/** The headline that is printed on the page right now. */
export function headline(g: Brush, scene: Scene, page: Page): void {
  const now = page.headline(scene.t);
  if (!now || now.ink <= 0) return;
  const { ink } = stockOf(scene);
  for (const [index, word] of pressed(g, scene, page, now).entries()) writeWord(g, scene, word, index, ink, now.ink);
}

/**
 * The bar below the headline. Before the first commit it has only ornaments,
 * where a paper has its date. Then it lists the subjects of the commits, the
 * latest one first, as a paper does with late news.
 */
export function folio(g: Brush, scene: Scene, page: Page): void {
  const { folio: box } = page.sheet;
  const { ink } = stockOf(scene);
  const middle = box.y + box.h / 2;
  const laid = easeOut(page.laid(scene.t));
  if (laid <= 0) return;
  for (const y of [box.y, box.y + box.h]) rule(g, { x: box.x + (box.w / 2) * (1 - laid), y }, { x: box.x + (box.w / 2) * (1 + laid), y }, 1.4, ink);
  const commits = scene.steps.flatMap(({ step, start, end }) => (step.action === "commit" && scene.t > start + (end - start) * 0.5 ? [{ subject: step.data.subject, k: Math.min(1, (scene.t - start - (end - start) * 0.5) / 0.3) }] : [])).reverse();
  const latest = commits[0];
  const plain = latest ? 1 - latest.k : 1;
  if (!latest || commits.length === 1) {
    for (const [share, size] of [[0.5, 6], [0.25, 3], [0.75, 3]] as const) diamond(g, { x: box.x + box.w * share, y: middle }, size * laid, fade(ink, plain * 0.8));
  }
  if (!latest) return;
  const style = { size: 21, font: scene.theme.fonts.display, scenery: true } as const;
  let x = box.x + 2;
  for (const [index, { subject, k }] of commits.entries()) {
    const weight = index === 0 ? 800 : 500;
    const room = box.x + box.w - x - 28;
    let text = subject;
    while (text.length > 6 && measure(g, scene, text, { ...style, weight, color: ink }) > room) text = `${text.slice(0, -2).trimEnd()}…`;
    const wide = measure(g, scene, text, { ...style, weight, color: ink });
    if (room < 120 || wide > room) break;
    const shade = index === 0 ? ink : fade(ink, 0.66);
    diamond(g, { x: x + 9, y: middle }, 5.5 * k, shade);
    write(g, scene, text, x + 24, middle + 1, { ...style, weight, color: index === 0 ? ink : scene.scenery.line, alpha: k, line: index });
    x += wide + 54;
  }
}
