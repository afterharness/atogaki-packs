import { clamp, defineAnimation, easeInOut, easeOut, fade, mix, part, pulse, shortName, terminal, type Brush, type FileState, type Scene, type Shot } from "@atogaki/stage";
import { NORTH, TURN, curve, cut, piece, spot, turnTo } from "./dial.js";
import { PIN, caption, faceOf, noise, pinsFor, seatOf, traceByte, type Seat } from "./kit.js";

/** How an agent looks around: reading and searching, with the care of somebody at a lock. */

/** Brackets at both ends of a plate, which close in on it. */
function clasp(g: Brush, { dial, r, a, half, tall }: Seat, k: number, color: string, room = 9): void {
  if (k <= 0) return;
  const away = room + 16 * (1 - easeOut(k));
  const [inner, outer] = [r - tall / 2 - away, r + tall / 2 + away];
  const edge = half + away / r;
  const arm = Math.min(half * 0.5, 13 / r);
  g.beginPath();
  for (const side of [-1, 1]) {
    for (const far of [inner, outer]) {
      const [from, corner] = [spot(dial, far, a + side * (edge - arm)), spot(dial, far, a + side * edge)];
      const tip = spot(dial, far + (far === inner ? 9 : -9), a + side * edge);
      g.moveTo(from.x, from.y);
      g.lineTo(corner.x, corner.y);
      g.lineTo(tip.x, tip.y);
    }
  }
  g.lineWidth = 2.2;
  g.lineJoin = "miter";
  g.lineCap = "butt";
  g.strokeStyle = color;
  g.stroke();
}

/** Pins on a plate, from its one end to the other, as directions. */
function rowOf({ r, a, half }: Seat, file: FileState): number[] {
  const count = Math.floor(pinsFor(Math.max(file.before, file.after, file.lines), 2 * half * r));
  return Array.from({ length: count }, (_, pin) => a + ((pin - (count - 1) / 2) * PIN) / r);
}

/** Reading a file is picking its lock: a feeler goes down on every pin in turn, and the line over them closes. */
export const pick = defineAnimation<"read">({
  id: "hacker/pick",
  handles: "read",
  draw(g, { visits, scene, theme, out }) {
    const { look, onPanel } = theme.colors;
    for (const { file, p } of visits) {
      const alpha = (1 - part(p, 1.15, 1.9)) * (1 - out);
      if (p <= 0.1 || alpha <= 0) continue;
      const seat = seatOf(scene, file);
      const { dial, r, half, a, tall } = seat;
      const pins = rowOf(seat, file);
      const outer = r + tall / 2;
      const each = 0.6 / pins.length;
      for (const [index, pin] of pins.entries()) {
        const from = 0.24 + index * each;
        const k = part(p, from, from + Math.max(0.1, each * 1.6));
        if (k <= 0) continue;
        // Down on the pin, and back up once it is set.
        const lift = 30 * (1 - Math.sin(Math.min(1, k * 1.25) * Math.PI * 0.5)) + 20 * part(k, 0.8, 1) + 4;
        g.beginPath();
        cut(g, dial, pin, outer + lift, outer + lift + 15);
        g.lineWidth = 2.4 * dial.zoom;
        g.strokeStyle = fade(mix(look, onPanel, 1 - part(k, 0.6, 1)), (1 - part(k, 0.85, 1)) * alpha);
        g.stroke();
      }
      const reach = part(p, 0.24, 0.9);
      curve(g, dial, outer + 4, a - half, a - half + 2 * half * reach, 2, fade(look, alpha));
      clasp(g, seat, part(p, 0.1, 0.4), fade(look, alpha));
      caption(g, scene, file, shortName(file.path), alpha * part(p, 0.12, 0.34), look);
    }
  },
});

/** A beam from the core runs over the plate, and what it reads stands over it as rows of bytes. */
export const scan = defineAnimation<"read">({
  id: "hacker/scan",
  handles: "read",
  draw(g, { visits, scene, theme, out }) {
    const { look, panel, onPanel } = theme.colors;
    const face = faceOf(scene);
    for (const { file, p } of visits) {
      const alpha = (1 - part(p, 1.15, 1.8)) * (1 - out);
      if (p <= 0.1 || alpha <= 0) continue;
      const seat = seatOf(scene, file);
      const { dial, r, a, half, tall } = seat;
      const k = easeInOut(part(p, 0.18, 0.92));
      const now = a - half + 2 * half * k;
      const outer = r + tall / 2;
      if (k > 0 && p < 1) {
        // The beam leaves a little light behind, as thin slices that get fainter.
        for (let slice = 0; slice < 6; slice++) {
          const from = Math.max(a - half, now - ((slice + 1) * half) / 7);
          g.beginPath();
          piece(g, dial, face.vault ? face.core + 12 : 0, outer, from, Math.max(from, now - (slice * half) / 7));
          g.fillStyle = fade(look, 0.1 * (1 - slice / 6) * alpha);
          g.fill();
        }
        g.beginPath();
        cut(g, dial, now, face.vault ? face.core + 12 : 0, outer + 42);
        g.lineWidth = 2;
        g.strokeStyle = fade(mix(look, onPanel, 0.4), 0.9 * alpha * (1 - part(p, 0.9, 1)));
        g.stroke();
      }
      const size = 15;
      const columns = Math.max(3, Math.floor((2 * half * outer) / size));
      const rows = 3;
      g.beginPath();
      piece(g, dial, outer + 3, outer + 9 + rows * size, a - half, now);
      g.fillStyle = fade(panel, 0.86 * alpha);
      g.fill();
      const [on, off] = [new Path2D(), new Path2D()];
      for (let column = 0; column < columns; column++) {
        const at = a - half + ((column + 0.5) / columns) * 2 * half;
        if (at > now) break;
        for (let row = 0; row < rows; row++) traceByte(on, off, spot(dial, outer + 13 + row * size, at), size * dial.zoom, Math.floor(noise(file.index * 50 + column, row + 9) * 256));
      }
      g.fillStyle = fade(look, 0.25 * alpha);
      g.fill(off);
      g.fillStyle = fade(mix(look, onPanel, 0.25), alpha);
      g.fill(on);
      clasp(g, seat, part(p, 0.1, 0.35), fade(look, 0.8 * alpha), 6);
      caption(g, scene, file, shortName(file.path), alpha * part(p, 0.12, 0.34), look);
    }
  },
});

/** What was looked for, and how often it was found. */
function asked(g: Brush, { data, p, out, scene, theme }: Shot<"search">): void {
  const { look, mutedOnPanel } = theme.colors;
  const found = data.hits !== null && p > 0.62 ? [{ text: data.hits.toLocaleString("en-US"), color: data.hits > 0 ? look : mutedOnPanel }] : [];
  terminal(g, scene, data.query, part(p, 0, 0.3), { from: "/", mark: p > 0.62 && data.hits === 0 ? mutedOnPanel : look, lines: found, alpha: 1 - out });
}

/**
 * Where the matches of a search are, as directions. Those in known files are at
 * their plates, and the rest, of which only the number is known, all around.
 */
function matches(scene: Scene, { visits, data }: Shot<"search">): { a: number; file?: FileState }[] {
  const files = visits.map(({ file }) => ({ a: seatOf(scene, file).a, file }));
  const others = Math.min(24, Math.max(0, (data.hits ?? 0) - files.length));
  return [...files, ...Array.from({ length: others }, (_, index) => ({ a: NORTH + ((index + 0.25 + 0.5 * noise(index, others)) / others) * TURN }))];
}

/** A hand goes around the dial once, as if somebody listened for clicks. The scale jumps where there is one. */
export const sweep = defineAnimation<"search">({
  id: "hacker/sweep",
  handles: "search",
  draw(g, shot) {
    const { p, out, scene, theme, data, visits } = shot;
    const { look, mutedOnPanel, onPanel } = theme.colors;
    const face = faceOf(scene);
    const alpha = 1 - out;
    const k = easeInOut(part(p, 0.06, 0.66));
    const turn = k * TURN;
    const dead = data.hits === 0 ? part(p, 0.5, 0.72) : 0;
    const color = mix(look, mutedOnPanel, dead);
    const found = matches(scene, shot).map((match) => ({ ...match, turn: (((match.a - NORTH) % TURN) + TURN) % TURN }));
    const resting = 1 - part(p, 0.66, 0.8);
    for (let slice = 0; slice < 9; slice++) {
      const to = NORTH + turn - slice * 0.06;
      g.beginPath();
      piece(g, face, face.core + 12, face.size - 20, Math.max(NORTH, to - 0.06), Math.max(NORTH, to));
      g.fillStyle = fade(color, 0.14 * (1 - slice / 9) * alpha * resting);
      g.fill();
    }
    g.beginPath();
    cut(g, face, NORTH + turn, face.core + 12, face.size + 6);
    g.lineWidth = 2;
    g.strokeStyle = fade(mix(color, onPanel, 0.35), 0.95 * alpha * resting * part(p, 0, 0.06));
    g.stroke();
    // What is heard: a line around the vault, which is flat where there is nothing.
    const steps = 360;
    g.beginPath();
    for (let step = 0; step <= steps * k; step++) {
      const own = (step / steps) * TURN;
      const jump = found.reduce((sum, match) => {
        const off = Math.abs(turnTo(own, match.turn)) * 26;
        return off < 1 ? sum + (1 - off) * Math.cos(off * 9) : sum;
      }, 0);
      const { x, y } = spot(face, face.size + 20 + 15 * jump * (0.5 + 0.5 * part(turn - own, 0, 0.1)), NORTH + own);
      step === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
    }
    g.lineWidth = 1.8;
    g.lineJoin = "round";
    g.strokeStyle = fade(color, 0.85 * alpha * (1 - 0.7 * dead));
    g.stroke();
    for (const match of found) {
      const heard = part(turn - match.turn, 0, 0.5);
      if (heard <= 0 || !match.file) continue;
      const seat = seatOf(scene, match.file);
      clasp(g, seat, heard, fade(look, alpha));
      const own = visits.find(({ file }) => file === match.file)?.p ?? 0;
      caption(g, scene, match.file, shortName(match.file.path), part(own, 0, 0.3) * alpha, look);
    }
    asked(g, shot);
  },
});

/** A collar closes in from the rim to the core, ring by ring, and is held wherever there is a match. */
export const collar = defineAnimation<"search">({
  id: "hacker/collar",
  handles: "search",
  draw(g, shot) {
    const { p, out, scene, theme, data, visits } = shot;
    const { look, mutedOnPanel } = theme.colors;
    const face = faceOf(scene);
    const alpha = 1 - out;
    const k = easeInOut(part(p, 0.05, 0.64));
    const r = face.size + 14 + (face.core + 8 - face.size - 14) * k;
    const dead = data.hits === 0 ? part(p, 0.55, 0.7) : 0;
    const color = mix(look, mutedOnPanel, dead);
    const live = alpha * (1 - part(p, 0.64, 0.82));
    const spin = 0.5 * k;
    for (let jaw = 0; jaw < 4; jaw++) {
      const from = NORTH + 0.1 + (jaw * TURN) / 4 + spin;
      const to = from + TURN / 4 - 0.2;
      curve(g, face, r, from, to, 3.2, fade(color, live * part(p, 0, 0.05)));
      for (let echo = 1; echo < 5; echo++) {
        const far = r + echo * 9 * pulse(k);
        if (far < face.size + 16) curve(g, face, far, from + echo * 0.02, to - echo * 0.02, 1.2, fade(color, 0.42 * (1 - echo / 5) * live));
      }
      g.beginPath();
      for (const end of [from, to]) cut(g, face, end, r - 7, r + 7);
      g.lineWidth = 3;
      g.strokeStyle = fade(color, live);
      g.stroke();
    }
    const found = matches(scene, shot);
    for (const [index, match] of found.entries()) {
      // The collar leaves a piece of itself behind.
      const at = match.file ? seatOf(scene, match.file) : undefined;
      const held = at ? at.r + at.tall / 2 + 7 : (face.lanes[1 + (index % Math.max(1, face.lanes.length - 1))] as number) + 3;
      const caught = clamp((held - r) / 14);
      if (caught <= 0) continue;
      const own = visits.find(({ file }) => file === match.file)?.p ?? 0;
      if (at && match.file) {
        curve(g, at.dial, held, at.a - at.half, at.a + at.half, 3.2, fade(look, caught * alpha));
        clasp(g, at, caught, fade(look, alpha));
        caption(g, scene, match.file, shortName(match.file.path), part(own, 0, 0.3) * alpha, look);
      } else curve(g, face, held, match.a - 9 / held, match.a + 9 / held, 4, fade(look, caught * alpha));
    }
    asked(g, shot);
  },
});
