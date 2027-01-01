import { clamp, shortName, typeOnly, type FileInfo, type Frame, type Point, type Rng } from "@atogaki/stage";
import { NORTH, TURN, spot, turnTo, type Polar, type Way } from "./dial.js";

/** Where everything in the vault is. None of this moves during a film, so that a file can be found again. */

/** Half the width of the channel to the core, which every ring leaves free. */
export const CHANNEL = 23;

/** Room between two plates, and between two folders. */
const [GAP, BREAK] = [7, 14];

/** Longest that a plate gets, so that a single file does not go halfway around. */
const LONGEST = 190;

/** Shortest piece of a ring that is worth a plate, if a folder has the choice. */
const SHORTEST = 62;

/** Most files for one, two, three, and four rings. More of them take five. */
const FULL = [5, 16, 34, 64];

/** One file: a plate on a ring. `a` is its middle, and `half` how far it goes to either side, as an angle. */
export interface Plate extends Polar {
  path: string;
  group: number;
  ring: number;
  half: number;
  /** Lines at its longest, by which the number of its pins is fixed. */
  most: number;
}

/** The part of the circle that belongs to a folder. */
export interface Sector {
  group: number;
  dir: string;
  from: number;
  to: number;
}

/** A name beside the vault, and the line that leads to it. Folders have one too, without a path. */
export interface Note {
  path?: string;
  group: number;
  text: string;
  /** 1 for the column on the right, −1 for the one on the left. */
  side: 1 | -1;
  /** From the plate out to the rim, and from there to the text. */
  way: Way;
  bends: Point[];
  size: number;
}

export interface Floor {
  /** Radius of the whole vault, up to the outside of its scale. */
  size: number;
  /** Radius of the core. With only a few rings there is more room for it. */
  core: number;
  /** Distance of each ring of plates from the middle, from the inside out. */
  rings: number[];
  /** Thickness of the thickest plate. */
  thick: number;
  /** Where agents go around: inside the first ring, and outside each of them. */
  lanes: number[];
  /** The bars that turn, from the outside in. The outermost ones lie between rings, the others around the core. */
  locks: number[];
  sectors: Sector[];
  plates: Map<string, Plate>;
  /** Directions in which each ring can be crossed. The first one is always the channel. */
  cuts: number[][];
  notes: Note[];
}

/** Half the angle that something of a fixed width takes up at a distance. */
export const spread = (half: number, r: number): number => Math.asin(clamp(half / r, 0, 1));

/** How many plates of a folder go on each ring, so that they come out about equally long. */
function dealOut(count: number, room: number[], first: number): number[] {
  const counts = room.map(() => 0);
  for (let nth = 0; nth < count; nth++) {
    let best = room.length - 1;
    const worth = (ring: number) => {
      const long = (room[ring] as number) / ((counts[ring] as number) + 1);
      // Small folders would all end up on the outermost ring, and nobody would ever go further in.
      return nth === 0 && count < room.length && ring === first && long > SHORTEST ? Infinity : long;
    };
    for (let ring = room.length - 2; ring >= 0; ring--) if (worth(ring) > worth(best)) best = ring;
    counts[best] = (counts[best] as number) + 1;
  }
  return counts;
}

/**
 * Lays out the vault. Every folder gets a sector of the circle, wider for more
 * files, and its files are plates on the rings in there. Those that the film
 * visits are spread over all rings, so that agents have to go in and out.
 */
export function layOut(files: FileInfo[], frame: Frame, rng: Rng): Floor {
  const wide = frame.width > frame.height;
  const size = wide ? 392 : 318;
  const count = FULL.findIndex((most) => files.length <= most) + 1 || 5;
  const pitch = ([96, 92, 82, 70, 57][count - 1] as number) * (wide ? 1 : 0.83);
  const thick = Math.min(28, pitch * 0.38);
  const outer = size - (wide ? 70 : 62);
  const rings = Array.from({ length: count }, (_, ring) => outer - (count - 1 - ring) * pitch);
  const lane = thick / 2 + 9;
  const lock = (lane + pitch - thick / 2) / 2;
  const lanes = [(rings[0] as number) - lane, ...rings.map((r) => r + lane)];
  const locks = [...rings.map((r) => r + Math.min(lock, 36)).reverse()];
  const core = clamp((rings[0] as number) * 0.4, 40, 118);
  // Inside there are only a few more, as evenly spaced circles all the way in would look like a target.
  const inmost = (rings[0] as number) - Math.min(lock, 36);
  const more = clamp(Math.floor((inmost - core) / 62), 0, 2);
  for (let bar = 0; bar <= more; bar++) if (inmost > core + 10) locks.push(inmost - ((inmost - core) * bar * 0.94) / (more + 1));

  const groups = [...Map.groupBy(files, (file) => file.group).entries()].sort(([a], [b]) => a - b);
  // Files that only stand by are narrower than those that the film is about.
  const weigh = (members: FileInfo[]) => members.reduce((sum, { idle }) => sum + (idle ? 1 : 2), 0.7);
  const total = groups.reduce((sum, [, members]) => sum + weigh(members), 0);
  const free = spread(CHANNEL + 5, outer);
  // A single file is at the upper right, where its name and the code have room.
  const whole = files.length === 1 ? TURN * 0.36 : TURN - 2 * free;
  const sectors: Sector[] = [];
  const plates = new Map<string, Plate>();
  const cuts: number[][] = rings.map(() => [NORTH]);
  let at = NORTH + free;
  for (const [nth, [group, members]] of groups.entries()) {
    const sector = { group, dir: members[0]?.dir ?? "", from: at, to: at + (whole * weigh(members)) / total };
    at = sector.to;
    sectors.push(sector);
    const room = rings.map((r) => {
      const edge = spread(CHANNEL + 5, r);
      return { from: Math.max(sector.from, NORTH + edge), to: Math.min(sector.to, NORTH + TURN - edge) };
    });
    const counts = dealOut(members.length, room.map(({ from, to }, ring) => Math.max(1, (to - from) * (rings[ring] as number))), nth % count);
    const slots: (Omit<Plate, "path" | "group" | "most"> & { round: number; order: number })[] = [];
    for (const [ring, own] of counts.entries()) {
      const { from, to } = room[ring] as { from: number; to: number };
      const r = rings[ring] as number;
      const each = (to - from) / Math.max(1, own);
      const turn = Math.floor(rng() * Math.max(1, own));
      cuts[ring]?.push(sector.from, sector.to);
      for (let slot = 0; slot < own; slot++) {
        const long = each * r - (own === 1 ? BREAK : (BREAK + GAP * (own - 1)) / own);
        const half = Math.max(8, Math.min(long, LONGEST) / 2) / r;
        const a = from + (slot + 0.5) * each;
        slots.push({ r, a, ring, half, round: (slot + turn) % own, order: (ring - (nth % count) + count) % count });
        if (slot > 0) cuts[ring]?.push(from + slot * each);
        // Next to a plate that does not fill its place there is room to pass, too.
        if (long > LONGEST + 20) cuts[ring]?.push(a - half - 9 / r, a + half + 9 / r);
      }
    }
    slots.sort((a, b) => a.round - b.round || a.order - b.order);
    const order = [...members].sort((a, b) => Number(a.idle) - Number(b.idle) || a.index - b.index);
    for (const [index, file] of order.entries()) {
      const { r, a, ring, half } = slots[index] as (typeof slots)[number];
      plates.set(file.path, { path: file.path, group, r, a, ring, half, most: Math.max(file.before, file.after) });
    }
  }
  const floor = { size, core, rings, thick, lanes, locks, sectors, plates, cuts };
  return { ...floor, notes: writeNotes(floor, files, frame) };
}

/** Takes a name out to the rim: along the lanes to the closest cut, and through it, ring by ring. */
function wayOut({ rings, lanes, cuts, size, thick }: Omit<Floor, "notes">, plate: Plate, used: Map<string, number>): Way {
  const way: Way = [{ r: plate.r + thick / 2, a: plate.a }];
  let a = plate.a;
  for (let ring = plate.ring + 1; ring < rings.length; ring++) {
    const r = lanes[ring] as number;
    const cost = (to: number) => Math.abs(turnTo(a, to)) * r + (used.get(`${ring} ${to}`) ?? 0) * 60;
    const best = (cuts[ring] ?? []).slice(1).reduce((least, to) => (cost(to) < cost(least) ? to : least));
    const taken = used.get(`${ring} ${best}`) ?? 0;
    used.set(`${ring} ${best}`, taken + 1);
    // Lines that share a cut run side by side.
    const next = a + turnTo(a, best + (taken % 2 ? 1 : -1) * Math.ceil(taken / 2) * (3 / (rings[ring] as number)));
    way.push({ r: r + 6, a }, { r: r + 6, a: next });
    a = next;
  }
  way.push({ r: size + 7, a });
  return way;
}

/**
 * The names of all files that the film visits, in two columns beside the
 * vault. They would not fit between the rings, and here they are level, as
 * large as they have to be, and always in the same place.
 */
function writeNotes(floor: Omit<Floor, "notes">, files: FileInfo[], frame: Frame): Note[] {
  const wide = frame.width > frame.height;
  const [size, head] = wide ? [19, 15] : [17, 14];
  const column = floor.size + (wide ? 44 : 24);
  // On the left there is less room in a wide frame, when the vault moves over for the code.
  const most = (side: number) => Math.min(wide && side < 0 ? 17 : 28, Math.floor((frame.width / 2 - column - 34) / (size * 0.6)));
  const crop = (text: string, max: number) => (text.length <= max ? text : `${text.slice(0, max - 1)}…`);
  const used = new Map<string, number>();
  const blocks: { side: 1 | -1; y: number; rows: { note: Omit<Note, "bends">; from: Point; high: number }[] }[] = [];
  for (const sector of floor.sectors) {
    const own = files.filter((file) => file.group === sector.group && !file.idle).map((file) => {
      const way = wayOut(floor, floor.plates.get(file.path) as Plate, used);
      const last = way.at(-1) as Polar;
      return { file, way, from: spot({ x: 0, y: 0, zoom: 1 }, last.r, last.a) };
    });
    const middle = (sector.from + sector.to) / 2;
    const home = Math.cos(middle) >= 0 ? 1 : -1;
    for (const side of [1, -1] as const) {
      const rows = own.filter(({ from }) => (from.x >= 0 ? 1 : -1) === side).sort((a, b) => a.from.y - b.from.y)
        .map(({ file, way, from }) => ({ note: { path: file.path, group: file.group, text: crop(typeOnly(shortName(file.path)), most(side)), side, way, size }, from, high: size * 1.42 }));
      const parts = sector.dir.split("/").filter((part) => part !== "src");
      const name = parts.slice(-2).join("/");
      if (side === home && name) {
        const way = [{ r: floor.size - 27, a: middle }, { r: floor.size + 7, a: middle }];
        rows.unshift({ note: { group: sector.group, text: crop(name, Math.floor((most(side) * size) / head)), side, way, size: head } as (typeof rows)[number]["note"], from: spot({ x: 0, y: 0, zoom: 1 }, floor.size + 7, middle), high: head * 1.55 });
      }
      if (rows.length > 0) blocks.push({ side, rows, y: rows.reduce((sum, { from }) => sum + from.y, 0) / rows.length });
    }
  }
  return ([1, -1] as const).flatMap((side) => {
    const mine = blocks.filter((block) => block.side === side).sort((a, b) => a.y - b.y);
    const highs = mine.map(({ rows }) => rows.reduce((sum, { high }) => sum + high, 0) + 10);
    const tops = settle(mine.map(({ y }, index) => y - (highs[index] as number) / 2), highs, floor.size * 1.04);
    return mine.flatMap(({ rows }, index) => {
      let y = tops[index] as number;
      return rows.map(({ note, from, high }): Note => {
        const to = { x: side * column, y: y + high / 2 };
        y += high;
        // Level first, and then at half a right angle to the height of the name.
        const turn = Math.min(Math.abs(to.x - from.x), Math.abs(to.y - from.y));
        return { ...note, bends: [from, { x: to.x - side * turn, y: from.y }, to, { x: to.x + side * 8, y: to.y }] };
      });
    });
  });
}

/** Moves blocks of a column apart, each as little as possible, and keeps them within `most` of the middle. */
function settle(wanted: number[], highs: number[], most: number): number[] {
  const tops = [...wanted];
  for (let round = 0; round < 60; round++) {
    for (let index = 1; index < tops.length; index++) {
      const over = (tops[index - 1] as number) + (highs[index - 1] as number) - (tops[index] as number);
      if (over <= 0) continue;
      tops[index - 1] = (tops[index - 1] as number) - over / 2;
      tops[index] = (tops[index] as number) + over / 2;
    }
    for (const [index, top] of tops.entries()) tops[index] = clamp(top, -most, Math.max(-most, most - (highs[index] as number)));
  }
  // Whatever is left of an overlap goes downwards, as a column that is too long has to end somewhere.
  for (let index = 1; index < tops.length; index++) tops[index] = Math.max(tops[index] as number, (tops[index - 1] as number) + (highs[index - 1] as number));
  return tops;
}
