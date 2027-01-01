import { besideFile, clamp, codeBeside, defineAnimation, diff, easeInOut, easeOut, fade, mix, panel, part, pulse, type Box, type Brush, type FileState, type Point, type Scene, type Shot } from "@atogaki/stage";
import { aside, bead, crestOf, footOf, lit, signOf, splash, streak, summary } from "./kit.js";
import { gleam, ripple } from "./rain.js";
import { ink, scatter, type Sign } from "./signs.js";

/** Edits: what an agent writes comes down on a file, and what it takes away runs off. */

/** The code beside the column, or the name of the file if there is no code to read. */
function finish(g: Brush, shot: Shot<"edit">, file: FileState): Box | null {
  const box = codeBeside(g, shot);
  if (!box) aside(g, shot.scene, summary(file.path, shot.data), file, part(shot.p, 0.04, 0.16) * (1 - shot.out));
  return box;
}

/** How many of something there are for a number of lines: more for more, and never a crowd. */
const some = (lines: number, least: number, most: number, pace = 1.6): number => (lines <= 0 ? 0 : clamp(Math.round(pace * Math.sqrt(lines)), least, most));

/** Lines that are taken away run down the outside of a column as red signs, and dissolve in the water. */
function runoff(g: Brush, { data, p, out, theme }: Shot<"edit">, file: FileState): void {
  const { bad } = theme.colors;
  const { view } = file;
  const foot = footOf(file);
  const size = signOf(file) * 0.9;
  const count = some(data.removed, 2, 8);
  for (let nth = 0; nth < count; nth++) {
    const from = 0.05 + (0.45 * nth) / count;
    const k = part(p, from, from + 0.3);
    const side = nth % 2 ? 1 : -1;
    const x = foot.x + side * view.w * (0.66 + 0.2 * scatter(nth, file.index));
    const high = view.h * (0.95 - 0.3 * scatter(nth, 7));
    if (k > 0 && k < 1) streak(g, { x, y: foot.y - high * (1 - k ** 1.6) + 30 * k }, { long: 5, size, key: nth * 9 + 2, color: bad, alpha: (1 - out) * Math.min(1, k * 5), stop: foot.y + 4 });
    splash(g, { x, y: foot.y + 5 }, part(p, from + 0.27, from + 0.5), 46, bad, 0.9 * (1 - out), nth);
  }
}

/** Every few new lines are a drop of their own: it falls from the sky, bursts on the column, and the column is higher. */
export const drops = defineAnimation<"edit">({
  id: "downpour/drops",
  handles: "edit",
  draw(g, shot) {
    const { visits, data, p, out, scene, theme } = shot;
    const file = visits[0]?.file;
    if (!file) return;
    const { good } = theme.colors;
    const shine = gleam(scene);
    const alpha = 1 - out;
    const crest = crestOf(file);
    const size = signOf(file);
    const count = some(data.added, 3, 13);
    for (let nth = 0; nth < count; nth++) {
      const from = 0.08 + (0.6 * nth) / count;
      const k = part(p, from, from + 0.14);
      const x = crest.x + (scatter(nth, file.index, 3) - 0.5) * file.view.w * 0.9;
      const top = Math.min(crest.y - 320, scene.inset + 20);
      const y = top + (crest.y - top) * k ** 1.5;
      if (k > 0 && k < 1) {
        streak(g, { x, y: y - size * 1.3 }, { long: 7, size, key: nth * 13, color: good, head: good, alpha: alpha * Math.min(1, k * 4) });
        bead(g, { x, y }, size * 0.42, fade(mix(good, shine, 0.7), alpha));
      }
      const burst = part(p, from + 0.14, from + 0.3);
      if (burst <= 0 || burst >= 1) continue;
      ripple(g, { x: crest.x, y: crest.y + 2 }, file.view.w * (0.5 + 1.3 * easeOut(burst)), 2.6 * (1 - burst), fade(good, alpha));
      // It bursts into signs that are thrown to the sides and come down a little lower.
      const pieces: Sign[] = [];
      for (let piece = 0; piece < 6; piece++) {
        const way = (piece - 2.5) / 2.5;
        pieces.push({ x: crest.x + way * (18 + 46 * easeOut(burst)), y: crest.y - 74 * burst * (1 - burst) * (1.6 - Math.abs(way)) + 46 * burst * burst, key: nth * 7 + piece, light: (1 - burst) * alpha });
      }
      ink(g, pieces, size * 0.8, (light) => fade(mix(good, shine, 0.4), light));
    }
    runoff(g, shot, file);
    finish(g, shot, file);
  },
});

/**
 * The code is a roof in the rain. Drops burst on its edge, run along it, and
 * fall off both ends in curtains. The text stays dry, and one thin stream
 * finds its way over to the column.
 */
export const shelter = defineAnimation<"edit">({
  id: "downpour/shelter",
  handles: "edit",
  abstract: false,
  needs: ["lines"],
  draw(g, shot) {
    const { visits, p, out, scene, theme, frame } = shot;
    const file = visits[0]?.file;
    if (!file) return;
    const { good } = theme.colors;
    const shine = gleam(scene);
    const alpha = part(p, 0.04, 0.16) * (1 - out);
    const box = finish(g, shot, file);
    if (!box) return;
    const rain = mix(scene.scenery.line, good, 0.5);
    // A wet edge on the top of the roof.
    g.fillStyle = fade(mix(rain, shine, 0.5), 0.9 * alpha);
    g.fillRect(box.x - 6, box.y - 3, box.w + 12, 2.5);
    const t = scene.t;
    // Right below the overview of a team there is no room for rain.
    const high = Math.min(300, box.y - scene.inset - (scene.inset > 0 ? 20 : -30));
    for (let nth = 0; nth < (high > 70 ? 15 : 0); nth++) {
      const own = (key: number) => scatter(nth, key, 77);
      const lap = 0.85 + 0.5 * own(1);
      const k = (t / lap + own(2)) % 1;
      const x = box.x + box.w * ((nth + 0.15 + 0.7 * scatter(nth, Math.floor(t / lap + own(2)))) / 15);
      const fall = Math.min(1, k / 0.55);
      if (fall < 1) streak(g, { x, y: box.y - 12 - high * (1 - fall ** 1.3) }, { long: 8, size: 19, key: nth + 31, color: rain, head: shine, alpha: alpha * Math.min(1, fall * 4) });
      const burst = part(k, 0.55, 0.8);
      if (burst > 0 && burst < 1) for (const way of [-1, -0.35, 0.4, 1]) bead(g, { x: x + way * 24 * burst, y: box.y - 4 - 52 * burst * (1 - burst) * (1.4 - Math.abs(way) * 0.5) }, 2.6 * (1 - burst * 0.5), fade(mix(rain, shine, 0.5), alpha));
    }
    // What runs off the two ends. It only hits the water where there is some in the frame.
    const water = Math.min(frame.height - 14, Math.max(footOf(file).y + 60, box.y + box.h + 40));
    for (const side of [-1, 1]) {
      const edge = side < 0 ? box.x - 16 : box.x + box.w + 16;
      for (let nth = 0; nth < 4; nth++) {
        const own = scatter(nth, side + 2, 5);
        const k = (t * 0.75 + own + nth * 0.25) % 1;
        const x = edge + side * nth * 7;
        const y = box.y + (water - box.y) * k ** 1.4;
        streak(g, { x, y }, { long: 9, size: 17, key: nth * 5 + side + 60, color: rain, alpha: alpha * (0.95 - 0.16 * nth) * Math.min(1, (1 - k) * 6, k * 8), stop: water });
        if (nth < 2) splash(g, { x, y: water }, part((k + 0.06) % 1, 0, 0.3), 34, rain, 0.7 * alpha, nth);
      }
    }
    // The stream leaves the roof at the end that is closer to the file.
    const crest = { x: crestOf(file).x, y: crestOf(file).y - 6 };
    const near = Math.abs(box.x - crest.x) < Math.abs(box.x + box.w - crest.x) ? box.x : box.x + box.w;
    const start = frame.width > frame.height ? { x: near, y: box.y + 20 } : { x: clamp(crest.x, box.x + 20, box.x + box.w - 20), y: box.y - 4 };
    const flow = part(p, 0.1, 0.24) * (1 - part(p, 0.8, 0.94)) * alpha;
    const count = 26;
    const stream: Sign[] = [];
    for (let nth = 0; nth < count; nth++) {
      const share = (nth / count + t * 0.55) % 1;
      const bow = Math.sin(share * Math.PI) * Math.min(90, Math.hypot(crest.x - start.x, crest.y - start.y) * 0.25);
      stream.push({ x: start.x + (crest.x - start.x) * share, y: start.y + (crest.y - start.y) * share - bow, key: nth * 3, light: flow * (0.35 + 0.65 * share) * Math.min(1, share * 8) });
    }
    ink(g, stream, signOf(file) * 0.8, (light) => fade(mix(good, shine, clamp(light - 0.5)), light));
    runoff(g, shot, file);
  },
});

/** The drop shines like a lamp over the file. The rain can be seen only in its light, and there it turns into lines. */
export const lamplight = defineAnimation<"edit">({
  id: "downpour/lamplight",
  handles: "edit",
  draw(g, shot) {
    const { visits, data, p, out, scene, theme, agent } = shot;
    const file = visits[0]?.file;
    if (!file) return;
    const { good, agent: lamp } = theme.colors;
    const shine = gleam(scene);
    const foot = footOf(file);
    const size = signOf(file);
    const on = easeOut(part(p, 0.08, 0.24)) * (1 - part(p, 0.9, 1) * 0.5) * (1 - out);
    const from: Point = { x: foot.x, y: Math.min(agent.y, crestOf(file).y - 20) };
    // It stays clear of the code, which is less than a hundred pixels away.
    const half = clamp(file.view.w * 2.5, 70, 108);
    const wide = (y: number) => 10 + (half - 10) * clamp((y - from.y) / (foot.y - from.y));
    const cone = new Path2D();
    cone.moveTo(from.x - 10, from.y);
    cone.lineTo(from.x + 10, from.y);
    cone.lineTo(foot.x + half, foot.y);
    cone.ellipse(foot.x, foot.y, half, half * 0.24, 0, 0, Math.PI);
    cone.closePath();
    const light = g.createLinearGradient(0, from.y, 0, foot.y + half * 0.24);
    light.addColorStop(0, fade(lamp, 0.34 * on));
    light.addColorStop(0.5, fade(mix(good, lamp, 0.5), 0.13 * on));
    light.addColorStop(1, fade(good, 0.1 * on));
    g.fillStyle = light;
    g.fill(cone);
    ripple(g, foot, half * on, 1.8, fade(mix(good, shine, 0.5), 0.6 * on));
    // Rain in the light: only what is inside is drawn, brighter in the middle.
    const signs: Sign[] = [];
    const lanes = some(data.added, 9, 17, 2.4);
    for (let nth = 0; nth < lanes; nth++) {
      const side = ((nth + 0.5) / lanes) * 2 - 1;
      const x = foot.x + side * half;
      const rush = 0.5 + 0.25 * scatter(nth, 4);
      const k = (scene.t * rush + scatter(nth, 5)) % 1;
      const head = from.y + (foot.y - from.y) * k * 1.15;
      for (let at = 0; at < 12; at++) {
        const y = head - at * size * 0.84;
        if (y < from.y + 8 || y > foot.y + 4 || Math.abs(x - foot.x) > wide(y)) continue;
        if (Math.abs(x - foot.x) < file.view.w * 0.55 && y > file.view.y) continue;
        signs.push({ x, y, key: nth * 23 + at, light: (1 - at / 12) * (1 - 0.45 * Math.abs(side)) * on });
      }
    }
    ink(g, signs, size * 0.9, (bright) => fade(mix(good, shine, clamp(bright * 1.3 - 0.5)), bright));
    runoff(g, shot, file);
    finish(g, shot, file);
  },
});

/**
 * The turning point: all the rain there is comes down in one place. It is
 * drawn together from the whole sky into a torrent over the file, and when it
 * stops, the column stands there shining, and the water settles.
 */
export const cloudburst = defineAnimation<"edit">({
  id: "downpour/cloudburst",
  handles: "edit",
  spotlight: true,
  draw(g, { visits, data, p, out, scene, theme, frame }) {
    const file = visits[0]?.file;
    if (!file) return;
    const { good, agent: pale } = theme.colors;
    const shine = gleam(scene);
    const alpha = 1 - out;
    const [crest, foot] = [crestOf(file), footOf(file)];
    const size = signOf(file);
    const pour = easeInOut(part(p, 0.06, 0.24)) * (1 - easeInOut(part(p, 0.74, 0.86)));
    const top = scene.inset - 20;
    // Light inside the torrent, which holds it together as one shape.
    const narrow = file.view.w * 1.15;
    const mouth = Math.min(frame.width * 0.3, 420);
    const across = (share: number) => narrow + (mouth - narrow) * (1 - share) ** 2.4;
    const glowing = g.createLinearGradient(0, top, 0, foot.y);
    glowing.addColorStop(0, fade(good, 0));
    glowing.addColorStop(0.6, fade(good, 0.12 * pour * alpha));
    glowing.addColorStop(1, fade(mix(good, shine, 0.6), 0.26 * pour * alpha));
    g.beginPath();
    for (let at = 0; at <= 20; at++) g.lineTo(crest.x - across(at / 20), top + ((foot.y - top) * at) / 20);
    for (let at = 20; at >= 0; at--) g.lineTo(crest.x + across(at / 20), top + ((foot.y - top) * at) / 20);
    g.closePath();
    g.fillStyle = glowing;
    g.fill();
    const signs: Sign[] = [];
    for (let nth = 0; nth < 46; nth++) {
      const own = (key: number) => scatter(nth, key, 311);
      const side = (own(1) * 2 - 1) * Math.sqrt(own(2));
      const k = (scene.t * (0.95 + 0.5 * own(3)) + own(4)) % 1;
      const long = 9 + Math.round(8 * own(5));
      for (let at = 0; at < long; at++) {
        const y = top + (foot.y - top) * k * 1.2 - at * size * 0.84;
        if (y < top || y > foot.y + 2) continue;
        const share = (y - top) / (foot.y - top);
        signs.push({ x: crest.x + side * across(share), y, key: nth * 19 + at, light: (1 - at / long) * (0.45 + 0.55 * share) * pour * alpha });
      }
    }
    ink(g, signs, size * 0.95, (light) => fade(mix(good, shine, clamp(light * 1.5 - 0.6)), light));
    for (let nth = 0; nth < 5; nth++) {
      const k = (scene.t * 0.9 + nth / 5) % 1;
      ripple(g, foot, file.view.w + 230 * easeOut(k), 3 * (1 - k), fade(mix(good, shine, 0.4), 0.8 * (1 - k) * Math.max(pour, 0.6 * part(p, 0.2, 0.8)) * alpha));
      splash(g, { x: foot.x + (scatter(nth, 8) - 0.5) * file.view.w * 2, y: foot.y }, (k + 0.37) % 1, 90, mix(good, shine, 0.5), 0.9 * pour * alpha, nth);
    }
    const after = part(p, 0.78, 0.9) * alpha;
    if (after > 0) {
      const halo = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      halo.addColorStop(0, fade(mix(good, shine, 0.5), 0.34 * after));
      halo.addColorStop(1, fade(good, 0));
      g.save();
      g.translate(crest.x, (crest.y + foot.y) / 2);
      g.scale(file.view.w * 3.4, file.view.h * 0.9);
      g.fillStyle = halo;
      g.fillRect(-1, -1, 2, 2);
      g.restore();
    }
    if (data.lines.length === 0 || scene.abstract) {
      aside(g, scene, summary(file.path, data), file, part(p, 0.04, 0.16) * alpha);
      return;
    }
    const isWide = frame.width > frame.height;
    const options = { most: 44, wide: frame.width * (isWide ? 0.5 : 0.86), title: summary(file.path, data) };
    const fit = panel(scene, data.lines, options);
    const show = part(p, 0.12, 0.24) * alpha;
    if (show <= 0) return;
    const box = diff(g, scene, data.lines, besideFile(scene, file, fit, 110), part(p, 0.24, 0.76), { ...options, alpha: show });
    g.fillStyle = fade(pale, show);
    g.fillRect(box.x, box.y - 3, box.w, 2.5);
  },
  affect: ({ p }) => ({ dark: 0.5 * easeOut(part(p, 0.02, 0.2)) * (1 - part(p, 0.74, 0.94)) }),
});

/**
 * For hidden code: a waterspout. Signs are drawn in from all over the sky,
 * wind around each other in a funnel, and run into the file through its tip.
 * What is taken away is flung out of it in red.
 */
export const waterspout = defineAnimation<"edit">({
  id: "downpour/waterspout",
  handles: "edit",
  abstract: true,
  draw(g, { visits, data, p, out, scene, theme, frame }) {
    const file = visits[0]?.file;
    if (!file) return;
    const { good, bad } = theme.colors;
    const shine = gleam(scene);
    const alpha = 1 - out;
    const crest = crestOf(file);
    const size = signOf(file);
    const high = Math.min(crest.y - scene.inset + 40, frame.height * 0.6);
    const mouth = clamp(90 + 16 * Math.sqrt(data.added), 110, frame.width * 0.24);
    const turn = scene.t * 2.6;
    const wind = part(p, 0, 0.16) * (1 - part(p, 0.84, 1)) * alpha;
    const strands = some(data.added, 3, 5, 0.7);
    const near: Sign[] = [];
    const far: Sign[] = [];
    for (let strand = 0; strand < strands; strand++) {
      for (let nth = 0; nth < 52; nth++) {
        // Each sign moves down its strand, so that it all runs into the file.
        const share = (nth / 52 + scene.t * 0.3) % 1;
        const grown = part(p, 0.02 + 0.2 * share, 0.14 + 0.2 * share);
        const radius = 7 + mouth * (1 - share) ** 1.9;
        const angle = turn + (strand / strands) * Math.PI * 2 + share * 9;
        const sway = Math.sin(scene.t * 1.5 + share * 4) * 34 * (1 - share);
        const depth = Math.sin(angle);
        const sign = { x: crest.x + Math.cos(angle) * radius + sway, y: crest.y - high * (1 - share) + depth * radius * 0.2, key: strand * 37 + nth, light: wind * grown * Math.min(1, share * 6) * (0.62 + 0.38 * depth) * (0.55 + 0.45 * share) };
        (depth > 0 ? near : far).push(sign);
      }
    }
    ink(g, far, size * 0.82, (light) => fade(good, light * 0.75));
    ink(g, near, size, (light) => fade(mix(good, shine, clamp(light * 1.4 - 0.5)), light));
    const flung = some(data.removed, 2, 10);
    for (let nth = 0; nth < flung; nth++) {
      const from = 0.14 + (0.5 * nth) / flung;
      const k = part(p, from, from + 0.3);
      if (k <= 0 || k >= 1) continue;
      const way = nth % 2 ? 1 : -1;
      const far = 130 + 170 * scatter(nth, 9);
      const at = { x: crest.x + way * (20 + far * easeOut(k)), y: crest.y - high * 0.3 - 90 * Math.sin(k * Math.PI) + (footOf(file).y - crest.y + high * 0.3) * k ** 2.4 };
      ink(g, [0, 1, 2].map((piece) => ({ x: at.x - way * piece * 13 * (1 - k), y: at.y - piece * 9 * k, key: nth * 5 + piece, light: (1 - piece * 0.28) * alpha })), size, (light) => fade(bad, light));
    }
    const done = part(p, 0.78, 1);
    ripple(g, { x: crest.x, y: crest.y }, file.view.w * (0.6 + 2.2 * easeOut(done)), 3 * (1 - done) * (done > 0 ? 1 : 0), fade(good, alpha));
    ripple(g, footOf(file), file.view.w + 120 * pulse(part(p, 0.1, 0.9)), 2, fade(good, 0.5 * wind));
    aside(g, scene, summary(file.path, data), file, part(p, 0.04, 0.16) * alpha);
  },
});

/** Half the width of a drop's shape at a height, from 0 at its point to 1 at its lowest. */
const girth = (share: number): number => (share < 0.62 ? Math.sin((share / 0.62) * Math.PI * 0.5) ** 1.7 : Math.sqrt(Math.max(0, 1 - ((share - 0.62) / 0.38) ** 2)));

/**
 * For hidden code: one huge drop. New lines gather above the file until the
 * drop that they form is too heavy, and then it falls and becomes part of it.
 */
export const swell = defineAnimation<"edit">({
  id: "downpour/swell",
  handles: "edit",
  abstract: true,
  draw(g, shot) {
    const { visits, data, p, out, scene, theme } = shot;
    const file = visits[0]?.file;
    if (!file) return;
    const { good, files } = theme.colors;
    const shine = gleam(scene);
    const alpha = 1 - out;
    const crest = crestOf(file);
    const size = signOf(file);
    const grow = easeOut(part(p, 0.04, 0.62));
    const fall = part(p, 0.66, 0.84) ** 2;
    // It hangs above the agent, and is no larger than the sky there.
    const tall = clamp(Math.min(150 + 16 * Math.sqrt(data.added), crest.y - scene.inset - 130), 110, 300);
    const hang = crest.y - tall - 96;
    const goal = crest.y - tall * 0.3;
    const top = hang + (goal - hang) * fall;
    const gone = part(p, 0.8, 0.92);
    const wobble = Math.sin(scene.t * 5) * 0.035 * (1 - fall);
    const color = mix(good, files[file.group % files.length] as string, 0.3);
    const row = size * 0.8;
    const signs: Sign[] = [];
    for (let nth = 0; nth * row < tall; nth++) {
      const share = (nth + 0.5) * row / tall;
      const half = tall * 0.34 * girth(share) * (1 + wobble) * grow;
      const columns = Math.floor((half * 2) / (size * 0.62));
      for (let at = 0; at <= columns; at++) {
        const side = columns === 0 ? 0 : (at / columns) * 2 - 1;
        const own = scatter(nth, at, file.index);
        // It fills from the bottom, out of signs that come from above.
        const from = 0.03 + 0.42 * (1 - share) + 0.12 * own;
        const k = easeOut(part(p, from, from + 0.14));
        if (k <= 0) continue;
        const edge = Math.abs(side) ** 3;
        const squeezed = 1 - 0.8 * gone;
        signs.push({
          x: crest.x + side * half * squeezed, y: top + share * tall * (1 - wobble) - (1 - k) * 200 + gone * (crest.y - top) * 0.6, key: nth * 29 + at + (own > 0.8 ? Math.floor(scene.t * 2.4) : 0),
          light: k * alpha * (1 - gone) * (0.42 + 0.3 * own + 0.35 * edge + 0.3 * Math.max(0, 1 - Math.hypot(side + 0.4, share * 2 - 1.1) * 2)),
        });
      }
    }
    ink(g, signs, size, (light) => fade(mix(color, shine, clamp(light * 1.5 - 0.75)), light));
    const hit = part(p, 0.82, 1);
    for (const late of [0, 0.25]) {
      const k = part(hit, late, 1);
      ripple(g, crest, file.view.w * 0.6 + 120 * easeOut(k), 3 * (1 - k) * (k > 0 ? 1 : 0), fade(good, alpha));
    }
    splash(g, crest, hit, 130, mix(good, shine, 0.4), alpha, file.index);
    // What was hit shines from the top down.
    const run = easeOut(part(hit, 0.1, 0.9));
    lit(g, scene, file, 1 - run, 1.02, mix(good, theme.colors.onPanel, 0.6), (1 - part(hit, 0.6, 1)) * alpha * (hit > 0 ? 1 : 0));
    runoff(g, shot, file);
    aside(g, scene, summary(file.path, data), file, part(p, 0.04, 0.16) * alpha);
  },
});
