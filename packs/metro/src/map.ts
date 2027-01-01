import { clamp, type Box, type FileInfo, type Frame, type Point, type Rng } from "@atogaki/stage";
import { rounded, Track, type Corner } from "./geometry.js";
import { lineName, NAME, nameRows, PLATE_HIGH, plateWide, wide } from "./names.js";
import { apart, chooseShape, CURVE, dropAt, foldersOf, LANE, levelAt, needs, sizeOf, SLOPE, STEP, straight, type Arm, type Deck, type Draft, type Shape } from "./shapes.js";

/** The map itself: every line, station, and name with its place. All distances are in world units, and `y` grows downwards. */

/** One stop on the map: a file. */
export interface Station extends Point {
  path: string;
  line: Line;
  /** Distance from the beginning of its line. */
  s: number;
  /** Whether the line is level here, so that the name goes below and not beside it. */
  level: boolean;
  rows: string[];
}

/** An interchange, where trains change from one line to another. It is no file. */
export interface Hub extends Point {
  /** The lines that meet here, from top to bottom, and where that is on each. */
  calls: { line: Line; y: number; s: number }[];
}

/** A part of a line that leads out of a corridor to a terminal. Both are distances along the line. */
export interface Branch {
  root: number;
  tip: number;
  stations: Station[];
}

/** One folder. */
export interface Line {
  index: number;
  group: number;
  name: string;
  track: Track;
  /** Whether its end is its beginning. */
  closed: boolean;
  stations: Station[];
  /** What is not open before somebody has been there. A loop has none of these. */
  branches: Branch[];
  /** The plates with its name, next to its terminals. */
  plates: Box[];
}

export interface TransitMap {
  lines: Line[];
  hubs: Hub[];
  stations: Map<string, Station>;
  /** Everything there is, with names and plates. */
  bounds: Box;
  /** The zoom at which all of it fits into the frame. */
  fit: number;
}

/** The part of the frame that the whole map has to itself: commands and credits are below it. */
export const room = ({ width, safe }: Pick<Frame, "width" | "safe">): Box => ({ x: 64, y: safe.y + 52, w: width - 128, h: safe.h - 52 - 128 });

/** Closest view of a whole map. A small one does not get larger than this. */
const NEAR = 2;

/** Radius of a curve that a single line takes. */
const TURN = 30;

/** Distance from a terminal to the plate with the name of its line. */
const HANG = 24;

/** Puts all branches of a deck on a width, and returns where its interchanges are. What is left over goes between the branches. */
function spread(deck: Deck, width: number): number[] {
  const { hubs, segments, w } = deck;
  const share = (width - w) / (hubs + 1);
  const places = [0];
  let x = 0;
  for (const [segment, { w: own, free }] of segments.entries()) {
    for (const side of [-1, 1] as const) {
      const { arms, gaps, end } = needs(deck, segment, side, free);
      const slack = own + share - gaps.reduce((sum, gap) => sum + gap, 0) - end;
      let at = x;
      for (const [index, arm] of arms.entries()) {
        // The outermost branches stay at the edges of the map.
        const part = segment === 0 ? (index === 0 ? 0 : 1 / arms.length) : 1 / (arms.length + (segment === hubs ? 0 : 1));
        at += (gaps[index] as number) + slack * part;
        arm.x = at;
      }
    }
    x += own + share;
    places.push(x);
  }
  return places;
}

/** Where a deck is, and how its stations are spaced. */
interface Setting {
  deck: Deck;
  y: number;
  step: number;
  /** Places of the interchanges, of which the first and the last are the edges of the map. */
  hubX: number[];
}

/** The height of a station, by how many are between it and the corridor. */
const rowAt = ({ deck, y, step }: Setting, arm: Arm, nth: number): number => y + levelAt(deck, arm.segment) + arm.side * ((arm.side < 0 ? deck.base.up : deck.base.down) + nth * step);

/** The corners of a stretch of a corridor, `off` units below its middle. Its curves keep the distance between lanes. */
function corridor({ deck, y, hubX }: Setting, off: number, from: number, to: number): Corner[] {
  const { drop, drafts } = deck;
  if (drop === 0) return [{ x: from, y: y + off, r: TURN }, { x: to, y: y + off, r: TURN }];
  const [high, low] = [y - drop / 2 + off, y + drop / 2 + off];
  const start = (hubX[dropAt(deck)] as number) + straight(drafts, dropAt(deck), 1) + CURVE / 2;
  const level = (x: number) => (x < start + drop / 2 ? high : low);
  // Where a bundle turns, a lane turns earlier or later than its middle, so that all stay equally far apart.
  const shift = off * Math.tan(Math.PI / 8);
  const bend: Corner[] = from < start && to > start + drop ? [{ x: start - shift, y: high, r: CURVE - off }, { x: start + drop - shift, y: low, r: CURVE + off }] : [];
  return [{ x: from, y: level(from), r: TURN }, ...bend, { x: to, y: level(to), r: TURN }];
}

/** Draws a line with a branch at one of its ends or at both, and puts its stations on it. */
function branched(setting: Setting, draft: Draft, index: number): Line {
  const { deck, y, hubX } = setting;
  const off = draft.lane * LANE;
  const [left, right] = [draft.arms.find(({ way }) => way > 0), draft.arms.find(({ way }) => way < 0)];
  const lead = (arm: Arm): Corner[] => [
    { x: arm.x, y: rowAt(setting, arm, arm.files.length - 1), r: 0 },
    { x: arm.x, y: y + levelAt(deck, arm.segment) + off + arm.side * SLOPE, r: TURN },
  ];
  const [from, to] = [left ? left.x + SLOPE : (hubX[draft.span[0]] as number), right ? right.x - SLOPE : (hubX[draft.span[1]] as number)];
  const track = new Track(rounded([...(left ? lead(left) : []), ...corridor(setting, off, from, to), ...(right ? lead(right).reverse() : [])]));
  const line: Line = { index, group: draft.group, name: draft.name, track, closed: false, stations: [], branches: [], plates: [] };
  for (const arm of [left, right]) {
    if (!arm) continue;
    const own = arm.files.map((file, nth) => stationOf(line, file, { x: arm.x, y: rowAt(setting, arm, nth) }));
    line.stations.push(...own);
    const root = { x: arm === left ? from : to, y: y + levelAt(deck, arm.segment) + off };
    line.branches.push({ root: track.nearest(root), tip: own.at(-1)?.s ?? 0, stations: own });
    line.plates.push(plateOf(line, arm.x - 10, rowAt(setting, arm, arm.files.length - 1), arm.side));
  }
  return line;
}

/** A plate above or below the height of a station. */
const plateOf = ({ name }: Line, x: number, y: number, way: -1 | 1): Box => ({ x, y: y + way * HANG - (way < 0 ? PLATE_HIGH : 0), w: plateWide(name), h: PLATE_HIGH });

function stationOf(line: Line, file: FileInfo, at: Point, level = false): Station {
  return { ...at, path: file.path, line, s: line.track.nearest(at), level, rows: nameRows(file.path) };
}

/** Draws the ring of a loop. It begins on the left side, where nothing is that could be cut in two. */
function ringed(upper: Setting, lower: Setting): Line {
  const draft = upper.deck.drafts[0] as Draft;
  const [left, right] = draft.arms as [Arm, Arm];
  const [top, low] = [upper.y, lower.y];
  const middle = (top + low) / 2;
  // A seam between two stations, or off the only one.
  const seam = middle + (left.files.length % 2 ? upper.step / 2 : 0);
  const corner = (x: number, y: number): Corner => ({ x, y, r: TURN * 1.5 });
  const corners = [
    { x: left.x, y: seam, r: 0 }, corner(left.x, top + SLOPE), corner(left.x + SLOPE, top), corner(right.x - SLOPE, top), corner(right.x, top + SLOPE),
    corner(right.x, low - SLOPE), corner(right.x - SLOPE, low), corner(left.x + SLOPE, low), corner(left.x, low - SLOPE), { x: left.x, y: seam, r: 0 },
  ];
  const line: Line = { index: 0, group: draft.group, name: draft.name, track: new Track(rounded(corners)), closed: true, stations: [], branches: [], plates: [] };
  for (const arm of [left, right]) {
    for (const [nth, file] of arm.files.entries()) line.stations.push(stationOf(line, file, { x: arm.x, y: middle + (nth - (arm.files.length - 1) / 2) * upper.step }));
  }
  // Its plate is among its names, as it has no end that it could be at.
  const first = line.stations[0] as Station;
  line.plates.push(plateOf(line, left.x + NAME - 8, first.y, -1));
  return line;
}

/** One line from side to side, for a repo with no more than a few files in one folder. */
function simple(files: FileInfo[], space: Box): TransitMap {
  const gap = Math.max(200, ...files.map((file) => wide(nameRows(file.path)) + 40));
  const half = Math.max(gap * (files.length - 1) * 0.5 + 130, 260);
  const [end, drop] = [half + 2400, 92];
  const corners = [
    { x: -end, y: -drop, r: 0 }, { x: -half - drop, y: -drop, r: CURVE }, { x: -half, y: 0, r: CURVE },
    { x: half, y: 0, r: CURVE }, { x: half + drop, y: drop, r: CURVE }, { x: end, y: drop, r: 0 },
  ];
  const { group, dir } = files[0] as FileInfo;
  const line: Line = { index: 0, group, name: lineName(dir), track: new Track(rounded(corners)), closed: false, stations: [], branches: [], plates: [] };
  line.plates.push(plateOf(line, -half + 34, 0, -1));
  for (const [index, file] of files.entries()) line.stations.push(stationOf(line, file, { x: (index - (files.length - 1) / 2) * gap, y: 0 }, true));
  const bounds = { x: -half - 60, y: -drop - 50, w: half * 2 + 120, h: drop * 2 + 100 };
  return { lines: [line], hubs: [], stations: new Map(line.stations.map((station) => [station.path, station])), bounds, fit: Math.min(1.7, space.w / bounds.w, space.h / bounds.h) };
}

/** Turns a map upside down, which gives every shape a second look. Names stay where they are. */
function flipped(lines: Line[], hubs: Hub[]): { lines: Line[]; hubs: Hub[] } {
  const turn = <T extends { y: number }>(point: T): T => ({ ...point, y: -point.y });
  for (const line of lines) {
    Object.assign(line, { track: new Track(line.track.points.map(turn)), plates: line.plates.map((plate) => ({ ...plate, y: -plate.y - plate.h })) });
    for (const station of line.stations) station.y = -station.y;
  }
  return { lines, hubs: hubs.map((hub) => ({ ...turn(hub), calls: hub.calls.map(turn).reverse() })) };
}

/** The edges of everything on the map, and the zoom at which it fits. */
function framed(lines: Line[], width: number, space: Box): Pick<TransitMap, "bounds" | "fit"> {
  const heights = lines.flatMap(({ plates, track }) => [...plates.flatMap(({ y, h }) => [y, y + h]), ...track.points.map(({ y }) => y)]);
  const [top, low] = [Math.min(...heights), Math.max(...heights)];
  return { bounds: { x: 0, y: top, w: width, h: low - top }, fit: Math.min(NEAR, space.w / width, space.h / (low - top)) };
}

/** Makes the most of what the frame has to offer: more room between branches if it is wide, and between stations if it is high. */
function stretch(shape: Shape, space: Box): { width: number; step: number } {
  const size = sizeOf(shape);
  const zoom = Math.min(NEAR, space.w / size.w, space.h / size.h);
  const grown = sizeOf(shape, STEP + 1).h - size.h;
  return { width: clamp(space.w / zoom, size.w, size.w * 1.45), step: STEP + clamp((space.h / zoom - size.h) / Math.max(1, grown), 0, space.h > space.w * 1.1 ? 60 : 20) };
}

/**
 * Lays out a repo as a transit map.
 *
 * Every folder is a line. Lines run side by side in a corridor, where they
 * meet at interchanges, and leave it on branches where their files are the
 * stations. So nothing ever has to cross anything, and names have all the
 * room beside the branches to themselves.
 */
export function layOut(files: FileInfo[], frame: Pick<Frame, "width" | "safe">, rng: Rng): TransitMap {
  const space = room(frame);
  const [isFlipped, taste] = [rng() < 0.5, rng()];
  const folders = foldersOf(files);
  const first = folders[0];
  if (!first) return { lines: [], hubs: [], stations: new Map(), bounds: { x: -300, y: -150, w: 600, h: 300 }, fit: 1 };
  if (folders.length === 1 && first.files.length <= 3) return simple(first.files, space);
  const shape = chooseShape(folders, space, taste);
  const { width, step } = stretch(shape, space);
  const settings = shape.map((deck, nth): Setting => ({ deck, y: nth === 0 ? 0 : apart(shape as [Deck, Deck], step), step, hubX: spread(deck, width) }));
  const [upper, lower] = settings as [Setting, Setting | undefined];
  const lines: Line[] = [lower ? ringed(upper, lower) : branched(upper, upper.deck.drafts[0] as Draft, 0)];
  const hubs: Hub[] = [];
  for (const setting of settings) {
    const { deck, y, hubX } = setting;
    const own = deck.drafts.map((draft, nth) => {
      if (nth === 0) return lines[0] as Line;
      const line = branched(setting, draft, lines.length);
      lines.push(line);
      return line;
    });
    for (let hub = 1; hub <= deck.hubs; hub++) {
      const at = { x: hubX[hub] as number, y: y + levelAt(deck, hub - 1) };
      const calls = deck.drafts.flatMap(({ span, lane }, nth) => {
        const line = own[nth] as Line;
        return span[0] <= hub && hub <= span[1] ? [{ line, y: at.y + lane * LANE, s: line.track.nearest({ x: at.x, y: at.y + lane * LANE }) }] : [];
      });
      hubs.push({ ...at, calls: calls.sort((a, b) => a.y - b.y) });
    }
  }
  // Where only one line calls, nobody can change, so there is no interchange unless it is the only one.
  const shared = hubs.filter(({ calls }) => calls.length > 1);
  const map = isFlipped ? flipped(lines, shared.length > 0 ? shared : hubs) : { lines, hubs: shared.length > 0 ? shared : hubs };
  return { ...map, stations: new Map(map.lines.flatMap(({ stations }) => stations.map((station) => [station.path, station]))), ...framed(map.lines, width, space) };
}
