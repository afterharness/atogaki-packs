import { clamp, defineAnimation, easeInOut, easeOut, fade, measure, mix, part, pulse, tag, terminal, write, type Brush, type FileState, type Point, type Scene, type Shot } from "@atogaki/stage";
import { NORTH, TURN, curve, cut, piece, spot } from "./dial.js";
import { faceOf, onTrack, paint, seatOf, strokeTrack, toTrack, totals, type Track } from "./kit.js";
import { CHANNEL } from "./plan.js";

/** What goes in and out of the vault: the web, commits, the crew, and the end of the job. */

/**
 * A tap on a line that leaves the vault: a clamp closes on it, a request goes
 * out as a square wave, and the answer comes back the same way.
 */
export const tap = defineAnimation<"web">({
  id: "hacker/tap",
  handles: "web",
  draw(g, { data, p, out, scene, theme, agent, frame, step }) {
    const { look, onPanel, mutedOnPanel, good, bad } = theme.colors;
    const face = faceOf(scene);
    const alpha = 1 - out;
    const wide = frame.width > frame.height;
    // It leaves on the side where the agent is not, above the names if there is no room beside them.
    const way = agent.x > face.x ? -1 : 1;
    const a = NORTH + way * (wide ? 0.72 : 0.5);
    const rim = spot(face, face.size + 4, a);
    const bend = { x: rim.x + way * 46, y: Math.max(scene.inset + 74, rim.y - 46) };
    const end = { x: way > 0 ? frame.width + 20 : -20, y: bend.y };
    const inside: Track = face.vault ? toTrack(face, face.vault.wayTo(step.agent, scene.t, a)).reverse() : [agent];
    const track: Track = [...inside, rim, bend, end];
    const grown = easeInOut(part(p, 0.02, 0.28));
    strokeTrack(g, track, 0, grown, 1.6, fade(mutedOnPanel, 0.9 * alpha));
    // Two parallel lines outside, like a cable.
    for (const off of [-4, 4]) strokeTrack(g, [{ x: bend.x, y: bend.y + off }, { x: end.x, y: end.y + off }], 0, part(grown, 0.7, 1), 1.2, fade(mutedOnPanel, 0.5 * alpha));
    const clip = { x: bend.x + way * (wide ? 150 : 96), y: bend.y };
    const shut = easeOut(part(p, 0.2, 0.34));
    const answer = data.status !== null && data.status >= 400 ? bad : good;
    const color = mix(look, answer, part(p, 0.74, 0.84));
    g.lineWidth = 2.6;
    g.lineCap = "butt";
    g.lineJoin = "miter";
    for (const side of [-1, 1]) {
      const y = clip.y + side * (9 + 26 * (1 - shut));
      g.beginPath();
      g.moveTo(clip.x - 20, y + side * 12);
      g.lineTo(clip.x - 20, y);
      g.lineTo(clip.x + 20, y);
      g.lineTo(clip.x + 20, y + side * 12);
      g.strokeStyle = fade(color, part(p, 0.12, 0.2) * alpha);
      g.stroke();
    }
    for (const [from, back] of [[0.3, false], [0.58, true]] as const) {
      const k = part(p, from, from + 0.3);
      if (k <= 0 || k >= 1) continue;
      const head = easeInOut(k) * 1.24;
      wave(g, track, back ? 1 - head + 0.24 : head - 0.24, back ? 1 - head : head, back, fade(back ? answer : look, alpha));
    }
    const label = { x: clip.x, y: clip.y - 30 };
    tag(g, scene, data.host, label, { size: 24, alpha: part(p, 0.14, 0.28) * alpha, color: onPanel });
  },
});

/** A square wave along a part of a track. */
function wave(g: Brush, track: Track, from: number, to: number, back: boolean, color: string): void {
  const [low, high] = [clamp(Math.min(from, to)), clamp(Math.max(from, to))];
  if (high <= low) return;
  const steps = 54;
  g.beginPath();
  let first = true;
  for (let step = 0; step <= steps; step++) {
    const k = low + ((high - low) * step) / steps;
    const at = onTrack(track, k);
    const next = onTrack(track, Math.min(1, k + 0.002));
    const last = onTrack(track, Math.max(0, k - 0.002));
    const long = Math.hypot(next.x - last.x, next.y - last.y) || 1;
    for (const up of [Math.floor(k * 90 + (back ? 0.5 : 0)) % 2, Math.floor((k + (high - low) / steps) * 90 + (back ? 0.5 : 0)) % 2]) {
      const off = (up ? 1 : -1) * 8;
      const point = { x: at.x - ((next.y - last.y) / long) * off, y: at.y + ((next.x - last.x) / long) * off };
      first ? g.moveTo(point.x, point.y) : g.lineTo(point.x, point.y);
      first = false;
    }
  }
  g.lineWidth = 2.4;
  g.lineCap = "butt";
  g.lineJoin = "miter";
  g.strokeStyle = color;
  g.stroke();
}

/** The files that were changed until now, or all of them if none was. */
const changed = (scene: Scene): FileState[] => {
  const paths = new Set(scene.steps.flatMap(({ step, start }) => (start > scene.t ? [] : [...(step.action === "edit" ? [step.data.path] : []), ...(step.also ?? []).map(({ path }) => path)])));
  const files = scene.files.filter((file) => file.born > 0.5);
  const own = files.filter((file) => paths.has(file.path));
  return own.length > 0 ? own : files;
};

/** A case with what was changed in it, seen from above. `shut` puts two straps around it, and a seal where they cross. */
function parcel(g: Brush, at: Point, size: number, shut: number, fill: string, edge: string): void {
  if (size <= 0) return;
  g.beginPath();
  g.rect(at.x - size / 2, at.y - size / 2, size, size);
  g.fillStyle = fill;
  g.fill();
  g.lineWidth = 2.6;
  g.lineJoin = "miter";
  g.strokeStyle = edge;
  g.stroke();
  if (shut <= 0) return;
  g.beginPath();
  g.moveTo(at.x, at.y - (size / 2) * shut);
  g.lineTo(at.x, at.y + (size / 2) * shut);
  g.moveTo(at.x - (size / 2) * shut, at.y);
  g.lineTo(at.x + (size / 2) * shut, at.y);
  g.lineWidth = 2;
  g.stroke();
  const seal = size * 0.3 * part(shut, 0.7, 1);
  g.fillStyle = edge;
  g.fillRect(at.x - seal / 2, at.y - seal / 2, seal, seal);
}

/** A commit is taken out: every changed plate sends a piece to the core, they are packed, and the case leaves through the channel. */
export const pack = defineAnimation<"commit">({
  id: "hacker/package",
  handles: "commit",
  draw(g, { data, p, out, scene, theme }) {
    const { agent, panel } = theme.colors;
    const face = faceOf(scene);
    const alpha = 1 - out;
    const files = changed(scene).slice(0, 24);
    for (const [index, file] of files.entries()) {
      const seat = seatOf(scene, file);
      const from = (index / files.length) * 0.12;
      const k = easeInOut(part(p, from, from + 0.24));
      if (k >= 1) continue;
      const r = seat.r * (1 - k);
      const half = seat.half * (1 - 0.55 * k);
      curve(g, seat.dial, seat.r, seat.a - seat.half, seat.a + seat.half, 2, fade(agent, 0.8 * (1 - k) * alpha));
      if (r > 8) curve(g, seat.dial, r, seat.a - half, seat.a + half, Math.max(3, seat.tall * 0.5) * seat.dial.zoom, fade(mix(paint(scene, file), agent, k), alpha * part(k, 0, 0.1)));
    }
    const size = 46 * face.zoom;
    const packed = easeOut(part(p, 0.24, 0.36));
    const leave = easeInOut(part(p, 0.46, 0.92));
    const far = face.size + 70;
    const at = spot(face, far * leave, NORTH);
    if (leave > 0) {
      // The jaws it passes light up behind it.
      for (const bar of face.locks) {
        const k = part(far * leave, bar - 10, bar + 90);
        if (k <= 0 || k >= 1) continue;
        g.beginPath();
        for (const side of [-1, 1]) cut(g, face, NORTH + side * ((CHANNEL + 5) / bar), bar - 9, bar + 9);
        g.lineWidth = 6 * (1 - k) + 2;
        g.strokeStyle = fade(agent, (1 - k) * alpha);
        g.stroke();
      }
      const light = g.createLinearGradient(0, face.y, 0, at.y);
      light.addColorStop(0, fade(agent, 0));
      light.addColorStop(1, fade(agent, 0.34 * alpha * (1 - part(p, 0.9, 1))));
      g.fillStyle = light;
      g.fillRect(face.x - size * 0.42, at.y, size * 0.84, face.y - at.y);
    }
    parcel(g, at, size * packed, easeOut(part(p, 0.34, 0.45)), fade(panel, alpha), fade(agent, alpha * (1 - part(p, 0.94, 1))));
    terminal(g, scene, data.subject, part(p, 0, 0.32), { alpha, from: "■", mark: agent });
  },
});

/** The crew takes its positions: everyone comes in from outside, to a place of their own at the rim. */
export const crew = defineAnimation<"spawn">({
  id: "hacker/crew",
  handles: "spawn",
  draw(g, { data, p, out, scene, theme, frame }) {
    const { colors } = theme;
    const face = faceOf(scene);
    const alpha = 1 - out;
    const count = data.agents.length;
    const reach = part(p, 0, 0.3);
    curve(g, face, face.size + 20, NORTH - Math.PI * easeInOut(reach), NORTH + Math.PI * easeInOut(reach), 1.6, fade(colors.agent, 0.75 * alpha));
    for (const [index, item] of data.agents.entries()) {
      const a = NORTH + (TURN * (index + 0.5)) / count;
      const color = scene.agents.find(({ id }) => id === item.id)?.color ?? colors.look;
      const from = 0.12 + (index / count) * 0.26;
      const k = easeOut(part(p, from, from + 0.24));
      if (k <= 0) continue;
      const far = face.size + 20;
      // A way in, from beyond the frame.
      g.beginPath();
      cut(g, face, a, far + 14, far + 14 + 900 * (1 - k));
      g.lineWidth = 2;
      g.strokeStyle = fade(color, alpha * (1 - 0.3 * k));
      g.stroke();
      const wide = Math.min(0.2, 1.2 / count);
      g.beginPath();
      piece(g, face, far - 5, far + 5, a - wide * k, a + wide * k);
      g.fillStyle = fade(color, 0.9 * alpha);
      g.fill();
      g.beginPath();
      for (const side of [-1, 1]) cut(g, face, a + side * wide * k, far - 13, far + 13);
      g.lineWidth = 2.5;
      g.strokeStyle = fade(color, alpha);
      g.stroke();
      if (!item.name) continue;
      const show = part(p, from + 0.1, from + 0.24) * alpha;
      const at = spot(face, far + 30, a);
      const [cos, sin] = [Math.cos(a), Math.sin(a)];
      const w = measure(g, scene, item.name, { size: 22, color: colors.onPanel, weight: 800 }) + 24;
      const x = clamp(Math.abs(cos) < 0.25 ? at.x - w / 2 : cos > 0 ? at.x : at.x - w, 24, frame.width - 24 - w);
      const y = clamp(at.y + sin * 16, Math.max(40, scene.inset + 20), frame.height - 60);
      g.fillStyle = fade(colors.panel, 0.95 * show);
      g.fillRect(x, y - 19, w, 38);
      g.fillStyle = fade(color, show);
      g.fillRect(x, y - 19, 4, 38);
      write(g, scene, item.name, x + 14, y + 1, { size: 22, color: colors.onPanel, weight: 800, alpha: show });
    }
  },
});

/** The vault stands open: light spreads from the core over all rings, and what was changed stays lit. */
export const opened = defineAnimation<"end">({
  id: "hacker/opened",
  handles: "end",
  draw(g, shot) {
    const { data, p, scene, theme } = shot;
    const { good, bad, onPanel } = theme.colors;
    const face = faceOf(scene);
    const own = new Set(changed(scene).map(({ path }) => path));
    const main = data.ok ? good : bad;
    const k = easeInOut(part(p, data.ok ? 0.24 : 0.1, 0.66));
    if (data.ok) {
      // A front of light, as broken as the rings that it goes through.
      const front = face.core + (face.size + 26 - face.core) * k;
      for (let echo = 0; echo < 4; echo++) {
        const r = front - echo * 15;
        if (k <= 0 || k >= 1 || r < face.core) continue;
        for (let side = 0; side < 8; side++) curve(g, face, r, NORTH + (side * TURN) / 8 + 0.1, NORTH + ((side + 1) * TURN) / 8 - 0.1, echo ? 1.4 : 3.2, fade(echo ? main : mix(main, onPanel, 0.4), (0.9 - echo * 0.24) * (1 - part(k, 0.85, 1))));
      }
      for (const file of scene.files) {
        if (file.born < 0.5 || !own.has(file.path)) continue;
        const seat = seatOf(scene, file);
        const reached = part(front, seat.r - 20, seat.r + 30);
        if (reached <= 0) continue;
        g.beginPath();
        piece(g, seat.dial, seat.r - seat.tall / 2, seat.r + seat.tall / 2, seat.a - seat.half, seat.a + seat.half);
        g.fillStyle = fade(mix(paint(scene, file), onPanel, 0.12), 0.7 * reached);
        g.fill();
        curve(g, seat.dial, seat.r + seat.tall / 2 + 5, seat.a - seat.half * reached, seat.a + seat.half * reached, 2.6, main);
      }
    } else {
      // It stays shut: the rim closes around it, from the bottom to the top.
      curve(g, face, face.size + 20, NORTH + Math.PI - Math.PI * k, NORTH + Math.PI + Math.PI * k, 5, main);
      g.beginPath();
      for (let tick = 0; tick < 24; tick++) if (Math.abs(tick - 11.5) / 12 < k) cut(g, face, NORTH + ((tick + 0.5) / 24) * TURN, face.size + 14, face.size + 30);
      g.lineWidth = 2.5;
      g.strokeStyle = main;
      g.stroke();
      const shut = easeOut(part(p, 0.56, 0.7));
      const at = spot(face, face.size + 20, NORTH);
      g.fillStyle = main;
      g.fillRect(at.x - 30 * shut, at.y - 11, 60 * shut, 22);
    }
    totals(g, shot);
  },
});

/** The balance around the rim: for every changed file, a bar as long as it grew, and one inwards for what was removed. */
export const tally = defineAnimation<"end">({
  id: "hacker/tally",
  handles: "end",
  draw(g, shot) {
    const { data, p, scene, theme, frame } = shot;
    const { good, bad, onPanel, panel } = theme.colors;
    const face = faceOf(scene);
    const sums = new Map<string, { added: number; removed: number }>();
    for (const { step } of scene.steps) {
      for (const change of [...(step.action === "edit" ? [step.data] : []), ...(step.also ?? [])]) {
        const sum = sums.get(change.path) ?? { added: 0, removed: 0 };
        sums.set(change.path, { added: sum.added + change.added, removed: sum.removed + change.removed });
      }
    }
    const most = Math.max(1, ...[...sums.values()].map(({ added, removed }) => added + removed));
    const room = Math.min(64, (Math.min(frame.width, frame.height) / 2 / face.zoom - face.size) * 0.5);
    const base = face.size + 22;
    const main = data.ok ? good : bad;
    const around = easeInOut(part(p, 0.06, 0.36));
    curve(g, face, base, NORTH, NORTH + TURN * around, 1.6, fade(onPanel, 0.45));
    for (const file of scene.files) {
      const sum = sums.get(file.path);
      if (!sum) continue;
      const seat = seatOf(scene, file);
      const turn = (((seat.a - NORTH) % TURN) + TURN) % TURN;
      const from = 0.1 + (turn / TURN) * 0.3;
      const k = easeOut(part(p, from, from + 0.24));
      if (k <= 0) continue;
      const wide = Math.min(seat.half * 0.8, 0.11);
      // Square roots, so that a small change next to a large one can still be seen.
      const scale = (lines: number) => (lines > 0 ? 5 + room * Math.sqrt(lines / most) : 0);
      for (const [lines, color, side] of [[sum.added, main, -1], [sum.removed, data.ok ? mix(bad, panel, 0.25) : mix(bad, panel, 0.5), 1]] as const) {
        const long = scale(lines) * k;
        if (long <= 0) continue;
        g.beginPath();
        const [low, high] = side < 0 ? [seat.a - wide, seat.a + wide * 0.25] : [seat.a + wide * 0.35, seat.a + wide];
        piece(g, face, base + 3, base + 3 + long, low, high);
        g.fillStyle = color;
        g.fill();
      }
      g.beginPath();
      piece(g, seat.dial, seat.r - seat.tall / 2, seat.r + seat.tall / 2, seat.a - seat.half, seat.a + seat.half);
      g.lineWidth = 2.4;
      g.strokeStyle = fade(main, k);
      g.stroke();
      g.beginPath();
      cut(g, face, seat.a, seat.r + seat.tall / 2, seat.r + seat.tall / 2 + (base - seat.r - seat.tall / 2) * k);
      g.lineWidth = 1.4;
      g.strokeStyle = fade(main, 0.4 * k * (1 - 0.5 * pulse(part(p, 0.6, 1))));
      g.stroke();
    }
    totals(g, shot);
  },
});
