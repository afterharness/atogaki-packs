import { clamp, crewStrip, easeInOut, fade, mix, part, rounded, shortName, stripRoom, typeOnly, write, type Box, type Brush, type Crew, type FileState, type Point, type Scene, type World } from "@atogaki/stage";
import { FACE, SIDE, type Ledge, type Spot } from "./ledges.js";
import { Reef } from "./reef.js";
import { drawPlant, heightOf, type Look, type Tone } from "./species.js";
import { clearOf, covers } from "./room.js";
import { crack, vessel } from "./vessel.js";
import { backdrop, daylight, stoneAt, waterAt } from "./water.js";

/** The color of a folder's growths. */
export const paintOf = ({ theme }: Scene, file: FileState): string => theme.colors.files[file.group % theme.colors.files.length] as string;

/** How much water lies between the glass and a row of ledges, from 0 for the nearest. */
const farOf = (reef: Reef, tier: number): number => (reef.tiers.length < 2 ? 0 : 0.48 * (tier / (reef.tiers.length - 1)) ** 0.62);

/** Follows points with a line that is round at each of them. */
function smooth(g: Brush, points: Point[]): void {
  for (const [index, point] of points.entries()) {
    const next = points[index + 1];
    if (index === 0) g.moveTo(point.x, point.y);
    else if (next) g.quadraticCurveTo(point.x, point.y, (point.x + next.x) / 2, (point.y + next.y) / 2);
    else g.lineTo(point.x, point.y);
  }
}

/**
 * Sheets of rock that a ledge is made of: how far below its top each begins,
 * and how much of it is lost in the water. Flat sheets look like cut paper,
 * and a frame full of gradients would take too long to paint.
 */
const SHEETS = [[FACE + 8, 0.05], [FACE + 54, 0.15], [FACE + 104, 0.26], [FACE + 160, 0.38], [FACE + 224, 0.5], [FACE + 380, 0.6], [FACE + 580, 0.68], [FACE + 800, 0.74]] as const;

/** One ledge. Its foot is lost in the water, so that whatever stands before it is clear to see. */
function ledge(g: Brush, scene: Scene, reef: Reef, { edge, x, y, w, tier }: Ledge): void {
  const far = farOf(reef, tier);
  const rock = stoneAt(scene, y, far);
  const light = daylight(scene, y);
  const [first, last] = [edge[0] as Point, edge.at(-1) as Point];
  const bottom = Math.max(first.y, last.y, reef.floor) + 120;
  // Below the worn part the sides go on straight down to the sea floor.
  const foot = (from: Point, way: number, at: number): Point => ({ x: from.x + way * (at - from.y) * 0.2, y: at });
  const sheet = (points: Point[], color: string) => {
    const [left, right] = [foot(first, -1, bottom), foot(last, 1, bottom)];
    g.beginPath();
    smooth(g, points);
    g.lineTo(right.x, right.y);
    g.lineTo(left.x, left.y);
    g.closePath();
    g.fillStyle = color;
    g.fill();
  };
  sheet(edge, rock);
  const flat = edge.slice(SIDE, -SIDE);
  for (const [nth, [down, lost]] of SHEETS.entries()) {
    const top = y + down;
    // What is further down is behind the rows before it, apart from the sides.
    if (top > bottom - 60 || (nth > 4 && tier < 2)) break;
    const [left, right] = [edge.slice(0, SIDE).filter((point) => point.y > top), edge.slice(-SIDE).filter((point) => point.y > top)];
    const [from, to] = [left.at(-1) ?? foot(first, -1, top), right[0] ?? foot(last, 1, top)];
    const waves = Array.from({ length: 9 }, (_, index) => ({ x: from.x + 5 + ((to.x - from.x - 10) * (index + 0.5)) / 9, y: top + 8 * Math.sin(index * (1.7 + nth * 0.23) + x * 0.05 + down) }));
    // The lowest row is the nearest, and has no water before it. There, what lies deeper is darker.
    sheet([...left, ...waves, ...right], tier === 0 ? mix(rock, "#000000", 0.07 + lost * 0.5) : mix(rock, waterAt(scene, top), lost));
  }
  // Sand lies where it is flat, and catches the light.
  g.beginPath();
  smooth(g, [{ x: x - 7, y: y + 9 }, ...flat.map((point) => ({ x: point.x, y: point.y - 3 })), { x: x + w + 7, y: y + 9 }]);
  for (const [index, point] of flat.toReversed().entries()) g.lineTo(point.x, point.y + (index === 0 || index === flat.length - 1 ? 2 : 5));
  g.closePath();
  g.fillStyle = mix(rock, scene.scenery.line, 0.2 + 0.64 * light);
  g.fill();
}

/** The sea floor, which the lowest ledges stand on. */
function floor(g: Brush, scene: Scene, reef: Reef): void {
  const wide = Math.max(reef.width, scene.frame.width / scene.camera.zoom) + 400;
  const y = reef.floor + 26;
  g.beginPath();
  g.moveTo(-wide, y + 1400);
  for (let step = 0; step <= 40; step++) {
    const x = -wide + (step / 40) * wide * 2;
    g.lineTo(x, y + Math.sin(x * 0.006) * 11 + Math.sin(x * 0.017 + 2) * 5);
  }
  g.lineTo(wide, y + 1400);
  g.fillStyle = mix(stoneAt(scene, y, 0), "#000000", 0.14);
  g.fill();
}

/** How well a file is known. One that the session makes is known as soon as it is there, and not before, whoever asked for it. */
const knownOf = (file: FileState): number => (file.created ? file.born : file.seen);

/**
 * How a growth looks right now. Nobody knows an unseen one, so it is cut out
 * of the same dark paper as its rock. Color comes in from the root. While a
 * check is failing it is bleached, its tips are sore and hang down, and when
 * an edit mends it, the color comes back branch by branch.
 */
export function lookOf(scene: Scene, reef: Reef, file: FileState, spot: Spot, mended = mending(scene, file)): Look {
  const { colors } = scene.theme;
  const tier = reef.ledges[spot.ledge]?.tier ?? 0;
  const rock = stoneAt(scene, spot.y, farOf(reef, tier));
  const light = daylight(scene, spot.y);
  const known = knownOf(file);
  // In the deep, colors are weak until a lamp is on them.
  const own = mix(paintOf(scene, file), waterAt(scene, spot.y), 0.36 * (1 - light) * (1 - 0.85 * file.heat));
  const bone = mix(colors.onPanel, rock, 0.18 + 0.2 * (1 - light));
  const fresh = clamp(file.fresh / 12);
  const sickAt = (share: number) => file.bad * (1 - part(mended * 1.3 - share, 0, 0.3));
  const memory = new Map<string, string>();
  const make = (tone: Tone, share: number): string => {
    const sick = sickAt(share);
    const healthy = tone === "tint" ? mix(mix(own, "#ffffff", 0.5), mix(colors.good, "#ffffff", 0.6), 0.6 * fresh) : tone === "shade" ? mix(own, rock, 0.45) : own;
    const ill = tone === "tint" ? colors.bad : tone === "shade" ? mix(bone, rock, 0.5) : bone;
    return mix(rock, mix(healthy, ill, sick * (tone === "tint" ? 0.95 : 0.86)), part(known * 1.5 - share * 0.5, 0, 1));
  };
  return {
    reach: heightOf(file.lines) * (file.created ? easeInOut(file.born) : 1),
    t: scene.t,
    open: clamp(0.35 + 0.65 * file.heat * known),
    plain: known <= 0,
    droop: (share) => 0.75 * sickAt(share),
    color(tone, share) {
      const step = Math.round(clamp(share) * 12);
      const key = `${tone}${step}`;
      const color = memory.get(key) ?? make(tone, step / 12);
      memory.set(key, color);
      return color;
    },
  };
}

/** How far an edit has mended a sick growth, from 0 to 1. */
function mending({ steps, t }: Scene, file: FileState): number {
  if (file.bad < 0.05) return 0;
  const slot = steps.find(({ step, start, end }) => step.action === "edit" && step.data.path === file.path && start <= t && t < end + 0.4);
  return slot ? easeInOut(part(t, slot.start + (slot.end - slot.start) * 0.2, slot.start + (slot.end - slot.start) * 0.86)) : 0;
}

/** Light around a growth, which the water carries. */
function halo(g: Brush, at: Point, radius: number, color: string, strength: number): void {
  if (strength < 0.025) return;
  const light = g.createRadialGradient(at.x, at.y, 0, at.x, at.y, radius);
  light.addColorStop(0, fade(color, strength));
  light.addColorStop(0.5, fade(color, strength * 0.36));
  light.addColorStop(1, fade(color, 0));
  g.fillStyle = light;
  g.beginPath();
  g.arc(at.x, at.y, radius, 0, Math.PI * 2);
  g.fill();
}

/** One file, with the light it gives off. */
function growth(g: Brush, scene: Scene, reef: Reef, file: FileState, spot: Spot): void {
  const look = lookOf(scene, reef, file, spot);
  if (look.reach < 2) return;
  const known = knownOf(file);
  const dim = 1 - daylight(scene, spot.y);
  const { colors } = scene.theme;
  const color = mix(mix(paintOf(scene, file), "#ffffff", 0.2), colors.bad, file.bad);
  halo(g, { x: spot.x, y: spot.y - look.reach * 0.5 }, look.reach * 0.62 + 34, color, known * (0.1 * dim + 0.2 * file.heat * (0.4 + 0.6 * dim) + 0.16 * file.bad));
  g.save();
  g.translate(spot.x, spot.y);
  const tips = drawPlant(g, spot.plant, look);
  // New polyps shine at the tips, as many as there are new lines.
  const count = Math.min(tips.length, Math.round(Math.sqrt(file.fresh) * 2.2));
  if (count > 0) {
    g.beginPath();
    for (let index = 0; index < count; index++) {
      const tip = tips[Math.floor((index * tips.length) / count)] as Point;
      const size = 2.4 + 1.1 * Math.sin(scene.t * 3 + index * 1.9);
      g.moveTo(tip.x + size, tip.y);
      g.arc(tip.x, tip.y, size, 0, Math.PI * 2);
    }
    g.fillStyle = fade(mix(colors.good, "#ffffff", 0.45), clamp(file.fresh / 3));
    g.fill();
  }
  g.restore();
}

/**
 * Rounds a size of text. Browsers keep fonts by their size in hundredths of a
 * pixel, and take the one they have for a size that is nearly the same. With
 * sizes that glide, a frame would then depend on those drawn before it.
 */
const step = (size: number): number => Math.round(size * 20) / 20;

/** Size of names in world units. They are large enough in the widest view of a film, and grow less than the rest when the camera comes closer. */
const nameSize = ({ overall }: Reef, { camera }: Scene): number => step(clamp(18 / overall, 15, 23) / Math.max(1, camera.zoom / overall) ** 0.5);

/** How much a file is in use, as far as its name goes: that of a file that somebody is at comes forward, also where there is nothing but bare rock yet. */
const calledOut = (file: FileState): number => easeInOut(part(file.heat, 0.3, 0.85)) * Math.max(file.seen, file.born * Number(file.created));

/** Shortens a name in the middle, as its beginning and its type say the most. */
const shorten = (name: string, long: number): string => (name.length <= long ? name : `${name.slice(0, Math.ceil(long / 2) - 1)}…${name.slice(-Math.floor(long / 2))}`);

/** Height of a file's name below the top of its ledge. Neighbors take turns with two rows, so that each has room. */
const rowOf = (spot: Spot, size: number): number => 22 + (spot.nth % 2) * (size + 5);

/** The text, size, and place of a file's name on the rock. Of a file in use it is larger, in full, and kept in view. */
function nameOf(scene: Scene, reef: Reef, file: FileState, spot: Spot): { text: string; size: number; show: number; box: Box } {
  const { camera, frame } = scene;
  const show = calledOut(file) * part(frame.width / 2 - Math.abs(spot.x - camera.x) * camera.zoom, 10, 50);
  const small = nameSize(reef, scene);
  const size = step(small + (Math.max(small, 27 / camera.zoom) - small) * show);
  const long = Math.floor((spot.room * 1.9) / (small * 0.6));
  const text = shorten(typeOnly(shortName(file.path)), Math.round(long + Math.max(0, 34 - long) * show));
  const [wide, high] = [text.length * size * 0.6 + size * 1.1, size * 1.56];
  const edge = frame.width / 2 / camera.zoom - 24 / camera.zoom - wide / 2;
  const x = spot.x + (clamp(spot.x, camera.x - edge, camera.x + edge) - spot.x) * show;
  const y = (reef.ledges[spot.ledge] as Ledge).y + rowOf(spot, small) + (size - small) * (0.4 + 1.3 * (spot.nth % 2));
  return { text, size, show, box: { x: x - wide / 2, y: y - high / 2, w: wide, h: high } };
}

/** A box of the world on screen. */
const onScreen = ({ camera: { x, y, zoom }, frame }: Scene, box: Box): Box => ({ x: (box.x - x) * zoom + frame.width / 2, y: (box.y - y) * zoom + frame.height / 2, w: box.w * zoom, h: box.h * zoom });

/** The place on screen right before the name of a file, for a mark, and how much of the name is in sight. */
export function besideName(scene: Scene, file: FileState): (Point & { clear: number }) | undefined {
  const reef = scene.course;
  const spot = reef instanceof Reef ? reef.spots.get(file.path) : undefined;
  if (!(reef instanceof Reef) || !spot) return undefined;
  const box = onScreen(scene, nameOf(scene, reef, file, spot).box);
  return { x: box.x - 8, y: box.y + box.h / 2, clear: clearOf(covers(scene), box) };
}

/** Names on the rock: those of files below their growths, and that of the folder. */
function names(g: Brush, scene: Scene, reef: Reef, { dir, x, y, w, tier }: Ledge, own: { file: FileState; spot: Spot }[], over: ReturnType<typeof covers>): void {
  const { colors } = scene.theme;
  const size = nameSize(reef, scene);
  const rock = stoneAt(scene, y, farOf(reef, tier));
  const ink = mix(rock, colors.onPanel, 0.92);
  for (const { file, spot } of own) {
    const { text, show, box } = nameOf(scene, reef, file, spot);
    const alpha = show > 0.01 ? 0 : 0.95 * knownOf(file) * clearOf(over, onScreen(scene, { x: box.x + size * 0.5, y: box.y + box.h * 0.28, w: box.w - size, h: box.h * 0.44 }));
    if (alpha > 0) write(g, scene, text, spot.x, y + rowOf(spot, size), { size, align: "center", color: mix(ink, colors.bad, 0.8 * file.bad), alpha, scenery: true });
  }
  const parts = dir.split("/").filter((name) => name !== "src");
  const folder = parts.slice(-2).join("/");
  const seen = Math.max(0, ...own.map(({ file }) => knownOf(file)));
  const clear = clearOf(over, onScreen(scene, { x: x + w / 2 - folder.length * size * 0.27, y: y + FACE - 15 - size * 0.34, w: folder.length * size * 0.54, h: size * 0.68 }));
  if (folder) write(g, scene, folder, x + w / 2, y + FACE - 15, { size: step(size * 0.88), weight: 800, align: "center", alpha: clear, color: mix(rock, mix(colors.onPanel, colors.files[(own[0]?.file.group ?? 0) % colors.files.length] as string, 0.6), 0.3 + 0.5 * seen), scenery: true });
}

/** The name of a file in use, large enough to read at a glance, on a dark glass. It grows out of the small one, and stays in view as long as its growth does. */
function callOut(g: Brush, scene: Scene, reef: Reef, file: FileState, spot: Spot, over: ReturnType<typeof covers>): void {
  const { theme } = scene;
  const { text, size, show, box } = nameOf(scene, reef, file, spot);
  if (show <= 0.01) return;
  const clear = clearOf(over, onScreen(scene, box));
  g.fillStyle = fade(theme.colors.panel, 0.82 * show * clear);
  rounded(g, box, box.h * 0.36);
  g.fill();
  write(g, scene, text, box.x + box.w / 2, box.y + box.h / 2 + show, { size, align: "center", color: mix(theme.colors.onPanel, theme.colors.bad, 0.75 * file.bad), alpha: 0.95 * Math.max(knownOf(file), show) * clear, scenery: true });
}

/** Draws the name of a file in use once more, on screen, for animations that darken everything else. */
export function nameAgain(g: Brush, scene: Scene, file: FileState): void {
  const { course: reef, camera, frame } = scene;
  const spot = reef instanceof Reef ? reef.spots.get(file.path) : undefined;
  if (!(reef instanceof Reef) || !spot) return;
  g.save();
  g.translate(frame.width / 2, frame.height / 2);
  g.scale(camera.zoom, camera.zoom);
  g.translate(-camera.x, -camera.y);
  callOut(g, scene, reef, file, spot, covers(scene));
  g.restore();
}

/** The reef from the back to the front, so that each row of ledges stands before the one above it. */
function files(g: Brush, scene: Scene): void {
  const reef = scene.course;
  if (!(reef instanceof Reef)) return;
  // The large name of a file in use also lies over those of its neighbors.
  const large = scene.files.flatMap((file) => {
    const spot = reef.spots.get(file.path);
    const { show, box } = spot ? nameOf(scene, reef, file, spot) : { show: 0, box: undefined };
    return box && show > 0.01 ? [{ box: onScreen(scene, { x: box.x + 8, y: box.y, w: box.w - 16, h: box.h * 0.84 }), show }] : [];
  });
  const over = covers(scene);
  const all = [...over, ...large];
  const byLedge = Map.groupBy(scene.files.flatMap((file) => {
    const spot = reef.spots.get(file.path);
    return spot ? [{ file, spot }] : [];
  }), ({ spot }) => spot.ledge);
  for (let tier = reef.tiers.length - 1; tier >= 0; tier--) {
    if (tier === 0) floor(g, scene, reef);
    for (const [index, item] of reef.ledges.entries()) {
      if (item.tier !== tier) continue;
      const own = byLedge.get(index) ?? [];
      ledge(g, scene, reef, item);
      for (const { file, spot } of [...own].sort((a, b) => a.file.heat - b.file.heat)) growth(g, scene, reef, file, spot);
      names(g, scene, reef, item, own, all);
    }
  }
  for (const file of scene.files) {
    const spot = reef.spots.get(file.path);
    if (spot) callOut(g, scene, reef, file, spot, over);
  }
}

/** The overview of a team: one dark glass for everyone, with a light in their color. */
function team(g: Brush, scene: Scene, crew: Crew): void {
  const { colors } = scene.theme;
  crewStrip(g, scene, crew, (box: Box, { color, done }) => {
    g.fillStyle = fade(colors.panel, 0.9);
    rounded(g, box, 26);
    g.fill();
    g.lineWidth = 2;
    g.strokeStyle = fade(color, 0.85 - 0.5 * done);
    g.stroke();
  });
}

/**
 * The world of this pack: a reef in the deep, seen from the side like layers
 * of cut paper. It starts in the dark with only a lamp, and ends below the
 * surface in daylight.
 */
export const world: World = {
  // The course has the places, as only it knows in which order folders matter.
  layout: (files) => files.map(() => ({ x: 0, y: 0, w: 120, h: 196 })),
  box({ x, y, w, h }, lines) {
    const high = Math.min(h, heightOf(lines));
    const wide = Math.min(w, 24 + high * 0.66);
    return { x: x + (w - wide) / 2, y: y + h - high, w: wide, h: high };
  },
  course: (plan) => new Reef(plan),
  zoom: { near: 2, far: 0.25 },
  backdrop,
  files,
  agent(g, agent, scene) {
    vessel(g, agent, scene);
    if (agent.id === "main") crack(g, scene);
  },
  crew: { room: stripRoom, draw: team },
};
