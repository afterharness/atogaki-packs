import { clamp, createRng, type Box, type FileInfo, type Frame, type Point, type Rng } from "@atogaki/stage";
import { meshing, MODULE, piercingFor, pitchRadius, teethFor, TIP, type Piercing } from "./gears.js";

/** The layout: which wheel meshes with which, and where all of them are on the plate. */

/** One wheel of the movement: a file, or the barrel that drives them all. */
export interface Wheel extends Point {
  path: string;
  group: number;
  /** Teeth it has when it is finished. They never change, and neither do its place and size. */
  teeth: number;
  /** Pitch radius, and the radius with the teeth. */
  r: number;
  tip: number;
  piercing: Piercing;
  /** When somebody first comes to it, or Infinity if nobody does. */
  seen: number;
  /** The wheel that turns it. Missing for the barrel, and for a wheel that is driven from below the plate. */
  driver?: Wheel;
  /** Meshes between it and the barrel. */
  depth: number;
  /** Which way it turns. Neighbors always turn against each other. */
  way: 1 | -1;
  /** Where its first tooth is before anything has turned. */
  phase: number;
  /** Middle of the plate with its name. */
  name: Point;
}

/** A screw, a pin, or a hole, where the plate would be bare otherwise. */
export interface Fitting extends Point {
  r: number;
  kind: "screw" | "pin" | "hole" | "jewel";
  turn: number;
}

/** Name of a folder, engraved where the plate is free. */
export interface Engraving extends Point {
  group: number;
  text: string;
}

/** The parts that keep the time. They are there in every film, and no files. */
export interface Escapement {
  /** The escape wheel, above the barrel's edge. Its pinion below meshes with the barrel. */
  wheel: Wheel;
  balance: Point & { r: number };
  /** Direction from the barrel to the balance. */
  angle: number;
}

export interface Train {
  barrel: Wheel;
  escapement: Escapement;
  wheels: Map<string, Wheel>;
  engravings: Engraving[];
  fittings: Fitting[];
  /** Size of the names of files and of folders. The further away the camera has to be, the larger they are. */
  letters: { file: number; folder: number };
  /** Everything there is on the plate. */
  bounds: Box;
}

export const BARREL = 42;

/** Teeth of the escape wheel. Its pinion has as many, as each beat of the balance lets half a tooth of both pass. */
export const ESCAPE = 12;
export const ESCAPE_RADIUS = 43;
export const BALANCE_RADIUS = 68;

/** Room between wheels that do not mesh, tip to tip. */
const PLAY = 5;

/** Directions in which a wheel is tried around its driver. */
const TRIES = 96;

/** Layouts that are tried before the best one is taken. */
const DRAFTS = 14;

/** Size of a wheel that nobody comes to. It never meshes with anything, so it can leave the room to the others. */
const SPARE = 0.64;

/** Room between the outermost wheel and the edge of the plate. */
export const MARGIN = 34;

/** How far the screws in the corners of the plate are from its edges, and how much room each needs. */
export const SCREW = 42;
const CORNER = 21;

/** The last parts of a folder's path, which tell it from others. */
export function folderName(dir: string): string {
  const parts = dir.split("/").filter((name) => name !== "src");
  while (parts.length > 2) parts.shift();
  return parts.join("/") || dir;
}

function makeWheel(file: FileInfo, seen: number): Wheel {
  const teeth = teethFor(Math.max(file.before, file.after));
  const r = pitchRadius(teeth) * (seen === Infinity ? SPARE : 1);
  return { path: file.path, group: file.group, teeth, r, tip: r + TIP * MODULE, piercing: piercingFor(file.index, teeth), seen, depth: 0, way: 1, phase: 0, x: 0, y: 0, name: { x: 0, y: 0 } };
}

/** Puts a wheel next to another one so that they mesh, in the given direction. */
function engage(wheel: Wheel, driver: Wheel, angle: number): void {
  wheel.x = driver.x + Math.cos(angle) * (driver.r + wheel.r);
  wheel.y = driver.y + Math.sin(angle) * (driver.r + wheel.r);
  wheel.driver = driver;
  wheel.depth = driver.depth + 1;
  wheel.way = driver.way === 1 ? -1 : 1;
  wheel.phase = meshing(driver.teeth, driver.phase, angle, wheel.teeth);
}

/** The barrel with the escapement, which the other wheels are built around. */
function heart(rng: Rng, wide: boolean): { barrel: Wheel; escapement: Escapement } {
  const r = pitchRadius(BARREL);
  const plain = { path: "", group: -1, seen: 0, way: 1 as const, phase: 0, piercing: { kind: "solid" as const, count: 0 }, name: { x: 0, y: 0 } };
  const barrel: Wheel = { ...plain, teeth: BARREL, r, tip: r + TIP * MODULE, depth: 0, x: 0, y: 0 };
  const angle = rng.pick(wide ? [-0.35, 0.35, Math.PI - 0.35, Math.PI + 0.35] : [-Math.PI / 2 - 0.5, -Math.PI / 2 + 0.5]);
  const wheel: Wheel = { ...plain, teeth: ESCAPE, r: pitchRadius(ESCAPE), tip: ESCAPE_RADIUS, depth: 1, x: 0, y: 0 };
  engage(wheel, barrel, angle);
  const reach = ESCAPE_RADIUS + BALANCE_RADIUS + 8;
  return { barrel, escapement: { wheel, angle, balance: { x: wheel.x + Math.cos(angle) * reach, y: wheel.y + Math.sin(angle) * reach, r: BALANCE_RADIUS } } };
}

/** A round part that others keep clear of. */
type Disc = Point & { tip: number };

/**
 * Builds one layout. Files that somebody comes to are placed in the order in
 * which that happens, folder by folder, and each meshes with a wheel that was
 * seen before it. So every wheel that turns is driven by one that turns, all
 * the way back to the barrel, at any moment of the film. Files that are only
 * there come last, around their folders.
 */
function draft(files: { file: FileInfo; seen: number }[], frame: Frame, rng: Rng, loose: number): Train {
  const aspect = shapeOf(frame) ** 0.5;
  const { barrel, escapement } = heart(rng, aspect > 1);
  const taken: Disc[] = [barrel, ...beat(escapement, 30)];
  const center = { x: escapement.balance.x * 0.4, y: escapement.balance.y * 0.4 };
  const wheels = new Map<string, Wheel>();
  const folders = new Map<number, Wheel[]>();
  const children = new Map<Wheel, number>();
  const isFree = (x: number, y: number, tip: number, driver: Wheel) => {
    for (const other of taken) {
      if (other === driver) continue;
      const [dx, dy, room] = [other.x - x, other.y - y, other.tip + tip + PLAY];
      if (dx * dx + dy * dy < room * room) return false;
    }
    return true;
  };
  const attach = (wheel: Wheel, drivers: Wheel[], own: Wheel[]): boolean => {
    const middle = own.length > 0 ? { x: own.reduce((sum, { x }) => sum + x, 0) / own.length, y: own.reduce((sum, { y }) => sum + y, 0) / own.length } : undefined;
    let best: { driver: Wheel; angle: number; cost: number } | undefined;
    for (const driver of drivers) {
      const turn = rng() * 0.1;
      for (let at = 0; at < TRIES; at++) {
        const angle = turn + (at / TRIES) * Math.PI * 2;
        const [x, y] = [driver.x + Math.cos(angle) * (driver.r + wheel.r), driver.y + Math.sin(angle) * (driver.r + wheel.r)];
        const cost = Math.hypot((x - center.x) / aspect, (y - center.y) * aspect) + (middle ? 0.45 * Math.hypot(x - middle.x, y - middle.y) : 0) + 14 * (children.get(driver) ?? 0);
        if (cost >= (best?.cost ?? Infinity) || !isFree(x, y, wheel.tip, driver)) continue;
        best = { driver, angle, cost };
      }
    }
    if (!best) return false;
    engage(wheel, best.driver, best.angle);
    children.set(best.driver, (children.get(best.driver) ?? 0) + 1);
    return true;
  };
  const place = (file: FileInfo, seen: number) => {
    const wheel = makeWheel(file, seen);
    const own = folders.get(file.group) ?? [];
    const before = [barrel, ...wheels.values()].filter((other) => other.seen <= seen);
    // Once the folder is walled in, it goes on from wherever there is room.
    const isPlaced = (own.length > 0 && attach(wheel, own.filter((other) => other.seen <= seen), own)) || attach(wheel, own.length > 0 ? before : before.filter((other) => other.path === "" || rng() > loose), own) || attach(wheel, before, own);
    if (!isPlaced) {
      // Driven from below, and next to nobody.
      let at = 0;
      do {
        at += 1;
        wheel.x = Math.cos(at * 2.4) * at * 9 * aspect;
        wheel.y = (Math.sin(at * 2.4) * at * 9) / aspect;
      } while (!isFree(wheel.x, wheel.y, wheel.tip, wheel));
      wheel.depth = 1;
    }
    wheels.set(file.path, wheel);
    folders.set(file.group, [...own, wheel]);
    taken.push(wheel);
  };
  const order = [...Map.groupBy(files.filter(({ seen }) => seen < Infinity), ({ file }) => file.group).values()].flat();
  for (const { file, seen } of order) place(file, seen);
  for (const { file, seen } of files) if (seen === Infinity) place(file, seen);
  return { barrel, escapement, wheels, engravings: [], fittings: [], letters: { file: 12.5, folder: 21 }, bounds: boundsOf(taken) };
}

function boundsOf(discs: Disc[], boxes: Box[] = []): Box {
  const x = Math.min(...discs.map((disc) => disc.x - disc.tip), ...boxes.map((box) => box.x));
  const y = Math.min(...discs.map((disc) => disc.y - disc.tip), ...boxes.map((box) => box.y));
  return { x, y, w: Math.max(...discs.map((disc) => disc.x + disc.tip), ...boxes.map((box) => box.x + box.w)) - x, h: Math.max(...discs.map((disc) => disc.y + disc.tip), ...boxes.map((box) => box.y + box.h)) - y };
}

/** Everything round on the plate. */
const partsOf = ({ barrel, escapement, wheels }: Train): Disc[] => [barrel, ...beat(escapement, 40), ...wheels.values()];

/** The round parts that keep the time, with the foot of the bridge that holds the balance. */
function beat({ wheel, balance, angle }: Escapement, foot: number): Disc[] {
  const reach = BALANCE_RADIUS + 11;
  return [{ ...wheel, tip: ESCAPE_RADIUS }, { ...balance, tip: BALANCE_RADIUS + 6 }, { x: balance.x + Math.cos(angle) * reach, y: balance.y + Math.sin(angle) * reach, tip: foot }];
}

/** Width over height of the part of the frame that the plate fills. */
const shapeOf = ({ width, safe }: Frame): number => width / safe.h;

/** Gives the plate proportions that suit the frame, by adding room where its wheels leave it too narrow or too flat. */
function proportion(bounds: Box, frame: Frame): void {
  const shape = shapeOf(frame);
  const [least, most] = shape > 1 ? [1.5, 1.95] : shape < 1 ? [0.74, 0.92] : [0.88, 1.12];
  const [w, h] = [Math.max(bounds.w, bounds.h * least), Math.max(bounds.h, bounds.w / most)];
  bounds.x -= (w - bounds.w) / 2;
  bounds.y -= (h - bounds.h) / 2;
  [bounds.w, bounds.h] = [w, h];
}

/** Widens the plate until nothing lies under the screws in its corners. */
function clearCorners({ bounds, engravings, letters }: Train, discs: Disc[]): void {
  const words = engravings.map(({ x, y, text }) => ({ x, y, w: text.length * letters.folder * 0.3, h: letters.folder * 0.5 }));
  const isClear = (x: number, y: number) =>
    discs.every((disc) => Math.hypot(disc.x - x, disc.y - y) > disc.tip + CORNER)
    && words.every((word) => Math.hypot(Math.max(0, Math.abs(word.x - x) - word.w), Math.max(0, Math.abs(word.y - y) - word.h)) > CORNER);
  const inset = SCREW - MARGIN;
  for (let at = 0; at < 20; at++) {
    const [left, top, right, bottom] = [bounds.x + inset, bounds.y + inset, bounds.x + bounds.w - inset, bounds.y + bounds.h - inset];
    if (isClear(left, top) && isClear(right, top) && isClear(right, bottom) && isClear(left, bottom)) return;
    bounds.x -= 5;
    bounds.w += 10;
    bounds.y -= 2;
    bounds.h += 4;
  }
}

/** How badly a layout fills the frame, and how far its folders are torn apart. Lower is better. */
function flaws({ bounds, wheels }: Train, frame: Frame): number {
  const aspect = shapeOf(frame);
  let torn = 0;
  for (const wheel of wheels.values()) if (wheel.driver && wheel.driver.path !== "" && wheel.driver.group !== wheel.group) torn += 1;
  return Math.max(bounds.w / aspect, bounds.h) * (1 + 0.012 * torn);
}

/** Finds a place on the plate for the name of each folder, as close to its wheels as there is room. Without any, it goes without. */
function engrave(train: Train, files: FileInfo[], discs: Disc[]): Engraving[] {
  const placed: { box: Box; engraving: Engraving }[] = [];
  const hits = (box: Box) =>
    discs.some(({ x, y, tip }) => Math.hypot(clamp(x, box.x, box.x + box.w) - x, clamp(y, box.y, box.y + box.h) - y) < tip + 5)
    || placed.some(({ box: other }) => box.x < other.x + other.w + 14 && other.x < box.x + box.w + 14 && box.y < other.y + other.h + 8 && other.y < box.y + box.h + 8);
  for (const [group, members] of Map.groupBy(files, (file) => file.group)) {
    const text = folderName((members[0] as FileInfo).dir);
    if (!text) continue;
    const own = members.map(({ path }) => train.wheels.get(path) as Wheel);
    const middle = { x: own.reduce((sum, { x }) => sum + x, 0) / own.length, y: own.reduce((sum, { y }) => sum + y, 0) / own.length };
    const [w, h] = [text.length * train.letters.folder * 0.56, train.letters.folder];
    let best: { box: Box; cost: number } | undefined;
    for (const wheel of own) {
      for (let at = 0; at < 24; at++) {
        const angle = (at / 24) * Math.PI * 2;
        const [dx, dy] = [Math.cos(angle), Math.sin(angle)];
        // Far enough for the whole box to be outside of the wheel.
        const reach = wheel.tip + 7 + Math.min(Math.abs(w / 2 / (dx || 1e-6)), Math.abs(h / 2 / (dy || 1e-6)));
        const box = { x: wheel.x + dx * reach - w / 2, y: wheel.y + dy * reach - h / 2, w, h };
        const beyond = Math.max(0, train.bounds.x - box.x, box.x + w - train.bounds.x - train.bounds.w) + Math.max(0, train.bounds.y - box.y, box.y + h - train.bounds.y - train.bounds.h);
        const cost = Math.hypot(box.x + w / 2 - middle.x, box.y + h / 2 - middle.y) + beyond * 2.5;
        if (cost >= (best?.cost ?? Infinity) || hits(box)) continue;
        best = { box, cost };
      }
    }
    if (best) placed.push({ box: best.box, engraving: { group, text, x: best.box.x + w / 2, y: best.box.y + h / 2 } });
  }
  train.bounds = boundsOf(discs, placed.map(({ box }) => box));
  return placed.map(({ engraving }) => engraving);
}

/** Puts small parts where the plate is bare, as a real one is full of them. */
function fit(train: Train, discs: Disc[], rng: Rng): Fitting[] {
  const { bounds, letters } = train;
  const words = train.engravings.map(({ x, y, text }) => ({ x, y, w: text.length * letters.folder * 0.3 + 12, h: letters.folder * 0.5 + 8 }));
  const placed: Fitting[] = [];
  const size = { screw: 9, pin: 5.5, hole: 4, jewel: 8 };
  for (let at = 0; at < 260 && placed.length < 26; at++) {
    const [x, y, turn, pick] = [bounds.x + rng() * bounds.w, bounds.y + rng() * bounds.h, rng() * Math.PI, rng()];
    const kind = pick < 0.3 ? "screw" : pick < 0.6 ? "pin" : pick < 0.9 ? "hole" : "jewel";
    const r = size[kind];
    const isFree = discs.every((disc) => Math.hypot(disc.x - x, disc.y - y) > disc.tip + r + 11)
      && words.every((word) => Math.abs(word.x - x) > word.w + r || Math.abs(word.y - y) > word.h + r)
      && placed.every((other) => Math.hypot(other.x - x, other.y - y) > 74)
      // The corners have screws of their own.
      && (Math.min(x - bounds.x, bounds.x + bounds.w - x) > 46 || Math.min(y - bounds.y, bounds.y + bounds.h - y) > 46);
    if (isFree) placed.push({ x, y, r, kind, turn });
  }
  return placed;
}

/** Puts the names of files on their wheels, in the lower part, or wherever they do not cover another one. */
function label(wheels: Wheel[], names: Map<string, number>, size: number): void {
  const placed: Box[] = [];
  for (const wheel of [...wheels].sort((a, b) => a.seen - b.seen)) {
    const [w, h] = [(names.get(wheel.path) ?? 8) * size * 0.6 + size, size * 1.7];
    const options = [0.62, -0.62, 0.9, -0.9, 0.34, -0.34].map((share) => ({ x: wheel.x - w / 2, y: wheel.y + wheel.r * share - h / 2, w, h }));
    const isClear = (box: Box) => placed.every((other) => box.x > other.x + other.w + 4 || other.x > box.x + box.w + 4 || box.y > other.y + other.h + 3 || other.y > box.y + box.h + 3);
    const box = options.find(isClear) ?? (options[0] as Box);
    if (wheel.seen < Infinity) placed.push(box);
    wheel.name = { x: box.x + w / 2, y: box.y + h / 2 };
  }
}

/**
 * Lays out the movement for a whole film. It tries a number of layouts and
 * keeps the one that fills the frame best, which packs wheels of all sizes
 * closer than any rule could.
 *
 * @param seen when somebody first comes to each file.
 * @param letters length of each file's name as it is shown.
 */
export function assemble(files: FileInfo[], seen: Map<string, number>, letters: Map<string, number>, frame: Frame, rng: Rng): Train {
  const order = files.map((file) => ({ file, seen: seen.get(file.path) ?? Infinity })).sort((a, b) => (a.seen === b.seen ? a.file.index - b.file.index : a.seen - b.seen));
  const seed = Math.floor(rng() * 1e6);
  const drafts = Array.from({ length: DRAFTS }, (_, at) => draft(order, frame, createRng(seed, at), (at % 4) * 0.2));
  // The names of the folders take up room as well, so only the best few get that far.
  const finalists = drafts.sort((a, b) => flaws(a, frame) - flaws(b, frame)).slice(0, 4);
  for (const item of finalists) {
    const wide = Math.min(frame.width / (item.bounds.w + MARGIN * 2), frame.safe.h / (item.bounds.h + MARGIN * 2)) * 0.94;
    item.letters = { file: clamp(14 / wide, 12.5, 21), folder: clamp(21 / wide, 21, 38) };
    item.engravings = engrave(item, files, partsOf(item));
  }
  const train = finalists.reduce((best, item) => (flaws(item, frame) < flaws(best, frame) ? item : best));
  const { escapement, barrel } = train;
  const wheels = [...train.wheels.values()];
  const discs = partsOf(train);
  proportion(train.bounds, frame);
  clearCorners(train, discs);
  train.fittings = fit(train, discs, createRng(seed, 99));
  // The middle of all of it is the middle of the world.
  const [dx, dy] = [-(train.bounds.x + train.bounds.w / 2), -(train.bounds.y + train.bounds.h / 2)];
  for (const point of [barrel, escapement.wheel, escapement.balance, ...wheels, ...train.engravings, ...train.fittings]) {
    point.x += dx;
    point.y += dy;
  }
  train.bounds.x += dx;
  train.bounds.y += dy;
  label(wheels, letters, train.letters.file);
  return train;
}

/** How a wheel is reached from another one: over how many meshes, and by which neighbor. */
export interface Reach {
  steps: number;
  from?: Wheel;
}

/** The way from one wheel to all others, over the whole train. A jam and a restart run along it. */
export function hops(train: Train, start: Wheel): Map<Wheel, Reach> {
  const all = [train.barrel, train.escapement.wheel, ...train.wheels.values()];
  const near = new Map<Wheel, Wheel[]>(all.map((wheel) => [wheel, []]));
  for (const wheel of all) {
    if (!wheel.driver) continue;
    near.get(wheel)?.push(wheel.driver);
    near.get(wheel.driver)?.push(wheel);
  }
  const found = new Map<Wheel, Reach>([[start, { steps: 0 }]]);
  for (const [wheel, { steps }] of found) for (const next of near.get(wheel) ?? []) if (!found.has(next)) found.set(next, { steps: steps + 1, from: wheel });
  const most = Math.max(...[...found.values()].map(({ steps }) => steps));
  for (const wheel of all) if (!found.has(wheel)) found.set(wheel, { steps: most + 1 });
  return found;
}
