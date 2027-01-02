import { clamp, defineAnimation, easeInOut, easeOut, fade, middle, mix, part, pulse, safeBottom, shortName, type Brush, type FileState, type Point, type Scene, type Shot } from "@atogaki/stage";
import { between, held, label, magnified, name, pencil, pinAt, slip, tally } from "./kit.js";
import { Case } from "./case.js";
import { kindOf } from "./layout.js";
import { cord, grease, loop, noise, pin, slack, tonesOf } from "./material.js";

/** How clues are found: sheets that are read, and searches over the whole board. */

/** Where the eye of a step is right now: on a file, or on the way there from the one before. `here` is the file it is at. */
function gaze(visits: Shot<"read">["visits"], spot: (file: FileState) => Point): { at: Point; here: FileState; before: FileState | undefined; k: number } | undefined {
  const nth = visits.findLastIndex(({ p }) => p > 0);
  const now = visits[nth];
  if (!now) return undefined;
  const before = visits[nth - 1]?.file;
  const k = easeInOut(part(now.p, 0, 0.5));
  return { at: before ? between(spot(before), spot(now.file), k) : spot(now.file), here: now.file, before, k };
}

/** The visits to sheets that are there. A session can look for a file before it makes it. */
const present = (visits: Shot<"read">["visits"]): Shot<"read">["visits"] => visits.filter(({ file }) => file.born > 0.01);

/** A magnifying glass: what is under it is drawn larger, and its rim and handle are brass and wood. */
function glass(g: Brush, scene: Scene, files: FileState[], at: Point, r: number, alpha: number): void {
  if (alpha <= 0 || r <= 1) return;
  const tones = tonesOf(scene);
  const brass = mix(scene.theme.colors.files[0] as string, tones.ink, 0.22);
  const turn = 0.85;
  const along = (far: number): Point => ({ x: at.x + Math.cos(turn) * far, y: at.y + Math.sin(turn) * far });
  const line = (from: number, to: number, width: number, color: string, off = 0) => {
    const [a, b] = [along(from), along(to)];
    g.beginPath();
    g.moveTo(a.x - Math.sin(turn) * off, a.y + Math.cos(turn) * off);
    g.lineTo(b.x - Math.sin(turn) * off, b.y + Math.cos(turn) * off);
    g.lineWidth = width;
    g.strokeStyle = color;
    g.stroke();
  };
  const circle = (center: Point, radius: number) => {
    g.beginPath();
    g.arc(center.x, center.y, radius, 0, Math.PI * 2);
  };
  g.save();
  g.globalAlpha *= clamp(alpha);
  g.lineCap = "round";
  // The shadow of the rim and the handle, as it is held above the board.
  g.save();
  g.translate(r * 0.09, r * 0.2);
  circle(at, r);
  g.lineWidth = r * 0.1;
  g.strokeStyle = fade(tones.dark, 0.34);
  g.stroke();
  line(r * 1.1, r * 2.05, r * 0.2, fade(tones.dark, 0.34));
  g.restore();
  g.save();
  circle(at, r);
  g.clip();
  g.fillStyle = mix(tones.cork, "#ffffff", 0.08);
  g.fillRect(at.x - r, at.y - r, r * 2, r * 2);
  magnified(g, scene, files, at, 1.65);
  const shade = g.createRadialGradient(at.x, at.y, r * 0.72, at.x, at.y, r);
  shade.addColorStop(0, fade(tones.dark, 0));
  shade.addColorStop(1, fade(tones.dark, 0.34));
  g.fillStyle = shade;
  g.fillRect(at.x - r, at.y - r, r * 2, r * 2);
  g.beginPath();
  g.arc(at.x - r * 0.12, at.y - r * 0.12, r * 0.74, Math.PI * 1.06, Math.PI * 1.42);
  g.lineWidth = r * 0.055;
  g.strokeStyle = fade("#ffffff", 0.6);
  g.stroke();
  g.restore();
  line(r * 1.02, r * 1.24, r * 0.13, brass);
  line(r * 1.26, r * 2.02, r * 0.2, mix(tones.ink, tones.cork, 0.22));
  line(r * 1.28, r * 1.98, r * 0.05, mix(tones.ink, tones.cork, 0.66), -r * 0.045);
  for (const [width, color] of [[0.1, mix(brass, "#000000", 0.35)], [0.066, brass]] as const) {
    circle(at, r);
    g.lineWidth = r * width;
    g.strokeStyle = color;
    g.stroke();
  }
  g.beginPath();
  g.arc(at.x, at.y, r, Math.PI * 1.02, Math.PI * 1.6);
  g.lineWidth = r * 0.024;
  g.strokeStyle = mix(brass, "#ffffff", 0.6);
  g.stroke();
  g.restore();
}

/** A magnifying glass glides from sheet to sheet, and down over what is written on each. */
export const loupe = defineAnimation<"read">({
  id: "casefile/loupe",
  handles: "read",
  draw(g, { visits: all, p, out, scene, frame }) {
    const visits = present(all);
    const nearby = (file: FileState): Point => ({ x: file.view.x + file.view.w * 0.52, y: file.view.y + file.view.h * 0.42 });
    const look = gaze(visits, nearby);
    if (!look) return;
    const { at, here, before, k } = look;
    const own = visits.find(({ file }) => file === here)?.p ?? 0;
    const lens = { x: at.x + Math.sin(own * 3) * here.view.w * 0.08 * k, y: at.y + here.view.h * 0.2 * easeInOut(part(own, 0.4, 1.3)) };
    const r = clamp(Math.min(here.view.w, here.view.h) * 0.47, 64, frame.height * 0.16);
    const come = easeOut(part(p, 0, 0.16));
    const files = scene.files.filter((file) => file === before || (file !== here && file.born > 0 && Math.hypot(nearby(file).x - lens.x, nearby(file).y - lens.y) < r * 2.4));
    glass(g, scene, [...files, here], { x: lens.x + (1 - come) * 120, y: lens.y + (1 - come) * 90 }, r * (0.8 + 0.2 * come), come * (1 - out));
    for (const { file, p: own } of visits) name(g, scene, file, part(own, 0.25, 0.5) * (1 - part(own, 1.5, 2.1)) * (1 - out));
  },
});

/** Every sheet that is read comes off the board and into a hand, like a fan of cards that is looked through. */
export const hand = defineAnimation<"read">({
  id: "casefile/hand",
  handles: "read",
  draw(g, { visits: all, p, out, scene, frame }) {
    const visits = present(all);
    const wide = frame.width > frame.height;
    const count = Math.min(visits.length, 7);
    const some = visits.slice(0, count);
    const size = (wide ? 1.72 : 1.5) * clamp(1.1 - count * 0.03, 0.8, 1.05);
    const spread = Math.min(wide ? 210 : 150, (frame.width * 0.72) / Math.max(1, count));
    const leave = easeInOut(Math.max(part(p, 0.93, 1) * 0.35, out));
    for (const [index, { file, p: own }] of some.entries()) {
      // Each is on its way well before its turn is over, and stays until the last one was read.
      const k = easeInOut(part(own, 0.02, 0.62));
      if (k <= 0) continue;
      const turn = (index - (count - 1) / 2) * (count > 1 ? 0.085 : 0) - (count > 1 ? 0 : 0.03);
      const goal = { x: frame.width / 2 + (index - (count - 1) / 2) * spread, y: frame.safe.y + frame.safe.h * (wide ? 0.73 : 0.75) + Math.abs(index - (count - 1) / 2) ** 2 * 9 };
      const now = own < 1.1 ? 1 : 0;
      const at = between(middle(file.view), { x: goal.x, y: goal.y - 46 * easeInOut(part(own, 0.3, 0.6)) * (1 - easeInOut(part(own, 1, 1.4))) * now }, k);
      held(g, scene, file, { x: at.x, y: at.y + leave * 60 }, scene.camera.zoom + (size - scene.camera.zoom) * k, turn * k, (1 - out) * part(k, 0, 0.12), 8 + 18 * k);
    }
  },
});

/** A blue pencil goes along the lines of a sheet, one after another, and marks the margin where something matters. */
export const annotate = defineAnimation<"read">({
  id: "casefile/annotate",
  handles: "read",
  draw(g, { visits: all, p, out, scene, theme }) {
    const visits = present(all);
    const blue = theme.colors.look;
    const rows = 4;
    const line = (file: FileState, row: number): [Point, Point] => {
      const { x, y, w, h } = file.view;
      const at = y + h * (0.24 + row * 0.145);
      return [{ x: x + w * 0.1, y: at }, { x: x + w * (0.6 + 0.3 * noise(file.index, row + 20)), y: at + 2 }];
    };
    const tip = (file: FileState, k: number): Point => {
      const row = Math.min(rows - 1, Math.floor(k * rows));
      const [a, b] = line(file, row);
      const along = k * rows - row;
      // It is lifted over to the start of the next line in the last fifth of the time.
      const next = line(file, Math.min(rows - 1, row + 1))[0];
      return along < 0.8 ? between(a, b, easeInOut(along / 0.8)) : row === rows - 1 ? b : between(b, next, easeInOut((along - 0.8) / 0.2));
    };
    for (const { file, p: own } of visits) {
      const k = part(own, 0.2, 1);
      const alpha = (1 - part(own, 1.8, 2.6)) * (1 - out);
      if (k <= 0 || alpha <= 0) continue;
      const width = clamp(file.view.w / 42, 2.6, 6);
      if (kindOf(file.path) === "photo") {
        // In a picture, one thing is circled instead.
        const { x, y, w, h } = file.view;
        grease(g, loop({ x: x + w * (0.25 + 0.2 * noise(file.index, 8)), y: y + h * 0.22, w: w * 0.3, h: h * 0.26 }, file.index, w * 0.03), width, blue, easeInOut(k), 0.9 * alpha);
        name(g, scene, file, part(own, 0.2, 0.45) * alpha);
        continue;
      }
      for (let row = 0; row < rows; row++) {
        const [a, b] = line(file, row);
        const done = easeInOut(part(k * rows - row, 0, 0.8));
        grease(g, Array.from({ length: 9 }, (_, step) => ({ x: a.x + ((b.x - a.x) * step) / 8, y: a.y + Math.sin(step * 1.7 + row) * 1.2 })), width, blue, done, 0.85 * alpha);
      }
      const { x, y, w, h } = file.view;
      const bar = part(own, 0.9, 1.2);
      grease(g, [{ x: x - w * 0.045, y: y + h * 0.36 }, { x: x - w * 0.085, y: y + h * 0.38 }, { x: x - w * 0.085, y: y + h * 0.5 }, { x: x - w * 0.085, y: y + h * 0.64 }, { x: x - w * 0.045, y: y + h * 0.66 }], width * 1.1, blue, bar, alpha);
      name(g, scene, file, part(own, 0.2, 0.45) * alpha);
    }
    const look = gaze(visits, (file) => line(file, 0)[0]);
    if (!look) return;
    const own = visits.find(({ file }) => file === look.here)?.p ?? 0;
    const at = own < 0.2 && look.before ? between(tip(look.before, 1), tip(look.here, 0), easeInOut(part(own, 0, 0.2))) : tip(look.here, part(own, 0.2, 1));
    pencil(g, scene, at, blue, { size: clamp(scene.camera.zoom, 0.8, 1.4), alpha: part(p, 0, 0.12) * (1 - out) });
  },
});

/** What is searched for on its slip, with a stroke for every match, or the whole number when there are too many to count. */
function asked(g: Brush, { data, p, out, scene, theme }: Shot<"search">): { x: number; y: number; w: number; h: number } {
  const { look, mutedOnPanel } = theme.colors;
  const hits = data.hits;
  const many = hits !== null && hits > 15;
  const marks = hits === null || hits === 0 ? 0 : many ? String(hits).length * 20 + 30 : Math.ceil(hits * 11 + 46);
  const box = slip(g, scene, data.query, part(p, 0, 0.35), { p, from: "/", mark: look, alpha: 1 - out, spare: marks });
  const solid = clamp(1 - 3 * out);
  if (hits !== null && hits > 0) {
    if (many) label(g, scene, hits.toLocaleString("en-US"), { x: box.x + box.w - marks / 2 - 14, y: box.y + 15 }, { size: 26, color: look, alpha: part(p, 0.6, 0.7) * solid });
    else tally(g, { x: box.x + box.w - marks + 2, y: box.y + box.h / 2 }, hits, 32, fade(look, solid), part(p, 0.5, 0.82));
  }
  // Nothing was found, so the question is crossed out.
  if (hits === 0) grease(g, Array.from({ length: 16 }, (_, step) => ({ x: box.x + 26 + ((box.w - 56) * step) / 15, y: box.y + box.h * (0.56 - 0.1 * (step / 15)) + Math.sin(step * 2.1) * 2 })), 6, mutedOnPanel, easeInOut(part(p, 0.58, 0.74)), 0.9 * solid);
  return box;
}

/**
 * The lamp goes down, and the beam of a torch wanders over the board. What it
 * finds is circled and stays lit. While the agent explores, the lamp of the
 * board is that beam, and takes the place of the torch.
 */
export const torch = defineAnimation<"search">({
  id: "casefile/torch",
  handles: "search",
  draw(g, shot) {
    const { visits, p, out, scene, theme, frame } = shot;
    const { width, height } = frame;
    const tones = tonesOf(scene);
    const own = scene.course instanceof Case ? 1 - scene.course.lamp(scene.t).beam : 1;
    const dim = own * easeInOut(part(p, 0, 0.16)) * (1 - easeInOut(part(p, 0.88, 1))) * (1 - out);
    const goals = visits.map(({ file }) => middle(file.view));
    // Without any matches it looks into all corners.
    const stops = [{ x: width * 0.2, y: height * 0.34 }, { x: width * 0.44, y: height * 0.6 }, ...(goals.length > 0 ? goals : [{ x: width * 0.66, y: height * 0.3 }, { x: width * 0.84, y: height * 0.56 }])];
    const along = goals.length > 0 ? (p < 0.4 ? 1 + part(p, 0.06, 0.4) : 2 + part(p, 0.4, 1) * goals.length - 0.45) : part(p, 0.06, 0.8) * (stops.length - 1);
    const nth = clamp(Math.floor(along), 0, stops.length - 1);
    const at = between(stops[nth] as Point, stops[Math.min(stops.length - 1, nth + 1)] as Point, easeInOut(part(along - nth, goals.length > 0 ? 0.35 : 0, 1)));
    const r = Math.min(width, height) * 0.24;
    const shade = g.createRadialGradient(at.x, at.y, r * 0.55, at.x, at.y, r * 1.25);
    shade.addColorStop(0, fade(tones.dark, 0));
    shade.addColorStop(0.55, fade(tones.dark, 0.34 * dim));
    shade.addColorStop(1, fade(tones.dark, 0.72 * dim));
    g.fillStyle = shade;
    g.fillRect(0, 0, width, height);
    g.save();
    g.globalCompositeOperation = "lighter";
    const light = g.createRadialGradient(at.x, at.y, 0, at.x, at.y, r);
    light.addColorStop(0, fade(mix(theme.colors.look, "#ffffff", 0.7), 0.2 * dim));
    light.addColorStop(0.8, fade(mix(theme.colors.look, "#ffffff", 0.6), 0.1 * dim));
    light.addColorStop(1, fade(theme.colors.look, 0));
    g.fillStyle = light;
    g.fillRect(at.x - r, at.y - r, r * 2, r * 2);
    g.restore();
    for (const { file, p: own } of visits) {
      const k = part(own, 0.15, 0.75);
      if (k <= 0) continue;
      held(g, scene, file, middle(file.view), scene.camera.zoom * (1 + 0.08 * easeOut(k)), 0, clamp(k * 3) * (1 - out), 10);
      grease(g, loop(file.view, file.index + 3, 16), 5, theme.colors.look, easeOut(k), 1 - out);
      name(g, scene, file, part(own, 0.3, 0.7) * (1 - out));
    }
    asked(g, shot);
  },
});

/** String runs from the question to every match. Where there is nothing, it comes loose and falls off the board. */
export const leads = defineAnimation<"search">({
  id: "casefile/leads",
  handles: "search",
  draw(g, shot) {
    const { visits, p, out, scene, theme, frame } = shot;
    const { look } = theme.colors;
    const tones = tonesOf(scene);
    const alpha = 1 - out;
    const hits = visits.map(({ file }) => file);
    const others = scene.files
      .filter((file) => file.born > 0.5 && !hits.includes(file))
      .sort((a, b) => Number(a.idle) - Number(b.idle) || noise(a.index, 3) - noise(b.index, 3))
      .slice(0, Math.max(1, 6 - hits.length));
    const wide = frame.width > frame.height;
    const from = { x: frame.width / 2, y: safeBottom(frame, 0) - (wide ? 148 : 146) };
    for (const [index, file] of [...others, ...hits].entries()) {
      const hit = hits.includes(file);
      const to = pinAt(file, scene);
      const k = easeInOut(part(p, 0.1 + index * 0.025, 0.46 + index * 0.025));
      if (k <= 0) continue;
      const fall = hit ? 0 : part(p, 0.6, 0.95) ** 2;
      const head = between(from, to, k);
      const end = { x: head.x, y: head.y + fall * frame.height };
      cord(g, from, end, slack(from, end) * (0.25 + 0.75 * part(k, 0.9, 1)) + fall * 60, 3.4, hit ? look : mix(look, tones.cork, 0.45), tones.dark, alpha * (1 - part(fall, 0.5, 1)));
      if (k < 1) pin(g, head, 7, look, tones.dark, 1 - part(k, 0.85, 1));
      else if (hit) {
        pin(g, to, 8.5, look, tones.dark);
        grease(g, loop(file.view, file.index + 5, 14), 5, look, easeOut(part(p, 0.5 + index * 0.02, 0.74 + index * 0.02)), alpha);
        name(g, scene, file, part(p, 0.52 + index * 0.02, 0.66 + index * 0.02) * alpha);
      }
    }
    asked(g, shot);
    pin(g, from, 10 * pulse(part(p, 0, 0.1) * 0.5) * alpha, look, tones.dark);
  },
});
