import { clamp, defineAnimation, easeInOut, easeOut, fade, glyph, mix, part, pulse, type Brush, type FileState, type Point, type Shot } from "@atogaki/stage";
import { NORTH, curve, cut, piece, spot, type Dial } from "./dial.js";
import { PIN, bytesOf, engraved, faceOf, feed, noise, onTrack, pinLength, script, seatOf, strokeTrack, toTrack, traceByte, type Seat, type Track } from "./kit.js";

/** Edits: what an agent does to a plate. The code is always there to read, and the vault shows what becomes of it. */

/** How many things stand for a number of lines: more for more, but never so many that they cannot be told apart. */
const amount = (lines: number, most: number): number => (lines > 0 ? clamp(Math.round(1.4 * Math.sqrt(lines)), 1, most) : 0);

/** Fills a plate, with an edge. */
function plate(g: Brush, { dial, r, a, half }: Seat, inner: number, outer: number, fill: string, edge: string, width = 1.6): void {
  g.beginPath();
  piece(g, dial, r + inner, r + outer, a - half, a + half);
  g.fillStyle = fill;
  g.fill();
  g.lineWidth = width;
  g.strokeStyle = edge;
  g.stroke();
}

/** Bytes on their way along a track, two by two, as if on a conveyor. */
function stream(g: Brush, track: Track, shot: Shot<"edit">, bytes: ReturnType<typeof bytesOf>, size: number, [from, to]: [number, number]): void {
  const { p, out, theme } = shot;
  const { good, bad } = theme.colors;
  for (const op of ["+", "-"] as const) {
    const [on, off] = [new Path2D(), new Path2D()];
    for (const [index, byte] of bytes.entries()) {
      if (byte.op !== op) continue;
      const start = from + ((index - (index % 2)) / bytes.length) * (to - from) * 0.76;
      const k = part(p, start, start + (to - from) * 0.24);
      if (k <= 0 || k >= 1) continue;
      // Removed bytes leave the plate, and new ones come in.
      const at = onTrack(track, op === "+" ? k : 1 - k);
      const ahead = onTrack(track, clamp((op === "+" ? k : 1 - k) + 0.01));
      const long = Math.hypot(ahead.x - at.x, ahead.y - at.y) || 1;
      const side = ((index % 2) - 0.5) * size * 0.95;
      traceByte(on, off, { x: at.x - ((ahead.y - at.y) / long) * side, y: at.y + ((ahead.x - at.x) / long) * side }, size, byte.code);
    }
    const color = op === "+" ? good : bad;
    g.fillStyle = fade(color, 0.3 * (1 - out));
    g.fill(off);
    g.fillStyle = fade(color, 1 - out);
    g.fill(on);
  }
}

/** The code goes into the plate as bytes: they leave the panel as it is written, and run through the lanes. */
export const inject = defineAnimation<"edit">({
  id: "hacker/inject",
  handles: "edit",
  abstract: false,
  needs: ["lines"],
  draw(g, shot) {
    const { visits, data, p, out, scene, theme, frame } = shot;
    const file = visits[0]?.file;
    if (!file) return;
    const { good, agent, panel } = theme.colors;
    const alpha = 1 - out;
    const box = script(g, shot);
    if (!box) return;
    const bytes = bytesOf(data.lines, 150);
    const wide = frame.width > frame.height;
    // A column of them stands at the edge of the panel, and gets shorter as they go.
    const size = 16;
    const track = feed(scene, file, wide ? { ...box, x: box.x - 60 } : { ...box, y: box.y - 32 });
    const grown = easeInOut(part(p, 0.05, 0.2));
    strokeTrack(g, track, 0, grown, size * 2.3, fade(panel, 0.8 * alpha));
    strokeTrack(g, track, 0, grown, 1.2, fade(good, 0.4 * alpha));
    const [on, off] = [new Path2D(), new Path2D()];
    const rows = wide ? Math.floor(box.h / size) : Math.floor(box.w / size);
    const typed = part(p, 0.1, 0.79);
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < (wide ? 3 : 1); column++) {
        const byte = bytes[(Math.floor(typed * bytes.length) + row * 3 + column) % bytes.length];
        // It fills as the code does, and what has been sent is gone from it.
        if (!byte || row / rows > typed * 1.25 || noise(row, column + Math.floor(typed * 24)) < 0.12 + 0.88 * part(p, 0.74, 0.86)) continue;
        traceByte(on, off, wide ? { x: box.x - 46 + column * size * 0.95, y: box.y + (row + 0.5) * size } : { x: box.x + (row + 0.5) * size, y: box.y - 20 }, size, byte.code);
      }
    }
    g.fillStyle = fade(good, 0.22 * alpha);
    g.fill(off);
    g.fillStyle = fade(good, 0.75 * alpha);
    g.fill(on);
    stream(g, track, shot, bytes, size, [0.16, 0.86]);
    const seat = seatOf(scene, file);
    const taken = easeOut(part(p, 0.3, 0.84));
    curve(g, seat.dial, seat.r + seat.tall / 2 + 5, seat.a - seat.half * taken, seat.a + seat.half * taken, 3, fade(mix(good, agent, 0.5 * pulse(part(p, 0.8, 1))), alpha));
  },
});

/** The plate is cut anew, as a key would be: it comes up large, old pins drop out of it, and new ones are set. */
export const recut = defineAnimation<"edit">({
  id: "hacker/recut",
  handles: "edit",
  draw(g, shot) {
    const { visits, data, p, out, scene, theme } = shot;
    const file = visits[0]?.file;
    if (!file) return;
    const { good, bad, agent, panel, mutedOnPanel } = theme.colors;
    const seat = seatOf(scene, file);
    const { dial, r, a, half } = seat;
    const up = easeInOut(part(p, 0.02, 0.18)) * (1 - easeInOut(part(p, 0.86, 1)));
    const alpha = 1 - out;
    // It grows inwards, as the agent stands on the outside.
    const low = -seat.tall / 2 - 34 * up;
    const high = seat.tall / 2 + 2 * up;
    if (up > 0) {
      plate(g, seat, low - 7 * up, high, fade(panel, 0.9 * up * alpha), fade(panel, 0));
      plate(g, seat, low, high, fade(mix(panel, good, 0.16), up * alpha), fade(good, 0.9 * up * alpha), 1.8);
    }
    const count = Math.max(4, Math.floor((2 * half * r - 10) / (PIN * 1.25)));
    const fresh = clamp(amount(data.added, 99), 2, count - 1);
    const gone = clamp(amount(data.removed, 99), data.removed ? 1 : 0, count - 1);
    const order = Array.from({ length: count }, (_, index) => index).sort((x, y) => noise(x, file.index + 1) - noise(y, file.index + 1));
    for (let pin = 0; pin < count; pin++) {
      const at = a + ((pin - (count - 1) / 2) * PIN * 1.25) / r;
      const turn = order.indexOf(pin);
      const long = (10 + 2.2 * pinLength(file, pin + 2)) * up;
      const isNew = turn < fresh;
      const isOld = turn < gone;
      if (!isNew && !isOld) {
        g.beginPath();
        cut(g, dial, at, r + high - long, r + high);
        g.lineWidth = 4 * dial.zoom;
        g.strokeStyle = fade(mutedOnPanel, 0.8 * up * alpha);
        g.stroke();
        continue;
      }
      if (isOld) {
        const away = easeOut(part(p, 0.14 + (turn / count) * 0.2, 0.32 + (turn / count) * 0.2));
        g.beginPath();
        cut(g, dial, at, r + high - long + 46 * away, r + high + 46 * away);
        g.lineWidth = 4 * dial.zoom;
        g.strokeStyle = fade(bad, (1 - away) * up * alpha);
        g.stroke();
      }
      if (!isNew) continue;
      const from = 0.26 + (turn / fresh) * 0.46;
      const set = easeOut(part(p, from, from + 0.1));
      if (set <= 0) continue;
      const mine = (10 + 2.2 * pinLength(file, pin + 31)) * up;
      const lift = 40 * (1 - set);
      g.beginPath();
      cut(g, dial, at, r + high - mine + lift, r + high + lift);
      g.lineWidth = 4 * dial.zoom;
      g.strokeStyle = fade(mix(good, "#ffffff", 0.6 * (1 - part(p, from + 0.08, from + 0.2))), set * up * alpha);
      g.stroke();
    }
    // The line that all pins have to reach.
    const reach = part(p, 0.26, 0.8);
    curve(g, dial, r + high + 4, a - half, a - half + 2 * half * reach, 2.2, fade(agent, up * alpha));
    script(g, shot);
  },
});

/** The plate slides out of its ring, is built up in layers, one for a few lines each, and is pushed back in. */
export const splice = defineAnimation<"edit">({
  id: "hacker/splice",
  handles: "edit",
  draw(g, shot) {
    const { visits, data, p, out, scene, theme } = shot;
    const file = visits[0]?.file;
    if (!file) return;
    const { good, bad, agent, panel, mutedOnPanel } = theme.colors;
    const seat = seatOf(scene, file);
    const { dial, r, a, half, tall } = seat;
    const face = faceOf(scene);
    const alpha = 1 - out;
    // Towards the core if there is room for it, as the agent stands on the outside.
    const inwards = face.vault && r > face.core + 100 ? -1 : 1;
    const slide = (easeInOut(part(p, 0.04, 0.2)) - easeInOut(part(p, 0.84, 0.98))) * 62 * inwards;
    const moved = { ...seat, r: r + slide };
    const show = part(p, 0, 0.06) * alpha;
    g.beginPath();
    piece(g, dial, Math.min(r - tall / 2, r + slide - tall / 2) - 20, Math.max(r + tall / 2, r + slide + tall / 2) + 20, a - half - 7 / r, a + half + 7 / r);
    g.fillStyle = fade(panel, 0.82 * show * clamp(Math.abs(slide) / 30));
    g.fill();
    g.beginPath();
    piece(g, dial, r - tall / 2, r + tall / 2, a - half, a + half);
    g.lineWidth = 1.4;
    g.setLineDash([5, 5]);
    g.strokeStyle = fade(mutedOnPanel, 0.8 * show);
    g.stroke();
    g.setLineDash([]);
    g.beginPath();
    for (const side of [-1, 1]) cut(g, dial, a + side * (half + 4 / r), r - 12 * inwards, r + slide + 24 * inwards);
    g.lineWidth = 1.4;
    g.strokeStyle = fade(agent, 0.85 * show);
    g.stroke();
    const layers = 7;
    const old = clamp(Math.ceil((data.removed / Math.max(1, data.added + data.removed)) * layers), data.removed ? 1 : 0, layers - 1);
    const high = Math.max(34, tall + 16);
    const each = high / layers;
    for (let layer = 0; layer < layers; layer++) {
      const from = 0.2 + (layer / layers) * 0.52;
      const k = easeInOut(part(p, from, from + 0.13));
      const inner = moved.r - high / 2 + layer * each;
      const was = layer < old;
      if (was) {
        const leaves = part(p, 0.14 + layer * 0.03, 0.26 + layer * 0.03);
        curve(g, dial, inner + each / 2, a - half * (1 - leaves), a + half * (1 - leaves), (each - 1.6) * dial.zoom, fade(bad, 0.75 * (1 - leaves) * show));
      }
      // Every layer grows from one end to the other, from either side in turn.
      const [start, end] = layer % 2 ? [a + half - 2 * half * k, a + half] : [a - half, a - half + 2 * half * k];
      curve(g, dial, inner + each / 2, start, end, (each - 1.6) * dial.zoom, fade(mix(good, "#ffffff", 0.5 * pulse(k)), (0.5 + 0.35 * noise(layer, file.index)) * show));
    }
    const home = part(p, 0.95, 1);
    curve(g, dial, r + tall / 2 + 4, a - half, a + half, 3, fade(good, home * alpha));
    script(g, shot);
  },
});

/** A section through the lock, seen from the front: pins in their shafts, with the line they have to reach. */
function section(g: Brush, dial: Dial, seat: Seat, file: FileState, shot: Shot<"edit">, set: number): void {
  const { p, out, scene, theme } = shot;
  const { good, bad, agent, panel, mutedOnPanel } = theme.colors;
  const alpha = part(p, 0.02, 0.16) * (1 - out);
  const { r, a } = seat;
  const count = 7;
  const last = 4;
  const gap = 27;
  const half = ((count + 0.6) * gap) / 2 / r;
  const line = r + 16;
  const open = easeInOut(part(p, 0.8, 0.94));
  g.beginPath();
  piece(g, dial, r - 42, r + 84, a - half - 9 / r, a + half + 9 / r);
  g.fillStyle = fade(panel, 0.96 * alpha);
  g.fill();
  // Two halves: the plate itself, which turns once all pins are set, and the ring that held it.
  const turned = a + (open * 15) / r;
  g.beginPath();
  piece(g, dial, r - 34, line - 2, turned - half, turned + half);
  g.fillStyle = fade(mix(panel, set > 0 ? good : agent, 0.14 + 0.1 * set), alpha);
  g.fill();
  g.lineWidth = 2;
  g.strokeStyle = fade(mix(agent, good, set), alpha);
  g.stroke();
  g.beginPath();
  piece(g, dial, line + 2, r + 76, a - half, a + half);
  g.fillStyle = fade(mix(panel, mutedOnPanel, 0.12), alpha);
  g.fill();
  g.strokeStyle = fade(mutedOnPanel, 0.7 * alpha);
  g.stroke();
  for (let pin = 0; pin < count; pin++) {
    const off = ((pin - (count - 1) / 2) * gap) / r;
    const isLast = pin === last;
    const long = 22 + 18 * noise(file.index + 9, pin);
    // The others are in place before the code is there. This one tries and falls back until it is done.
    const tries = part(p, 0.2, 0.74);
    const near = isLast ? (set > 0 ? set : 0.15 + 0.3 * Math.abs(Math.sin(tries * Math.PI * 4)) * (1 - 0.3 * tries)) : easeOut(part(p, 0.05 + pin * 0.02, 0.17 + pin * 0.02));
    const sunk = 30 * (1 - near);
    const color = isLast ? mix(bad, good, set) : mix(mutedOnPanel, good, 0.35 + 0.65 * set);
    g.lineCap = "butt";
    g.beginPath();
    cut(g, dial, turned + off, line - 2 - long + sunk * (isLast ? 1 : 0.5), line - 2 + sunk * (isLast ? 1 : 0));
    g.lineWidth = 11 * dial.zoom;
    g.strokeStyle = fade(color, alpha);
    g.stroke();
    g.beginPath();
    cut(g, dial, a + off, line + 2 + (isLast ? sunk : 0), line + 28 + (isLast ? sunk : 0));
    g.lineWidth = 11 * dial.zoom;
    g.strokeStyle = fade(mix(panel, isLast ? mix(bad, mutedOnPanel, set) : mutedOnPanel, 0.62), alpha);
    g.stroke();
    // A spring, pressed as far as the pin is up.
    g.beginPath();
    for (let coil = 0; coil <= 8; coil++) {
      const at = spot(dial, line + 30 + (isLast ? sunk : 0) + ((42 - (isLast ? sunk : 0)) * coil) / 9, a + off + ((coil % 2 ? 1 : -1) * 4.5) / r);
      coil === 0 ? g.moveTo(at.x, at.y) : g.lineTo(at.x, at.y);
    }
    g.lineWidth = 1.5;
    g.strokeStyle = fade(mutedOnPanel, 0.7 * alpha);
    g.stroke();
    if (scene.abstract && !isLast) glyph(g, spot(dial, line - 2 - long / 2, turned + off), 15, Math.floor(noise(pin, file.index) * 5000), fade(panel, alpha));
  }
  curve(g, dial, line, a - half, a + half, 2.4, fade(mix(agent, good, set), alpha));
  const flash = part(p, 0.78, 0.96);
  if (flash > 0 && flash < 1) for (const side of [-1, 1]) curve(g, dial, line, a + side * (half + flash * 0.5) - 0.06, a + side * (half + flash * 0.5) + 0.06, 3, fade(good, (1 - flash) * alpha));
}

/** The turning point: everything else goes dark, and the last pin of this one lock is set at last. */
export const lastPin = defineAnimation<"edit">({
  id: "hacker/last-pin",
  handles: "edit",
  spotlight: true,
  draw(g, shot) {
    const { visits, p, out, scene, theme, frame } = shot;
    const file = visits[0]?.file;
    if (!file) return;
    const dark = part(p, 0, 0.14) * (1 - part(p, 0.84, 1)) * (1 - out);
    g.fillStyle = fade(theme.colors.panel, 0.74 * dark);
    g.fillRect(0, 0, frame.width, frame.height);
    const seat = seatOf(scene, file);
    section(g, seat.dial, seat, file, shot, easeOut(part(p, 0.76, 0.82)));
    script(g, shot, { most: 36, from: 0.16 });
  },
  affect: ({ p }) => ({ shake: 3 * part(p, 0.77, 0.78) * (1 - part(p, 0.79, 0.88)) }),
});

/**
 * For abstract mode: bytes come in from all around the rim, and pile up on the
 * plate in rows, while those that were removed leave through the core.
 */
export const flood = defineAnimation<"edit">({
  id: "hacker/flood",
  handles: "edit",
  abstract: true,
  draw(g, shot) {
    const { visits, data, p, out, scene, theme } = shot;
    const file = visits[0]?.file;
    if (!file) return;
    const { good, bad, panel, agent } = theme.colors;
    const alpha = 1 - out;
    const face = faceOf(scene);
    const seat = seatOf(scene, file);
    const { dial, r, a, half, tall } = seat;
    const outer = r + tall / 2;
    const size = 21;
    const columns = Math.max(4, Math.floor((2 * half * outer) / (size * 0.92)));
    const cells = clamp(Math.round(6 * Math.sqrt(data.added)), 6, columns * 4);
    const rows = Math.ceil(cells / columns);
    const gates: Track[] = [0.9, 2.1, 3.4, 4.6, 5.6].map((turn) => (face.vault ? toTrack(face, face.vault.wayIn(file.path, NORTH + turn)) : [spot(face, face.size, NORTH + turn), spot(dial, r, a)]));
    const open = easeInOut(part(p, 0, 0.16));
    for (const gate of gates) strokeTrack(g, gate, 0, open, 1.4, fade(engraved(scene).good, 0.45 * alpha * (1 - part(p, 0.7, 0.85))));
    g.beginPath();
    piece(g, dial, outer + 3, outer + 8 + rows * size, a - half, a + half);
    g.fillStyle = fade(panel, 0.88 * alpha * part(p, 0.08, 0.2));
    g.fill();
    const [on, off] = [new Path2D(), new Path2D()];
    const [hot, warm] = [new Path2D(), new Path2D()];
    for (let cell = 0; cell < cells; cell++) {
      const from = 0.04 + (cell / cells) * 0.46;
      const k = part(p, from, from + 0.28);
      if (k <= 0) continue;
      const row = Math.floor(cell / columns);
      const inRow = Math.min(columns, cells - row * columns);
      // They settle from the middle of a row to both sides.
      const nth = cell % columns;
      const column = (nth % 2 ? -1 : 1) * Math.ceil(nth / 2) + (inRow % 2 ? 0 : 0.5);
      const goal = spot(dial, outer + 12 + (row + 0.02) * size, a + (column * size * 0.92) / outer);
      const gate = gates[cell % gates.length] as Track;
      const way = easeInOut(k);
      const near: Point = onTrack(gate, way);
      const land = part(way, 0.86, 1);
      const at = { x: near.x + (goal.x - near.x) * land, y: near.y + (goal.y - near.y) * land };
      traceByte(k < 1 ? hot : on, k < 1 ? warm : off, at, size * dial.zoom * 0.95, Math.floor(noise(cell, file.index + 4) * 256));
    }
    for (const [path, color] of [[off, fade(good, 0.25 * alpha)], [on, fade(good, 0.95 * alpha)], [warm, fade(agent, 0.3 * alpha)], [hot, fade(mix(agent, "#ffffff", 0.3), alpha)]] as const) {
      g.fillStyle = color;
      g.fill(path);
    }
    const [lost, faint] = [new Path2D(), new Path2D()];
    const gone = clamp(Math.round(3 * Math.sqrt(data.removed)), data.removed ? 2 : 0, 26);
    for (let cell = 0; cell < gone; cell++) {
      const from = 0.04 + (cell / gone) * 0.36;
      const k = part(p, from, from + 0.3);
      if (k <= 0 || k >= 1) continue;
      const from2 = a + (noise(cell, 8) - 0.5) * 2 * half;
      traceByte(lost, faint, spot(dial, r - tall / 2 - (r - tall / 2 - 10) * easeInOut(k) * 0.9, from2), size * (1 - 0.6 * k) * dial.zoom, Math.floor(noise(cell, 77) * 256));
    }
    g.fillStyle = fade(bad, 0.95 * alpha);
    g.fill(lost);
    const full = part(p, 0.78, 0.9);
    curve(g, dial, outer + 10 + rows * size, a - half * full, a + half * full, 3, fade(good, alpha));
    script(g, shot);
  },
});
