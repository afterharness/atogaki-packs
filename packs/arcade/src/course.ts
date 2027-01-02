import { clamp, createRng, phaseShares, safeBottom, type Box, type Course, type CoursePlan, type FileInfo, type Frame, type Point, type Rng, type Stop } from "@atogaki/stage";

/** Width of a tile of the ground, in world units. The hero is two tiles tall. */
export const TILE = 48;

/** Size of a file's block. */
export const BLOCK = 72;

/** Seconds from one obstacle to the next. The sounds of the pack go by the same number. */
const PACE = 0.8;

/** Share of a step in which its obstacles come, as in the pack's sounds. */
const [FIRST, LAST] = [0.08, 0.92];

/** Moments of a step, as shares of it, that the sounds and the terminal also go by. */
const HIT = 0.45;
const VERDICT = 0.42;

/** Something in the hero's way. `at` is when the hero is there, or when a shot lands. */
export interface Thing {
  kind: "spikes" | "pit" | "plant" | "walker" | "bat" | "saw" | "fire" | "mound" | "gap" | "blast" | "smash";
  at: number;
  x: number;
  w: number;
  /** Makes otherwise equal things different. */
  nth: number;
}

/** A file's block somewhere along the way. */
export interface Station {
  stop: Stop;
  box: Box;
  /** When it is hit, collected, or found. */
  at: number;
}

/** The winged block of a file while it is being edited. */
interface Escort {
  path: string;
  start: number;
  end: number;
  lane: number;
}

/** A stretch without ground. */
export interface Hole {
  from: number;
  to: number;
  kind: "pit" | "bridge" | "rails";
}

/** The boss, from the check that lets it in to the one that ends it. */
export interface Fight {
  from: number;
  /** When it goes down, or null if it never does. */
  won: number | null;
  /** Every failing check: the boss comes down hard. */
  slams: number[];
  /** Shots of the hero that hit it. */
  hits: number[];
}

interface Hop { at: number; half: number; high: number }
interface Ledge { from: number; to: number; high: number }

/** What the hero is up against during an edit. */
type Challenge = "bridge" | "battle" | "gauntlet" | "rails" | "duel" | "star";

/** Seconds that a phase has to last to be an area of the level. At the hero's speed that is about half a frame. */
const AREA = 2;

/** What kind of area a place in the level is in, each from 0 to 1. */
export interface Area {
  /** A building site, where the code changes. */
  site: number;
  /** The castle, where it is checked. */
  castle: number;
}

/** How long the hero stays inside a warp pipe. */
export interface Warp { down: number; up: number }

const CHECKS = ["test", "build", "lint"];

/** Seconds per entry of the table that turns time into distance. */
const TICK = 1 / 240;
const EARLY = 1;

/**
 * The whole level, planned from the storyboard's timeline.
 *
 * The hero never stops for long, so a moment in the film is also a place in
 * the level: `x` turns one into the other. Everything is put where the hero
 * will be when it matters, which is why jumps, hits, and verdicts are on
 * time without anything having to react to anything else.
 */
export class Level implements Course {
  readonly things: Thing[] = [];
  readonly stations: Station[] = [];
  readonly holes: Hole[] = [];
  readonly fights: Fight[] = [];
  readonly warps: Warp[] = [];
  readonly springs: number[] = [];
  readonly hurts: number[] = [];
  readonly gates: { at: number; x: number }[] = [];
  readonly flags: { from: number; at: number; x: number }[] = [];
  readonly stars: { from: number; to: number }[] = [];
  /** Signs at the roadside, with the folder that the next edit is in. */
  readonly signs: { x: number; name: string }[] = [];
  readonly goal: { at: number; x: number; ok: boolean } | null;
  readonly hops: Hop[] = [];
  private readonly ledges: Ledge[] = [];
  private readonly escorts: Escort[] = [];
  private readonly slides: Ledge[] = [];
  private readonly table: number[] = [0];
  private readonly idle = new Map<string, Box>();
  private readonly byPath = new Map<string, Station[]>();
  private readonly helpers: string[] = [];
  private readonly rng: Rng;

  constructor(private readonly plan: CoursePlan) {
    this.rng = plan.rng;
    this.measure();
    this.placeFiles();
    this.placeEvents();
    const end = plan.steps.find(({ step }) => step.action === "end");
    this.goal = end && end.step.action === "end" ? { at: this.moment(end, 0.14), x: this.x(end.end), ok: end.step.data.ok } : null;
    if (end && this.goal?.ok) {
      const { at } = this.goal;
      this.hops.push({ at, half: 0.32, high: 300 });
      this.slides.push({ from: at, to: at + 0.55, high: 300 });
      for (let nth = 0; nth < 8; nth++) this.hops.push({ at: at + 1 + nth * 0.5, half: 0.19, high: 90 });
    }
    this.placeObstacles();
    this.things.sort((a, b) => a.at - b.at);
  }

  private moment({ start, end }: { start: number; end: number }, share: number): number {
    return start + (end - start) * share;
  }

  /** How fast the hero runs at a moment, in units per second, before it is smoothed. */
  private pace(t: number): number {
    const now = this.plan.steps.findLast((slot) => slot.start <= t && t < slot.end);
    if (!now) return t < 0 ? 0 : t > this.plan.duration - 0.01 ? 0 : 440;
    const { step, start, end } = now;
    const k = (t - start) / (end - start);
    switch (step.action) {
      case "prompt": return start < 0.01 ? 0 : 300;
      case "read": return Math.max(460, (104 * step.data.paths.length) / (end - start));
      case "edit": return step.spotlight ? 620 : 450;
      case "run":
        if (!step.data.ok) return k < 0.42 ? 420 : k < 0.8 ? 0 : 200;
        return CHECKS.includes(step.data.class) ? (k < 0.2 ? 440 : k < 0.46 ? 60 : 640) : 460;
      case "web": return k > 0.42 && k < 0.62 ? Math.max(460, 300 / (0.2 * (end - start))) : 420;
      case "spawn": return 260;
      case "end": return k < 0.14 ? 460 : 0;
      default: return 460;
    }
  }

  /** Adds up the hero's speed into a table of distances. */
  private measure(): void {
    let x = 0;
    for (let index = 0; index < (this.plan.duration + EARLY + 2) / TICK; index++) {
      const t = index * TICK - EARLY;
      let speed = 0;
      for (let near = -3; near <= 3; near++) speed += this.pace(t + near * 0.035) / 7;
      this.table.push((x += speed * TICK));
    }
  }

  /** How far the hero has come at a moment. */
  x(t: number): number {
    const at = clamp((t + EARLY) / TICK, 0, this.table.length - 1.001);
    const [a, b] = [this.table[Math.floor(at)] as number, this.table[Math.floor(at) + 1] as number];
    return a + (b - a) * (at % 1);
  }

  /** The first moment at which the hero has come that far. */
  when(x: number): number {
    let [low, high] = [0, this.table.length - 1];
    while (low < high) {
      const middle = (low + high) >> 1;
      if ((this.table[middle] as number) < x) low = middle + 1;
      else high = middle;
    }
    return low * TICK - EARLY;
  }

  /**
   * The area that a place is in. A phase of the film is a stretch of the level,
   * as the hero never stops for long. Without phases all of it is a meadow.
   */
  area(x: number): Area {
    const { change, verify } = phaseShares({ steps: this.plan.steps, t: this.when(x) }, { least: AREA, fade: 0.3 });
    return { site: change, castle: verify };
  }

  private placeFiles(): void {
    const { stops, files, steps, duration } = this.plan;
    const wide = this.plan.frame.width > this.plan.frame.height;
    for (const [index, slot] of steps.entries()) {
      const mine = stops.filter((stop) => stop.step === index);
      const reads = mine.filter((stop) => stop.kind === "read");
      const each = reads[0] ? reads[0].end - reads[0].start : 0;
      // Blocks that come thick and fast are stepping stones; others are hit from below.
      const stones = reads.length > 1 && each < 0.45;
      for (const stop of reads) {
        const at = this.moment(stop, HIT);
        this.stations.push({ stop, at, box: { x: this.x(at) - BLOCK / 2, y: stones ? -112 : -304, w: BLOCK, h: BLOCK } });
        if (!stones) this.hops.push({ at, half: Math.min(0.27, each * 0.45), high: 134 });
      }
      if (stones) {
        const [from, to] = [this.moment(reads[0] as Stop, HIT) - 0.07, this.moment(reads.at(-1) as Stop, HIT) + 0.07];
        this.ledges.push({ from, to, high: 112 });
        this.hops.push({ at: from + 0.03, half: 0.24, high: 180 }, { at: to, half: 0.17, high: 112 });
      }
      for (const [nth, stop] of mine.filter((item) => item.kind === "search").entries()) {
        const at = this.moment(stop, 0.2);
        this.stations.push({ stop, at, box: { x: this.x(at) + 60 + nth * 90, y: -400 + (nth % 2) * 96, w: BLOCK, h: BLOCK } });
      }
      const also = mine.filter((item) => item.kind === "also");
      for (const [nth, stop] of also.entries()) {
        const at = this.moment(stop, 0.5);
        this.stations.push({ stop, at, box: { x: this.x(at) - 20, y: -160 - (nth % 3) * 58, w: 40, h: 40 } });
      }
      const edit = mine.find((item) => item.kind === "edit");
      if (!edit) continue;
      const before = this.escorts.findLast((item) => item.path === edit.path);
      if (before && edit.start - before.end < 0.7) before.end = Math.max(before.end, edit.end);
      else this.escorts.push({ path: edit.path, start: edit.start, end: edit.end, lane: this.escorts.filter((item) => item.end > edit.start + 0.05).length });
      const folder = files.find((file) => file.path === edit.path)?.dir.split("/").findLast((name) => name !== "src");
      if (folder && folder !== this.signs.at(-1)?.name) this.signs.push({ x: this.x(slot.start + 0.1), name: folder });
    }
    for (const station of this.stations) this.byPath.set(station.stop.path, [...(this.byPath.get(station.stop.path) ?? []), station]);
    const quiet = files.filter((file) => file.idle);
    const length = this.x(duration) + (wide ? 1500 : 800);
    for (const [index, file] of quiet.entries()) {
      this.idle.set(file.path, { x: -400 + ((index + this.rng() * 0.6) / quiet.length) * length, y: -640 + this.rng() * 190, w: 56, h: 40 });
    }
  }

  /** Puts down everything that belongs to a certain moment of a step. */
  private placeEvents(): void {
    for (const slot of this.plan.steps) {
      const { step } = slot;
      if (step.action === "spawn") this.helpers.push(...step.data.agents.map((agent) => agent.id));
      if (step.action === "commit") {
        const at = this.moment(slot, 0.6);
        this.flags.push({ from: this.moment(slot, 0.2), at, x: this.x(at) });
      }
      if (step.action === "web") {
        const long = slot.end - slot.start;
        const [down, up] = [this.moment(slot, 0.42), this.moment(slot, 0.62)];
        this.warps.push({ down, up });
        this.hops.push({ at: down - 0.12 * long, half: 0.21 * long, high: 190 }, { at: up + 0.1, half: 0.25, high: 170 });
      }
      if (step.action === "edit" && step.spotlight) this.stars.push({ from: this.moment(slot, 0.22), to: slot.end });
      const open = this.fights.at(-1)?.won === null ? this.fights.at(-1) : undefined;
      if (step.action === "end" && step.data.ok && open) open.won = slot.start + 0.1;
      if (step.action !== "run") continue;
      const check = CHECKS.includes(step.data.class);
      const at = this.moment(slot, step.data.ok ? VERDICT : 0.46);
      if (!step.data.ok) {
        this.hurts.push(at);
        this.hops.push({ at: at + 0.16, half: 0.2, high: 80 });
        if (!check) continue;
        if (open) open.slams.push(at);
        else this.fights.push({ from: at, won: null, slams: [at], hits: [] });
      } else if (!check) {
        this.springs.push(at);
        const half = Math.min(0.34, Math.max(0.2, (slot.end - at) * 0.7));
        this.hops.push({ at: at - 0.22, half: 0.24, high: 110 }, { at: at + half - 0.02, half, high: 900 * half });
      } else if (open) {
        open.won = at;
        open.hits.push(at);
      } else {
        this.gates.push({ at, x: this.x(at) + 130 });
      }
    }
  }

  /** Whether the boss is in the level. */
  private fought(t: number): Fight | undefined {
    return this.fights.find((fight) => fight.from <= t && (fight.won === null || t < fight.won));
  }

  /**
   * Fills edits and searches with things to get past. Every edit gets a kind
   * of challenge of its own; while the boss is around, it is always the boss.
   */
  private placeObstacles(): void {
    const { steps } = this.plan;
    const order = this.rng.shuffle(["bridge", "battle", "gauntlet", "rails"] as const);
    const fixed = [...this.stations.filter(({ stop }) => stop.kind === "read").map(({ at }) => at), ...this.flags.map(({ at }) => at), ...this.warps.flatMap(({ down, up }) => [down, up]), ...this.gates.map(({ at }) => at + 0.2), ...this.springs, ...this.hurts];
    let edits = 0;
    let nth = 0;
    for (const slot of steps) {
      const { step } = slot;
      if (step.action !== "edit" && step.action !== "search") continue;
      const [from, to] = [this.moment(slot, FIRST), this.moment(slot, LAST)];
      const count = Math.max(1, Math.floor((slot.end - slot.start) * (LAST - FIRST) / PACE + 0.001));
      const each = (to - from) / count;
      const clear = (at: number, room = 0.42) => fixed.every((other) => Math.abs(other - at) > room);
      const alone = !steps.some((other) => other !== slot && other.start < slot.end - 0.01 && other.end > slot.start + 0.01);
      const boss = this.fought(slot.start + 0.05);
      const star = step.action === "edit" && step.spotlight === true;
      const next = (): Challenge => order[edits++ % order.length] as Challenge;
      let kind: Challenge = star ? "star" : boss ? "duel" : step.action === "edit" ? next() : "gauntlet";
      if ((kind === "bridge" || kind === "rails") && (!alone || slot.end - slot.start < 1.5)) kind = "battle";
      if (kind === "bridge" || kind === "rails") this.holes.push(this.hole(slot.start + 0.12, slot.end - 0.12, kind));
      const queue = this.rng.shuffle(["spikes", "pit", "plant", "saw", "mound"] as const);
      for (let index = 0; index < count; index++, nth++) {
        const at = from + (index + 0.5) * each;
        if (!clear(at) || this.things.some((thing) => Math.abs(thing.at - at) < 0.5)) continue;
        if (kind === "star") {
          for (const shift of [-0.25, 0.15]) this.add("smash", at + shift, nth * 2 + (shift > 0 ? 1 : 0));
          if (boss) this.add("blast", at, nth);
          this.hops.push({ at: at + 0.15, half: 0.27, high: 110 });
        } else if (kind === "duel") {
          this.add("fire", at, nth);
          this.add("blast", at + 0.3, nth);
        } else if (kind === "bridge" || kind === "rails") this.add("gap", at, nth);
        else if (kind === "battle") this.add(index % 2 ? "bat" : "walker", at, nth);
        else this.add(queue[(index + nth) % queue.length] as Thing["kind"], at, nth);
      }
    }
  }

  /** A stretch without ground, in whole tiles. */
  private hole(from: number, to: number, kind: Hole["kind"]): Hole {
    return { from: Math.ceil(this.x(from) / TILE) * TILE, to: Math.floor(this.x(to) / TILE) * TILE, kind };
  }

  /** Puts down one obstacle, with the jump that gets past it. */
  private add(kind: Thing["kind"], at: number, nth: number): void {
    const x = this.x(at);
    const thing: Thing = { kind, at, x, w: TILE * 2, nth };
    const hop = (high: number, half: number, shift = 0) => this.hops.push({ at: at + shift, half, high });
    if (kind === "spikes") hop(170, 0.29);
    if (kind === "saw") hop(200, 0.3);
    if (kind === "fire") hop(180, 0.28);
    if (kind === "plant") hop(240, 0.32);
    if (kind === "bat") hop(80, 0.24);
    if (kind === "walker") {
      hop(200, 0.3, -0.24);
      hop(140, 0.27, 0.21);
    }
    if (kind === "pit" || kind === "gap") {
      const middle = Math.round(x / TILE) * TILE;
      thing.x = middle;
      thing.w = kind === "pit" ? TILE * 4 : TILE * 2;
      if (kind === "pit") this.holes.push({ from: middle - TILE * 2, to: middle + TILE * 2, kind: "pit" });
      hop(170, 0.29);
    }
    if (kind === "mound") {
      const [from, to] = [at - 0.16, at + 0.22];
      thing.x = this.x(from);
      thing.w = this.x(to) - thing.x + 40;
      this.ledges.push({ from: from - 0.02, to, high: TILE * 2 });
      this.hops.push({ at: from, half: 0.28, high: 200 }, { at: to, half: 0.18, high: TILE * 2 });
    }
    if (kind === "blast") {
      const fight = this.fought(at);
      if (!fight) return;
      fight.hits.push(at);
    }
    this.things.push(thing);
  }

  /** Height of the hero's feet over the ground. */
  lift(t: number): number {
    let high = 0;
    for (const hop of this.hops) if (Math.abs(t - hop.at) < hop.half) high = Math.max(high, hop.high * (1 - ((t - hop.at) / hop.half) ** 2));
    for (const ledge of this.ledges) if (t >= ledge.from && t <= ledge.to) high = Math.max(high, ledge.high);
    for (const slide of this.slides) if (t >= slide.from && t <= slide.to) high = slide.high * (1 - (t - slide.from) / (slide.to - slide.from));
    return high;
  }

  /** How far a blow has thrown the hero back. */
  private thrown(t: number): number {
    const last = this.hurts.findLast((at) => at <= t);
    if (last === undefined) return 0;
    const k = (t - last) / 0.9;
    return k > 1 ? 0 : -130 * (k < 0.2 ? Math.sin((k / 0.2) * (Math.PI / 2)) : (1 - (k - 0.2) / 0.8) ** 2);
  }

  /** Place in the line of heroes: whoever is at work runs in front. */
  private rank(id: string, t: number): number {
    const own = id === "main" ? 0 : this.helpers.indexOf(id) + 1;
    let sum = 0;
    for (let back = 0; back < 6; back++) {
      const now = this.plan.steps.findLast((slot) => slot.start <= t - back * 0.05 && t - back * 0.05 < slot.end);
      const lead = !now || now.step.agent === "main" ? 0 : this.helpers.indexOf(now.step.agent) + 1;
      sum += own === lead ? 0 : own === 0 ? lead : own;
    }
    return sum / 6;
  }

  agent(id: string, t: number): Point {
    const { width, height } = this.plan.frame;
    const room = width > height ? 480 : width < height ? 250 / TALL : 250;
    const behind = this.rank(id, t) * Math.min(105, room / Math.max(1, this.helpers.length));
    if (behind < 1) return { x: this.x(t) + this.thrown(t), y: -this.lift(t) };
    const x = this.x(t) - behind;
    // Those behind jump where the first one did, not when.
    return { x, y: -this.lift(Math.min(t, this.when(x))) };
  }

  place(file: FileInfo, t: number): Box {
    const quiet = this.idle.get(file.path);
    if (quiet) return quiet;
    const escort = this.escorts.findLast((item) => item.path === file.path && item.start - 0.35 <= t);
    const stations = this.byPath.get(file.path) ?? [];
    const station = stations.findLast((item) => item.stop.start <= t);
    if (escort && (!station || station.stop.start < escort.start)) return this.fly(escort, t);
    if (station ?? stations[0]) return ((station ?? stations[0]) as Station).box;
    return this.fly(this.escorts.find((item) => item.path === file.path) as Escort, t);
  }

  /** Files that are being edited right now, with the box they fly in. */
  flying(t: number): { path: string; box: Box }[] {
    return this.escorts.filter((item) => item.start - 0.35 <= t && t < item.end + 0.8).map((item) => ({ path: item.path, box: this.fly(item, t) }));
  }

  /** A file being edited flies along with the hero. */
  private fly({ start, end, lane }: Escort, t: number): Box {
    const wide = this.plan.frame.width > this.plan.frame.height;
    const coming = clamp((start - t) / 0.35);
    const leaving = Math.max(0, t - end);
    return {
      x: this.x(Math.min(t, end)) + (wide ? 130 : 170) - lane * 110 + coming * 900,
      y: (wide ? -350 : -222) + Math.sin(t * 5 + lane) * 10 - leaving ** 2 * 1800,
      w: BLOCK, h: BLOCK,
    };
  }

  /** Where the boss stands: always just ahead, at the edge of the frame. */
  boss(t: number): number {
    const { x, zoom } = this.camera(t);
    return x + this.plan.frame.width / 2 / zoom - 190;
  }

  camera(t: number): Point & { zoom: number } {
    const { width, height } = this.plan.frame;
    if (width >= height) return { x: this.x(t) + width * 0.2, y: -height * 0.28, zoom: 1 };
    return { x: this.x(t) + (width * 0.2) / TALL, y: (height / 2 - roadOf(this.plan.frame)) / TALL, zoom: TALL };
  }
}

/** How much closer an upright frame is, as it has more sky than the level can use. */
const TALL = 1.25;

/**
 * Where the road is in the frame, in pixels from the top. In an upright frame
 * it is close to the bottom of the safe part, with room for commands below it.
 */
export const roadOf = (frame: Frame): number => (frame.width < frame.height ? safeBottom(frame, 0) - 240 : frame.height * 0.78);

export const planCourse = (plan: CoursePlan): Course => new Level(plan);

/** Stable random numbers for a place in the level. */
export const at = (x: number, salt = 0): Rng => createRng(Math.round(x), salt, 91);
