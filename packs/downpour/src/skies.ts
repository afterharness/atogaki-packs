import { arc, clamp, defineAnimation, easeInOut, easeOut, fade, mix, part, pulse, rounded, safeBottom, tag, terminal, type Brush, type FileState, type Point, type Scene } from "@atogaki/stage";
import { bead, changed, crestOf, footOf, lit, splash, streak, totals } from "./kit.js";
import { FLAT, gleam, horizonOf, ripple } from "./rain.js";
import { COLUMN, ink, scatter, standing, type Sign } from "./signs.js";

/** The web, commits, and the end: what happens in the sky, and when the rain stops. */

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
      const top = scene.crew ? scene.inset + 10 : -10;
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
      lit(g, scene, file, 0, 1.02, mix(good, theme.colors.onPanel, 0.5), 0.9 * on);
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
      for (let x = 0; x <= frame.width + 15; x += 16) g.lineTo(x, level + swing(x));
      g.lineTo(frame.width, low);
      g.closePath();
      g.fillStyle = water;
      g.fill();
      g.beginPath();
      for (let x = 0; x <= frame.width + 15; x += 16) x === 0 ? g.moveTo(x, level + swing(x)) : g.lineTo(x, level + swing(x));
      g.lineWidth = 2.4;
      g.strokeStyle = fade(mix(look, shine, 0.6), alpha * Math.min(1, rise * 6));
      g.stroke();
    }
    for (const file of files) {
      const { view } = file;
      const foot = footOf(file);
      const under = clamp((foot.y - level) / view.h);
      const washed = part(p, 0.4, 0.5);
      lit(g, scene, file, 0, Math.max(under, washed) * 1.03, mix(good, theme.colors.onPanel, 0.35), alpha * 0.9 * Math.max(under > 0 ? rise : 0, washed * (1 - part(p, 0.94, 1) * 0.5)));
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
    const at = { x: frame.width / 2, y: Math.min(safeBottom(frame, 0) - 250, Math.max(horizonOf(scene) + 90, frame.height * 0.66)) };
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
      lit(g, scene, file, 0, show * 1.03, mix(own, theme.colors.onPanel, 0.4), show);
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
    // Light is light, whatever the sky is like.
    const { good, look, agent: shine } = theme.colors;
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
      g.fillStyle = fade(warm, 0.4 * show * (1 - 0.7 * deep));
      rounded(g, { x: x + off - wide, y, w: wide * 2, h: 2 + 5 * deep }, 3);
      g.fill();
    }
    const files = changed(scene);
    for (const file of files) {
      const far = Math.abs(footOf(file).x - x) / (width * 0.5);
      const k = part(p, 0.22 + far * 0.26, 0.46 + far * 0.26);
      if (k <= 0) continue;
      const own = mix(theme.colors.files[file.group % theme.colors.files.length] as string, theme.colors.onPanel, 0.55);
      lit(g, scene, file, 1 - easeOut(k) * 1.1, 1.03, own, 0.95);
      // The side that faces the light has an edge of it, which is the brightest at the bottom, where the light is.
      const side = footOf(file).x > x ? -1 : 1;
      const rim = g.createLinearGradient(0, file.view.y, 0, footOf(file).y);
      rim.addColorStop(0, fade(shine, 0));
      rim.addColorStop(1, fade(shine, 0.7 * easeOut(k) * (1 - 0.6 * far)));
      g.fillStyle = rim;
      g.fillRect(footOf(file).x + side * file.view.w * 0.55 - 0.75, file.view.y, 1.5, file.view.h);
    }
    totals(g, shot);
  },
});
