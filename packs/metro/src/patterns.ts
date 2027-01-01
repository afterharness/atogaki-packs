import { clamp, defineAnimation, easeInOut, easeOut, glyph, mix, part, pulse, safeBottom, type Box, type Brush, type FileState, type Point, type Shot } from "@atogaki/stage";
import { rounded, Track } from "./geometry.js";
import { colorOf, corner, isShared, noise, pop, sign, stopOf, summary, veil } from "./kit.js";
import { capsule, disc, inksOf, lineColor, plate, stroke, textOn } from "./print.js";
import { liveryOf, train } from "./trains.js";

/** Edits that nobody may read. Only how much was added and removed is known, and that is made into patterns. */

/** A whole number that grows slowly with a count: twice as many lines are one more. */
const steps = (lines: number, least: number, most: number): number => clamp(Math.round(Math.log2(1 + lines)), lines > 0 ? least : 0, most);

/** Where a pattern goes, and how strongly the map steps back behind it. */
interface Place extends Box {
  isSmall: boolean;
}

/**
 * Makes room for a pattern: the whole frame, or a plate next to the station
 * while others are at work too. The size of the change is on a sign below.
 */
function room(g: Brush, { visits, data, p, out, scene, frame }: Shot<"edit">, file: FileState, depth: number): Place {
  const isSmall = isShared(scene);
  const alpha = part(p, 0.04, 0.16);
  const words = visits.length > 0 ? summary(file.path, data) : "";
  g.globalAlpha = 1 - out;
  if (!isSmall) {
    veil(g, scene, depth * part(p, 0, 0.14));
    sign(g, scene, words, { x: frame.width / 2, y: safeBottom(frame, 0) - 84 }, { size: 34, alpha });
    return { x: 0, y: scene.inset, w: frame.width, h: safeBottom(frame, 0) - 130 - scene.inset, isSmall };
  }
  const box = corner(scene, file);
  const inks = inksOf(scene);
  // On the side away from the station, which has a sign of its own.
  const isAbove = box.y < stopOf(scene, file).y;
  sign(g, scene, words, { x: box.x + box.w / 2, y: isAbove ? box.y - 32 : box.y + box.h + 30 }, { size: 24, alpha });
  plate(g, { x: box.x - 9, y: box.y - 9, w: box.w + 18, h: box.h + 18 }, colorOf(scene, file), 18);
  plate(g, { x: box.x - 4, y: box.y - 4, w: box.w + 8, h: box.h + 8 }, inks.paper, 13);
  g.beginPath();
  g.rect(box.x, box.y, box.w, box.h);
  g.clip();
  return { ...box, isSmall };
}

/** Loop after loop is laid around the station, one for every doubling of the lines. Those of removed lines come loose, and trains run on the others. */
export const loops = defineAnimation<"edit">({
  id: "metro/loops",
  handles: "edit",
  abstract: true,
  draw(g, shot) {
    const { visits, data, p, scene, frame } = shot;
    const file = visits[0]?.file;
    if (!file) return;
    const inks = inksOf(scene);
    const own = stopOf(scene, file);
    const [more, less] = [steps(data.added, 2, 7), steps(data.removed, 1, 3)];
    const box = room(g, shot, file, 0.8);
    const gap = box.isSmall ? box.h / 2 / (more + 1.2) : Math.min(frame.width, frame.height) * 0.052;
    const width = gap * 0.6;
    const far = (more + less + 1.3) * gap;
    // Around the station, but all of it in the frame.
    const at = box.isSmall ? { x: box.x + box.w / 2, y: box.y + box.h / 2 } : { x: clamp(own.x, far + 30, frame.width - far - 30), y: clamp(own.y, scene.inset + Math.min(far, box.h / 2), box.y + box.h - Math.min(far, box.h / 2)) };
    const base = colorOf(scene, file);
    for (let ring = more + less; ring >= 1; ring--) {
      const isOld = ring > more;
      const r = (ring + 0.55) * gap;
      const cut = r * 0.586;
      const corners: Point[] = [[0, -r], [r - cut, -r], [r, -r + cut], [r, r - cut], [r - cut, r], [-r + cut, r], [-r, r - cut], [-r, -r + cut], [-r + cut, -r], [0, -r]].map(([x, y]) => ({ x: at.x + (x as number), y: at.y + (y as number) }));
      const track = new Track(rounded(corners.map((corner) => ({ ...corner, r: r * 0.42 }))));
      if (isOld) {
        const gone = part(p, 0.1 + (ring - more) * 0.05, 0.55 + (ring - more) * 0.05);
        if (gone < 1) stroke(g, track.points, width * 0.5 * (1 - gone), inks.bad, { dash: [width * (2.4 - 1.6 * gone), width * (0.2 + 2.4 * gone)], from: -gone * 90 });
        continue;
      }
      const from = 0.08 + ((ring - 1) / more) * 0.5;
      const k = easeInOut(part(p, from, from + 0.24));
      if (k <= 0) continue;
      const fresh = 1 - part(p, from + 0.2, from + 0.42);
      const color = mix(ring % 2 ? base : lineColor(scene, file.group + ring, inks), inks.good, fresh);
      stroke(g, track.slice(0, track.length * k), width, color, { cap: "round" });
      if (ring % 2 || k < 1) continue;
      const livery = { ...liveryOf(scene, { id: "main" }), cars: 2 };
      const s = track.length * ((scene.t * 0.16 * (ring % 4 ? 1 : -1) + noise(ring, 4) + 2) % 1);
      const loop = { spot: (d: number) => track.spot(((d % track.length) + track.length) % track.length) } as Track;
      train(g, { track: loop, s }, livery, width / 13, inks.paper);
    }
    const r = gap * (0.72 + 0.12 * pulse(part(p, 0.76, 0.92)));
    capsule(g, { x: at.x - r, y: at.y - r, w: r * 2, h: r * 2 }, mix(inks.paper, "#ffffff", 0.6), inks.ink, gap * 0.2);
    disc(g, at, r * 0.34 * pop(part(p, 0.7, 0.84)), inks.good);
  },
});

/** The wall of a station is tiled: tile after tile goes on, and together they show the sign of the file. */
export const mosaic = defineAnimation<"edit">({
  id: "metro/mosaic",
  handles: "edit",
  abstract: true,
  draw(g, shot) {
    const { visits, data, p, scene, theme, frame } = shot;
    const file = visits[0]?.file;
    if (!file) return;
    const inks = inksOf(scene);
    const isWide = frame.width > frame.height;
    const space = room(g, shot, file, 0.8);
    const [columns, rows] = isWide && !space.isSmall ? [21, 9] : [13, 9];
    const tile = space.isSmall ? space.w / columns : Math.min((frame.width * 0.72) / columns, (frame.height * 0.56) / rows);
    const [w, h] = [columns * tile, rows * tile];
    const box = { x: space.x + (space.w - w) / 2, y: space.y + (space.h - h) / 2 + (space.isSmall ? 0 : 10), w, h };
    const own = colorOf(scene, file);
    plate(g, { x: box.x - 16, y: box.y - 16, w: w + 32, h: h + 32 }, inks.paper, 16);
    plate(g, { x: box.x - 9, y: box.y - 9, w: w + 18, h: h + 18 }, mix(inks.paper, inks.ink, 0.22), 10);
    const signs = columns > 13 ? 3 : 1;
    const share = clamp(data.removed / Math.max(1, data.added + data.removed), data.removed ? 0.08 : 0, 0.5);
    g.save();
    g.beginPath();
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const order = (column + noise(row, column) * 5) / (columns + 5);
        const k = part(p, 0.06 + order * 0.6, 0.12 + order * 0.6);
        if (k <= 0) continue;
        const size = (tile - 2.5) * easeOut(k);
        g.roundRect(box.x + (column + 0.5) * tile - size / 2, box.y + (row + 0.5) * tile - size / 2, size, size, tile * 0.08);
      }
    }
    // The picture is only seen where there are tiles already.
    g.clip();
    g.fillStyle = own;
    g.fillRect(box.x, box.y, w, h);
    for (const y of [box.y, box.y + h - tile]) {
      for (let column = 0; column < columns; column++) {
        g.fillStyle = column % 2 ? mix(own, "#ffffff", 0.78) : mix(own, theme.colors.panel, 0.55);
        g.fillRect(box.x + column * tile, y, tile, tile);
      }
    }
    for (let nth = 0; nth < signs; nth++) glyph(g, { x: box.x + (w * (nth + 0.5)) / signs, y: box.y + h / 2 }, h * 0.74, file.index * 7 + nth * 5 + data.added, textOn(own));
    // Old tiles are red until they have been replaced.
    for (let row = 1; row < rows - 1; row++) {
      for (let column = 0; column < columns; column++) {
        if (noise(row + 31, column + 7) > share) continue;
        const order = (column + noise(row, column) * 5) / (columns + 5);
        const k = part(p, 0.3 + order * 0.45, 0.4 + order * 0.45);
        g.fillStyle = k < 0.5 ? inks.bad : mix(own, inks.good, 1 - part(k, 0.5, 1));
        const size = tile * Math.abs(1 - 2 * k);
        if (k < 1) g.fillRect(box.x + (column + 0.5) * tile - size / 2, box.y + row * tile, size, tile);
      }
    }
    g.restore();
  },
});

/** A bundle of lines runs across the frame and changes its order again and again. Each new part of the file is one more line, and each removed one ends. */
export const interlacing = defineAnimation<"edit">({
  id: "metro/interlacing",
  handles: "edit",
  abstract: true,
  draw(g, shot) {
    const { visits, data, p, scene, frame } = shot;
    const file = visits[0]?.file;
    if (!file) return;
    const inks = inksOf(scene);
    const isWide = frame.width > frame.height;
    const [more, less] = [clamp(steps(data.added, 3, 8), 3, 8), steps(data.removed, 1, 3)];
    const count = more + less;
    const box = room(g, shot, file, 0.88);
    const lane = Math.min(62, (box.h * (box.isSmall ? 0.86 : 0.56)) / count);
    const width = lane * 0.58;
    const turns = isWide && !box.isSmall ? 7 : 4;
    const edge = box.isSmall ? 20 : 60;
    const gap = (box.w - edge * 2) / turns;
    const middle = box.y + box.h / 2;
    // The order of the lines after every turn. Neighbors change places, and which of them do so depends on the numbers.
    const orders: number[][] = [Array.from({ length: count }, (_, index) => index)];
    for (let turn = 1; turn <= turns; turn++) {
      const next = [...(orders.at(-1) as number[])];
      for (let at = (turn + data.added) % 2; at < count - 1; at += 2) {
        if (noise(data.added + turn * 3, data.removed + at) < 0.62) [next[at], next[at + 1]] = [next[at + 1] as number, next[at] as number];
      }
      orders.push(next);
    }
    const y = (place: number) => middle + (place - (count - 1) / 2) * lane;
    for (let index = 0; index < count; index++) {
      const isOld = index >= more;
      const corners = orders.flatMap((order, turn) => {
        const [here, next] = [order.indexOf(index), (orders[turn + 1] ?? order).indexOf(index)];
        const x = box.x + edge + turn * gap;
        const slope = Math.abs(next - here) * lane;
        return [{ x: turn === 0 ? box.x - 40 : x - gap * 0.18, y: y(here), r: 0 }, ...(slope ? [{ x: x + gap * 0.5 - slope / 2, y: y(here), r: lane * 0.8 }, { x: x + gap * 0.5 + slope / 2, y: y(next), r: lane * 0.8 }] : [])];
      });
      corners.push({ x: box.x + box.w + 40, y: y((orders.at(-1) as number[]).indexOf(index)), r: 0 });
      const track = new Track(rounded(corners));
      const from = 0.04 + (index / count) * 0.16;
      const k = easeInOut(part(p, from, from + 0.56));
      const end = isOld ? Math.min(k, 0.34 + 0.13 * (index - more)) : k;
      const points = track.slice(0, track.length * end);
      const color = isOld ? inks.bad : lineColor(scene, file.group + index, inks);
      stroke(g, points, width + lane * 0.3, inks.paper);
      stroke(g, points, width, color, isOld ? { dash: [width * 1.1, width * 0.5] } : {});
      const tip = points.at(-1) as Point;
      if (isOld && k > end) plate(g, { x: tip.x, y: tip.y - width, w: width * 0.5, h: width * 2 }, inks.bad, 3);
      if (!isOld && k > 0 && k < 1) capsule(g, { x: tip.x - width * 0.8, y: tip.y - width * 0.8, w: width * 1.6, h: width * 1.6 }, mix(inks.paper, "#ffffff", 0.6), inks.ink, width * 0.24);
    }
    // One interchange over all of them, when they are through.
    const done = pop(part(p, 0.68, 0.82));
    const live = (orders[turns - 1] as number[]).flatMap((index, place) => (index < more ? [place] : []));
    const [top, low] = [y(Math.min(...live)), y(Math.max(...live))];
    const high = low - top + width * 2.3;
    const x = box.x + edge + (turns - 1) * gap;
    if (done > 0) {
      capsule(g, { x: x - width * 1.15, y: (top + low - high * done) / 2, w: width * 2.3, h: high * done }, mix(inks.paper, "#ffffff", 0.6), inks.ink, width * 0.3);
      for (let place = 0; place < count; place++) {
        const index = (orders[turns - 1] as number[])[place] as number;
        if (index < more) disc(g, { x, y: y(place) }, width * 0.34 * part(p, 0.76, 0.86), lineColor(scene, file.group + index, inks));
      }
    }
  },
});
