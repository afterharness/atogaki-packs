import { clamp, crewStrip, easeInOut, easeOut, fade, mix, part, rounded, shortName, stripRoom, tail as shorten, typeOnly, write, type AgentState, type Box, type Brush, type Crew, type FileState, type Scene, type World } from "@atogaki/stage";
import { gleam, horizonOf, lettering, rain, ripple } from "./rain.js";
import { folderName, settle, stacked, type Bank } from "./shore.js";
import { COLUMN, ink, scatter, standing, type Sign } from "./signs.js";
import { Weather } from "./weather.js";

/** Signs a second that run through the column of a file nobody has opened. */
const RUN = 5;

/** Size of the names that hang down into the water, in world units. */
const PRINT = 13;

export const paint = ({ theme }: Scene, { group }: { group: number }): string => theme.colors.files[group % theme.colors.files.length] as string;

/** The night sky down to the horizon, the first light on it, and the water that has a little of both. */
function backdrop(g: Brush, scene: Scene): void {
  const { frame: { width, height }, scenery, light, mood, theme, course } = scene;
  const line = horizonOf(scene);
  const tint = (color: string, share: number) => (mood < 0 ? mix(color, theme.colors.bad, -mood * share) : mix(color, theme.colors.good, mood * share));
  const [low, high] = [tint(scenery.horizon, 0.14), scenery.sky];
  const air = g.createLinearGradient(0, 0, 0, line);
  air.addColorStop(0, high);
  air.addColorStop(0.45, mix(high, low, 0.16));
  air.addColorStop(0.86, mix(high, low, 0.62));
  air.addColorStop(1, low);
  g.fillStyle = air;
  g.fillRect(0, 0, width, line + 1);
  const water = g.createLinearGradient(0, line, 0, height);
  water.addColorStop(0, mix(low, scenery.ground, 0.35));
  water.addColorStop(0.18, mix(low, scenery.ground, 0.72));
  water.addColorStop(1, mix(scenery.ground, high, 0.5));
  g.fillStyle = water;
  g.fillRect(0, line, width, height - line);
  // Long, flat gleams keep the water lying down. They get closer to each other towards the horizon.
  for (let index = 0; index < 34; index++) {
    const deep = scatter(index, 1) ** 2;
    const long = (0.05 + 0.16 * scatter(index, 2)) * width * (0.5 + deep);
    const x = scatter(index, 3) * width * 1.2 - width * 0.1 + Math.sin(scene.t * 0.25 + index) * 14;
    g.fillStyle = fade(mix(low, scenery.line, 0.5), (0.05 + 0.16 * (1 - deep)) * (0.5 + 0.5 * light));
    g.fillRect(x - long / 2, line + 3 + deep * (height - line), long, 1 + deep * 1.5);
  }
  g.fillStyle = fade(mix(low, gleam(scene), 0.3 + 0.3 * light), 0.4);
  g.fillRect(0, line - 0.75, width, 1.5);
  if (course instanceof Weather) rain(g, scene, course);
}

/** Which rows of a file are new: those from this height up. */
const oldTop = (file: FileState): number => (file.fresh > 0.5 ? stacked(Math.max(0, file.lines - file.fresh), file.place.h) : Infinity);

/**
 * How much of a file there is to see. New ones appear, and all of them wait
 * for the opening prompt. While there is something to read, those that nobody
 * is at step back, and more so in a frame where the text lies on top of them.
 */
function risen(scene: Scene, file: FileState): number {
  const weather = scene.course;
  if (!(weather instanceof Weather)) return file.born;
  const { width, height, safe } = scene.frame;
  const { hush, code } = weather.at(scene.t);
  const under = width > height ? 0 : code * part(file.view.y + file.view.h, safe.y + safe.h * 0.5, safe.y + safe.h * 0.68);
  const back = hush * (0.45 + 0.85 * under) * (1 - file.heat * (1 - under));
  return file.born * weather.risen(file, scene.t) * (1 - clamp(back));
}

/**
 * One file: signs that the rain has left standing on top of each other, in
 * two strands. In a file that nobody has opened they are faint and still
 * fall. When it is opened they come to rest, and light up from the top down.
 * When a check fails they come loose again, turn red, and rise.
 */
function column(g: Brush, scene: Scene, weather: Weather, file: FileState): void {
  const here = risen(scene, file);
  if (here <= 0) return;
  const { theme: { colors }, scenery, t, light } = scene;
  const { x, w } = file.box;
  const foot = file.place.y;
  // In the opening, the rain fills it up from the water.
  const h = file.box.h * (0.3 + 0.7 * file.born * weather.risen(file, t));
  const y = foot - h;
  const size = w * COLUMN.sign;
  const row = w * COLUMN.row;
  const known = Math.max(file.seen, file.created ? file.born : 0);
  const color = mix(paint(scene, file), file.touch === "edit" ? colors.good : colors.look, 0.4 * file.heat);
  // Something dark behind the signs keeps the rain out, and them readable in a bright theme.
  const back = mix(colors.panel, color, 0.1 * light);
  const shade = g.createLinearGradient(0, y - row * 1.5, 0, foot);
  shade.addColorStop(0, fade(back, 0));
  shade.addColorStop(Math.min(1, (row * 4) / (h + row * 1.5)), fade(back, (0.34 + 0.34 * known) * here));
  shade.addColorStop(1, fade(back, (0.3 + 0.3 * known) * here));
  g.fillStyle = shade;
  g.fillRect(x - w * 0.06, y - row * 1.5, w * 1.12, h + row * 1.5);
  const fresh = oldTop(file);
  const middle = x + w / 2;
  const loose = weather.loose(file.path, t) * RUN;
  const old: Sign[] = [];
  const young: Sign[] = [];
  const upset: Sign[] = [];
  /** Lays out one strand, moved up by some rows. */
  const strand = (side: number, moved: number, put: (sign: Sign, up: number) => void) => {
    const whole = Math.floor(moved);
    for (let nth = -1; nth * row < h + row; nth++) {
      const up = (nth + 0.5 + moved - whole) * row;
      // Signs keep who they are while they move on to the next row.
      const { key, still } = standing(file.index, side, nth - whole, t);
      const inside = clamp((h - up) / row + 0.5) * clamp(up / row + 0.5);
      if (inside > 0) put({ x: middle + side * w * COLUMN.apart, y: foot - up, key, light: inside * (0.62 + 0.38 * still) }, up);
    }
  };
  for (const side of [-1, 1]) {
    strand(side, -loose * (side < 0 ? 1 : 1.35), (sign, up) => {
      // It lights up from the top down, just as the drop of the agent falls through it.
      const lit = known >= 1 ? 1 : clamp((known * (h + row * 4) - (h - up)) / (row * 4));
      const calm = 1 - file.bad;
      if (up > fresh) young.push({ ...sign, light: Math.max(0.85, sign.light) * calm * here });
      else old.push({ ...sign, light: sign.light * (0.3 + 0.7 * lit) * calm * here });
    });
    if (file.bad <= 0) continue;
    // What comes loose goes on rising above the column, and is lost there.
    strand(side, t * (side < 0 ? 2.1 : 2.8), (sign) => upset.push({ ...sign, light: sign.light * file.bad * (0.4 + 0.6 * here) }));
    for (let nth = 0; nth < 7; nth++) {
      const k = (scatter(file.index, nth, side + 9) + t * (0.22 + 0.1 * scatter(nth, side + 3))) % 1;
      upset.push({ x: middle + side * w * (COLUMN.apart + 0.25 * k * scatter(nth, 2)), y: y - k * row * 9, key: nth * 7 + file.index, light: 0.9 * (1 - k) * clamp(k * 6) * file.bad });
    }
  }
  const plain = mix(mix(scenery.line, scenery.sky, 0.2), color, known);
  ink(g, old, size, (light) => fade(mix(plain, colors.onPanel, light > 0.9 ? 0.3 * known + 0.3 * file.heat : 0.12 * file.heat), light));
  ink(g, young, size, (light) => fade(mix(colors.good, colors.onPanel, 0.45), light));
  ink(g, upset, size, (light) => fade(mix(colors.bad, "#ffffff", light > 0.8 ? 0.25 : 0), light));
}

/** What the water shows of a file: its color, in pieces that sway, and its name running down it. */
function reflection(g: Brush, scene: Scene, file: FileState, scale: number): void {
  const here = risen(scene, file);
  if (here <= 0) return;
  const { theme: { colors }, scenery, t } = scene;
  const known = Math.max(file.seen, file.created ? file.born : 0);
  const { x, w } = file.place;
  const foot = file.place.y;
  const color = mix(mix(scenery.line, paint(scene, file), known), colors.bad, file.bad * 0.85);
  const pieces = 9;
  const deep = Math.min(file.box.h * 0.6, 118 * scale);
  for (let index = 0; index < pieces; index++) {
    const share = index / pieces;
    const sway = Math.sin(t * 1.3 + index * 1.1 + file.index) * (0.6 + 5 * share + 5 * file.bad) * scale;
    g.fillStyle = fade(color, (0.06 + 0.24 * known + 0.12 * file.heat) * (1 - share) * here);
    g.fillRect(x + sway + w * 0.08, foot + 3 + share * deep, w * 0.84, (deep / pieces) * 0.72);
  }
  ripple(g, { x: x + w / 2, y: foot + 1 }, w * 0.72, 1.1 * scale, fade(mix(color, gleam(scene), 0.3), (0.2 + 0.5 * known) * here), 0.2);
  if (known <= 0) return;
  g.save();
  g.translate(x + w / 2, foot + 25 * scale);
  g.rotate(Math.PI / 2);
  write(g, scene, shorten(typeOnly(shortName(file.path)), 18), 0, 0, { size: PRINT * scale, weight: 800, color: mix(mix(color, lettering(scene), 0.72), colors.bad, file.bad * 0.6), alpha: known * 0.95 * here, scenery: true });
  g.restore();
}

/** The name of a folder on the water, below a line that runs under all of its columns. */
function shoreline(g: Brush, scene: Scene, { dir, x, y, w, scale, files, group }: Bank): void {
  const own = files.map((file) => scene.files[file.index]).filter((file) => file !== undefined);
  const here = Math.max(0, ...own.map((file) => risen(scene, file)));
  const known = Math.max(0, ...own.map((file) => file.seen));
  if (here <= 0) return;
  const color = mix(scene.scenery.line, paint(scene, { group }), 0.3 + 0.5 * known);
  g.fillStyle = fade(color, (0.24 + 0.3 * known) * here);
  g.fillRect(x, y + 6 * scale, w, 1 * scale);
  const name = folderName(dir);
  if (name) write(g, scene, name, x + 1, y + 15 * scale, { size: 11.5 * scale, color: mix(color, lettering(scene), 0.3), alpha: (0.55 + 0.35 * known) * here, scenery: true });
}

function files(g: Brush, scene: Scene): void {
  const weather = scene.course;
  if (!(weather instanceof Weather)) return;
  // From the back to the front, so that a column stands before those in the row behind it.
  for (const bank of [...weather.shore.banks].sort((a, b) => a.y - b.y)) {
    const own = bank.files.map((file) => scene.files[file.index]).filter((file) => file !== undefined);
    for (const file of own) reflection(g, scene, file, bank.scale);
    shoreline(g, scene, bank);
    for (const file of own) column(g, scene, weather, file);
  }
}

/** An agent: a very bright drop with signs in its wake. It hangs from its point when it is slow, and lies on the water between two jobs. */
function drop(g: Brush, agent: AgentState, scene: Scene): void {
  const { colors } = scene.theme;
  const main = agent.id === "main";
  const color = main ? gleam(scene) : (agent.color ?? colors.look);
  const size = (main ? 11 : 9) * clamp(scene.camera.zoom, 0.8, 1.4) * agent.presence;
  const trail: Sign[] = [];
  let last = { x: agent.x, y: agent.y };
  for (let back = 1; back <= 12; back++) {
    const point = scene.agentAt(agent.id, scene.t - back * 0.02);
    const far = Math.hypot(point.x - last.x, point.y - last.y);
    // Where it hardly moves, its wake would be a blot.
    trail.push({ ...point, key: agent.name.length + back * 7 + Math.floor(scene.t * 5 + back / 3), light: 0.9 * (1 - back / 13) * clamp(far / (size * 0.8) - 0.15) * agent.presence });
    last = point;
  }
  ink(g, trail, size * 1.7, (light) => fade(color, light));
  const floats = scene.course instanceof Weather && scene.course.floats(agent.id, scene.t);
  if (floats) {
    for (const late of [0, 0.5]) {
      const k = (scene.t * 0.55 + late) % 1;
      ripple(g, { x: agent.x, y: agent.y + size * 0.6 }, size * (1.2 + 4.4 * k), 1.8, fade(color, 0.7 * (1 - k) * agent.presence));
    }
  }
  const speed = Math.hypot(agent.vx, agent.vy);
  const fast = clamp(speed / 1400);
  const angle = Math.atan2(agent.vy + 260, agent.vx);
  g.translate(agent.x, agent.y);
  g.rotate(angle - Math.PI / 2);
  const halo = g.createRadialGradient(0, 0, 0, 0, 0, size * 5);
  halo.addColorStop(0, fade(color, 0.4 * agent.presence));
  halo.addColorStop(0.35, fade(color, 0.12 * agent.presence));
  halo.addColorStop(1, fade(color, 0));
  g.fillStyle = halo;
  g.fillRect(-size * 5, -size * 5, size * 10, size * 10);
  const [wide, tall] = [size * (0.92 - 0.2 * fast), size * (2.1 + 1.6 * fast)];
  g.beginPath();
  g.moveTo(0, -tall);
  g.bezierCurveTo(wide * 0.25, -tall * 0.5, wide, -wide * 0.55, wide, wide * 0.1);
  g.arc(0, wide * 0.1, wide, 0, Math.PI);
  g.bezierCurveTo(-wide, -wide * 0.55, -wide * 0.25, -tall * 0.5, 0, -tall);
  g.fillStyle = color;
  g.fill();
  g.beginPath();
  g.ellipse(-wide * 0.3, wide * 0.1, wide * 0.2, wide * 0.38, 0.3, 0, Math.PI * 2);
  g.fillStyle = fade("#ffffff", main ? 0 : 0.7 * agent.presence);
  g.fill();
}

/** The overview of a team as an awning that everyone's rain drips from. */
function awning(g: Brush, scene: Scene, crew: Crew): void {
  const { colors } = scene.theme;
  crewStrip(g, scene, crew, (box: Box, { color, done, index }) => {
    const signs: Sign[] = [];
    for (let nth = 0; nth < 3; nth++) {
      const k = (scatter(index, nth) + scene.t * (0.3 + 0.12 * scatter(nth, index))) % 1;
      const x = box.x + box.w * (0.2 + 0.7 * scatter(index, nth, 3));
      signs.push({ x, y: box.y + box.h + 4 + k * 60, key: index * 5 + nth, light: (1 - k) * easeOut(k * 5) * (1 - done) });
    }
    ink(g, signs, 20, (light) => fade(color, light * 0.9));
    g.fillStyle = fade(colors.panel, 0.94);
    rounded(g, box, 5);
    g.fill();
    g.fillStyle = fade(color, 0.95 - 0.5 * easeInOut(done));
    g.fillRect(box.x, box.y + box.h - 2.5, box.w, 2.5);
  });
}

/**
 * The world of this pack: a shore in the rain. The rain is made of signs, and
 * every file is a column that it has settled into. It pours by night when the
 * film begins, and by the end it has stopped, and there is light in the sky.
 */
export const world: World = {
  layout: (infos, { frame }) => settle(infos, frame).places,
  box({ x, y, w, h }, lines) {
    const tall = stacked(lines, h);
    return { x, y: y - tall, w, h: tall };
  },
  course: (plan) => new Weather(plan),
  zoom: { near: 1.75, far: 0.25 },
  backdrop,
  files,
  agent: drop,
  crew: { room: (frame, count) => stripRoom(frame, count) + 6, draw: awning },
};
