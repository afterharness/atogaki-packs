import { clamp, safeBottom, type Box, type FileInfo, type Frame, type Point, type Rng } from "@atogaki/stage";

/**
 * What a file looks like on the board. It goes by the type of the file, so
 * that kinds can be told apart from afar: code is a typed page, a test is a
 * photograph, since it is evidence, prose is a torn note, and settings are an
 * index card.
 */
export type Kind = "page" | "photo" | "note" | "card";

/** The sizes of each kind, in world units: how wide, how high when empty, and how much it grows with its lines. */
const SHAPES: Record<Kind, { w: number; h: number; grow: number; most: number }> = {
  page: { w: 152, h: 124, grow: 4.8, most: 92 },
  photo: { w: 150, h: 150, grow: 0.5, most: 10 },
  note: { w: 148, h: 108, grow: 4.6, most: 84 },
  card: { w: 168, h: 102, grow: 1.5, most: 28 },
};

/** How far below its upper edge a sheet is pinned. Everything that turns or is tied turns and is tied there. */
export const PIN = 9;

/** Space between the sheets of a folder, and between folders. */
const GAP = { x: 26, y: 30 };
const APART = { x: 58, y: 40 };

/** Height of the tape with the name of a folder, and the space below it. */
const TAPE = { h: 29, gap: 15 };

/** Pixels that stay free around everything in the safe part of the frame at the widest view. The bottom has the commands. */
const MARGIN = { side: 74, top: 62, bottom: 126 };

/** Pixels of the wooden frame that can be seen around the board at the widest view. */
const FRAME = 20;

/** The closest that the widest view may be, for films with only a few files. */
const CLOSEST = 1.75;

/** A sheet on the board at its largest. `tilt` is in radians, around its pin. */
export interface Spot extends Box {
  kind: Kind;
  tilt: number;
  /** Place in a pile of sheets that nobody ever needs, or −1 for one that hangs on its own. */
  pile: number;
  /** Whether it has a pin of its own. In a pile only the uppermost one has. */
  pinned: boolean;
}

/** A strip of tape with the name of a folder. */
export interface Tape extends Box {
  name: string;
  group: number;
  tilt: number;
}

/** Everything on the board, and the board itself. */
export interface Layout {
  spots: Map<string, Spot>;
  tapes: Tape[];
  /** Where the prompt is pinned, which is where the case starts. */
  note: Spot;
  /** The cork, without its frame. */
  board: Box;
  /** The view that has all of the board in it. */
  view: Point & { zoom: number };
}

/** Tells the kind of a file by its path. Hidden paths still have their type. */
export function kindOf(path: string): Kind {
  const name = path.toLowerCase();
  if (/(^|\/)(tests?|specs?|__tests__|e2e|fixtures?)\/|[._-](test|spec)\.[a-z]+$|(^|\/)test_/.test(name)) return "photo";
  if (/\.(mdx?|txt|rst|adoc)$|(^|\/)(license|readme|changelog)[^/]*$/.test(name)) return "note";
  if (/\.(json|ya?ml|toml|ini|env|lock|cfg|conf|xml|csv|sql)$|(^|\/)(config|settings|constants|makefile|dockerfile)[^/]*$|(^|\/)\.[^/]+$/.test(name)) return "card";
  return "page";
}

/** How high a sheet is at a number of lines. It grows ever slower, so that long files still fit on the board. */
export const heightOf = (kind: Kind, lines: number): number => SHAPES[kind].h + Math.min(SHAPES[kind].most, SHAPES[kind].grow * Math.sqrt(Math.max(0, lines)));

/** The last parts of a folder's path that say something. */
export function folderName(dir: string): string {
  const parts = dir.split("/").filter((name) => name !== "src" && name !== "");
  return (parts.length > 0 ? parts.slice(-2) : dir.split("/").filter(Boolean)).join("/");
}

/** A folder with its sheets, in units from its own corner. */
interface Block {
  w: number;
  h: number;
  spots: { path: string; spot: Spot }[];
  tape?: Tape;
}

/**
 * Hangs the files of one folder below their tape. With a `lean` of 1 it gets
 * about as many columns as rows, and more with a larger one. Files that nobody will ever need are one pile, so
 * that a large repo looks large and still leaves the board to the case.
 */
function hang(group: number, files: FileInfo[], lean: number, rng: Rng): Block {
  const name = folderName(files[0]?.dir ?? "");
  const used = files.filter((file) => !file.idle);
  const idle = files.filter((file) => file.idle);
  const count = used.length + (idle.length > 0 ? 1 : 0);
  const columns = Math.max(1, Math.min(count, Math.ceil(Math.sqrt(count * lean))));
  const tops = Array.from({ length: columns }, () => (name ? TAPE.h + TAPE.gap : 0));
  const wide = 168;
  const spots: Block["spots"] = [];
  const next = (high: number): Point => {
    const column = tops.indexOf(Math.min(...tops));
    const at = { x: column * (wide + GAP.x) + (rng() - 0.5) * 10, y: (tops[column] as number) + rng() * 9 };
    tops[column] = at.y + high + GAP.y;
    return at;
  };
  for (const file of used) {
    const kind = kindOf(file.path);
    const h = heightOf(kind, Math.max(file.before, file.after));
    const { w } = SHAPES[kind];
    const { x, y } = next(h);
    spots.push({ path: file.path, spot: { x: x + (wide - w) / 2, y, w, h, kind, tilt: (rng() - 0.5) * (kind === "photo" ? 0.11 : 0.075), pile: -1, pinned: true } });
  }
  if (idle.length > 0) {
    const reach = Math.min(40, (idle.length - 1) * 9);
    const high = Math.max(...idle.map((file) => heightOf(kindOf(file.path), file.before)));
    const { x, y } = next(high + reach * 0.5);
    for (const [index, file] of idle.entries()) {
      const kind = kindOf(file.path);
      const along = idle.length > 1 ? index / (idle.length - 1) : 0;
      spots.push({ path: file.path, spot: { x: x + along * reach - reach / 4, y: y + along * reach * 0.5, w: SHAPES[kind].w, h: heightOf(kind, file.before), kind, tilt: (rng() - 0.5) * 0.2, pile: index, pinned: index === idle.length - 1 } });
    }
  }
  const tapeWide = name.length * 10.6 + 46;
  const w = Math.max(columns * (wide + GAP.x) - GAP.x, tapeWide);
  const tape = name ? { tape: { name, group, tilt: (rng() - 0.5) * 0.035, x: Math.min(w - tapeWide, rng() * 26), y: 0, w: tapeWide, h: TAPE.h } } : {};
  return { w, h: Math.max(...tops) - GAP.y, spots, ...tape };
}

/**
 * Puts blocks on a board that is `wide`, each in the highest free place, and
 * of those the one furthest to the left. That packs them like leaves that
 * somebody pins up one after another, and not in rows.
 */
function pack(blocks: Block[], wide: number): { at: Point[]; w: number; h: number } {
  // How far down the board is taken, as steps from left to right.
  let steps = [{ x: 0, y: 0 }, { x: wide + APART.x, y: Infinity }];
  const at = blocks.map((block): Point => {
    const end = (x: number) => x + block.w + APART.x;
    const options = steps
      .filter(({ x }) => x + block.w <= wide)
      .map(({ x }) => ({ x, y: Math.max(...steps.filter((step, index) => step.x < end(x) && ((steps[index + 1]?.x ?? Infinity) > x)).map((step) => step.y)) }));
    const best = options.reduce((a, b) => (b.y < a.y - 1 ? b : a), options[0] ?? { x: 0, y: Math.max(...steps.slice(0, -1).map(({ y }) => y)) });
    const after = steps.findLast((step) => step.x <= end(best.x)) as Point;
    steps = [...steps.filter((step) => step.x < best.x), { x: best.x, y: best.y + block.h + APART.y }, { x: end(best.x), y: after.y }, ...steps.filter((step) => step.x > end(best.x))];
    return best;
  });
  return {
    at,
    w: Math.max(...blocks.map((block, index) => (at[index] as Point).x + block.w)),
    h: Math.max(...blocks.map((block, index) => (at[index] as Point).y + block.h)),
  };
}

/**
 * Plans the whole board: the prompt in its corner, then all folders, about in
 * the order in which the film gets to them, so that they fill the shape of the
 * frame. What is left over goes in between, unevenly, as it does where
 * somebody hangs things up by hand.
 */
export function arrange(files: FileInfo[], frame: Frame, rng: Rng): Layout {
  const note: Spot = { x: 0, y: 0, w: 196, h: 128, kind: "note", tilt: -0.025, pile: -1, pinned: true };
  const opening: Block = { w: note.w, h: note.h, spots: [] };
  const folders = [...Map.groupBy(files, (file) => file.group)];
  const [above, below] = [MARGIN.top + frame.safe.y, MARGIN.bottom + frame.height - safeBottom(frame, 0)];
  const room = { w: frame.width - MARGIN.side * 2, h: frame.height - above - below };
  const fit = ({ w, h }: { w: number; h: number }) => Math.min(room.w / w, room.h / h);
  let best: { blocks: Block[]; at: Point[]; w: number; h: number } | undefined;
  for (const lean of [1.15, 0.55, 2.2]) {
    const blocks = [opening, ...folders.map(([group, members]) => hang(group, members, lean, rng))];
    const [widest, all] = [Math.max(...blocks.map((block) => block.w)), blocks.reduce((sum, block) => sum + block.w + APART.x, 0)];
    // The order of the film comes first, and only gives way to one that has clearly more room.
    for (const order of [blocks, ...Array.from({ length: 7 }, () => [opening, ...rng.shuffle(blocks.slice(1))])]) {
      for (let step = 0; step <= 40; step++) {
        const option = pack(order, widest + ((all - widest) * step) / 40);
        if (!best || fit(option) > fit(best) * 1.04) best = { blocks: order, ...option };
      }
    }
  }
  const { blocks, at, w, h } = best as NonNullable<typeof best>;
  const zoom = clamp(fit({ w, h }), 0.2, CLOSEST);
  // A board that is not full is spread out, but never so far that things lose each other.
  const wider = clamp(room.w / zoom / w, 1, 1.5);
  const higher = clamp(room.h / zoom / h, 1, 1.5);
  const spots = new Map<string, Spot>();
  const tapes: Tape[] = [];
  const places = blocks.map((block, index): Point => {
    const { x, y } = at[index] as Point;
    const [right, down] = [rng(), rng()];
    // Spreading leaves room right and below of each, in which it can be anywhere.
    return { x: x * wider + (wider - 1) * block.w * 0.8 * right, y: y * higher + (block === opening ? 0.2 : down) * (higher - 1) * block.h * 0.85 };
  });
  for (const [index, block] of blocks.entries()) {
    const { x, y } = places[index] as Point;
    for (const { path, spot } of block.spots) spots.set(path, { ...spot, x: spot.x + x, y: spot.y + y });
    if (block.tape) tapes.push({ ...block.tape, x: block.tape.x + x, y: block.tape.y + y });
  }
  const first = { ...note, ...(places[0] as Point) };
  const boxes: Box[] = [first, ...spots.values(), ...tapes];
  const [x0, x1] = [Math.min(...boxes.map((box) => box.x)), Math.max(...boxes.map((box) => box.x + box.w))];
  const [y0, y1] = [Math.min(...boxes.map((box) => box.y)), Math.max(...boxes.map((box) => box.y + box.h))];
  const view = { x: (x0 + x1) / 2, y: (y0 + y1) / 2 + (below - above) / 2 / zoom, zoom };
  const size = { w: (frame.width - FRAME * 2) / zoom, h: (frame.height - FRAME * 2) / zoom };
  return { spots, tapes, note: first, board: { x: view.x - size.w / 2, y: view.y - size.h / 2, ...size }, view };
}
