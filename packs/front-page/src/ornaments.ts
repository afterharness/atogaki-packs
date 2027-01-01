import { clamp, defineAnimation, easeInOut, easeOut, fade, glyph, mix, part, type Box, type Point, type Shot } from "@atogaki/stage";
import { setWork } from "./kit.js";
import { diamond, noise, shadow, stockOf } from "./paper.js";
import type { Setting } from "./story.js";
import { barrel, sort } from "./tools.js";

/**
 * Edits for hidden text. There is nothing to read, so the change is shown as
 * work with type: the more lines are added or removed, the more pieces move.
 */

/** A grid of places for single pieces of type in the text of an article. */
function cells(set: Setting, most: number): { at: Point; w: number; h: number }[] {
  const { x, w } = set.box;
  const top = set.columns[0]?.y ?? set.box.y;
  const high = Math.max(40, set.box.y + set.box.h - top);
  const size = clamp(Math.sqrt((w * high) / Math.max(12, most) / 1.25), 20, 40);
  const [columns, rows] = [Math.max(3, Math.floor(w / size)), Math.max(1, Math.floor(high / (size * 1.25)))];
  const cell = { w: w / columns, h: high / rows };
  return Array.from({ length: columns * rows }, (_, nth) => ({ at: { x: x + ((nth % columns) + 0.5) * cell.w, y: top + (Math.floor(nth / columns) + 0.5) * cell.h }, w: cell.w - 2, h: cell.h - 2 }));
}

/** How many pieces stand for a number of lines. Grows ever slower, so that it stays a handful. */
const pieces = (lines: number, most: number): number => Math.min(most, Math.ceil(5 + 2.6 * Math.sqrt(lines)));

const inkOf = ({ theme, scene }: Shot<"edit">, group: number, nth: number): string =>
  noise(nth, 77) < 0.24 ? mix(theme.colors.files[group % theme.colors.files.length] as string, stockOf(scene).ink, 0.1) : stockOf(scene).ink;

/** The article becomes a form of metal: a frame closes around it, old pieces jump out, and new ones drop into the rows. */
export const forme = defineAnimation<"edit">({
  id: "front-page/forme",
  handles: "edit",
  abstract: true,
  draw(g, shot) {
    const { p, data, scene, theme } = shot;
    setWork(g, shot, (set, file) => {
      const stock = stockOf(scene);
      const come = easeOut(part(p, 0, 0.14));
      const gone = part(p, 0.86, 0.98);
      const all = cells(set, pieces(data.added, 60));
      const count = all.length;
      const { x, y, w, h } = set.box;
      const top = set.columns[0]?.y ?? y;
      const bed = { x: x - 5, y: top - 7, w: w + 10, h: y + h - top + 12 };
      const rim = 11;
      const open = 14 * (1 - easeInOut(part(p, 0.7, 0.84)));
      g.globalAlpha *= come * (1 - gone);
      shadow(g, { x: bed.x - rim, y: bed.y - rim, w: bed.w + rim * 2, h: bed.h + rim * 2 }, 13);
      g.fillStyle = mix(stock.steel[0], "#000000", 0.45);
      g.fillRect(bed.x - rim, bed.y - rim, bed.w + rim * 2, bed.h + rim * 2);
      for (const side of [bed.y - rim, bed.y + bed.h]) barrel(g, scene, { x: bed.x - rim, y: side, w: bed.w + rim * 2, h: rim });
      for (const side of [bed.x - rim, bed.x + bed.w]) barrel(g, scene, { x: side, y: bed.y - rim, w: rim, h: bed.h + rim * 2 }, true);
      for (const [nth, { at, w: wide, h: high }] of all.entries()) {
        const k = part(p, 0.12 + (nth / count) * 0.48, 0.24 + (nth / count) * 0.48);
        if (k <= 0) continue;
        const fall = (1 - easeOut(k)) ** 1.4;
        g.save();
        g.globalAlpha *= Math.min(1, k * 3);
        g.translate(at.x + fall * 60 * (noise(nth, 1) - 0.5), at.y - fall * 120);
        g.rotate(fall * 1.3 * (noise(nth, 2) - 0.5));
        sort(g, scene, { x: -wide / 2, y: -high / 2, w: wide, h: high }, 3 + fall * 24);
        glyph(g, { x: 0, y: 0 }, Math.min(wide * 1.5, high * 0.95), nth * 7 + file.index, inkOf(shot, file.group, nth));
        g.restore();
      }
      // Wedges at the sides hold everything together once it is complete.
      for (const side of [-1, 1]) for (const share of [0.3, 0.7]) {
        const wedge = { x: (side < 0 ? bed.x - rim - 9 - open : bed.x + bed.w + rim - 9 + open), y: bed.y + bed.h * share - 15, w: 18, h: 30 };
        shadow(g, wedge, 5);
        barrel(g, scene, wedge, true, mix(theme.colors.look, "#ffffff", 0.2));
      }
      const out = Math.min(7, data.removed);
      for (let nth = 0; nth < out; nth++) {
        const k = part(p, 0.06 + nth * 0.03, 0.4 + nth * 0.03);
        if (k <= 0 || k >= 1) continue;
        const from = (all[(nth * 5 + 2) % all.length] as { at: Point }).at;
        const way = nth % 2 ? 1 : -1;
        g.save();
        g.globalAlpha *= 1 - k ** 3;
        g.translate(from.x + way * (w * 0.5 + 90) * easeOut(k), from.y - Math.sin(k * Math.PI) * 90 + 120 * k * k);
        g.rotate(way * k * 3);
        sort(g, scene, { x: -12, y: -17, w: 24, h: 34 }, 14);
        glyph(g, { x: 0, y: 0 }, 32, nth * 11 + 4, theme.colors.bad);
        g.restore();
      }
    });
  },
});

/** A border of ornaments grows around the article, from the middle of its head to both sides, until it meets at the foot. */
export const border = defineAnimation<"edit">({
  id: "front-page/border",
  handles: "edit",
  abstract: true,
  draw(g, shot) {
    const { p, data, scene, theme } = shot;
    setWork(g, shot, (set, file) => {
      const stock = stockOf(scene);
      const gone = part(p, 0.88, 1);
      const around = (size: number): Box => ({ x: set.box.x - size * 0.72, y: set.box.y - size * 0.72, w: set.box.w + size * 1.44, h: set.box.h + size * 1.44 });
      const size = clamp(48 - 3.4 * Math.log2(1 + data.added), 24, 40);
      const box = around(size);
      const [wide, high] = [Math.max(3, Math.round(box.w / size / 2) * 2 + 1), Math.max(3, Math.round(box.h / size))];
      const step = { x: box.w / wide, y: box.h / high };
      // One half of the way around, as columns and rows from the middle of the head.
      const half = (wide - 1) / 2;
      const places = [
        ...Array.from({ length: half + 1 }, (_, nth) => ({ x: nth, y: 0 })),
        ...Array.from({ length: high - 1 }, (_, nth) => ({ x: half, y: nth + 1 })),
        ...Array.from({ length: half }, (_, nth) => ({ x: half - 1 - nth, y: high - 1 })),
      ];
      const own = theme.colors.files[file.group % theme.colors.files.length] as string;
      const pressed = part(p, 0.7, 0.8);
      g.globalAlpha *= 1 - gone;
      for (const [nth, { x, y }] of places.entries()) {
        const k = easeOut(part(p, 0.04 + (nth / places.length) * 0.56, 0.16 + (nth / places.length) * 0.56));
        if (k <= 0) continue;
        for (const side of x === 0 ? [1] : [-1, 1]) {
          const at = { x: box.x + box.w / 2 + side * x * step.x, y: box.y + (y + 0.5) * step.y };
          g.save();
          g.globalAlpha *= k;
          g.translate(at.x, at.y);
          const grow = 1.5 - 0.5 * k;
          g.scale(side * grow, grow);
          const tile = { x: -step.x / 2 + 0.5, y: -step.y / 2 + 0.5, w: step.x - 1, h: step.y - 1 };
          if (pressed < 1) {
            g.save();
            g.globalAlpha *= 1 - pressed;
            sort(g, scene, tile, 3 + 10 * (1 - k));
            g.restore();
          }
          if (pressed > 0) {
            g.fillStyle = fade(stock.paper, pressed);
            g.fillRect(tile.x - 0.5, tile.y - 0.5, tile.w + 1, tile.h + 1);
          }
          if (nth % 3 === 1) {
            diamond(g, { x: 0, y: 0 }, size * 0.27, mix(own, stock.ink, 0.15));
            diamond(g, { x: 0, y: 0 }, size * 0.11, stock.paper);
          } else glyph(g, { x: 0, y: 0 }, size * 1.02, (nth % 3) * 5 + file.index * 3, stock.ink);
          g.restore();
        }
      }
    });
  },
});

/** Type that was dropped lies all over the article. Piece by piece it is put back in order, and what is not needed is swept away. */
export const pied = defineAnimation<"edit">({
  id: "front-page/pied",
  handles: "edit",
  abstract: true,
  draw(g, shot) {
    const { p, data, scene, theme } = shot;
    setWork(g, shot, (set, file) => {
      const all = cells(set, pieces(data.added, 54));
      const count = all.length;
      const extra = Math.min(12, data.removed);
      const come = part(p, 0, 0.1);
      const gone = part(p, 0.86, 1);
      const { x, y, w, h } = set.box;
      const spread = (nth: number): Point & { turn: number } => ({ x: x + w * (1.5 * noise(nth, 21) - 0.25), y: y + h * (1.2 * noise(nth, 22) - 0.1), turn: (noise(nth, 23) - 0.5) * 5 });
      g.globalAlpha *= 1 - gone;
      for (let nth = count; nth < count + extra; nth++) {
        const k = easeInOut(part(p, 0.2 + (nth - count) * 0.02, 0.6 + (nth - count) * 0.02));
        const from = spread(nth);
        g.save();
        g.globalAlpha *= come * (1 - k);
        g.translate(from.x, from.y + 170 * k);
        g.rotate(from.turn + 2 * k);
        sort(g, scene, { x: -11, y: -16, w: 22, h: 32 }, 5);
        glyph(g, { x: 0, y: 0 }, 30, nth * 13 + 2, theme.colors.bad);
        g.restore();
      }
      for (let nth = 0; nth < count; nth++) {
        const { at, w: wide, h: high } = all[nth] as { at: Point; w: number; h: number };
        const from = spread(nth);
        const k = easeInOut(part(p, 0.14 + (nth / count) * 0.4, 0.42 + (nth / count) * 0.4));
        const up = Math.sin(k * Math.PI);
        g.save();
        g.globalAlpha *= come;
        g.translate(from.x + (at.x - from.x) * k, from.y + (at.y - from.y) * k - up * 36);
        g.rotate(from.turn * (1 - k));
        const scale = 1 + 0.16 * up;
        g.scale(scale, scale);
        sort(g, scene, { x: -wide / 2, y: -high / 2, w: wide, h: high }, 4 + 16 * up);
        glyph(g, { x: 0, y: 0 }, Math.min(wide * 1.5, high * 0.95), nth * 7 + file.index, inkOf(shot, file.group, nth));
        g.restore();
      }
    });
  },
});
