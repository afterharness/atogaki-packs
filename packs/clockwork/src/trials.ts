import { clamp, defineAnimation, easeInOut, easeOut, fade, mix, part, pulse, ring, type Brush, type Point, type Scene, type Shot } from "@atogaki/stage";
import { VERDICT } from "./clock.js";
import { around, clearOfNames, command, isCrowded, line, noise, onScreen, pop, wheelOn } from "./kit.js";
import { button, disc, groove, ruby, tones } from "./metal.js";
import { movementOf, type Movement } from "./movement.js";
import { balanceWheel, metals, spring, swingOf } from "./plate.js";
import { BARREL, type Reach, type Wheel } from "./train.js";

/** Commands: what the movement does when it is put to the test. */

const WHITE = "#ffffff";
const BLACK = "#000000";

/** Where a command starts from: the barrel, or the agent in the world of another pack. */
function heart(scene: Scene, agent: Point): { at: Point; r: number } {
  const movement = movementOf(scene);
  return movement ? { at: onScreen(scene, movement.train.barrel), r: movement.train.barrel.tip * scene.camera.zoom } : { at: { x: agent.x, y: agent.y }, r: 90 };
}

/** Whether a wheel turns by now, so that a force can run through it. */
const isThere = (scene: Scene, { path }: Wheel): boolean => path === "" || (scene.file(path)?.seen ?? 0) > 0.5;

/**
 * A force that runs through the train: it enters each wheel where it touches
 * the one before, and goes around its rim on both sides, until all of them
 * are under it. `k` is how far it has got, from 0 to 1, and `cool` how much
 * of it is left.
 */
function force(g: Brush, scene: Scene, ways: Map<Wheel, Reach>, k: number, color: string, width: number, cool: (age: number) => number): void {
  const far = Math.max(1, ...[...ways].filter(([wheel]) => isThere(scene, wheel)).map(([, { steps }]) => steps)) + 1;
  g.save();
  clearOfNames(g, scene);
  g.lineCap = "round";
  for (const [wheel, { steps, from }] of ways) {
    if (!isThere(scene, wheel)) continue;
    const own = clamp(k * far - steps);
    const left = cool(k * far - steps - 1);
    if (own <= 0 || left <= 0) continue;
    const at = onScreen(scene, wheel);
    const r = (wheel.r - 7) * scene.camera.zoom;
    const enter = from ? Math.atan2(from.y - wheel.y, from.x - wheel.x) : -Math.PI / 2;
    const half = Math.PI * easeInOut(own);
    g.beginPath();
    g.arc(at.x, at.y, r, enter - half, enter + half);
    g.lineWidth = width;
    g.strokeStyle = fade(color, left);
    g.stroke();
    if (own < 1) for (const side of [-1, 1]) disc(g, around(at, r, enter + side * half), width * 1.15, fade(mix(color, WHITE, 0.6), left));
  }
  g.restore();
}

/** What a failure is about: the files it points at, or the place where the command began. */
const sources = ({ scene, agent }: Shot<"run">): { at: Point; r: number; path: string }[] => {
  const bad = scene.files.filter((file) => file.bad > 0.05);
  const found = bad.map((file) => ({ ...wheelOn(scene, file), path: file.path }));
  return found.length > 0 ? found : [{ ...heart(scene, agent), path: "" }];
};

/**
 * A force goes out from the barrel, and one wheel cannot take it: its tooth is
 * bent, and glows. The jam runs back from there through the whole train, and
 * everything stands still.
 */
export const jam = defineAnimation<"run">({
  id: "clockwork/jam",
  handles: "run",
  when: { ok: false },
  draw(g, shot) {
    const { p, out, scene, theme } = shot;
    const { bad, look } = theme.colors;
    const alpha = 1 - out;
    const movement = movementOf(scene);
    const hit = part(p, VERDICT, VERDICT + 0.05);
    if (movement) {
      if (p < VERDICT + 0.06) force(g, scene, movement.reach(), part(p, 0.08, VERDICT), look, 3.5, (age) => 0.85 * (1 - hit) * clamp(1 - age / 5));
      const source = sources(shot)[0];
      if (hit > 0) force(g, scene, movement.reach(source?.path), part(p, VERDICT, 0.8), bad, 5, (age) => (1 - 0.6 * clamp(age / 2.5)) * alpha);
    }
    for (const { at, r, path } of hit > 0 ? sources(shot) : []) {
      const wheel = movement?.train.wheels.get(path);
      const spot = movement && wheel ? around(at, r, movement.phase(wheel, scene.t) + (movement.bent(wheel, scene.t) * Math.PI * 2) / wheel.teeth) : at;
      const k = easeOut(part(p, VERDICT, VERDICT + 0.3));
      // Splinters fly from where the teeth run into each other.
      for (let splinter = 0; splinter < 12; splinter++) {
        const way = noise(splinter, 3) * Math.PI * 2;
        const long = 10 + 16 * noise(splinter, 8);
        const reach = 16 + 74 * k * (0.5 + noise(splinter, 5));
        line(g, around(spot, reach, way), around(spot, reach + long * (1 - k), way), 3 * (1 - k), fade(mix(bad, WHITE, 0.4), alpha));
      }
      ring(g, spot, 15 + 20 * k, 4, fade(bad, (1 - 0.3 * k) * alpha));
      for (let side = 0; side < 4; side++) line(g, around(spot, 20 + 20 * k, side * (Math.PI / 2) + Math.PI / 4), around(spot, 32 + 20 * k, side * (Math.PI / 2) + Math.PI / 4), 4, fade(bad, alpha));
    }
    command(g, shot);
  },
  affect: ({ p }) => ({ shake: 7 * part(p, VERDICT, VERDICT + 0.01) * (1 - part(p, VERDICT + 0.03, VERDICT + 0.2)), dark: 0.18 * part(p, VERDICT, VERDICT + 0.1) * (1 - part(p, 0.9, 1)) }),
});

/** Splits a round stone into facets that meet in a point off its middle, as it breaks. */
function shards(key: number): { from: number; to: number }[] {
  const cuts = Array.from({ length: 7 }, (_, index) => ((index + 0.25 + 0.5 * noise(index, key)) / 7) * Math.PI * 2);
  return cuts.map((from, index) => ({ from, to: index < 6 ? (cuts[index + 1] as number) : (cuts[0] as number) + Math.PI * 2 }));
}

/** A bearing is put under load until its ruby breaks. */
export const crack = defineAnimation<"run">({
  id: "clockwork/crack",
  handles: "run",
  when: { ok: false },
  draw(g, shot) {
    const { p, out, scene, theme, frame, agent } = shot;
    const { bad, panel } = theme.colors;
    const { gold } = metals(scene);
    const movement = movementOf(scene);
    // Until it breaks, nobody knows which one it will be, unless the train knows it from before.
    const last = scene.steps.findLast(({ step, start }) => step.action === "edit" && start <= scene.t)?.step;
    const file = last?.action === "edit" ? scene.file(last.data.path) : undefined;
    const from = file ? wheelOn(scene, file).at : heart(scene, agent).at;
    const show = pop(part(p, 0.04, 0.22)) * (1 - easeInOut(out));
    if (show > 0) {
      const r = clamp(Math.min(frame.width, frame.height) * 0.088, 80, 110) * show * (isCrowded(shot) ? 0.6 : 1);
      const at = { x: clamp(from.x, r + 60, frame.width - r - 60), y: clamp(from.y, Math.max(scene.inset, 40) + r + 20, frame.height * 0.72 - r) };
      const stone = mix(mix(bad, theme.colors.look, 0.14), BLACK, 0.45);
      const load = part(p, 0.16, VERDICT);
      const broken = part(p, VERDICT, 1);
      const shade = new Path2D();
      shade.arc(at.x + 9, at.y + 12, r * 1.36, 0, Math.PI * 2);
      g.fillStyle = fade(BLACK, 0.4);
      g.fill(shade);
      disc(g, at, r * 1.34, tones(gold).edge);
      disc(g, { x: at.x - 1.5, y: at.y - 1.5 }, r * 1.33, tones(gold).shine);
      disc(g, at, r * 1.315, gold);
      groove(g, at, r * 1.2, 1.5, gold);
      // The load is read off the setting, and goes into the red.
      for (let mark = 0; mark < 48; mark++) {
        const turn = -Math.PI / 2 + (mark / 48) * Math.PI * 2;
        if (mark / 48 < load) line(g, around(at, r * 1.14, turn), around(at, r * 1.26, turn), 4, mix(tones(gold).edge, bad, mark / 48));
      }
      disc(g, at, r * 1.06, mix(stone, BLACK, 0.7));
      const off = around(at, r * 0.22, 0.8);
      for (const [index, { from: a, to: b }] of shards(3).entries()) {
        const middle = (a + b) / 2;
        const apart = r * (0.05 + 0.1 * noise(index, 4)) * easeOut(part(broken, 0, 0.12)) + r * 0.05 * broken;
        const shift = { x: Math.cos(middle) * apart, y: Math.sin(middle) * apart };
        g.beginPath();
        g.moveTo(off.x + shift.x, off.y + shift.y);
        g.arc(at.x + shift.x, at.y + shift.y, r, a, b);
        g.closePath();
        // Each facet has one tone, by how it faces the light. They only show once it is broken.
        const tone = 0.5 + 0.5 * Math.cos(middle + 2.3);
        g.fillStyle = mix(stone, tone > 0.5 ? WHITE : BLACK, broken > 0 ? 0.42 * Math.abs(tone - 0.5) * 2 : 0);
        g.fill();
        if (broken > 0) {
          g.lineWidth = 1.4;
          g.lineJoin = "round";
          g.strokeStyle = fade(mix(stone, WHITE, 0.6), 0.8);
          g.stroke();
        }
      }
      if (broken <= 0) {
        // Whole, it is a dome with a cup for the oil in it, and a pivot that presses down.
        disc(g, { x: at.x - r * 0.04, y: at.y - r * 0.04 }, r * 0.86, mix(stone, bad, 0.22));
        disc(g, { x: at.x - r * 0.09, y: at.y - r * 0.09 }, r * 0.66, mix(stone, bad, 0.42));
        disc(g, { x: at.x + r * 0.02, y: at.y + r * 0.02 }, r * 0.46, mix(stone, BLACK, 0.3));
      }
      g.beginPath();
      g.arc(at.x, at.y, r * 0.8, -2.9, -1.7);
      g.lineWidth = r * 0.07;
      g.lineCap = "round";
      g.strokeStyle = fade(mix(stone, WHITE, 0.75), 0.9 * (1 - broken));
      g.stroke();
      disc(g, at, r * 0.24, mix(panel, BLACK, 0.3));
      button(g, at, r * (0.13 + 0.06 * load), mix(metals(scene).steel, WHITE, 0.25), 1.5);
      // Hairlines announce it.
      for (let hair = 0; hair < 3; hair++) {
        const k = part(load, 0.55 + hair * 0.15, 0.85 + hair * 0.15) * (broken > 0 ? 0 : 1);
        if (k > 0) line(g, around(at, r * 0.2, hair * 2.2 + 0.4), around(at, r * (0.2 + 0.75 * k), hair * 2.2 + 0.4 + 0.2 * k), 2, mix(stone, WHITE, 0.7));
      }
      if (broken > 0) {
        for (let piece = 0; piece < 12; piece++) {
          const k = part(p, VERDICT, VERDICT + 0.4 + 0.12 * noise(piece, 2));
          const way = noise(piece, 6) * Math.PI * 2;
          const spot = around(at, r * (1 + 1.4 * easeOut(k) * (0.4 + noise(piece, 9))), way);
          const size = 11 * (1 - k) * (0.5 + noise(piece, 11));
          g.beginPath();
          for (let corner = 0; corner < 3; corner++) {
            const tip = around({ x: spot.x, y: spot.y + 60 * k * k }, size, way + corner * 2.1 + k * 4);
            corner === 0 ? g.moveTo(tip.x, tip.y) : g.lineTo(tip.x, tip.y);
          }
          g.closePath();
          g.fillStyle = mix(stone, WHITE, 0.25 + 0.3 * noise(piece, 13));
          g.fill();
        }
        ring(g, at, r * (1.36 + 0.5 * easeOut(part(broken, 0, 0.5))), 5 * (1 - part(broken, 0, 0.5)), fade(bad, 1 - out));
      }
    }
    if (movement && p > VERDICT) force(g, scene, movement.reach(file?.path), part(p, VERDICT, 0.9), bad, 3.5, (age) => 0.75 * (1 - clamp(age / 2)) * (1 - out));
    command(g, shot);
  },
  affect: ({ p }) => ({ shake: 6 * part(p, VERDICT, VERDICT + 0.01) * (1 - part(p, VERDICT + 0.03, VERDICT + 0.18)), dark: 0.2 * part(p, 0.05, 0.2) * (1 - part(p, 0.85, 1)) }),
});

/** Runs the force of the barrel through the train in green, as a sign that every wheel turns. */
function pass(g: Brush, shot: Shot<"run">, movement: Movement): void {
  const { p, out, scene, theme } = shot;
  force(g, scene, movement.reach(), part(p, VERDICT, 0.86), theme.colors.good, 4.5, (age) => (1 - part(age, 0.2, 2.6)) * (1 - out));
}

/** The balance comes closer. It hangs still until the command is through, and then begins to swing, further with every beat. */
export const swing = defineAnimation<"run">({
  id: "clockwork/swing",
  handles: "run",
  when: { ok: true },
  draw(g, shot) {
    const { p, out, age, seconds, scene, theme, frame, agent } = shot;
    const { good, panel, mutedOnPanel } = theme.colors;
    const { gold, blue } = metals(scene);
    const movement = movementOf(scene);
    const own = movement?.train.escapement.balance;
    const home = own ? onScreen(scene, own) : { x: agent.x, y: agent.y };
    const small = (own?.r ?? 60) * scene.camera.zoom;
    const near = isCrowded(shot) ? 0 : easeInOut(part(p, 0.03, 0.26)) * (1 - easeInOut(part(p, 0.88, 1)));
    if (movement) pass(g, shot, movement);
    if (near > 0 && out < 1) {
      const r = small + (Math.max(small * 1.15, Math.min(frame.width, frame.height) * 0.16) - small) * near;
      const room = r * 1.32;
      const goal = { x: clamp(home.x, room + 30, frame.width - room - 30), y: clamp(home.y, Math.max(30, scene.inset) + room, frame.height - 190 - room) };
      const at = { x: home.x + (goal.x - home.x) * near, y: home.y + (goal.y - home.y) * near };
      const since = Math.max(0, age - seconds * VERDICT);
      // Far enough apart to be seen, and growing, as it does when a watch is wound.
      const wide = 2.5 * easeOut(since / 0.7);
      const turn = movement && near < 1 ? swingOf(movement, scene.t) * (1 - near) + wide * Math.sin(since * 9.2) * near : wide * Math.sin(since * 9.2);
      const glass = new Path2D();
      glass.arc(at.x, at.y, r * 1.28, 0, Math.PI * 2);
      g.fillStyle = fade(BLACK, 0.35 * near);
      g.save();
      g.translate(10, 14);
      g.fill(glass);
      g.restore();
      disc(g, at, r * 1.28, fade(panel, 0.93 * near));
      ring(g, at, r * 1.28, 4, fade(gold, near));
      // The scale shows how far it swings.
      for (let mark = -24; mark <= 24; mark++) {
        const angle = -Math.PI / 2 + mark * 0.11;
        const lit = Math.abs(mark * 0.11) <= wide + 0.01 && since > 0;
        line(g, around(at, r * 1.1, angle), around(at, r * (mark % 4 ? 1.16 : 1.2), angle), mark % 4 ? 2.5 : 4, fade(lit ? good : mutedOnPanel, (lit ? 1 : 0.5) * near));
      }
      const tip = -Math.PI / 2 + turn;
      balanceWheel(g, scene, at, r, turn, { rim: gold, spring: mix(blue, WHITE, 0.35), screws: mix(gold, WHITE, 0.3) });
      g.beginPath();
      for (const [far, side] of [[1.09, 0], [0.99, -0.045], [0.99, 0.045]] as const) {
        const point = around(at, r * far, tip + side);
        far > 1 ? g.moveTo(point.x, point.y) : g.lineTo(point.x, point.y);
      }
      g.closePath();
      g.fillStyle = since > 0 ? good : mutedOnPanel;
      g.fill();
      disc(g, at, r * 0.1, tones(gold).edge);
      disc(g, at, r * 0.085, gold);
      disc(g, at, r * 0.05, ruby(theme.colors));
    }
    command(g, shot);
  },
});

/** The mainspring is wound while the command runs: coil by coil in the barrel, and mark by mark on the scale around it. */
export const wind = defineAnimation<"run">({
  id: "clockwork/wind",
  handles: "run",
  when: { ok: true },
  draw(g, shot) {
    const { p, out, scene, theme, agent } = shot;
    const { good, panel, look } = theme.colors;
    const { gold, blue } = metals(scene);
    const movement = movementOf(scene);
    const { at, r } = heart(scene, agent);
    const show = part(p, 0, 0.1) * (1 - part(p, 0.9, 1)) * (1 - out);
    if (movement) pass(g, shot, movement);
    if (show > 0 && !isCrowded(shot)) {
      // It is wound in strokes, and the click holds it after each.
      const strokes = 6;
      const reached = part(p, 0.05, VERDICT) * strokes;
      const wound = Math.min(1, (Math.floor(reached) + easeInOut((reached % 1) / 0.6)) / strokes);
      const done = part(p, VERDICT, VERDICT + 0.08);
      const marks = BARREL;
      const scale = new Path2D();
      scale.arc(at.x, at.y, r + 44, 0, Math.PI * 2);
      scale.moveTo(at.x + r + 10, at.y);
      scale.arc(at.x, at.y, r + 10, 0, Math.PI * 2);
      g.save();
      g.globalAlpha *= show;
      g.save();
      g.translate(7, 9);
      g.fillStyle = fade(BLACK, 0.35);
      g.fill(scale, "evenodd");
      g.restore();
      g.fillStyle = fade(panel, 0.94);
      g.fill(scale, "evenodd");
      for (const edge of [10, 44]) ring(g, at, r + edge, 2.5, gold);
      for (let mark = 0; mark < marks; mark++) {
        const angle = -Math.PI / 2 + (mark / marks) * Math.PI * 2;
        const lit = clamp(wound * marks - mark);
        line(g, around(at, r + 18, angle), around(at, r + 36, angle), 4, fade(mix(mix(look, WHITE, 0.2), good, done), 0.2 + 0.8 * lit));
      }
      const inside = r * 0.84;
      disc(g, at, inside, panel);
      spring(g, at, inside * 0.95, inside * 0.3, 3 + 7.5 * wound, -Math.PI / 2 + wound * 9, mix(mix(gold, WHITE, 0.25), good, 0.6 * done), 3.6);
      // The ratchet, with the square that the key turns.
      const turn = wound * Math.PI * 3;
      g.beginPath();
      for (let tooth = 0; tooth < 24; tooth++) {
        const angle = turn + (tooth / 24) * Math.PI * 2;
        const [low, high] = [around(at, inside * 0.27, angle), around(at, inside * 0.33, angle + 0.2)];
        tooth === 0 ? g.moveTo(low.x, low.y) : g.lineTo(low.x, low.y);
        g.lineTo(high.x, high.y);
      }
      g.closePath();
      g.fillStyle = gold;
      g.fill();
      g.lineWidth = 1.5;
      g.strokeStyle = tones(gold).edge;
      g.stroke();
      g.save();
      g.translate(at.x, at.y);
      g.rotate(turn);
      const key = inside * 0.13;
      g.fillStyle = tones(blue).body;
      g.fillRect(-key, -key, key * 2, key * 2);
      g.strokeRect(-key, -key, key * 2, key * 2);
      g.restore();
      // The click jumps with every tooth.
      const jump = pulse((wound * 48) % 1) * 0.16 * (wound < 1 ? 1 : 0);
      const pivot = around(at, inside * 0.62, 0.72);
      const nose = around(pivot, inside * 0.3, 0.72 + Math.PI + 0.35 + jump);
      line(g, pivot, nose, inside * 0.07, mix(gold, WHITE, 0.35));
      disc(g, pivot, inside * 0.07, blue);
      if (done > 0) ring(g, at, r + 44 + 46 * easeOut(part(p, VERDICT, 0.75)), 5 * (1 - part(p, VERDICT, 0.75)), good);
      g.restore();
    }
    command(g, shot);
  },
});
