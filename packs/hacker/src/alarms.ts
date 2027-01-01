import { defineAnimation, easeInOut, easeOut, fade, mix, part, pulse, type Brush, type FileState, type Scene, type Shot } from "@atogaki/stage";
import { NORTH, TURN, along, curve, cut, line, longOf, piece, spot, type Polar, type Way } from "./dial.js";
import { command, engraved, faceOf, isCheck, seatOf, type Face } from "./kit.js";
import { CHANNEL, spread } from "./plan.js";
import { VERDICT } from "./vault.js";

/** Commands. A check that passes opens the way to the core, and a failure closes the vault around the agent. */

/** Where the agent of a step is on the dial. */
function standing({ agent, scene, step }: Shot<"run">, face: Face): Polar {
  if (face.vault) return face.vault.polar(step.agent, scene.t);
  const [dx, dy] = [agent.x - face.x, agent.y - face.y];
  return { r: Math.max(face.core + 20, Math.hypot(dx, dy)), a: Math.atan2(dy, dx) };
}

/** A command moves the dial on: a marker goes around the scale once, ticks jump as it passes, and it locks in at the top. */
export const notch = defineAnimation<"run">({
  id: "hacker/notch",
  handles: "run",
  when: { ok: true },
  draw(g, shot) {
    const { p, out, scene } = shot;
    const { agent, good } = engraved(scene);
    const face = faceOf(scene);
    const alpha = 1 - out;
    const k = easeInOut(part(p, 0.12, VERDICT + 0.05));
    const done = part(p, VERDICT, VERDICT + 0.15);
    const color = mix(agent, good, done);
    curve(g, face, face.size + 18, NORTH, NORTH + TURN * k, 2.4, fade(color, 0.9 * alpha));
    g.beginPath();
    for (let tick = 0; tick < 40 * k; tick++) {
      const a = NORTH + (tick / 40) * TURN;
      const near = 1 - part(k * 40 - tick, 0, 7);
      cut(g, face, a, face.size + 18, face.size + 23 + 9 * near);
    }
    g.lineWidth = 1.8;
    g.strokeStyle = fade(color, 0.8 * alpha);
    g.stroke();
    const end = NORTH + TURN * k;
    g.beginPath();
    piece(g, face, face.size + 12, face.size + 32, end - 0.013, end + 0.013);
    g.fillStyle = fade(color, alpha);
    g.fill();
    // Two arms run back down both sides, and say that it worked.
    const spread = 0.5 * easeOut(part(p, VERDICT + 0.04, VERDICT + 0.3));
    for (const side of [-1, 1]) curve(g, face, face.size + 26, Math.min(NORTH, NORTH + side * spread), Math.max(NORTH, NORTH + side * spread), 5 * (1 - part(p, 0.7, 1)), fade(good, done * alpha));
    command(g, shot);
  },
});

/** Every jaw on the way to the core snaps into line, a heavy bolt slides off the channel, and light runs down it. */
export const openWay = defineAnimation<"run">({
  id: "hacker/open-way",
  handles: "run",
  when: { ok: true, class: "test" },
  draw(g, shot) {
    const { p, out, scene } = shot;
    const { good, panel, mutedOnPanel, onPanel } = engraved(scene);
    const face = faceOf(scene);
    const alpha = 1 - out;
    // The bolt lies across the channel before the outcome is known.
    const there = easeOut(part(p, 0.04, 0.2));
    const back = easeInOut(part(p, VERDICT, VERDICT + 0.2));
    const r = face.size + 20;
    const half = 62 / r;
    const off = (1 - there) * -0.34 + back * 0.36;
    for (const side of [-1, 1]) {
      // Two brackets that hold it.
      const a = NORTH + side * (half * 0.72);
      g.beginPath();
      piece(g, face, r - 16, r + 16, a - 6 / r, a + 6 / r);
      g.fillStyle = fade(mix(panel, mutedOnPanel, 0.5), there * alpha);
      g.fill();
    }
    g.beginPath();
    piece(g, face, r - 9, r + 9, NORTH + off - half, NORTH + off + half);
    g.fillStyle = fade(mix(mix(panel, mutedOnPanel, 0.75), good, back), there * alpha);
    g.fill();
    g.beginPath();
    for (let groove = -2; groove <= 2; groove++) cut(g, face, NORTH + off + (groove * 18) / r, r - 9, r - 1);
    g.lineWidth = 2;
    g.strokeStyle = fade(panel, there * alpha);
    g.stroke();
    // From the outside in, each bar reports that it is in line.
    const bars = [...face.locks].reverse();
    const fall = easeInOut(part(p, VERDICT + 0.08, 0.84));
    for (const [index, bar] of bars.entries()) {
      const at = VERDICT + 0.1 + (index / bars.length) * 0.3;
      const k = part(p, at, at + 0.2);
      if (k <= 0) continue;
      const edge = spread(CHANNEL, bar);
      const run = easeOut(k) * Math.min(1.5, Math.PI - edge);
      for (const side of [-1, 1]) {
        const [from, to] = [NORTH + side * edge, NORTH + side * (edge + run)];
        curve(g, face, bar, Math.min(from, to), Math.max(from, to), 4, fade(good, (1 - part(k, 0.35, 1)) * alpha));
      }
    }
    const [top, bottom] = [face.size + 2, face.core + 10];
    const head = top + (bottom - top) * fall;
    if (fall > 0) {
      const light = g.createLinearGradient(0, face.y - top * face.zoom, 0, face.y - head * face.zoom);
      light.addColorStop(0, fade(good, 0));
      light.addColorStop(1, fade(good, 0.5 * alpha * (1 - part(p, 0.86, 1))));
      g.fillStyle = light;
      g.fillRect(face.x - CHANNEL * face.zoom, face.y - top * face.zoom, CHANNEL * 2 * face.zoom, (top - head) * face.zoom);
      g.fillStyle = fade(onPanel, 0.9 * alpha * (1 - part(fall, 0.96, 1)));
      g.fillRect(face.x - CHANNEL * face.zoom, face.y - head * face.zoom - 1.5, CHANNEL * 2 * face.zoom, 3);
    }
    const reached = part(p, 0.82, 1);
    if (reached > 0) curve(g, face, face.core + 10 + 26 * easeOut(reached), 0, TURN, 2.5 * (1 - reached), fade(good, alpha));
    command(g, shot);
  },
});

/**
 * A guard's round, which finds everything in order: light goes around every
 * lane, and each plate it passes is checked off. Commands that are no check
 * have nothing to say about the plates, so they only send the lights around.
 */
export const rounds = defineAnimation<"run">({
  id: "hacker/rounds",
  handles: "run",
  when: { ok: true },
  draw(g, shot) {
    const { p, out, scene, data } = shot;
    const { onPanel } = engraved(scene);
    const good = isCheck(data.class) ? engraved(scene).good : engraved(scene).agent;
    const face = faceOf(scene);
    const alpha = 1 - out;
    const k = easeInOut(isCheck(data.class) ? part(p, 0.3, 0.9) : part(p, 0.08, 0.6));
    for (const [index, lane] of face.lanes.entries()) {
      // All lanes get around at the same time, each in the other direction than its neighbors.
      const way = index % 2 ? -1 : 1;
      const head = NORTH + way * TURN * k;
      const tail = Math.min(TURN * k, 0.9);
      for (let piece = 0; piece < 6; piece++) {
        const [near, far] = [head - (way * tail * piece) / 6, head - (way * tail * (piece + 1)) / 6];
        curve(g, face, lane, Math.min(near, far), Math.max(near, far), 3, fade(good, (1 - piece / 6) * alpha * (1 - part(k, 0.94, 1)) * (k > 0 ? 1 : 0)));
      }
      if (k <= 0 || k >= 1) continue;
      g.beginPath();
      cut(g, face, head, lane - 8, lane + 8);
      g.lineWidth = 4;
      g.strokeStyle = fade(mix(good, onPanel, 0.5), alpha);
      g.stroke();
    }
    for (const file of isCheck(data.class) ? scene.files : []) {
      if (file.born < 0.5) continue;
      const seat = seatOf(scene, file);
      const index = face.lanes.reduce((best, lane, at) => (Math.abs(lane - seat.r) < Math.abs((face.lanes[best] as number) - seat.r) && lane > seat.r ? at : best), face.lanes.length - 1);
      const way = index % 2 ? -1 : 1;
      const at = ((((seat.a - NORTH) * way) % TURN) + TURN) % TURN;
      const passed = part(k * TURN, at - seat.half, at + seat.half);
      if (passed <= 0) continue;
      const [from, to] = way > 0 ? [seat.a - seat.half, seat.a - seat.half + 2 * seat.half * passed] : [seat.a + seat.half - 2 * seat.half * passed, seat.a + seat.half];
      curve(g, seat.dial, seat.r - seat.tall / 2 - 5, from, to, 2.6, fade(good, alpha));
      check(g, scene, seat.r, seat.a, seat.dial, part(k * TURN, at + seat.half * 0.4, at + seat.half * 0.4 + 0.5), fade(good, alpha));
    }
    command(g, shot);
  },
});

/** A check mark on a plate. */
function check(g: Brush, scene: Scene, r: number, a: number, dial: { x: number; y: number; zoom: number }, k: number, color: string): void {
  if (k <= 0) return;
  const { x, y } = spot(dial, r, a);
  const size = 9 * dial.zoom;
  g.beginPath();
  g.arc(x, y, size * 1.35, 0, TURN);
  g.fillStyle = fade(scene.theme.colors.panel, 0.85 * k);
  g.fill();
  g.beginPath();
  g.moveTo(x - size * 0.6, y);
  g.lineTo(x - size * 0.15, y + size * 0.5);
  g.lineTo(x + size * 0.65, y - size * 0.5);
  g.setLineDash([size * 2.2 * k, size * 5]);
  g.lineWidth = 2.4;
  g.lineJoin = "miter";
  g.lineCap = "butt";
  g.strokeStyle = color;
  g.stroke();
  g.setLineDash([]);
}

/** The way of the trace that a step sets off. In other worlds it comes straight around the rim. */
function wayOf(shot: Shot<"run">, face: Face): Way {
  const { scene, age, seconds } = shot;
  const at = scene.t - age + seconds * VERDICT;
  const own = face.vault?.traces.find((trace) => Math.abs(trace.at - at) < 0.02);
  if (own) return own.way;
  const goal = standing(shot, face);
  return [{ r: face.size, a: goal.a - 2.4 }, { r: face.size, a: goal.a }, goal];
}

/** A trace: a hot line breaks in at the rim, and hunts along the lanes until it has the agent. */
export const trace = defineAnimation<"run">({
  id: "hacker/trace",
  handles: "run",
  when: { ok: false },
  draw(g, shot) {
    const { p, out, scene } = shot;
    const { bad, onPanel } = engraved(scene);
    const face = faceOf(scene);
    const alpha = 1 - out;
    const way = wayOf(shot, face);
    const k = easeInOut(part(p, VERDICT, 0.82));
    const start = way[0] as Polar;
    const hit = part(p, VERDICT - 0.02, VERDICT + 0.14);
    if (hit > 0) {
      // Where it got in.
      const wide = 0.05 + 0.34 * easeOut(hit);
      for (const side of [-1, 1]) curve(g, face, face.size + 8, Math.min(start.a, start.a + side * wide), Math.max(start.a, start.a + side * wide), 7 * (1 - 0.7 * hit), fade(bad, alpha));
    }
    if (k > 0) {
      const long = longOf(way);
      line(g, face, way, 0, k, 2.6, fade(bad, 0.95 * alpha));
      line(g, face, way, Math.max(0, k - 120 / long), k, 6, fade(mix(bad, onPanel, 0.35), 0.9 * alpha * (1 - part(p, 0.84, 0.95))));
      // It tries the cuts next to its way, too, and gives up on them.
      for (const [index, corner] of way.slice(1, -1).entries()) {
        const passed = longOf(way.slice(0, index + 2)) / long;
        const probe = part(k, passed, passed + 0.18);
        if (probe <= 0) continue;
        const aside = Math.sign((way[index + 1] as Polar).a - (way[index] as Polar).a) || 1;
        curve(g, face, corner.r, Math.min(corner.a, corner.a + aside * 0.2 * easeOut(probe)), Math.max(corner.a, corner.a + aside * 0.2 * easeOut(probe)), 1.6, fade(bad, 0.7 * (1 - probe) * alpha));
      }
      const head = along(way, k);
      const { x, y } = spot(face, head.r, head.a);
      const live = alpha * (1 - part(p, 0.82, 0.88));
      g.fillStyle = fade(onPanel, live);
      g.fillRect(x - 4, y - 4, 8, 8);
    }
    const caught = part(p, 0.8, 0.9);
    if (caught > 0) cell(g, face, standing(shot, face), caught, fade(bad, alpha));
    command(g, shot);
  },
  affect: ({ p }) => ({ shake: 6 * part(p, 0.8, 0.81) * (1 - part(p, 0.82, 0.95)), dark: 0.22 * part(p, VERDICT, VERDICT + 0.15) }),
});

/** Four corners that close around the place where the agent is. */
function cell(g: Brush, face: Face, { r, a }: Polar, k: number, color: string): void {
  const room = 24 + 34 * (1 - easeOut(k));
  g.beginPath();
  for (const side of [-1, 1]) {
    for (const up of [-1, 1]) {
      const [x, y] = [r + up * room, a + (side * room) / r];
      const [one, corner, two] = [spot(face, x, y - (side * 13) / r), spot(face, x, y), spot(face, x - up * 13, y)];
      g.moveTo(one.x, one.y);
      g.lineTo(corner.x, corner.y);
      g.lineTo(two.x, two.y);
    }
  }
  g.lineWidth = 3;
  g.lineJoin = "miter";
  g.lineCap = "butt";
  g.strokeStyle = color;
  g.stroke();
}

/** The files that a failure is about, by their plates. */
const suspects = (scene: Scene): FileState[] => scene.files.filter((file) => file.bad > 0.05);

/** A lockdown: shutters run around every lane from the far side, and meet where the agent is. */
export const lockdown = defineAnimation<"run">({
  id: "hacker/lockdown",
  handles: "run",
  when: { ok: false },
  draw(g, shot) {
    const { p, out, scene } = shot;
    const { bad, panel, onPanel } = engraved(scene);
    const face = faceOf(scene);
    const alpha = 1 - out;
    const at = standing(shot, face);
    const lanes = [...face.lanes].reverse();
    for (const [index, lane] of lanes.entries()) {
      const from = VERDICT + index * 0.035;
      const k = easeOut(part(p, from, from + 0.26));
      if (k <= 0) continue;
      // In the agent's own lane they stop short of it.
      const own = Math.abs(lane - at.r) < 6;
      const stop = Math.PI - (own ? 34 / lane : 0);
      const thick = Math.min(11, 30 / lanes.length) * (1 - 0.7 * part(p, 0.8, 1));
      for (const side of [-1, 1]) {
        const [start, end] = [at.a + Math.PI, at.a + Math.PI + side * stop * k];
        const [low, high] = [Math.min(start, end), Math.max(start, end)];
        g.beginPath();
        piece(g, face, lane - thick / 2, lane + thick / 2, low, high);
        g.fillStyle = fade(mix(panel, bad, 0.36), 0.92 * alpha);
        g.fill();
        // Slats, and a bright edge in front.
        g.beginPath();
        const slat = 15 / lane;
        for (let turn = slat; turn < stop * k; turn += slat) cut(g, face, at.a + Math.PI + side * turn, lane - thick / 2, lane + thick / 2);
        g.lineWidth = 1.5;
        g.strokeStyle = fade(panel, 0.8 * alpha);
        g.stroke();
        g.beginPath();
        piece(g, face, lane - thick / 2 - 3, lane + thick / 2 + 3, Math.min(end, end - side * (5 / lane)), Math.max(end, end - side * (5 / lane)));
        g.fillStyle = fade(mix(bad, onPanel, 0.4 * (1 - part(p, 0.72, 0.9))), alpha);
        g.fill();
      }
    }
    for (const file of suspects(scene)) {
      const seat = seatOf(scene, file);
      const k = pulse(part(p, 0.6, 1));
      curve(g, seat.dial, seat.r, seat.a - seat.half, seat.a + seat.half, (seat.tall + 8 * k) * seat.dial.zoom, fade(bad, 0.35 * k * alpha));
    }
    if (p > 0.68) cell(g, face, at, part(p, 0.68, 0.8), fade(bad, alpha));
    command(g, shot);
  },
  affect: ({ p }) => ({ shake: 7 * part(p, 0.66, 0.67) * (1 - part(p, 0.68, 0.84)), dark: 0.3 * part(p, VERDICT, VERDICT + 0.15) }),
});
