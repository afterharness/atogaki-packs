import { arc, clamp, defineAnimation, easeInOut, easeOut, fade, mix, part, pulse, rounded, tag, terminal, type Brush, type FileState, type Point, type Scene } from "@atogaki/stage";
import { bead, changed, command, crestOf, footOf, isCheck, lit, signOf, someoneWrites, splash, streak, totals } from "./kit.js";
import { gleam, horizonOf, ripple } from "./rain.js";
import { COLUMN, ink, scatter, standing, type Sign } from "./signs.js";

/** Commands, the web, commits, subagents, and the end: what the weather does as a whole. */

/** How much flatter a ring on the water is than it is wide. */
const FLAT = 0.24;

/** The water at the foot of the closest file, where whatever starts from the agent starts. */
function below(scene: Scene, agent: Point): Point {
  const files = scene.files.filter((file) => file.born > 0.5);
  const far = (file: FileState) => Math.hypot(footOf(file).x - agent.x, footOf(file).y - agent.y);
  const near = files.reduce<FileState | undefined>((best, file) => (best && far(best) <= far(file) ? best : file), undefined);
  return near ? { x: agent.x, y: footOf(near).y } : { x: agent.x, y: Math.max(agent.y, horizonOf(scene) + 40) };
}

/** The files that a failure is about, or the one closest to the agent if it is about none. */
function suspects(scene: Scene, agent: Point): FileState[] {
  const bad = scene.files.filter((file) => file.bad > 0.05);
  if (bad.length > 0) return bad;
  const files = scene.files.filter((file) => file.born > 0.5);
  const far = (file: FileState) => Math.hypot(footOf(file).x - agent.x, footOf(file).y - agent.y);
  return files.length > 0 ? [files.reduce((best, file) => (far(best) <= far(file) ? best : file))] : [];
}

/**
 * A pass sends one wide ring over the water. It is made of signs that lie on
 * the surface, and every column that it reaches lights up from its foot.
 */
export const wideRing = defineAnimation<"run">({
  id: "downpour/wide-ring",
  handles: "run",
  when: { ok: true },
  draw(g, shot) {
    const { p, out, scene, theme, agent, data, frame } = shot;
    const check = isCheck(data.class);
    const color = check ? theme.colors.good : theme.colors.look;
    const shine = gleam(scene);
    const alpha = 1 - out;
    const from = below(scene, agent);
    // A command that checks nothing only stirs the water around the agent. So does any, next to code that is being read.
    const reach = check && !someoneWrites(scene) ? Math.max(from.x, frame.width - from.x) * 1.12 : 300;
    const k = easeOut(part(p, 0.34, 0.92));
    const radius = reach * k;
    splash(g, from, part(p, 0.32, 0.7), 110, mix(color, shine, 0.4), alpha, 5);
    if (k > 0) {
      const fading = 1 - part(p, 0.74, 1);
      for (const [late, width, strength] of [[0, 3.4, 0.9], [34, 1.8, 0.5], [74, 1.2, 0.28]] as const) ripple(g, from, radius - late, width, fade(mix(color, shine, 0.3), strength * fading * alpha), FLAT);
      // The signs are as far apart everywhere on the ring, so there are more of them as it grows.
      const count = Math.min(150, Math.round((radius * 4.3) / 26));
      const signs: Sign[] = [];
      for (let nth = 0; nth < count; nth++) {
        const angle = (nth / count) * Math.PI * 2;
        const at = { x: from.x + Math.cos(angle) * (radius - 17), y: from.y + Math.sin(angle) * (radius - 17) * FLAT };
        if (at.x < -20 || at.x > frame.width + 20) continue;
        signs.push({ x: at.x, y: at.y / 0.5, key: nth * 11, light: fading * alpha * (0.5 + 0.4 * Math.sin(angle)) });
      }
      g.save();
      g.scale(1, 0.5);
      ink(g, signs, 30, (light) => fade(mix(color, shine, 0.3), light));
      g.restore();
    }
    for (const file of scene.files) {
      if (file.born < 0.5 || file.seen < 0.5) continue;
      const foot = footOf(file);
      const far = Math.hypot(foot.x - from.x, (foot.y - from.y) / FLAT);
      const since = (radius - far) / reach;
      if (since <= 0 || far > reach) continue;
      const climb = easeOut(part(since, 0, 0.3));
      const held = alpha * (1 - part(p, 0.84, 1) * 0.7);
      lit(g, scene, file, 0, climb * 1.1, mix(color, shine, 0.55 * (1 - part(since, 0.1, 0.5))), held * (0.95 - 0.35 * part(since, 0.2, 0.7)));
      ripple(g, foot, file.view.w * (0.8 + 1.4 * climb), 2.4 * (1 - climb), fade(color, alpha));
    }
    command(g, shot);
  },
});

/** A pass opens the clouds: long, slanted shafts of light come down on the files that were at work, and their rain glitters. */
export const clearing = defineAnimation<"run">({
  id: "downpour/clearing",
  handles: "run",
  when: { ok: true },
  draw(g, shot) {
    const { p, out, scene, theme, agent, data } = shot;
    const check = isCheck(data.class);
    const color = check ? theme.colors.good : theme.colors.look;
    const shine = gleam(scene);
    const alpha = 1 - out;
    const own = changed(scene).filter((file) => file.seen > 0.5 || file.created);
    const near = [...own].sort((a, b) => Math.abs(footOf(a).x - agent.x) - Math.abs(footOf(b).x - agent.x));
    // A few shafts with some air between them are light; one for every file would be a fence.
    const files: FileState[] = [];
    for (const file of near) if (files.length < (check ? 5 : 1) && files.every((other) => Math.abs(footOf(other).x - footOf(file).x) > 150 || Math.abs(footOf(other).y - footOf(file).y) > 90)) files.push(file);
    const spots = files.length > 0 ? files.map((file) => ({ foot: footOf(file), wide: clamp(file.view.w * 1.7, 34, 84), file })) : [{ foot: below(scene, agent), wide: 70, file: undefined }];
    const top = scene.inset - 30;
    const lean = 0.2;
    for (const [nth, { foot, wide, file }] of spots.entries()) {
      const on = easeInOut(part(p, 0.32 + nth * 0.045, 0.56 + nth * 0.045)) * (1 - 0.6 * part(p, 0.84, 1)) * alpha;
      if (on <= 0) continue;
      const high = foot.y - top;
      const gap = { x: foot.x + high * lean, y: top };
      const beam = g.createLinearGradient(gap.x, gap.y, foot.x, foot.y);
      beam.addColorStop(0, fade(mix(color, shine, 0.6), 0.02 * on));
      beam.addColorStop(0.25, fade(mix(color, shine, 0.6), 0.16 * on));
      beam.addColorStop(1, fade(mix(color, shine, 0.35), 0.22 * on));
      g.beginPath();
      g.moveTo(gap.x - wide * 0.5, gap.y);
      g.lineTo(gap.x + wide * 0.5, gap.y);
      g.lineTo(foot.x + wide, foot.y);
      g.ellipse(foot.x, foot.y, wide, wide * FLAT, 0, 0, Math.PI);
      g.closePath();
      g.fillStyle = beam;
      g.fill();
      ripple(g, foot, wide, 1.8, fade(mix(color, shine, 0.4), 0.8 * on));
      // What falls through the light is caught by it, one sign at a time.
      const signs: Sign[] = [];
      for (let at = 0; at < 16; at++) {
        const k = (scatter(nth, at, 41) + scene.t * (0.12 + 0.1 * scatter(at, nth, 42))) % 1;
        const side = scatter(nth, at, 43) * 2 - 1;
        const wink = pulse((scatter(nth, at, 44) + scene.t * 0.8) % 1) ** 2;
        signs.push({ x: gap.x + (foot.x - gap.x) * k + side * wide * (0.45 + 0.4 * k), y: top + high * k, key: nth * 17 + at, light: on * wink * pulse(k) ** 0.4 });
      }
      ink(g, signs, 19, (light) => fade(mix(color, shine, 0.6), light));
      if (file) lit(g, scene, file, 1 - easeOut(part(p, 0.42 + nth * 0.045, 0.7 + nth * 0.045)), 1.02, mix(color, shine, 0.45), 0.9 * on);
    }
    command(g, shot);
  },
});

/**
 * A failure turns the rain around. The world runs its own rain backwards, and
 * here the water under the broken files lets go of it: red streaks are torn
 * out of closing rings, and rise into the sky.
 */
export const updraft = defineAnimation<"run">({
  id: "downpour/updraft",
  handles: "run",
  when: { ok: false },
  draw(g, shot) {
    const { p, out, scene, theme, agent, frame } = shot;
    const { bad } = theme.colors;
    const alpha = 1 - out;
    const sources = suspects(scene, agent);
    const spots = sources.length > 0 ? sources.map((file) => ({ foot: footOf(file), wide: file.view.w, size: signOf(file) })) : [{ foot: below(scene, agent), wide: 30, size: 22 }];
    for (const [nth, { foot, wide, size }] of spots.entries()) {
      // Rings run inwards, as in a film played backwards.
      for (const late of [0, 0.1, 0.2, 0.3]) {
        const k = part(p, 0.36 + late, 0.62 + late);
        if (k > 0 && k < 1) ripple(g, foot, 16 + 190 * (1 - easeInOut(k)), 1 + 3 * k, fade(bad, alpha * pulse(k) ** 0.6));
      }
      const count = Math.max(10, Math.round(26 / spots.length) + 5);
      for (let at = 0; at < count; at++) {
        const own = (key: number) => scatter(nth, at, key, 91);
        const side = (own(1) * 2 - 1) * Math.abs(own(2)) ** 0.5;
        const from = 0.42 + 0.3 * own(3);
        const k = part(p, from, from + 0.36);
        if (k <= 0 || k >= 1) continue;
        const high = (foot.y - scene.inset + 60) * (0.6 + 0.5 * own(4));
        const x = foot.x + side * (wide * 0.8 + 105);
        // Those in the middle are right over the column, and rise the fastest.
        const y = foot.y + 10 - high * k ** 1.7 * (1.15 - 0.4 * Math.abs(side));
        streak(g, { x, y }, { long: 6 + Math.round(8 * own(5)), size: size * (0.7 + 0.35 * own(6)), key: nth * 31 + at, color: bad, alpha: alpha * Math.min(1, k * 6) * (1 - k ** 3) * (1 - 0.35 * Math.abs(side)), up: true, stop: foot.y + 8 });
      }
      const pull = pulse(part(p, 0.4, 0.95));
      const dark = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      dark.addColorStop(0, fade(bad, 0.26 * pull * alpha));
      dark.addColorStop(1, fade(bad, 0));
      g.save();
      g.translate(foot.x, foot.y);
      g.scale(220, 220 * FLAT * 1.4);
      g.fillStyle = dark;
      g.fillRect(-1, -1, 2, 2);
      g.restore();
    }
    // The horizon catches the color for a moment.
    const edge = pulse(part(p, 0.4, 0.9)) * alpha;
    g.fillStyle = fade(bad, 0.5 * edge);
    g.fillRect(0, horizonOf(scene) - 1, frame.width, 2);
    command(g, shot);
  },
  affect: ({ p }) => ({ shake: 6 * part(p, 0.42, 0.44) * (1 - part(p, 0.48, 0.7)), dark: 0.22 * pulse(part(p, 0.4, 1)) }),
});

/** A failure makes the water rough: waves run out from the broken files, and everything that was mirrored in it is torn to pieces. */
export const roughWater = defineAnimation<"run">({
  id: "downpour/rough-water",
  handles: "run",
  when: { ok: false },
  draw(g, shot) {
    const { p, out, scene, theme, agent, frame } = shot;
    const { bad } = theme.colors;
    const alpha = 1 - out;
    const sources = suspects(scene, agent);
    const feet = sources.length > 0 ? sources.map(footOf) : [below(scene, agent)];
    const hit = easeOut(part(p, 0.42, 0.52)) * (1 - 0.75 * easeInOut(part(p, 0.6, 1)));
    const first = Math.min(...feet.map(({ y }) => y));
    const room = frame.height - first;
    // Crests all over the water, the highest in front of the files that are broken. Each comes up and goes down in its own time.
    const shelves: { x: number; y: number; wide: number; high: number; deep: number }[][] = [[], [], [], []];
    for (let nth = 0; nth < 170; nth++) {
      const deep = scatter(nth, 1, 171) ** 1.5;
      const x = scatter(nth, 2, 171) * (frame.width + 80) - 40;
      const y = first + 12 + deep * (room - 30);
      const near = Math.max(...feet.map((foot) => Math.exp(-(((x - foot.x) / (230 + 260 * deep)) ** 2))));
      // The trouble starts at the foot and runs towards the front.
      const late = part(p, 0.42 + deep * 0.12, 0.5 + deep * 0.12);
      const beat = 0.5 + 0.5 * Math.sin(scene.t * (5 + 2 * scatter(nth, 3)) + nth * 2.3);
      const light = near * late * hit * (0.45 + 0.55 * beat);
      if (light < 0.06) continue;
      const wide = (12 + 50 * deep) * (0.7 + 0.5 * scatter(nth, 4));
      shelves[Math.min(3, Math.floor(light * 4))]?.push({ x: x + Math.sin(scene.t * 2 + nth) * 8, y, wide, high: wide * 0.42 * (0.25 + 0.75 * beat) * (0.4 + 0.6 * near), deep });
    }
    for (const [step, crests] of shelves.entries()) {
      g.beginPath();
      for (const { x, y, wide, high } of crests) {
        g.moveTo(x - wide, y);
        g.quadraticCurveTo(x - wide * 0.3, y - high * 0.15, x, y - high);
        g.quadraticCurveTo(x + wide * 0.1, y - high * 0.2, x + wide * 0.8, y + high * 0.06);
      }
      g.lineWidth = 1.7;
      g.lineCap = "round";
      g.lineJoin = "round";
      g.strokeStyle = fade(mix(scene.scenery.line, bad, 0.5 + 0.17 * step), ((step + 1) / 4) * alpha);
      g.stroke();
    }
    for (const [nth, file] of sources.entries()) {
      // Pieces of its mirror image, thrown to both sides of its name.
      const foot = footOf(file);
      const size = signOf(file);
      const signs: Sign[] = [];
      for (let row = 0; row < 11; row++) {
        const away = (row % 2 ? 1 : -1) * (file.view.w * 0.9 + (14 + 60 * (row / 11)) * hit * (1 + 0.25 * Math.sin(scene.t * 9 + row)));
        for (const side of [-1, 1]) signs.push({ x: foot.x + away + side * size * 0.34, y: foot.y + 20 + row * size * 0.8, key: nth * 23 + row * 2 + (side > 0 ? 1 : 0), light: part(p, 0.4, 0.46) * (1 - row / 12) * alpha * (1 - part(p, 0.86, 1)) });
      }
      ink(g, signs, size, (light) => fade(bad, light));
      for (const late of [0, 0.08]) splash(g, { x: foot.x, y: foot.y }, part(p, 0.42 + late, 0.8 + late), 150, bad, alpha, nth);
    }
    command(g, shot);
  },
  affect: ({ p }) => ({ shake: 7 * part(p, 0.42, 0.44) * (1 - part(p, 0.48, 0.74)), dark: 0.24 * pulse(part(p, 0.4, 1)) }),
});

/** A place in the sky on the side with more room, clear of the overview of a team. */
function yonder(scene: Scene, agent: Point, share: number): Point & { way: 1 | -1 } {
  const { width, height } = scene.frame;
  const way = agent.x > width / 2 ? -1 : 1;
  return { x: width / 2 + way * width * share, y: Math.max(scene.inset + 110, height * 0.17), way };
}

/**
 * Something from far away: sheet lightning lights up a cloud beyond the
 * horizon, slowly and only once, and the answer comes down to the agent as
 * one long, bright line.
 */
export const farLightning = defineAnimation<"web">({
  id: "downpour/far-lightning",
  handles: "web",
  draw(g, { data, p, out, scene, theme, agent, frame }) {
    const fine = data.status === null || data.status < 400;
    const color = fine ? theme.colors.look : theme.colors.bad;
    const shine = gleam(scene);
    const alpha = 1 - out;
    const line = Math.max(horizonOf(scene), scene.inset + 260);
    const { x, y } = yonder(scene, agent, 0.27);
    // It swells and goes down again, without a flicker.
    const flare = pulse(part(p, 0.06, 0.72)) ** 1.4 * alpha;
    const wide = Math.min(frame.width * 0.3, 430);
    for (const [dx, dy, size, strength] of [[0, 0, 1, 0.34], [-0.42, 0.12, 0.66, 0.24], [0.46, 0.08, 0.6, 0.22], [0.1, 0.5, 0.9, 0.16]] as const) {
      const cloud = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      cloud.addColorStop(0, fade(mix(color, shine, 0.4), strength * flare));
      cloud.addColorStop(0.5, fade(color, strength * 0.4 * flare));
      cloud.addColorStop(1, fade(color, 0));
      g.save();
      g.translate(x + dx * wide, y + dy * (line - y) * 0.6);
      g.scale(wide * size, wide * size * 0.42);
      g.fillStyle = cloud;
      g.fillRect(-1, -1, 2, 2);
      g.restore();
    }
    // The bolt is drawn from the cloud to the water, with two arms that branch off it and run dry.
    const grown = easeInOut(part(p, 0.12, 0.42));
    const steps = 11;
    const crooked = (from: Point, to: Point, key: number): Point[] =>
      Array.from({ length: steps + 1 }, (_, nth) => {
        const k = nth / steps;
        return { x: from.x + (to.x - from.x) * k + (nth === 0 ? 0 : (scatter(key, nth) - 0.5) * 52 * (1 - 0.5 * k)), y: from.y + (to.y - from.y) * k };
      });
    const stem = crooked({ x, y: y + 10 }, { x: x - 30, y: line }, 3);
    const arm = (nth: number, dx: number, dy: number, key: number) => {
      const from = stem[nth] as Point;
      return crooked(from, { x: from.x + dx, y: from.y + (line - from.y) * dy }, key);
    };
    for (const [points, until, width] of [[stem, grown, 2.4], [arm(3, -140, 0.62, 8), part(grown, 0.3, 0.9), 1.3], [arm(5, 120, 0.7, 12), part(grown, 0.45, 1), 1.3]] as const) {
      g.beginPath();
      for (const [nth, point] of points.slice(0, Math.floor(steps * until) + 1).entries()) nth === 0 ? g.moveTo(point.x, point.y) : g.lineTo(point.x, point.y);
      g.lineWidth = width;
      g.lineJoin = "round";
      g.lineCap = "round";
      g.strokeStyle = fade(mix(color, shine, 0.6), flare * 0.9);
      g.stroke();
    }
    // The answer.
    const drop = easeInOut(part(p, 0.46, 0.74));
    if (drop > 0) {
      const size = 27;
      const top = scene.inset > 0 ? scene.inset + 10 : -10;
      const goal = agent.y - 22;
      const head = top + (goal - top) * drop;
      // In the end it runs into the agent, from the top down.
      const gone = part(p, 0.82, 1) * 1.1;
      const signs: Sign[] = [];
      for (let nth = 0; nth * size * 0.86 < head - top; nth++) {
        const y = head - nth * size * 0.86;
        const share = (y - top) / (goal - top);
        signs.push({ x: agent.x, y, key: nth * 5, light: alpha * (gone > 0 ? part(share, gone - 0.1, gone) : 1) * Math.max(0.66, 1 - nth * 0.05) });
      }
      ink(g, signs, size, (light) => fade(mix(color, shine, clamp(light * 1.6 - 0.9)), light));
      splash(g, { x: agent.x, y: agent.y + 8 }, part(p, 0.72, 1), 110, color, alpha, 3);
    }
    tag(g, scene, data.host, { x, y: y - 54 }, { size: 24, anchor: "center", alpha: part(p, 0.08, 0.24) * alpha, color });
  },
});

/** Circles that make up the shape of a cloud, in shares of its width. */
const PUFFS = [[-0.36, 0.05, 0.15], [-0.14, -0.1, 0.22], [0.13, -0.02, 0.19], [0.35, 0.06, 0.15]] as const;

/** A cloud made of signs drifts in from somewhere else, is asked, and rains its answer on the agent. */
export const cloud = defineAnimation<"web">({
  id: "downpour/cloud",
  handles: "web",
  draw(g, { data, p, out, scene, theme, agent, frame }) {
    const fine = data.status === null || data.status < 400;
    const color = fine ? theme.colors.look : theme.colors.bad;
    const shine = gleam(scene);
    const alpha = (1 - out) * (1 - part(p, 0.9, 1) * 0.5);
    const away = yonder(scene, agent, 0.2);
    const wide = Math.min(frame.width * 0.4, 380);
    const come = easeOut(part(p, 0, 0.3));
    const over = easeInOut(part(p, 0.34, 0.6));
    // It comes as close as it can without leaving the frame.
    const goal = clamp(agent.x, wide * 0.56, frame.width - wide * 0.56);
    const at = { x: away.x + away.way * (1 - come) * frame.width * 0.4 + (goal - away.x) * over, y: scene.inset + 176 };
    const size = 21;
    const signs: Sign[] = [];
    const charged = part(p, 0.3, 0.42);
    for (let row = -9; row <= 3; row++) {
      for (let column = -14; column <= 14; column++) {
        const spot = { x: column * size * 0.72 + (row % 2) * size * 0.36, y: row * size * 0.84 };
        const deep = Math.max(...PUFFS.map(([x, y, r]) => 1 - Math.hypot(spot.x / wide - x, spot.y / wide - y) / r));
        if (deep <= 0 || spot.y > wide * 0.13) continue;
        const own = scatter(row + 9, column + 20);
        signs.push({ x: at.x + spot.x + Math.sin(scene.t + row) * 3, y: at.y + spot.y, key: row * 31 + column + 500 + (own > 0.7 ? Math.floor(scene.t * 2 + own * 5) : 0), light: come * alpha * (0.34 + 0.24 * own + 0.34 * charged * Math.max(0, 1 - Math.abs(((scene.t * 0.9 + column * 0.05) % 1) - 0.5) * 3) + 0.2 * Math.min(1, (1 - deep) * 1.2)) });
      }
    }
    ink(g, signs, size, (light) => fade(mix(color, shine, clamp(light * 1.5 - 0.6)), light));
    const ask = part(p, 0.12, 0.34);
    if (ask > 0 && ask < 1) bead(g, arc(agent, { x: at.x, y: at.y + 30 }, easeInOut(ask), 0.2), 8 * (1 - ask * 0.4), fade(shine, alpha));
    const shower = part(p, 0.5, 0.58) * (1 - part(p, 0.84, 0.94)) * alpha;
    if (shower > 0) {
      const [top, floor] = [at.y + wide * 0.14, agent.y];
      for (let nth = 0; nth < 9; nth++) {
        const side = (nth - 4) / 4;
        const k = (scene.t * (1.1 + 0.4 * scatter(nth, 61)) + scatter(nth, 62)) % 1;
        const y = top + (floor - top) * k;
        // It starts as wide as the cloud, and ends in the agent.
        const x = at.x + side * wide * 0.3 + (agent.x + side * 20 - at.x - side * wide * 0.3) * k ** 1.3;
        streak(g, { x, y }, { long: 7, size: 20, key: nth * 9, color, head: shine, alpha: shower * Math.min(1, k * 6, (1 - k) * 8) * (1 - 0.3 * Math.abs(side)) });
      }
      splash(g, { x: agent.x, y: agent.y + 8 }, (scene.t * 1.6) % 1, 80, color, 0.8 * shower, Math.floor(scene.t * 1.6));
    }
    tag(g, scene, data.host, { x: at.x, y: at.y - wide * 0.33 - 16 }, { size: 24, anchor: "center", alpha: part(p, 0.12, 0.28) * alpha, color });
  },
});

/** The plate with the subject of a commit. */
const subject = (g: Brush, scene: Scene, text: string, p: number, out: number, mark: string): void => void terminal(g, scene, text, part(p, 0, 0.34), { alpha: 1 - out, from: "●", mark });

/**
 * A commit stops the rain in the air. For one breath everything hangs still,
 * and a light goes over it. Then all of it falls at once.
 */
export const stillness = defineAnimation<"commit">({
  id: "downpour/stillness",
  handles: "commit",
  draw(g, { data, p, out, scene, theme, agent, frame, age, seconds }) {
    const shine = gleam(scene);
    const { good } = theme.colors;
    const { width, height } = frame;
    const line = horizonOf(scene);
    const reach = Math.hypot(width, height);
    // The fall goes on a little beyond the step.
    const fall = part(age, seconds * 0.72, seconds * 0.72 + 0.42);
    const light = easeInOut(part(p, 0.3, 0.72)) * 1.15;
    for (let nth = 0; nth < 84; nth++) {
      const own = (key: number) => scatter(nth, key, 131);
      const near = own(1) ** 2;
      const at = { x: own(2) * width, y: scene.inset + own(3) ** 1.1 * (height * 0.8 - scene.inset) };
      const land = Math.max(at.y + 30, line + 20 + near * (height - line - 60));
      const there = easeOut(part(p, 0.14 + 0.1 * own(4), 0.3 + 0.1 * own(4)));
      const y = at.y + (land - at.y) * fall ** 2 - (1 - there) * 40;
      const passed = Math.hypot(at.x - agent.x, at.y - agent.y) / reach;
      const wink = Math.max(0, 1 - Math.abs(light - passed) * 7);
      const size = 2.4 + 5 * near;
      const shown = there * (fall < 1 ? 1 : 0) * (0.34 + 0.3 * near + 0.5 * wink) * (1 - out * 0.5);
      bead(g, { x: at.x, y }, size * (1 + 0.5 * wink), fade(mix(scene.scenery.line, shine, 0.35 + 0.65 * wink), shown));
      // Drawn out behind it as it falls.
      if (fall > 0 && fall < 1) {
        g.fillStyle = fade(shine, 0.3 * shown);
        g.fillRect(at.x - size * 0.2, y - 60 * fall - size * 2, size * 0.4, 60 * fall);
      }
      splash(g, { x: at.x, y: land }, part(age, seconds * 0.72 + 0.4, seconds + 0.5), 34 + 50 * near, mix(scene.scenery.line, shine, 0.5), 0.8 * (1 - out), nth);
    }
    for (const file of changed(scene)) {
      const passed = Math.hypot(crestOf(file).x - agent.x, crestOf(file).y - agent.y) / reach;
      const on = part(light, passed, passed + 0.16) * (1 - part(p, 0.84, 1)) * (1 - out);
      lit(g, scene, file, 0, 1.02, mix(good, shine, 0.5), 0.9 * on);
    }
    subject(g, scene, data.subject, p, out, theme.colors.agent);
  },
});

/**
 * A commit is a high-water mark: the water rises over everything that was
 * changed, and when it has gone down again, a bright line is left on each
 * column at the height that it reached.
 */
export const highWater = defineAnimation<"commit">({
  id: "downpour/high-water",
  handles: "commit",
  draw(g, { data, p, out, scene, theme, frame }) {
    const shine = gleam(scene);
    const { good, look } = theme.colors;
    const alpha = 1 - out;
    const files = changed(scene);
    if (files.length === 0) return subject(g, scene, data.subject, p, out, theme.colors.agent);
    const low = Math.max(...files.map((file) => footOf(file).y)) + 6;
    const high = Math.max(scene.inset + 30, Math.min(...files.map((file) => crestOf(file).y)) - 24);
    const rise = easeInOut(part(p, 0.1, 0.46)) * (1 - easeInOut(part(p, 0.58, 0.92)));
    const level = low + (high - low) * rise;
    const swing = (x: number) => Math.sin(x / 130 + scene.t * 2.2) * 4 * rise + Math.sin(x / 47 - scene.t * 3) * 1.6 * rise;
    if (rise > 0.002) {
      const water = g.createLinearGradient(0, level, 0, low);
      water.addColorStop(0, fade(mix(scene.scenery.horizon, look, 0.35), 0.42 * alpha));
      water.addColorStop(1, fade(mix(scene.scenery.ground, look, 0.16), 0.2 * alpha));
      g.beginPath();
      g.moveTo(0, low);
      for (let x = 0; x <= frame.width; x += 16) g.lineTo(x, level + swing(x));
      g.lineTo(frame.width, low);
      g.closePath();
      g.fillStyle = water;
      g.fill();
      g.beginPath();
      for (let x = 0; x <= frame.width; x += 16) x === 0 ? g.moveTo(x, level + swing(x)) : g.lineTo(x, level + swing(x));
      g.lineWidth = 2.4;
      g.strokeStyle = fade(mix(look, shine, 0.6), alpha * Math.min(1, rise * 6));
      g.stroke();
    }
    for (const file of files) {
      const { view } = file;
      const foot = footOf(file);
      const under = clamp((foot.y - level) / view.h);
      const washed = part(p, 0.4, 0.5);
      lit(g, scene, file, 0, Math.max(under, washed) * 1.03, mix(good, shine, 0.35), alpha * 0.9 * Math.max(under > 0 ? rise : 0, washed * (1 - part(p, 0.94, 1) * 0.5)));
      // The mark stays just below the top of each of them.
      const mark = part(p, 0.56, 0.74) * alpha;
      if (mark <= 0) continue;
      g.fillStyle = fade(shine, mark);
      g.fillRect(foot.x - view.w * 0.95 * mark, view.y - 5, view.w * 1.9 * mark, 3);
      bead(g, { x: foot.x + view.w * 0.95, y: view.y + 4 + 26 * part(p, 0.78, 1) }, 3.4 * mark * (1 - part(p, 0.9, 1)), fade(shine, alpha));
    }
    subject(g, scene, data.subject, p, out, theme.colors.agent);
  },
});

/** The drop falls into the water, which throws up a crown, and every point of the crown is a new agent with a color of its own. */
export const crown = defineAnimation<"spawn">({
  id: "downpour/crown",
  handles: "spawn",
  draw(g, { data, p, out, scene, theme, agent }) {
    const shine = gleam(scene);
    const alpha = 1 - out;
    const at = { x: agent.x, y: agent.y + 6 };
    const colors = data.agents.map(({ id }, nth) => scene.agents.find((item) => item.id === id)?.color ?? (theme.colors.files[nth % theme.colors.files.length] as string));
    const hit = part(p, 0.48, 1);
    // The sheet of water that is thrown up, with a tip for everyone. Between the tips it hangs down in bows.
    const up = pulse(part(p, 0.48, 0.86)) ** 0.7;
    const wide = 34 + 118 * easeOut(hit);
    const tips = clamp(data.agents.length * 2 + 1, 7, 13);
    if (up > 0) {
      const tip = (nth: number): Point => {
        const side = (nth / (tips - 1)) * 2 - 1;
        return { x: at.x + side * wide * (1 + 0.2 * up), y: at.y - (46 + 40 * scatter(nth, 5)) * up * (1 - 0.45 * side * side) };
      };
      g.beginPath();
      g.moveTo(at.x - wide, at.y);
      g.lineTo(tip(0).x, tip(0).y);
      for (let nth = 1; nth < tips; nth++) {
        const [a, b] = [tip(nth - 1), tip(nth)];
        g.quadraticCurveTo((a.x + b.x) / 2, Math.max(a.y, b.y) + 44 * up, b.x, b.y);
      }
      g.lineTo(at.x + wide, at.y);
      g.ellipse(at.x, at.y, wide, wide * FLAT, 0, 0, Math.PI);
      g.closePath();
      const sheet = g.createLinearGradient(0, at.y - 80, 0, at.y + 20);
      sheet.addColorStop(0, fade(shine, 0.5 * up * alpha));
      sheet.addColorStop(1, fade(scene.scenery.line, 0.06 * up * alpha));
      g.fillStyle = sheet;
      g.fill();
      for (let nth = 0; nth < tips; nth++) bead(g, { x: tip(nth).x, y: tip(nth).y - 7 }, 4.2 * up, fade(colors[nth % colors.length] ?? shine, alpha));
    }
    for (const [nth, color] of colors.entries()) {
      const k = part(p, 0.48 + nth * 0.02, 0.94 + nth * 0.006);
      ripple(g, at, (70 + 46 * nth) * easeOut(k), 3 * (1 - k) * (k > 0 ? 1 : 0), fade(color, alpha));
    }
    splash(g, at, hit, 190, shine, 0.8 * alpha, 9);
    for (const [nth, { id, name }] of data.agents.entries()) {
      const helper = scene.agents.find((item) => item.id === id);
      if (!helper || helper.presence <= 0) continue;
      // Each has its name below it, once it is out of the crowd.
      tag(g, scene, name, { x: helper.x, y: helper.y + 30 }, { size: 22, anchor: "top", alpha: part(p, 0.7 + nth * 0.008, 0.82 + nth * 0.008) * alpha });
    }
  },
});

/** How far below the foot of a file its mirror image begins, so that the name of its folder stays readable. */
const clearOf = (file: FileState): number => file.view.w * 1.3;

/** Signs of a file upside down in calm water, which hardly move. */
function mirrored(g: Brush, scene: Scene, file: FileState, color: string, show: number): void {
  const { view } = file;
  const foot = footOf(file);
  const row = view.w * 0.58;
  const rows = Math.floor(Math.min(view.h * 0.84, scene.frame.height - foot.y - clearOf(file) - 20) / row);
  const signs: Sign[] = [];
  for (let nth = 0; nth < rows * show; nth++) {
    const share = nth / rows;
    const sway = Math.sin(scene.t * 1.1 + nth * 0.6 + file.index) * 3.4 * share;
    for (const side of [-1, 1]) signs.push({ x: foot.x + sway + side * view.w * COLUMN.apart, y: foot.y + clearOf(file) + nth * row, key: standing(file.index, side, nth, scene.t).key, light: 0.8 * (1 - share) ** 1.3 * show });
  }
  ink(g, signs, view.w * COLUMN.sign, (light) => fade(color, light));
}

/** The end: the rain has stopped. One last drop falls, its ring runs out, and the files that were changed stand in still water. */
export const stillWater = defineAnimation<"end">({
  id: "downpour/still-water",
  handles: "end",
  draw(g, shot) {
    const { p, data, scene, theme, frame } = shot;
    const { good, bad, panel } = theme.colors;
    const shine = gleam(scene);
    const color = data.ok ? good : bad;
    const files = changed(scene);
    const fall = part(p, 0.05, 0.2);
    const at = { x: frame.width / 2, y: Math.min(frame.height - 250, Math.max(horizonOf(scene) + 90, frame.height * 0.66)) };
    if (fall < 1) {
      streak(g, { x: at.x, y: (at.y + 40) * fall ** 1.6 - 60 }, { long: 9, size: 24, key: 7, color: mix(color, shine, 0.4), alpha: part(p, 0.03, 0.07) });
      bead(g, { x: at.x, y: (at.y + 40) * fall ** 1.6 - 40 }, 9, shine);
    }
    splash(g, at, part(p, 0.2, 0.5), 150, mix(color, shine, 0.5), 1, 4);
    for (const late of [0, 0.06, 0.14]) {
      const k = easeOut(part(p, 0.2 + late, 0.95));
      ripple(g, at, frame.width * 0.62 * k, 2.6 * (1 - k) * (k > 0 ? 1 : 0), fade(mix(color, shine, 0.3), 0.9 * (1 - k)), FLAT);
    }
    for (const file of files) {
      const foot = footOf(file);
      const far = Math.hypot(foot.x - at.x, (foot.y - at.y) / FLAT) / frame.width;
      const show = easeInOut(part(p, 0.24 + far * 0.3, 0.5 + far * 0.3));
      if (show <= 0) continue;
      // Its name makes room for what it is a name of.
      const [top, deep] = [foot.y + clearOf(file) * 0.72, Math.max(file.view.h * 0.9, file.view.w * 6)];
      const water = mix(scene.scenery.ground, panel, 0.3);
      const dark = g.createLinearGradient(0, top, 0, top + deep);
      for (const [at, strength] of [[0, 0], [0.05, 0.94], [0.7, 0.94], [1, 0]] as const) dark.addColorStop(at, fade(water, strength * show));
      g.fillStyle = dark;
      g.fillRect(foot.x - file.view.w * 0.55, top, file.view.w * 1.1, deep);
      const own = mix(theme.colors.files[file.group % theme.colors.files.length] as string, color, data.ok ? 0.25 : 0.7);
      lit(g, scene, file, 0, show * 1.03, mix(own, shine, 0.4), show);
      mirrored(g, scene, file, own, show);
    }
    totals(g, shot);
  },
});

/** A good end: the first light comes up behind the horizon, lays a road over the water, and passes along the columns. */
export const firstLight = defineAnimation<"end">({
  id: "downpour/first-light",
  handles: "end",
  when: { ok: true },
  draw(g, shot) {
    const { p, scene, theme, frame } = shot;
    const { good, look } = theme.colors;
    const shine = gleam(scene);
    const { width, height } = frame;
    const line = horizonOf(scene);
    const up = easeInOut(part(p, 0.04, 0.55));
    const x = width * 0.5;
    const warm = mix(mix(look, good, 0.5), shine, 0.55);
    for (const [wide, tall, strength] of [[0.62, 0.5, 0.3], [0.36, 0.24, 0.42], [0.2, 0.09, 0.6]] as const) {
      const dawn = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      dawn.addColorStop(0, fade(warm, strength * up));
      dawn.addColorStop(0.5, fade(warm, strength * 0.32 * up));
      dawn.addColorStop(1, fade(warm, 0));
      g.save();
      g.beginPath();
      g.rect(0, 0, width, line);
      g.clip();
      g.translate(x, line);
      g.scale(width * wide, height * tall);
      g.fillStyle = dawn;
      g.fillRect(-1, -1, 2, 1);
      g.restore();
    }
    const edge = g.createLinearGradient(x - width * 0.5 * up, 0, x + width * 0.5 * up, 0);
    for (const [at, alpha] of [[0, 0], [0.5, 1], [1, 0]] as const) edge.addColorStop(at, fade(shine, alpha * up));
    g.fillStyle = edge;
    g.fillRect(x - width * 0.5 * up, line - 1.5, width * up, 3);
    // The road of light: flat pieces, wider and further apart towards the front, that never lie quite still.
    for (let nth = 0; nth < 30; nth++) {
      const deep = (nth / 30) ** 1.5;
      const y = line + 5 + deep * (height - line - 20);
      const show = part(up, deep * 0.7, deep * 0.7 + 0.3);
      const wide = (30 + 190 * deep) * (0.55 + 0.45 * Math.sin(scene.t * (1.4 + 0.4 * scatter(nth, 2)) + nth * 1.9));
      const off = Math.sin(scene.t * 0.9 + nth * 2.3) * (6 + 34 * deep);
      g.fillStyle = fade(warm, 0.5 * show * (1 - 0.72 * deep));
      rounded(g, { x: x + off - wide, y, w: wide * 2, h: 2 + 5 * deep }, 3);
      g.fill();
    }
    const files = changed(scene);
    for (const file of files) {
      const far = Math.abs(footOf(file).x - x) / (width * 0.5);
      const k = part(p, 0.22 + far * 0.26, 0.46 + far * 0.26);
      if (k <= 0) continue;
      const own = mix(theme.colors.files[file.group % theme.colors.files.length] as string, shine, 0.55);
      lit(g, scene, file, 1 - easeOut(k) * 1.1, 1.03, own, 0.95);
      // The side that faces the light has an edge of it.
      const side = footOf(file).x > x ? -1 : 1;
      g.fillStyle = fade(shine, 0.8 * easeOut(k));
      g.fillRect(footOf(file).x + side * file.view.w * 0.56 - 1, file.view.y, 2, file.view.h * easeOut(k));
    }
    totals(g, shot);
  },
});
