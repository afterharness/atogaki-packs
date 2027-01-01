import { clamp, defineAnimation, easeInOut, easeOut, fade, mix, part, pulse, shortName, type Brush, type FileState, type Point, type Scene, type Shot } from "@atogaki/stage";
import { asked, bead, crestOf, footOf, label, lit, signOf, splash, streak } from "./kit.js";
import { gleam, ripple } from "./rain.js";
import { COLUMN, ink, scatter, standing, type Sign } from "./signs.js";

/** Reads and searches: water that runs through files, along them, and over the shore. */

/** The visits to files that are there. One may be looked for before it is made. */
const there = (visits: Shot<"read">["visits"]) => visits.filter(({ file }) => file.born > 0.5);

/** How present a visit is: there at once, and gone soon after its file's turn. `p` is that of the visit, which goes on beyond 1. */
const staying = (p: number): number => part(p, 0, 0.12) * (1 - part(p, 1.25, 1.9));

/** The drop runs down through the file. Everything it passes lights up, water runs off both sides, and it ends in a ring. */
export const trickle = defineAnimation<"read">({
  id: "downpour/trickle",
  handles: "read",
  draw(g, { visits, out, scene, theme }) {
    const { look } = theme.colors;
    const shine = gleam(scene);
    for (const { file, p } of there(visits)) {
      const alpha = staying(p) * (1 - out);
      if (p <= 0 || alpha <= 0) continue;
      const { x, y, w, h } = file.view;
      const run = easeInOut(part(p, 0.3, 0.95));
      const head = y + h * run;
      lit(g, scene, file, 1 - run, 1 - run + 0.45, mix(look, theme.colors.onPanel, 0.5), alpha * (1 - part(p, 1, 1.4)));
      // What does not fit through runs down the outside, a little behind.
      for (const side of [-1, 1]) {
        for (let nth = 0; nth < 3; nth++) {
          const k = easeInOut(part(p, 0.34 + nth * 0.1, 1.05 + nth * 0.12));
          if (k > 0 && k < 1) bead(g, { x: x + w / 2 + side * (w * (0.62 + 0.14 * nth)), y: y + h * k }, 4.4 - nth * 0.8, fade(look, alpha * 0.9));
        }
      }
      if (run > 0 && run < 1) {
        g.fillStyle = fade(shine, 0.85 * alpha);
        g.fillRect(x - w * 0.1, head - 1.2, w * 1.2, 2.4);
      }
      splash(g, footOf(file), part(p, 0.9, 1.7), w * 2.2 + 30, look, alpha, file.index);
      label(g, scene, shortName(file.path), file, alpha);
    }
  },
});

/** Files are read in the water: below each, its mirror image comes out of the dark, sign by sign, and breaks up again. */
export const mirror = defineAnimation<"read">({
  id: "downpour/mirror",
  handles: "read",
  draw(g, { visits, out, scene, theme }) {
    const { look, panel } = theme.colors;
    const shine = gleam(scene);
    const water = mix(scene.scenery.ground, panel, 0.6);
    for (const { file, p } of there(visits)) {
      const alpha = staying(p) * (1 - out);
      if (p <= 0 || alpha <= 0) continue;
      const { view } = file;
      const foot = footOf(file);
      const size = signOf(file);
      const row = view.w * COLUMN.row * 0.84;
      const rows = Math.ceil(Math.min(view.h * 0.8, scene.frame.height * 0.34) / row);
      const deep = easeOut(part(p, 0.16, 0.8));
      const broken = part(p, 1.1, 1.8);
      const dark = g.createLinearGradient(0, foot.y, 0, foot.y + rows * row);
      dark.addColorStop(0, fade(water, 0));
      dark.addColorStop(0.12, fade(water, alpha));
      dark.addColorStop(0.8, fade(water, alpha));
      dark.addColorStop(1, fade(water, 0));
      g.fillStyle = dark;
      // The name of the file hangs there otherwise.
      g.fillRect(foot.x - view.w * 0.62, foot.y, view.w * 1.24, rows * row * deep);
      const signs: Sign[] = [];
      for (let nth = 0; nth < rows; nth++) {
        const share = nth / rows;
        const here = part(deep, share, share + 0.08);
        const sway = Math.sin(scene.t * 2.6 + nth * 0.7) * (1 + 7 * share) + (scatter(nth, file.index) - 0.5) * 90 * broken;
        // A bright line goes down with it, as if an eye followed.
        const eye = Math.max(0, 1 - Math.abs(share - deep) * 5) * (1 - part(p, 0.8, 1));
        for (const side of [-1, 1]) signs.push({ x: foot.x + sway + side * view.w * COLUMN.apart, y: foot.y + 24 + (nth + 0.5) * row, key: standing(file.index, side, nth, scene.t).key, light: here * (1 - broken) * alpha * (0.95 - 0.75 * share + 0.6 * eye) });
      }
      ink(g, signs, size, (light) => fade(mix(look, shine, clamp(light - 0.4)), light));
      for (const late of [0, 0.3]) {
        const k = part(p, 0.1 + late, 0.9 + late);
        ripple(g, foot, (view.w * 1.6 + 30) * easeOut(k), 2 * (1 - k) * (k > 0 ? 1 : 0), fade(look, alpha * (1 - k)));
      }
      label(g, scene, shortName(file.path), file, alpha);
    }
  },
});

/** A point of a string that hangs between two others. */
const hanging = (a: Point, b: Point, k: number, sag: number): Point => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k + Math.sin(k * Math.PI) * sag });

/** A string of signs comes down from the sky to the first file, and from there it hangs from one to the next, dripping. */
export const garland = defineAnimation<"read">({
  id: "downpour/garland",
  handles: "read",
  draw(g, { visits, p, out, scene, theme, frame }) {
    const { look, agent } = theme.colors;
    const shine = gleam(scene);
    const alpha = 1 - out;
    const step = 19;
    const signs: Sign[] = [];
    let before: Point | undefined;
    for (const [nth, { file, p: own }] of there(visits).entries()) {
      const to = { x: crestOf(file).x, y: crestOf(file).y - 12 };
      const from = before ?? { x: to.x + (to.x > frame.width / 2 ? -1 : 1) * 130, y: scene.inset > 0 ? scene.inset + 6 : -30 };
      const k = easeInOut(part(own, 0, 0.7));
      const long = Math.hypot(to.x - from.x, to.y - from.y);
      const sag = before ? Math.min(120, 24 + long * 0.2) : 24;
      const count = Math.max(2, Math.round((long + sag) / step));
      for (let at = 0; at <= count * k; at++) {
        const point = hanging(from, to, at / count, sag * (0.6 + 0.4 * k));
        const swing = Math.sin(scene.t * 2.2 + nth * 2 + at * 0.12) * 3;
        const lead = Math.max(0, 1 - (count * k - at) / 6) * (k < 1 ? 1 : 0);
        signs.push({ x: point.x, y: point.y + swing, key: nth * 31 + at, light: Math.min(1, 0.6 + 0.4 * lead + 0.25 * pulse(((scene.t * 0.9 - at / 30) % 1 + 1) % 1)) * alpha });
      }
      // Water gathers where it hangs the lowest.
      if (k >= 1 && before) {
        const low = hanging(from, to, 0.5, sag);
        for (let drip = 0; drip < 2; drip++) {
          const fall = (p * 2.1 + drip * 0.5 + nth * 0.3) % 1;
          bead(g, { x: low.x + drip * 26 - 13, y: low.y + 14 + fall * fall * 150 }, 4.4 * (1 - fall * 0.5), fade(look, alpha * (1 - fall) * Math.min(1, fall * 6)));
        }
      }
      const arrived = part(own, 0.62, 0.8);
      if (arrived > 0) {
        bead(g, { x: to.x, y: to.y + 4 }, 6 * arrived, fade(mix(look, agent, 0.5), alpha));
        lit(g, scene, file, 1 - easeOut(part(own, 0.66, 1.1)), 1, mix(look, theme.colors.onPanel, 0.35), 0.8 * alpha * (1 - part(p, 0.86, 1)));
      }
      label(g, scene, shortName(file.path), file, staying(own) * alpha);
      before = to;
    }
    ink(g, signs, 23, (light) => fade(mix(look, shine, clamp(light * 1.6 - 1)), light));
  },
});

/** A match of a search: the rain leaves the file lit, with a ring around its foot and its name above it. */
function found(g: Brush, scene: Scene, file: FileState, p: number, alpha: number): void {
  const { look } = scene.theme.colors;
  const show = part(p, 0, 0.3) * alpha;
  if (p <= 0 || show <= 0) return;
  lit(g, scene, file, 0, 1, mix(look, scene.theme.colors.onPanel, 0.3), show);
  for (const late of [0, 0.35]) {
    const k = part(p, late, late + 0.9);
    ripple(g, footOf(file), (file.view.w * 1.4 + 26) * easeOut(k), 2.6 * (1 - k) * (k > 0 ? 1 : 0), fade(look, alpha));
  }
  label(g, scene, shortName(file.path), file, show, look);
}

/**
 * A search is a gust of wind. The world leans its rain, and here the wind
 * itself can be seen: long, curling trains of signs that blow across the
 * shore. What they were looking for stays lit when they are gone. If there is
 * nothing, they blow through and leave nothing behind.
 */
export const gust = defineAnimation<"search">({
  id: "downpour/gust",
  handles: "search",
  draw(g, shot) {
    const { visits, p, out, scene, theme, frame, step } = shot;
    const { look } = theme.colors;
    const shine = gleam(scene);
    const { width, height } = frame;
    const alpha = 1 - out;
    // The same side that the rain in this world leans from.
    const index = scene.steps.findIndex((item) => item.step.id === step.id);
    const way = index % 2 ? 1 : -1;
    const room = height - scene.inset;
    for (let nth = 0; nth < 15; nth++) {
      const own = (key: number) => scatter(nth, key, 21);
      const k = part(p, 0.02 + 0.24 * own(1), 0.62 + 0.24 * own(1));
      if (k <= 0 || k >= 1) continue;
      const long = Math.round(16 + 20 * own(2));
      const size = 17 + 14 * own(3);
      const base = scene.inset + room * (0.08 + 0.62 * ((nth + own(4) * 0.6) / 15));
      const head = -0.15 + 1.75 * easeInOut(k) * (0.9 + 0.1 * own(5));
      const signs: Sign[] = [];
      for (let at = 0; at < long; at++) {
        const share = head - (at * size * 0.78) / width;
        const x = way > 0 ? share * width : (1 - share) * width;
        // It curls up once on its way, as a gust does when it meets something.
        const wave = Math.sin(share * 7 + nth) * 24 + Math.sin(share * 17 + nth * 2) * 7;
        signs.push({ x, y: base + wave, key: nth * 41 + at, light: (1 - at / long) ** 0.8 * (0.55 + 0.45 * own(6)) * pulse(clamp(k * 1.1)) ** 0.5 * alpha });
      }
      ink(g, signs, size, (light) => fade(mix(look, shine, clamp(light * 1.5 - 0.7)), light));
    }
    for (const { file, p: own } of visits) found(g, scene, file, own, alpha);
    asked(g, shot);
  },
});

/**
 * A search goes out over the water: lines of signs run from the agent along
 * the surface to every match and climb it. When nobody knows where the
 * matches are, they fan out and run dry.
 */
export const undertow = defineAnimation<"search">({
  id: "downpour/undertow",
  handles: "search",
  draw(g, shot) {
    const { visits, data, p, out, scene, theme, agent, frame } = shot;
    const { look } = theme.colors;
    const shine = gleam(scene);
    const alpha = 1 - out;
    const known = scene.files.filter((file) => file.born > 0.5);
    // It starts on the water below the agent.
    const near = known.reduce<FileState | undefined>((best, file) => (best && Math.abs(footOf(best).x - agent.x) + Math.abs(footOf(best).y - agent.y) <= Math.abs(footOf(file).x - agent.x) + Math.abs(footOf(file).y - agent.y) ? best : file), undefined);
    const start = { x: agent.x, y: near ? footOf(near).y + 8 : frame.height * 0.7 };
    for (const late of [0, 0.1]) {
      const k = part(p, late, 0.4 + late);
      ripple(g, start, 130 * easeOut(k), 3 * (1 - k) * (k > 0 ? 1 : 0), fade(look, alpha));
    }
    const dry = visits.length === 0;
    const goals: Point[] = dry
      ? Array.from({ length: 9 }, (_, nth) => ({ x: start.x + Math.cos((nth / 8) * Math.PI) * frame.width * 0.62, y: start.y + 20 + Math.sin((nth / 8) * Math.PI) * (frame.height - start.y) * 0.5 }))
      : visits.map(({ file }) => footOf(file));
    for (const [nth, goal] of goals.entries()) {
      const arrive = dry ? 0.75 : 0.4 + (0.6 * nth) / goals.length + 0.06;
      const k = easeInOut(part(p, 0.06 + nth * 0.012, arrive));
      const far = Math.hypot(goal.x - start.x, goal.y - start.y);
      const bow = { x: (start.x + goal.x) / 2, y: Math.max(start.y, goal.y) + 30 + Math.min(150, far * 0.2) };
      const on = (share: number): Point => ({ x: start.x * (1 - share) ** 2 + bow.x * 2 * share * (1 - share) + goal.x * share ** 2, y: start.y * (1 - share) ** 2 + bow.y * 2 * share * (1 - share) + goal.y * share ** 2 });
      const count = Math.round(clamp(far / 18, 8, 64));
      const signs: Sign[] = [];
      for (let at = 0; at < count; at++) {
        const share = at / count;
        if (share > k) break;
        const lead = Math.max(0, 1 - (k - share) * 7);
        const rest = dry ? 1 - part(p, 0.5, 0.9) : 1 - part(p, arrive + 0.1, arrive + 0.4);
        const point = on(share);
        // Lying on the water, a sign is only half as high.
        signs.push({ x: point.x, y: point.y / 0.5, key: nth * 53 + at, light: (0.58 + 0.42 * lead) * rest * alpha * (dry ? 1 - share * 0.7 : 1) });
      }
      g.save();
      g.scale(1, 0.5);
      ink(g, signs, 30, (light) => fade(mix(look, shine, clamp(light * 1.5 - 0.8)), light));
      g.restore();
      if (k > 0.02 && k < 1) ripple(g, on(k), 11, 1.6, fade(shine, alpha * (dry ? 1 - k : 1)));
    }
    for (const [nth, { file, p: own }] of visits.entries()) {
      found(g, scene, file, own, alpha);
      const climb = part(p, 0.46 + (0.6 * nth) / visits.length, 0.7 + (0.6 * nth) / visits.length);
      if (climb > 0 && climb < 1) streak(g, { x: footOf(file).x, y: footOf(file).y - file.view.h * easeOut(climb) }, { long: 7, size: signOf(file), key: nth, color: look, head: shine, up: true, alpha: alpha * (1 - climb), stop: footOf(file).y });
    }
    if (data.hits === 0) ripple(g, start, 40, 2, fade(look, 0.4 * alpha * part(p, 0.6, 0.7)));
    asked(g, shot);
  },
});
