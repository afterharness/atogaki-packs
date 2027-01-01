import { clamp, type Box, type FileInfo, type Frame } from "@atogaki/stage";

/** How a front page is laid out: which article goes where, before anything is drawn. All numbers are in world units. */

/** The fixed parts of the page, from top to bottom. */
export interface Sheet {
  /** The paper itself. */
  page: Box;
  /** Room for the line of ornament at the head of the page. */
  crown: Box;
  /** Room for the prompt. */
  headline: Box;
  /** The narrow bar below the headline, for the latest commits. */
  folio: Box;
  /** Room for the articles. */
  body: Box;
}

/**
 * The page is as large as the frame allows, with a rim of the table around it.
 * In an upright frame, its headline and its articles just fit into the safe part.
 * One unit is one pixel in the widest view, which is also how far out the camera goes.
 */
export function sheetOf({ width, height }: Pick<Frame, "width" | "height">): Sheet {
  const isWide = width > height;
  const [w, h, pad] = isWide ? [1700, 1004, 48] : width < height ? [1010, 1400, 34] : [1010, 1016, 34];
  const [x, y] = [-w / 2, -h / 2];
  const inside = { x: x + pad, w: w - pad * 2 };
  const crown = { ...inside, y: y + 26, h: 22 };
  const headline = { ...inside, y: crown.y + crown.h + 10, h: isWide ? 156 : 168 };
  const folio = { ...inside, y: headline.y + headline.h + 10, h: 32 };
  const top = folio.y + folio.h + 18;
  return { page: { x, y, w, h }, crown, headline, folio, body: { ...inside, y: top, h: y + h - 34 - top } };
}

/** Space between two columns. A hairline runs down the middle of it. */
export const GUTTER = 26;

/** Most space between two articles on top of each other. */
const BREAK = 20;

/** Height of a section's label. */
export const LABEL = 30;

/** Space between two bands of sections, with a double rule in it. */
const BAND = 26;

/** Least height of an article: its headline and two lines. */
const LEAST = 46;

/** Articles that lie on top of each other and share the height of one column, or of a few joined ones. */
export interface Stack extends Box {
  /** How many columns of the page it is wide. */
  span: number;
  files: FileInfo[];
  /** Space between two of them. */
  gap: number;
  /** Files that start a new section in the middle of the stack, and so have a label above them. */
  openers: Set<string>;
  /** Height of such a label. There is less room for it when a column has many. */
  label: number;
}

/** A folder of the repo, as a section of the paper. */
export interface Section {
  name: string;
  group: number;
  /** Where its label goes, unless that is above one of the articles in a stack. */
  box: Box;
  /** The article that its label is above, for sections that share a column with others. */
  above?: string;
  files: FileInfo[];
}

/** A finished layout. */
export interface Makeup {
  /** Width of one column, and how many there are. */
  column: number;
  columns: number;
  /** Size of the headline of an ordinary article. It is the same all over the page, and smaller on a crowded one. */
  title: number;
  stacks: Stack[];
  sections: Section[];
  /** Horizontal bands of sections. Each has the columns of the page, divided in its own way. */
  bands: Box[];
}

/** One or more sections that are laid out as one block. */
interface Unit {
  sections: FileInfo[][];
  files: FileInfo[];
  weight: number;
}

/** How much was done to a file in the whole session, from 0 to 1. */
export type Work = (file: FileInfo) => number;

/**
 * How much room an article gets. Long ones get more, though not in proportion.
 * The one that the session worked on most is its lead story, and files that it
 * never touches get half, as they are only there.
 */
const weightOf = (file: FileInfo, work: Work): number =>
  (4 + Math.sqrt(Math.min(1200, Math.max(file.before, file.after)))) * (file.idle ? 0.5 : 1 + 2.6 * work(file) ** 2);

const sum = <T>(items: T[], of: (item: T) => number): number => items.reduce((total, item) => total + of(item), 0);

/** More articles get more and narrower columns, as on a real page. */
function columnsFor(count: number, isWide: boolean): number {
  const steps = isWide ? [[2, 4], [6, 5], [22, 6], [40, 7]] : [[6, 3], [26, 4]];
  return (steps.find(([most]) => count <= (most as number))?.[1] as number | undefined) ?? (isWide ? 8 : 5);
}

/** Gives each item a whole number of columns, at least one, so that the heaviest per column get the most. */
function share(weights: number[], columns: number, most: number[]): number[] {
  const spans = weights.map(() => 1);
  for (let left = columns - weights.length; left > 0; left--) {
    const open = spans.map((_, index) => index).filter((index) => (spans[index] as number) < (most[index] as number));
    const pool = open.length > 0 ? open : spans.map((_, index) => index);
    const best = pool.reduce((a, b) => ((weights[b] as number) / (spans[b] as number) > (weights[a] as number) / (spans[a] as number) ? b : a));
    spans[best] = (spans[best] as number) + 1;
  }
  return spans;
}

/** How many columns each unit of a band gets. A story never gets so many that only a few lines are left in each. */
const spansOf = (band: Unit[], columns: number): number[] => share(band.map((unit) => unit.weight), columns, band.map((unit) => unit.files.length * 2));

/**
 * How badly a band of units fits at a height. 0 is perfect: everybody has the
 * room and the shape that suits them. `least` is the height an article should have.
 */
function strain(band: Unit[], columns: number, height: number, column: number, least: number): number {
  const total = sum(band, (unit) => unit.weight);
  const spans = spansOf(band, columns);
  const each = band.map((unit, index) => {
    const span = spans[index] as number;
    const uneven = Math.abs(Math.log((span / columns) / (unit.weight / total)));
    const deep = Math.ceil(unit.files.length / span);
    const needs = LABEL * unit.sections.length + deep * least;
    const tight = Math.max(0, needs / height - 1) * 6;
    // An article reads best a little taller than wide, so neither a flat strip nor a thin ribbon will do.
    const wide = Math.max(1, span / unit.files.length) * column;
    const high = (height - LABEL) * Math.min(1, span / unit.files.length);
    return { uneven, shape: Math.abs(Math.log(Math.max(0.05, high / wide) / 1.1)), tight, share: unit.weight / total };
  });
  return sum(each, (item) => item.share * item.uneven + (0.4 * item.shape) / band.length + item.tight / band.length);
}

/** Every way to cut a list into at most `most` runs, each as a list of their ends. */
function cuts(length: number, most: number): number[][] {
  const all: number[][] = [];
  const grow = (ends: number[], from: number) => {
    all.push([...ends, length]);
    if (ends.length + 1 >= most) return;
    for (let end = from; end < length; end++) grow([...ends, end], end + 1);
  };
  grow([], 1);
  return all;
}

/** A stack of files in a box. The label of the section that it begins with is above the box, so only later ones need room in it. */
const stackIn = (box: Box, span: number, files: FileInfo[], gap: number, openers = new Set<string>()): Stack => ({
  ...box, span, files, gap, openers: new Set(files.slice(1).flatMap(({ path }) => (openers.has(path) ? [path] : []))), label: Math.min(LABEL, (0.36 * box.h) / files.length),
});

/**
 * Lays out small sections that share a unit. They run on from column to column
 * in their order, as text does, so that each keeps its files together below its label.
 */
function pour({ sections, files }: Unit, box: Box, span: number, column: number, gap: number, weigh: (file: FileInfo) => number): Stack[] {
  const openers = new Set(sections.map((members) => (members[0] as FileInfo).path));
  const count = Math.min(span, files.length);
  const total = sum(files, weigh);
  const loads: FileInfo[][] = [[]];
  let done = 0;
  for (const [index, file] of files.entries()) {
    const load = loads.at(-1) as FileInfo[];
    const isFull = done + weigh(file) / 2 > (total * loads.length) / count || files.length - index <= count - loads.length;
    if (load.length > 0 && loads.length < count && isFull) loads.push([file]);
    else load.push(file);
    done += weigh(file);
  }
  const spans = share(loads.map((load) => sum(load, weigh)), span, loads.map(() => span));
  let from = 0;
  return loads.map((load, index) => {
    const own = spans[index] as number;
    from += own;
    return stackIn({ x: box.x + (from - own) * (column + GUTTER), y: box.y, w: own * column + (own - 1) * GUTTER, h: box.h }, own, load, gap, openers);
  });
}

/**
 * The labels of the sections in a unit. One that begins at the head of a column
 * has its line over all columns that it goes on to, and one that begins further
 * down has it there. `box` is the line at the head of the whole unit.
 */
function labels({ sections }: Unit, stacks: Stack[], box: Box): Section[] {
  const describe = (members: FileInfo[], over: Box): Omit<Section, "above"> => ({ name: (members[0] as FileInfo).dir, group: (members[0] as FileInfo).group, box: over, files: members });
  if (sections.length === 1) return sections.map((members) => describe(members, box));
  return sections.flatMap((members): Section[] => {
    const first = members[0] as FileInfo;
    const begins = stacks.find(({ files }) => files.includes(first)) as Stack;
    const heads = stacks.filter(({ files }) => members.includes(files[0] as FileInfo));
    const last = heads.at(-1);
    const line = (from: Stack, to: Stack): Box => ({ x: from.x, y: box.y, w: to.x + to.w - from.x, h: box.h });
    if (begins.files[0] === first) return [describe(members, line(begins, last ?? begins))];
    // The columns that it goes on to have its color at their head, but not its name again.
    return [{ ...describe(members, line(begins, begins)), above: first.path }, ...(heads[0] && last ? [{ ...describe(members, line(heads[0], last)), name: "" }] : [])];
  });
}

/**
 * Lays out one unit. An article that stands out runs across the top of its
 * section, as a lead story does, and the others share the columns below it.
 */
function fill(files: FileInfo[], box: Box, span: number, column: number, gap: number, weigh: (file: FileInfo) => number): Stack[] {
  const sorted = [...files].sort((a, b) => weigh(b) - weigh(a));
  const at = (index: number) => box.x + index * (column + GUTTER);
  const wide = (count: number) => count * column + (count - 1) * GUTTER;
  if (span === 1 || files.length === 1) return [stackIn(box, span, sorted, gap)];
  if (files.length <= span) {
    const spans = share(sorted.map(weigh), span, sorted.map(() => span));
    let from = 0;
    return sorted.map((file, index): Stack => {
      const own = spans[index] as number;
      from += own;
      return stackIn({ x: at(from - own), y: box.y, w: wide(own), h: box.h }, own, [file], gap);
    });
  }
  const [lead, ...rest] = sorted as [FileInfo, ...FileInfo[]];
  const part = weigh(lead) / sum(sorted, weigh);
  if (rest.length >= span && span <= 3 && !lead.idle && box.h * part > LEAST * 2) {
    const h = Math.min(box.h * 0.56, Math.max(box.h * part, LEAST * 2.4));
    const below = { ...box, y: box.y + h + gap, h: box.h - h - gap };
    return [stackIn({ ...box, h }, span, [lead], gap), ...fill(rest, below, span, column, gap, weigh)];
  }
  const loads = Array.from({ length: span }, () => ({ files: [] as FileInfo[], weight: 0 }));
  for (const file of sorted) {
    const load = loads.reduce((a, b) => (b.weight < a.weight ? b : a));
    load.files.push(file);
    load.weight += weigh(file) + 4;
  }
  return loads.map((load, index) => stackIn({ x: at(index), y: box.y, w: column, h: box.h }, 1, load.files, gap));
}

/**
 * Makes up the page. Folders are sections, which are blocks of whole columns,
 * in one to four bands from the heaviest to the lightest. All ways to cut them
 * into bands are tried, and the one in which everybody gets the room that suits
 * them best is taken. Nothing is left over: columns are filled to the foot.
 */
export function makeUp(files: FileInfo[], body: Box, isWide: boolean, work: Work = () => 0): Makeup {
  const weigh = (file: FileInfo) => weightOf(file, work);
  const columns = columnsFor(files.length, isWide);
  const column = (body.w - (columns - 1) * GUTTER) / columns;
  // The height that everybody would get if all were alike, which tells how crowded the page is.
  const each = (body.h * columns) / Math.max(1, files.length) - LABEL / 2;
  const gap = clamp(each * 0.2, 11, BREAK);
  const empty: Makeup = { column, columns, title: clamp(Math.min(column * 0.115, each * 0.3), 13, 27), stacks: [], sections: [], bands: [] };
  if (files.length === 0) return empty;
  let units: Unit[] = [...Map.groupBy(files, (file) => file.group).values()].map((members) => ({ sections: [members], files: members, weight: sum(members, weigh) + 3 }));
  const sort = () => units.sort((a, b) => b.weight - a.weight);
  sort();
  // Many small folders share columns, as there would not be room for a block each.
  while (units.length > columns * 2.5) {
    const [b, a] = [units.pop() as Unit, units.pop() as Unit];
    units = [...units, { sections: [...a.sections, ...b.sections], files: [...a.files, ...b.files], weight: a.weight + b.weight }];
    sort();
  }
  const total = sum(units, (unit) => unit.weight);
  const split = (ends: number[]) => ends.map((end, index) => units.slice(index === 0 ? 0 : ends[index - 1], end));
  const heights = (bands: Unit[][]) => {
    const room = body.h - (bands.length - 1) * BAND;
    // A light band keeps enough height for its labels and headlines, and the lead story gets a picture if there is room.
    const shares = bands.map((band, index) => clamp(sum(band, (unit) => unit.weight) / total, index === 0 && each > 110 ? 0.5 : 0.8 / (bands.length + 2), 1));
    return shares.map((part) => (room * part) / sum(shares, (item) => item));
  };
  const rate = (ends: number[]) => {
    const bands = split(ends);
    if (bands.some((band) => band.length > columns)) return Infinity;
    const high = heights(bands);
    const own = sum(bands, (band) => strain(band, columns, high[bands.indexOf(band)] as number, column, Math.min(90, each * 0.9))) / bands.length;
    // The lead story is what the page is about, so it should not be as narrow as the others.
    const first = bands[0] as Unit[];
    const isNarrow = (spansOf(first, columns)[0] as number) <= (first[0] as Unit).files.length;
    return own + bands.length * 0.03 + (isNarrow ? 0.5 : 0);
  };
  const ways = cuts(units.length, units.length > 14 ? 3 : 4).map((ends) => ({ ends, cost: rate(ends) }));
  const even = Array.from({ length: Math.ceil(units.length / columns) }, (_, index) => Math.min(units.length, (index + 1) * columns));
  const best = ways.reduce((a, b) => (b.cost < a.cost ? b : a));
  const bands = split(Number.isFinite(best.cost) ? best.ends : even);
  const high = heights(bands);
  const made = { ...empty };
  let y = body.y;
  for (const [nth, band] of bands.entries()) {
    const h = high[nth] as number;
    made.bands.push({ x: body.x, y, w: body.w, h });
    const spans = spansOf(band, columns);
    let from = 0;
    for (const [index, unit] of band.entries()) {
      const span = spans[index] as number;
      const x = body.x + from * (column + GUTTER);
      const w = span * column + (span - 1) * GUTTER;
      from += span;
      const box = { x, y: y + LABEL, w, h: h - LABEL };
      const stacks = unit.sections.length > 1 ? pour(unit, box, span, column, gap, weigh) : fill(unit.files, box, span, column, gap, weigh);
      made.stacks.push(...stacks);
      made.sections.push(...labels(unit, stacks, { x, y, w, h: LABEL }));
    }
    y += h + BAND;
  }
  return made;
}

/**
 * Divides a stack among its articles. `open` says how far each has come onto
 * the page, from 0 to 1: when a new one opens up, the others make room for it.
 * A stack in which there is nothing yet keeps a hole for what will come.
 */
export function divide(stack: Stack, open: (file: FileInfo) => number, work: Work = () => 0): Map<string, Box> {
  const given = stack.files.map(open);
  const isBare = given.every((value) => value <= 0);
  const here = isBare ? given.map(() => 1) : given;
  const above = stack.files.map((file, index) => (stack.openers.has(file.path) ? stack.label * (here[index] as number) : 0));
  // The rule above an article goes with both of its neighbors, so that the first one of a stack never makes the others jump.
  const gaps = here.map((value, index) => stack.gap * value * Math.max(0, ...here.slice(0, index)));
  const room = stack.h - sum(above, (item) => item) - sum(gaps, (item) => item);
  const least = Math.min(LEAST, (room / Math.max(1, sum(here, (item) => item))) * 0.7);
  const rest = room - sum(here, (value) => value * least);
  const total = sum(stack.files.map((file, index) => weightOf(file, work) * (here[index] as number)), (item) => item);
  const places = new Map<string, Box>();
  let y = stack.y;
  for (const [index, file] of stack.files.entries()) {
    const k = here[index] as number;
    const h = k * least + (rest * weightOf(file, work) * k) / total;
    y += (gaps[index] as number) + (above[index] as number);
    places.set(file.path, { x: stack.x, y, w: stack.w, h });
    y += h;
  }
  return places;
}
