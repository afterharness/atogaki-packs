import { clamp, defineAnimation, easeInOut, easeOut, glyph, mix, part, pulse, type Brush, type Point, type Scene, type Shot } from "@atogaki/stage";
import { rounded, Track } from "./geometry.js";
import { colorOf, noise, pop, sign, stopOf, summary, veil } from "./kit.js";
import { capsule, disc, inksOf, lineColor, plate, stroke, textOn } from "./print.js";
import { liveryOf, train } from "./trains.js";

/** Edits that nobody may read. Only how much was added and removed is known, and that is made into patterns. */

/** A whole number that grows slowly with a count: twice as many lines are one more. */
const steps = (lines: number, least: number, most: number): number => clamp(Math.round(Math.log2(1 + lines)), lines > 0 ? least : 0, most);

/** The type of the file and the size of the change, on a sign at the foot of the frame. */
function numbers(g: Brush, { visits, data, p, out, scene, frame }: Shot<"edit">): void {
  const file = visits[0]?.file;
  if (file) sign(g, scene, summary(file.path, data), { x: frame.width / 2, y: frame.height - 84 }, { size: 34, alpha: part(p, 0.06, 0.18) * (1 - out) });
}

/** Loop after loop is laid around the station, one for every doubling of the lines. Those of removed lines come loose, and trains run on the others. */
export const loops = defineAnimation<"edit">({
  id: "metro/loops",
  handles: "edit",
  abstract: true,
  draw(g, shot) {
    const { visits, data, p, out, scene, frame } = shot;
    const file = visits[0]?.file;
    if (!file) return;
    const inks = inksOf(scene);
    const own = stopOf(scene, file);
    const [more, less] = [steps(data.added, 2, 7), steps(data.removed, 1, 3)];
    const gap = Math.min(frame.width, frame.height) * 0.052;
    const width = gap * 0.6;
    const far = (more + less + 1.3) * gap;
    // Around the station, but all of it in the frame.
    const at = { x: clamp(own.x, far + 30, frame.width - far - 30), y: clamp(own.y, Math.max(far + 30, scene.inset + far), frame.height - far - 150) };
    g.globalAlpha = 1 - out;
    veil(g, scene, 0.8 * part(p, 0, 0.14));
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
    numbers(g, shot);
  },
});

/** The wall of a station is tiled: tile after tile goes on, and together they show the sign of the file. */
export const mosaic = defineAnimation<"edit">({
  id: "metro/mosaic",
  handles: "edit",
  abstract: true,
  draw(g, shot) {
    const { visits, data, p, out, scene, theme, frame } = shot;
    const file = visits[0]?.file;
    if (!file) return;
    const inks = inksOf(scene);
    const isWide = frame.width > frame.height;
    const [columns, rows] = isWide ? [21, 9] : [13, 9];
    const tile = Math.min((frame.width * 0.72) / columns, (frame.height * 0.56) / rows);
    const [w, h] = [columns * tile, rows * tile];
    const box = { x: (frame.width - w) / 2, y: (frame.height - h - 110 + scene.inset) / 2, w, h };
    const own = colorOf(scene, file);
    g.globalAlpha = 1 - out;
    veil(g, scene, 0.8 * part(p, 0, 0.14));
    plate(g, { x: box.x - 16, y: box.y - 16, w: w + 32, h: h + 32 }, inks.paper, 16);
    plate(g, { x: box.x - 9, y: box.y - 9, w: w + 18, h: h + 18 }, mix(inks.paper, inks.ink, 0.22), 10);
    const signs = isWide ? 3 : 1;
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
    numbers(g, shot);
  },
});

/** A bundle of lines runs across the frame and changes its order again and again. Each new part of the file is one more line, and each removed one ends. */
export const interlacing = defineAnimation<"edit">({
  id: "metro/interlacing",
  handles: "edit",
  abstract: true,
  draw(g, shot) {
    const { visits, data, p, out, scene, frame } = shot;
    const file = visits[0]?.file;
    if (!file) return;
    const inks = inksOf(scene);
    const isWide = frame.width > frame.height;
    const [more, less] = [clamp(steps(data.added, 3, 8), 3, 8), steps(data.removed, 1, 3)];
    const count = more + less;
    const lane = Math.min(62, (frame.height * 0.5) / count);
    const width = lane * 0.58;
    const turns = isWide ? 7 : 4;
    const gap = (frame.width - 120) / turns;
    const middle = (frame.height - 110 + scene.inset) / 2;
    g.globalAlpha = 1 - out;
    veil(g, scene, 0.88 * part(p, 0, 0.14));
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
        const x = 60 + turn * gap;
        const slope = Math.abs(next - here) * lane;
        return [{ x: turn === 0 ? -40 : x - gap * 0.18, y: y(here), r: 0 }, ...(slope ? [{ x: x + gap * 0.5 - slope / 2, y: y(here), r: lane * 0.8 }, { x: x + gap * 0.5 + slope / 2, y: y(next), r: lane * 0.8 }] : [])];
      });
      corners.push({ x: frame.width + 40, y: y((orders.at(-1) as number[]).indexOf(index)), r: 0 });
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
    const x = 60 + (turns - 1) * gap;
    if (done > 0) {
      capsule(g, { x: x - width * 1.15, y: (top + low - high * done) / 2, w: width * 2.3, h: high * done }, mix(inks.paper, "#ffffff", 0.6), inks.ink, width * 0.3);
      for (let place = 0; place < count; place++) {
        const index = (orders[turns - 1] as number[])[place] as number;
        if (index < more) disc(g, { x, y: y(place) }, width * 0.34 * part(p, 0.76, 0.86), lineColor(scene, file.group + index, inks));
      }
    }
    numbers(g, shot);
  },
});
