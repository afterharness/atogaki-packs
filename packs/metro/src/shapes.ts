import { clamp, type Box, type FileInfo } from "@atogaki/stage";
import { lineName, NAME, nameRows, PLATE_HIGH, plateWide, wide } from "./names.js";

/**
 * Which shape the map gets, before anything on it has a place.
 *
 * It is made of corridors: level stretches on which lines run side by side
 * and meet at interchanges. Folders branch off up or down. There are two
 * proven shapes: a trunk with one corridor, and a loop with one at its top
 * and one at its bottom.
 */

/** Distance between two lines that run side by side, and the width of one. */
export const LANE = 17;
export const WIDTH = 11.5;

/** Least distance between two stations of a line. */
export const STEP = 46;

/** How far a line runs at 45 degrees when it leaves a corridor. */
export const SLOPE = 40;

/** Radius of a curve in the middle of a bundle. The lines around it keep their distance, so theirs are smaller or larger. */
export const CURVE = 58;

/** Room between a corridor's outermost line and the first station beside it. */
const CLEAR = 26;

/** How much straight track a train needs on both sides of an interchange, to stand there and to change lines. */
export const STAND = 36;

/** Lines of code that one more platform stands for, doubled for each further one, and the width of a platform. */
const PLATFORM = 90;
export const TRACKS = 12;
const MOST = 4;

/** More folders than this share lines, as a map with thirty lines helps nobody. */
const LINES = 14;

/** Stations on a branch before a folder gets another one. */
const LONG = 7;

/** How many platforms a station has on top of its first, as a number that moves smoothly. */
export const platforms = (lines: number): number => clamp(Math.log2(1 + Math.max(0, lines) / PLATFORM), 0, MOST);

interface Folder {
  group: number;
  dir: string;
  files: FileInfo[];
}

/** How many parts two paths have in common at their beginning. */
function shared(a: string, b: string): number {
  const [x, y] = [a.split("/"), b.split("/")];
  const at = x.findIndex((part, index) => part !== y[index]);
  return at < 0 ? x.length : at;
}

/**
 * The folders, largest first. Files that the session creates come last, as a
 * line can only be extended at its end. Too many small folders go together
 * with those that are closest to them in the repo.
 */
export function foldersOf(files: FileInfo[]): Folder[] {
  const folders = [...Map.groupBy(files, (file) => file.group)].map(([group, own]): Folder => ({ group, dir: (own[0] as FileInfo).dir, files: [...own] }));
  while (folders.length > LINES) {
    const least = folders.reduce((best, folder) => (folder.files.length <= best.files.length ? folder : best));
    folders.splice(folders.indexOf(least), 1);
    const home = folders.reduce((best, folder) => {
      const [a, b] = [shared(folder.dir, least.dir), shared(best.dir, least.dir)];
      return a > b || (a === b && folder.files.length < best.files.length) ? folder : best;
    });
    home.files.push(...least.files);
  }
  for (const folder of folders) folder.files.sort((a, b) => Number(a.created) - Number(b.created) || a.index - b.index);
  // A line has two branches at most, so what does not fit on them goes on another line of the same color.
  for (const folder of [...folders]) while (folder.files.length > LONG * 2) folders.push({ ...folder, files: folder.files.splice(LONG, LONG) });
  return folders.sort((a, b) => b.files.length - a.files.length || a.group - b.group);
}

/** A branch of a line. Segments of a corridor are what lies between its interchanges. */
export interface Arm {
  files: FileInfo[];
  /** Above the corridor or below it. */
  side: -1 | 1;
  segment: number;
  /** In which direction it goes on along the corridor. */
  way: -1 | 1;
  /** Whether it is a side of a loop, which goes on to the other corridor instead of ending at its last station. */
  through: boolean;
  /** Room it needs to both sides of its line. */
  left: number;
  right: number;
  x: number;
  /** Its place along the corridor among its neighbors. Interchange `n` is at `n`, and segment `n` right after it. */
  key: number;
}

export interface Draft extends Folder {
  name: string;
  arms: Arm[];
  /** The part of the corridor it runs along, as keys. */
  span: [number, number];
  /** Lanes away from the middle of the corridor, negative above. */
  lane: number;
}

/** One corridor with all that is on it. The first of its lines is the trunk, which runs along all of it. */
export interface Deck {
  hubs: number;
  /** How far the corridor drops in its middle. */
  drop: number;
  drafts: Draft[];
  /** Widths of the segments, and the room at their left that has to stay free of branches. */
  segments: { w: number; free: number }[];
  /** Distances from the corridor to the first station, above and below. */
  base: { up: number; down: number };
  w: number;
  /** The most lines on one side of the trunk. */
  lanes: number;
}

/** A whole map: one deck, or two that the trunk joins into a loop. */
export type Shape = [Deck] | [Deck, Deck];

function armOf(files: FileInfo[], name: string, side: -1 | 1, segment: number, way: -1 | 1, through = false): Arm {
  const grown = Math.max(0, ...files.map((file) => platforms(Math.max(file.before, file.after))));
  const names = Math.max(0, ...files.map((file) => wide(nameRows(file.path))));
  return { files, side, segment, way, through, left: 18 + grown * TRACKS, right: Math.max(NAME + names, through ? 0 : plateWide(name) - 10) + 16, x: 0, key: 0 };
}

/** The interchange after which a corridor drops. */
export const dropAt = ({ hubs }: Pick<Deck, "hubs">): number => Math.ceil(hubs / 2);

/** The height of a corridor in a segment, or at an interchange with the number of the segment. */
export const levelAt = (deck: Pick<Deck, "hubs" | "drop">, segment: number): number => (segment >= dropAt(deck) ? deck.drop / 2 : -deck.drop / 2);

/** How far a deck reaches up or down from its middle, with `step` between two stations. */
export function reach(deck: Deck, side: -1 | 1, step = STEP): number {
  const arms = deck.drafts.flatMap(({ arms: own }) => own.filter((arm) => arm.side === side && !arm.through));
  const base = side < 0 ? deck.base.up : deck.base.down;
  return Math.max(base - CLEAR, ...arms.map((arm) => base + (arm.files.length - 1) * step + side * levelAt(deck, arm.segment) + 28 + PLATE_HIGH));
}

/** Distance between the two corridors of a loop: enough for what hangs between them, and for the stations on its sides. */
export function apart([upper, lower]: [Deck, Deck], step = STEP): number {
  const sides = Math.max(1, ...(upper.drafts[0] as Draft).arms.map((arm) => arm.files.length));
  return Math.max(reach(upper, 1, step) + 34, (sides - 1) * step + (SLOPE + CLEAR) * 2 + 40) + lower.base.up - SLOPE - CLEAR;
}

/** The size of a shape, without the room that is left over in the frame. */
export function sizeOf(shape: Shape, step = STEP): { w: number; h: number } {
  const [first, last] = [shape[0], shape.at(-1) as Deck];
  return { w: Math.max(...shape.map(({ w }) => w)), h: reach(first, -1, step) + (shape.length === 2 ? apart(shape, step) : 0) + reach(last, 1, step) };
}

/**
 * Gives the branches of every segment their order, and every line its lane.
 *
 * A line that passes a branch has to run closer to the middle than the line
 * which the branch belongs to. Otherwise they would cross.
 */
function weave(drafts: Draft[], hubs: number): void {
  for (const side of [-1, 1] as const) {
    for (let segment = 0; segment <= hubs; segment++) {
      const arms = drafts.flatMap((draft, rank) => draft.arms.filter((arm) => arm.side === side && arm.segment === segment).map((arm) => ({ arm, rank })));
      // Those of the largest folders are outermost, which leaves the inside to short ones.
      arms.sort((a, b) => a.arm.way - b.arm.way || (segment === hubs ? b.rank - a.rank : a.rank - b.rank));
      for (const [index, { arm }] of arms.entries()) arm.key = segment + (index + 1) / (arms.length + 1);
    }
  }
  for (const draft of drafts) {
    const keys = draft.arms.map(({ key }) => key);
    if (keys.length > 1) draft.span = [Math.min(...keys), Math.max(...keys)];
    else if (keys.length === 1) draft.span = (draft.arms[0] as Arm).way > 0 ? [keys[0] as number, draft.span[1]] : [draft.span[0], keys[0] as number];
  }
  for (const side of [-1, 1] as const) {
    const placed: Draft[] = [];
    const own = drafts.slice(1).filter((draft) => draft.arms[0]?.side === side);
    for (const draft of own.sort((a, b) => b.span[1] - b.span[0] - (a.span[1] - a.span[0]))) {
      const passes = (other: Draft) => draft.arms.some(({ key }) => other.span[0] < key && key < other.span[1]);
      const meets = (other: Draft) => other.span[0] < draft.span[1] && draft.span[0] < other.span[1];
      let lane = 1 + Math.max(0, ...placed.filter(passes).map((other) => Math.abs(other.lane)));
      while (placed.some((other) => Math.abs(other.lane) === lane && meets(other))) lane++;
      draft.lane = lane * side;
      placed.push(draft);
    }
  }
}

/** How much straight track has to follow an interchange on one side, so that trains can change between any two lines there. */
export function straight(drafts: Draft[], hub: number, way: -1 | 1): number {
  const here = drafts.filter(({ span }) => span[0] <= hub && hub <= span[1]);
  const across = (own: Draft[]) => (Math.max(...own.map(({ lane }) => lane)) - Math.min(...own.map(({ lane }) => lane))) * LANE;
  const lanes = here.filter(({ span }) => (way < 0 ? span[0] < hub : span[1] > hub));
  // One that goes on in the same direction changes halfway before the interchange and halfway after it.
  return lanes.length === 0 ? 30 : Math.max(STAND + across(lanes), across(here) / 2) + 8;
}

/** What the branches of a segment need on one side: the distance of each from the one before it, and the room after the last. */
export function needs(deck: Pick<Deck, "hubs" | "drafts">, segment: number, side: -1 | 1, free: number): { arms: Arm[]; gaps: number[]; end: number } {
  const arms = deck.drafts.flatMap((draft) => draft.arms).filter((arm) => arm.side === side && arm.segment === segment).sort((a, b) => a.key - b.key);
  const gaps = arms.map((arm, index) => {
    const before = arms[index - 1];
    return before ? Math.max(SLOPE + LANE * 2, before.right + arm.left) : free + Math.max(arm.left, arm.way < 0 ? SLOPE : 0);
  });
  const last = arms.at(-1);
  const after = segment < deck.hubs ? straight(deck.drafts, segment + 1, -1) : 0;
  return { arms, gaps, end: last ? Math.max(last.right, last.way > 0 ? SLOPE + after : 0) : after };
}

/** Puts a corridor together and works out how much room it takes. */
function deckOf(hubs: number, drop: number, drafts: Draft[]): Deck {
  weave(drafts, hubs);
  const most = (side: -1 | 1) => Math.max(0, ...drafts.map(({ lane }) => lane * side));
  const segments = Array.from({ length: hubs + 1 }, (_, segment) => {
    const free = (segment > 0 ? straight(drafts, segment, 1) : 0) + (segment === dropAt({ hubs }) && drop > 0 ? drop + CURVE : 0);
    const w = Math.max(...([-1, 1] as const).map((side) => {
      const { gaps, end } = needs({ hubs, drafts }, segment, side, free);
      return (gaps.length > 0 ? gaps.reduce((sum, gap) => sum + gap, 0) : free) + end;
    }));
    return { w, free };
  });
  const base = { up: most(-1) * LANE + SLOPE + CLEAR, down: most(1) * LANE + SLOPE + CLEAR };
  return { hubs, drop, drafts, segments, base, w: segments.reduce((sum, { w }) => sum + w, 0), lanes: Math.max(most(-1), most(1)) };
}

/** The zoom at which a shape fills its space. */
function zoomOf(shape: Shape, space: Box): number {
  const { w, h } = sizeOf(shape);
  return Math.min(space.w / w, space.h / h);
}

/** Two halves of a folder. Every other file goes to each, so that new ones are at the ends of both. */
const halves = (files: FileInfo[]): [FileInfo[], FileInfo[]] => [files.filter((_, index) => index % 2 === 0), files.filter((_, index) => index % 2 === 1)];

const copyOf = (draft: Draft): Draft => ({ ...draft, span: [...draft.span], arms: draft.arms.map((arm) => ({ ...arm })) });

/** Adds folders to a shape one by one, each where the map gains the least in size. */
function fill(start: Shape, folders: Folder[], space: Box): Shape {
  let best = start;
  for (const folder of folders) {
    const name = lineName(folder.dir);
    const options = best.flatMap((deck, nth) => Array.from({ length: deck.hubs + 1 }, (_, segment) => segment).flatMap((segment) => ([-1, 1] as const).flatMap((side) => ([-1, 1] as const).flatMap((way) => {
      const hub = way > 0 ? segment + 1 : segment;
      // Nothing stands on the lower corridor of a loop, as it would meet what hangs from the upper one.
      if (hub < 1 || hub > deck.hubs || (nth === 1 && side < 0)) return [];
      const draft: Draft = { ...folder, name, arms: [armOf(folder.files, name, side, segment, way)], span: [hub, hub], lane: 0 };
      const changed = deckOf(deck.hubs, deck.drop, [...deck.drafts.map(copyOf), draft]);
      const shape = best.map((other, index) => (index === nth ? changed : other)) as Shape;
      const crowd = changed.drafts.flatMap(({ arms }) => arms).filter((arm) => arm.segment === segment && arm.side === side).length;
      return [{ shape, score: zoomOf(shape, space) - 0.02 * crowd - 0.012 * changed.lanes }];
    }))));
    best = options.reduce((most, option) => (option.score > most.score + 1e-9 ? option : most)).shape;
  }
  return best;
}

/**
 * A trunk with branches. The largest folder runs along the whole corridor,
 * from a branch at one end to a branch at the other. The next `pairs` of them
 * have two branches as well, nested into each other.
 */
function trunk(folders: Folder[], space: Box, hubs: number, drop: number, pairs: number): Shape {
  const drafts = folders.slice(0, 1 + pairs).map((folder, index): Draft => {
    const name = lineName(folder.dir);
    const [first, second] = halves(folder.files);
    const [left, right]: [-1 | 1, -1 | 1] = index === 0 ? [1, -1] : index % 2 ? [-1, -1] : [1, 1];
    return { ...folder, name, arms: [armOf(first, name, left, 0, 1), ...(second.length > 0 ? [armOf(second, name, right, hubs, -1)] : [])], span: [0, hubs], lane: 0 };
  });
  return fill([deckOf(hubs, drop, drafts)], folders.slice(1 + pairs), space);
}

/** A loop. The largest folder is a ring with its stations on both sides, and all others branch off at its top and bottom. */
function loop(folders: Folder[], space: Box, upper: number, lower: number): Shape {
  const [ring, ...others] = folders as [Folder, ...Folder[]];
  const name = lineName(ring.dir);
  const parts = halves(ring.files);
  const side = (hubs: number, way: -1 | 1): Draft => ({
    ...ring, name, span: [0, hubs], lane: 0,
    arms: [armOf(parts[0], name, way, 0, 1, true), armOf(parts[1], name, way, hubs, -1, true)],
  });
  return fill([deckOf(upper, 0, [side(upper, 1)]), deckOf(lower, 0, [side(lower, -1)])], others, space);
}

/**
 * Tries a few proven shapes and takes the one that fills the frame best.
 * `taste` is a number from 0 to 1 that decides when two are about as good.
 */
export function chooseShape(folders: Folder[], space: Box, taste: number): Shape {
  const options: { shape: Shape; bonus: number }[] = [];
  const pairs = clamp(folders.filter(({ files }) => files.length > 3).length - 1, 0, 4);
  for (const hubs of [1, 2, 3]) {
    if (hubs > 1 && folders.length < hubs * 2) continue;
    for (let nested = 0; nested <= pairs; nested++) {
      // A corridor with a turn in it and two interchanges look more like a map than a straight one.
      for (const drop of [0, STEP, STEP * 2]) options.push({ shape: trunk(folders, space, hubs, drop, nested), bonus: (drop > 0 ? 0.08 : 0) + (hubs === 2 ? 0.05 : 0) });
    }
  }
  if (folders.length > 4) for (const upper of [1, 2]) for (const lower of [1, 2]) options.push({ shape: loop(folders, space, upper, lower), bonus: -0.1 + 0.3 * taste });
  const score = ({ shape, bonus }: (typeof options)[number]) => Math.min(2.1, zoomOf(shape, space)) * (1 + bonus - 0.05 * Math.max(0, ...shape.map(({ lanes }) => lanes - 3)));
  return options.map((option) => ({ ...option, score: score(option) })).reduce((best, option) => (option.score > best.score ? option : best)).shape;
}
