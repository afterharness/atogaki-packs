import { clamp, defineAnimation, easeInOut, easeOut, fade, middle, mix, part, type Box, type Brush, type FileState, type Point, type Scene } from "@atogaki/stage";
import { article, line, lineAt, nameOf, onPage, pageView } from "./kit.js";
import { Page } from "./page.js";
import { noise, penned, rule, shadow, sheet, stockOf, traceHand } from "./paper.js";
import { story, traceStory, type Setting } from "./story.js";
import { barrel } from "./tools.js";

/** How editors read an article, and how they look for something on the page. */

/** How long something stays after a visit, so that quick visits flow into each other. */
const shown = (p: number, out: number): number => part(p, 0, 0.16) * (1 - part(p, 1.05, 1.5)) * (1 - out);

/** Draws lines of an article in full ink, over the grey ones. */
function darken(g: Brush, scene: Scene, set: Setting, file: FileState, from: number, to: number, alpha: number): void {
  if (to <= from) return;
  g.beginPath();
  traceStory(g, set, file.index + 11, Math.max(0, from), Math.min(to, set.filled), 0.5);
  g.fillStyle = fade(stockOf(scene).ink, alpha);
  g.fill();
}

/** A brass ruler with a slide on it: the slide goes down the column, and the lines next to it turn black. */
export const gauge = defineAnimation<"read">({
  id: "front-page/gauge",
  handles: "read",
  draw(g, { visits, scene, theme, out }) {
    const { look } = theme.colors;
    for (const { file, p } of visits) {
      const alpha = shown(p, out);
      if (p <= 0 || alpha <= 0) continue;
      const set = article(g, scene, file);
      const { box, pitch } = set;
      const top = set.columns[0]?.y ?? box.y;
      const high = box.y + box.h - top;
      g.save();
      g.globalAlpha = alpha;
      // It is laid down from the left, and taken away again.
      const ruler = { x: box.x - 25 - 26 * (1 - easeOut(part(p, 0, 0.22))), y: box.y - 8, w: 19, h: box.h + 16 };
      const k = easeInOut(part(p, 0.14, 0.98));
      const y = top + high * k;
      const row = (k * high) / pitch;
      for (let column = 0, from = 0; column < set.columns.length; from += set.columns[column]?.lines ?? 0, column++) {
        const base = from + row - ((set.columns[column]?.y ?? top) - top) / pitch;
        darken(g, scene, set, file, Math.max(from, Math.floor(base - 5)), Math.min(from + (set.columns[column]?.lines ?? 0), Math.max(from, Math.floor(base))), 0.9);
      }
      shadow(g, ruler, 7);
      barrel(g, scene, ruler, true, mix(look, "#ffffff", 0.24));
      g.beginPath();
      for (let at = 0, nth = 0; at < ruler.h; at += pitch, nth++) {
        g.moveTo(ruler.x + ruler.w, ruler.y + at);
        g.lineTo(ruler.x + ruler.w - (nth % 6 === 0 ? 12 : 6), ruler.y + at);
      }
      g.lineWidth = 1.2;
      g.strokeStyle = fade(mix(look, "#000000", 0.6), 0.9);
      g.stroke();
      const bar = { x: ruler.x - 5, y: y - 4, w: box.w + 46, h: 7 };
      shadow(g, bar, 9);
      barrel(g, scene, bar, false, mix(look, "#ffffff", 0.24));
      g.restore();
      nameOf(g, scene, file, alpha);
    }
  },
});

/** A reading glass that goes down the article, with larger lines in it. */
export const loupe = defineAnimation<"read">({
  id: "front-page/loupe",
  handles: "read",
  draw(g, { visits, scene, theme, out }) {
    const stock = stockOf(scene);
    const [dark, plain, bright] = stock.steel;
    for (const { file, p } of visits) {
      const alpha = shown(p, out);
      if (p <= 0 || alpha <= 0) continue;
      const set = article(g, scene, file);
      const { box } = set;
      const r = clamp(Math.min(box.w * 0.3, box.h * 0.4), 50, 104);
      const top = (set.columns[0]?.y ?? box.y) + r * 0.62;
      const k = easeInOut(part(p, 0.1, 1));
      const at = { x: box.x + box.w * 0.36 + Math.sin(k * Math.PI * 2) * box.w * 0.06, y: top + Math.max(0, box.y + box.h - r * 0.55 - top) * k };
      const scale = 1.9;
      g.save();
      g.globalAlpha = alpha;
      g.translate(at.x, at.y);
      const grow = 0.86 + 0.14 * easeOut(part(p, 0, 0.2));
      g.scale(grow, grow);
      // The shadow of the glass is a ring, as light falls through the lens.
      g.beginPath();
      g.arc(9, 16, r + 5, 0, Math.PI * 2);
      g.lineWidth = 15;
      g.strokeStyle = fade("#000000", 0.17);
      g.stroke();
      const lean = 0.72;
      const handle = () => {
        g.save();
        g.rotate(lean);
        g.fillStyle = fade("#000000", 0.16);
        g.fillRect(r + 18, 2, r * 1.15, 22);
        barrel(g, scene, { x: r + 6, y: -6, w: 20, h: 12 });
        barrel(g, scene, { x: r + 24, y: -10, w: r * 1.05, h: 20 }, false, mix(theme.colors.look, "#000000", 0.2));
        g.restore();
      };
      handle();
      g.beginPath();
      g.arc(0, 0, r, 0, Math.PI * 2);
      g.fillStyle = mix(stock.paper, "#ffffff", stock.isLight ? 0.55 : 0.05);
      g.fill();
      g.save();
      g.clip();
      // What is under the middle of the glass stays there, and all else moves away from it.
      const [dx, dy] = [at.x, at.y];
      g.scale(scale, scale);
      g.translate(-dx, -dy);
      g.beginPath();
      traceStory(g, set, file.index + 11, 0, set.filled, 0.46);
      g.fillStyle = stock.ink;
      g.fill();
      g.restore();
      g.beginPath();
      g.arc(0, 0, r + 3, 0, Math.PI * 2);
      g.lineWidth = 9;
      g.strokeStyle = dark;
      g.stroke();
      g.lineWidth = 5;
      g.strokeStyle = plain;
      g.stroke();
      g.beginPath();
      g.arc(0, 0, r + 3, -2.7, -1.3);
      g.lineWidth = 3;
      g.strokeStyle = bright;
      g.stroke();
      g.beginPath();
      g.arc(0, 0, r - 13, -2.6, -1.7);
      g.lineWidth = 5;
      g.lineCap = "round";
      g.strokeStyle = fade("#ffffff", stock.isLight ? 0.9 : 0.3);
      g.stroke();
      g.restore();
      nameOf(g, scene, file, alpha);
    }
  },
});

/** The article is a slip of paper that is picked up, held to the light, and put back where it was. */
export const pickUp = defineAnimation<"read">({
  id: "front-page/pick-up",
  handles: "read",
  draw(g, { visits, scene, out }) {
    const stock = stockOf(scene);
    for (const { file, p } of visits) {
      if (p <= 0 || out >= 1) continue;
      const lift = easeInOut(part(p, 0.02, 0.34)) * (1 - easeInOut(part(p, 0.86, 1.4))) * (1 - out);
      if (lift <= 0) continue;
      const set = article(g, scene, file);
      const { box } = set;
      const paper = { x: box.x - 12, y: box.y - 9, w: box.w + 24, h: box.h + 16 };
      const center = middle(paper);
      const turn = (file.index % 2 ? 1 : -1) * 0.022 * lift;
      g.save();
      // The gap that it leaves.
      g.fillStyle = mix(stock.paper, "#000000", 0.2 * lift);
      g.fillRect(paper.x, paper.y, paper.w, paper.h);
      g.translate(center.x + 10 * lift, center.y - 22 * lift);
      g.rotate(turn);
      g.scale(1 + 0.05 * lift, 1 + 0.05 * lift);
      g.translate(-center.x, -center.y);
      sheet(g, scene, paper, 26 * lift, mix(stock.paper, stock.isLight ? "#ffffff" : scene.scenery.line, 0.6 * lift * (stock.isLight ? 1 : 0.2)));
      const page = scene.course;
      if (page instanceof Page) onPage(g, scene, () => story(g, scene, page, file, stock));
      else darken(g, scene, set, file, 0, set.filled, 0.7);
      // A stripe runs down the lines that are being read.
      const at = lineAt(set, 0).y + (box.y + box.h - lineAt(set, 0).y) * part(p, 0.3, 0.95);
      g.fillStyle = fade(scene.theme.colors.look, 0.2 * lift);
      g.fillRect(paper.x, at - set.pitch * 1.6, paper.w, set.pitch * 3.2);
      g.restore();
      nameOf(g, scene, file, lift);
    }
  },
});

/** Underlines something by hand, twice, as far as `k`. */
function underline(g: Brush, { x, y, w }: Pick<Box, "x" | "y" | "w">, k: number, key: number, width: number, color: string): void {
  for (const [nth, from] of [[0, 0], [1, 0.45]] as const) {
    const long = w * (nth ? 0.72 : 1);
    g.beginPath();
    traceHand(g, Array.from({ length: 7 }, (_, index) => ({ x: x + (long * index) / 6 + nth * 8, y: y + nth * 6 + Math.sin(index * 1.1 + key) * 1.1 })), key + nth, 0.8);
    penned(g, long * 1.04, part(k, from, from + 0.55), width, color);
  }
}

/** The places that a search stands for when nobody knows which files it found: some lines all over the page. */
function guesses(g: Brush, scene: Scene, count: number): Box[] {
  const files = scene.files.filter((file) => file.born > 0.5);
  if (files.length === 0) return [];
  return Array.from({ length: Math.min(14, count) }, (_, index): Box => {
    const set = article(g, scene, files[Math.floor(((index * 0.618 + 0.3) % 1) * files.length)] as FileState);
    const row = lineAt(set, Math.floor(noise(index, 3) * Math.max(1, Math.min(set.room, 30))));
    return { x: row.x + row.w * 0.4 * noise(index, 5), y: row.y, w: row.w * (0.3 + 0.3 * noise(index, 6)), h: row.h };
  });
}

/** What the slip of a search says below the words that are looked for: only the number. */
const found = (hits: number | null, p: number, color: string) => (hits !== null && p > 0.46 ? { lines: [{ text: hits.toLocaleString("en-US"), color }] } : {});

/** The editor runs over the page with a pencil, which leaves a line behind, and underlines what it was looking for. */
export const underscore = defineAnimation<"search">({
  id: "front-page/underscore",
  handles: "search",
  draw(g, { data, visits, p, out, age, agent, scene, theme }) {
    const { look, agent: own } = theme.colors;
    const alpha = 1 - out;
    const points: Point[] = Array.from({ length: 44 }, (_, index) => scene.agentAt(agent.id, scene.t - Math.min(age, 0.9) * (index / 43)));
    for (const [index, point] of points.entries()) {
      const next = points[index + 1];
      if (next) rule(g, point, next, 2.6, fade(agent.color ?? own, 0.5 * (1 - index / 43) * alpha));
    }
    for (const { file, p: k } of visits) {
      const set = article(g, scene, file);
      if (k <= 0) continue;
      const name = { x: set.box.x - 2, y: set.box.y + set.size * 1.14, w: Math.min(set.box.w, set.name.length * set.size * 0.54) };
      g.save();
      g.globalAlpha = alpha;
      underline(g, name, part(k, 0, 0.9), file.index + 3, 3.4, look);
      g.restore();
      nameOf(g, scene, file, part(k, 0, 0.4) * alpha);
    }
    if (visits.length === 0 && data.hits) {
      for (const [index, spot] of guesses(g, scene, data.hits).entries()) underline(g, { ...spot, y: spot.y + spot.h }, part(p, 0.3 + index * 0.03, 0.5 + index * 0.03), index, 2.8, fade(look, alpha));
    }
    line(g, scene, data.query, part(p, 0, 0.35), out, { from: "/", mark: look, ...found(data.hits, p, look) });
  },
});

/** A long straightedge is pushed across the page, and a paper flag is put in wherever it meets what was looked for. */
export const flags = defineAnimation<"search">({
  id: "front-page/flags",
  handles: "search",
  draw(g, { data, visits, p, out, scene, theme }) {
    const { look } = theme.colors;
    const view = pageView(scene);
    const alpha = 1 - out;
    const k = easeInOut(part(p, 0.02, 0.74));
    const x = view.x + view.w * (0.02 + 0.95 * k);
    const flag = (at: Point, rise: number, size: number, key: number) => {
      if (rise <= 0) return;
      const [w, h] = [size * 1.25 * easeOut(rise), size * 0.72];
      g.save();
      g.translate(at.x, at.y);
      g.rotate((noise(key, 7) - 0.5) * 0.12);
      shadow(g, { x: 0, y: 0, w, h }, 5);
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(w, 0);
      g.lineTo(w - h * 0.34, h / 2);
      g.lineTo(w, h);
      g.lineTo(0, h);
      g.closePath();
      g.fillStyle = mix(look, "#ffffff", 0.12);
      g.fill();
      g.fillStyle = mix(look, "#000000", 0.35);
      g.fillRect(0, 0, size * 0.14, h);
      g.restore();
    };
    g.save();
    g.globalAlpha = alpha;
    for (const { file, p: own } of visits) {
      const set = article(g, scene, file);
      const size = clamp(set.size * 1.15, 30, 46);
      if (own > 0) flag({ x: set.box.x + set.box.w - size * 0.9, y: set.box.y + set.size * 0.1 }, part(own, 0, 0.5), size, file.index);
      if (own > 0) underline(g, { x: set.box.x, y: set.box.y + set.size * 1.14, w: Math.min(set.box.w - size, set.name.length * set.size * 0.54) }, part(own, 0.2, 0.9), file.index + 3, 3, look);
    }
    if (visits.length === 0 && data.hits) {
      for (const [index, spot] of guesses(g, scene, data.hits).entries()) flag({ x: spot.x + spot.w, y: spot.y - 6 }, x > spot.x + spot.w ? part(p, 0.2 + index * 0.02, 0.44 + index * 0.02) : 0, 26, index);
    }
    const gone = 1 - part(p, 0.78, 0.95);
    if (gone > 0) {
      g.globalAlpha = alpha * gone * part(p, 0, 0.08);
      const edge = { x: x - 13, y: Math.max(view.y - 24, scene.inset), w: 26, h: view.h + 70 };
      shadow(g, edge, 15);
      barrel(g, scene, edge, true, mix(look, "#ffffff", 0.24));
      g.beginPath();
      for (let at = 0, nth = 0; at < edge.h; at += 12, nth++) {
        g.moveTo(edge.x, edge.y + at);
        g.lineTo(edge.x + (nth % 5 === 0 ? 14 : 7), edge.y + at);
      }
      g.lineWidth = 1.2;
      g.strokeStyle = fade(mix(look, "#000000", 0.6), 0.85);
      g.stroke();
      const head = { x: x - 84, y: edge.y, w: 168, h: 28 };
      shadow(g, head, 15);
      barrel(g, scene, head, false, mix(look, "#ffffff", 0.24));
    }
    g.restore();
    for (const { file, p: own } of visits) nameOf(g, scene, file, part(own, 0, 0.4) * alpha);
    line(g, scene, data.query, part(p, 0, 0.35), out, { from: "/", mark: look, ...found(data.hits, p, look) });
  },
});
