import { clamp, easeInOut, easeOut, part, safeArea, type Box, type Course, type CoursePlan, type FileInfo, type Point, type Stop } from "@atogaki/stage";
import { deskOf, HEADROOM, raisedOf, type Desk } from "./desk.js";
import { crewSpans, type Span } from "./session.js";
import { loudness, motifOf, type Motif } from "./wave.js";

/** Pixels that a second of tape takes up while the session is recorded. */
const SPEED = 132;

/** Entries a second in the tables of what moves. */
const RATE = 60;

/** Share of a failing command at which it is known to have failed, as in the pack's sounds. */
export const VERDICT = 0.45;

/** Shares of the ending in which the tape runs back, and in which the whole song plays. */
export const REWOUND = 0.2;
export const PLAYED = [0.24, 0.9] as const;

/** Something on a track: a file that was listened to, a take that was recorded, or a file that changed along with one. */
export interface Clip {
  path: string;
  kind: "listen" | "take" | "touch";
  agent: string;
  /** Times in the film. */
  start: number;
  end: number;
  /** Places on the tape. */
  from: number;
  to: number;
  added: number;
  removed: number;
  /** When a failing check found fault with it, when that was over, and whether another take has replaced it then. */
  faulty?: number;
  cleared?: number;
  replaced?: boolean;
}

/** Something that concerns all tracks. */
export interface Mark {
  kind: "pass" | "done" | "fail" | "commit" | "web" | "spawn" | "search" | "prompt";
  at: number;
  /** Its place on the tape. */
  place: number;
  /** Tracks that a search found. */
  paths: string[];
}

/** The tracks of one folder, which share a color. */
export interface Folder {
  group: number;
  dir: string;
  tracks: FileInfo[];
}

/** Where an agent's handle goes: to a track, across all of them, or to one end. */
interface Call {
  from: number;
  to: number;
  goal: { path: string } | "sweep" | "deck" | "ruler";
}

/** Height at which a track has room for a name that can be read. */
const NAMED = 30;
/** Height of a track that nobody has used yet, when there are so many that the used ones need the room. */
const THIN = 2;

const CHECKS = ["test", "build", "lint"];

/** Up and down again between two moments, with time to get there and back. */
const swell = (t: number, { start, end }: Span, before: number, after: number): number =>
  easeInOut(part(t, start - before, start + before * 0.4)) * (1 - easeInOut(part(t, end, end + after)));

/**
 * The whole session as a song, planned from the film's timeline.
 *
 * Tape runs past the playhead at an even pace, so a moment of the film is
 * also a place on the tape, and whatever happens stays where it happened.
 * The tape only stands still during the opening prompt, and when a check has
 * failed. In the ending the view widens until all of it is in the frame.
 */
export class Song implements Course {
  readonly desk: Desk;
  readonly clips: Clip[] = [];
  readonly marks: Mark[] = [];
  readonly folders: Folder[] = [];
  /** Length of the tape that the session fills. */
  readonly length: number;
  /** When the ending begins. */
  readonly ending: number;
  private readonly opening: number;
  private readonly halts: (Span & { depth: number })[] = [];
  private readonly teams: Span[];
  /** Stretches with edits in them. */
  private readonly edits: Span[] = [];
  private readonly room: (count: number) => number;
  private readonly tapes: number[] = [0];
  private readonly order: FileInfo[];
  private readonly motifs = new Map<string, Motif>();
  private readonly byPath = new Map<string, Clip[]>();
  /** Upper edge and height of every track, and after them of every folder's label, for every entry. */
  private readonly rows: Float32Array;
  private readonly slots: Map<string, number>;
  private readonly handles = new Map<string, Float32Array>();
  private readonly frames: number;

  constructor(private readonly plan: CoursePlan, room: (count: number) => number) {
    const { files, frame, steps, duration } = plan;
    this.desk = deskOf(frame);
    this.room = room;
    const first = steps[0];
    this.opening = first?.step.action === "prompt" ? first.end : 0.2;
    this.ending = steps.find(({ step }) => step.action === "end")?.start ?? duration + 1;
    this.teams = crewSpans(steps);
    for (const { step, start, end } of steps) {
      if (step.action !== "edit") continue;
      const last = this.edits.at(-1);
      if (last && start - last.end < 1.8) last.end = Math.max(last.end, end);
      else this.edits.push({ start, end });
    }
    this.frames = Math.ceil((duration + 2) * RATE);
    for (const dir of new Set(files.map((file) => file.dir))) {
      const tracks = files.filter((file) => file.dir === dir);
      this.folders.push({ group: (tracks[0] as FileInfo).group, dir, tracks });
    }
    this.order = this.folders.flatMap(({ tracks }) => tracks);
    for (const { path } of files) this.motifs.set(path, motifOf(path));
    this.findHalts();
    this.runTape();
    this.length = Math.max(0.5, this.tape(this.ending));
    this.layClips();
    this.findFaults();
    this.setMarks();
    this.slots = new Map([...this.order.map(({ path }, index) => [path, index] as const), ...this.folders.map(({ dir }, index) => [`${dir}/`, this.order.length + index] as const)]);
    this.rows = new Float32Array(this.frames * this.slots.size * 2);
    this.stackTracks();
    this.moveHandles();
  }

  /** The tape stops when a check fails, and waits for what the agent does about it. While others are at work it only slows down. */
  private findHalts(): void {
    const { steps } = this.plan;
    for (const slot of steps) {
      if (slot.step.action !== "run" || slot.step.data.ok) continue;
      const start = slot.start + (slot.end - slot.start) * VERDICT;
      const alone = !steps.some((other) => other !== slot && other.start < slot.end - 0.05 && other.end > start + 0.05);
      this.halts.push({ start, end: slot.end, depth: alone ? 1 : 0.6 });
    }
  }

  /** How much of its pace the tape has lost to a failure, from 0 to 1. */
  halted(t: number): number {
    return this.halts.reduce((most, { start, end, depth }) => Math.max(most, depth * easeInOut(part(t, start, start + (end - start) * 0.7)) * (1 - easeInOut(part(t, end, end + 0.35)))), 0);
  }

  /** Adds up the pace of the tape into a table of places. */
  private runTape(): void {
    let at = 0;
    for (let index = 1; index <= this.frames + RATE; index++) {
      const t = index / RATE;
      const pace = easeInOut(part(t, this.opening - 0.2, this.opening + 0.25)) * (1 - this.halted(t)) * (1 - part(t, this.ending, this.ending + 0.05));
      this.tapes.push((at += pace / RATE));
    }
  }

  /** The place on the tape that is recorded at a moment. */
  tape(t: number): number {
    const at = clamp(t * RATE, 0, this.tapes.length - 1.001);
    const [a, b] = [this.tapes[Math.floor(at)] as number, this.tapes[Math.floor(at) + 1] as number];
    return a + (b - a) * (at % 1);
  }

  /** Progress of the ending, which the animations for it go by. */
  private finish(t: number): number {
    return part(t, this.ending, this.plan.duration);
  }

  /** How far the view has opened to the whole song, from 0 to 1. */
  finale(t: number): number {
    return easeInOut(part(this.finish(t), 0, REWOUND + 0.04));
  }

  /** The place on the tape that the playhead is at: the newest, until the song is over and is played from the top. */
  head(t: number): number {
    const k = this.finish(t);
    if (k <= 0) return this.tape(t);
    return k < PLAYED[0] ? this.length * (1 - easeInOut(part(k, 0, REWOUND))) : this.length * part(k, PLAYED[0], PLAYED[1]);
  }

  /** The stretch of tape in the frame, from the first place to the last. */
  private view(t: number): { from: number; span: number } {
    const room = this.plan.frame.width - this.desk.names;
    const before = (this.desk.rest - this.desk.names) / SPEED;
    // Comes to rest softly instead of stopping dead.
    const [over, soft] = [this.tape(t) + 0.08 - before, 0.5];
    const live = { from: over < -soft ? 0 : over > soft ? over : (over + soft) ** 2 / (4 * soft), span: room / SPEED };
    const k = this.finale(t);
    const all = { from: -0.012 * this.length, span: this.length * 1.036 };
    return { from: live.from + (all.from - live.from) * k - 0.08 * (1 - k), span: live.span + (all.span - live.span) * k };
  }

  /** Where a place on the tape is in the frame at a moment. */
  x(place: number, t: number): number {
    const { from, span } = this.view(t);
    return this.desk.names + ((place - from) / span) * (this.plan.frame.width - this.desk.names);
  }

  /**
   * How much of the deck the names of the harness and its models take up, from
   * 0 to 1: in a square frame they need all of it, at the beginning and at the
   * end.
   */
  credited(t: number): number {
    if (this.desk.wide) return 0;
    const first = this.plan.steps[0]?.step.action === "prompt" ? 1 - easeInOut(part(t, this.opening, this.opening + 0.4)) : 0;
    return Math.max(first, this.finale(t));
  }

  /** The window in the deck. It opens upwards for the ending, when there is more to say. */
  display(t: number): Box {
    const { x, y, w, h } = this.desk.display;
    const [more, wide] = [66 * this.finale(t), this.credited(t)];
    const { x: edge, w: full } = safeArea(this.plan.frame, 32);
    return { x: x + (edge - x) * wide, y: y - more, w: w + (full - w) * wide, h: h + more };
  }

  /** Pixels that a second of tape takes up. */
  scale(t: number): number {
    return (this.plan.frame.width - this.desk.names) / this.view(t).span;
  }

  /** Where the playhead is. When the tape runs back faster than the view opens, it waits at the edge. */
  headX(t: number): number {
    return Math.max(this.desk.names, this.x(this.head(t), t));
  }

  /** The first and the last place on the tape that are in the frame. */
  visible(t: number): [number, number] {
    const { from, span } = this.view(t);
    return [from, from + span];
  }

  private layClips(): void {
    const { steps, stops } = this.plan;
    const known = new Set(this.plan.files.map(({ path }) => path));
    const lay = (clip: Omit<Clip, "from" | "to">) => {
      const made = { ...clip, from: this.tape(clip.start), to: Math.max(this.tape(clip.start) + 0.02, this.tape(clip.end)) };
      this.clips.push(made);
      this.byPath.set(clip.path, [...(this.byPath.get(clip.path) ?? []), made]);
    };
    for (const { path, step: index, kind, start, end } of stops) {
      const { step, end: last } = steps[index] as CoursePlan["steps"][number];
      const common = { path, agent: step.agent, start };
      if (kind === "read") lay({ ...common, kind: "listen", end: Math.max(end, Math.min(last + 0.15, start + 0.42)), added: 0, removed: 0 });
      if (kind === "edit" && step.action === "edit") lay({ ...common, kind: "take", end, added: step.data.added, removed: step.data.removed });
      if (kind === "also") {
        const change = step.also?.find((item) => item.path === path);
        lay({ ...common, kind: "touch", end: last, added: change?.added ?? 0, removed: change?.removed ?? 0 });
      }
    }
    for (const { step, start, end } of steps) {
      for (const [agent, deeds] of Map.groupBy(step.meanwhile ?? [], (deed) => deed.agent)) {
        const each = (end - start) / deeds.length;
        for (const [nth, deed] of deeds.entries()) {
          if ((deed.action !== "read" && deed.action !== "edit") || !known.has(deed.text)) continue;
          lay({ path: deed.text, agent, start: start + nth * each, end: start + (nth + 1) * each, kind: deed.action === "read" ? "listen" : "touch", added: deed.added ?? 0, removed: deed.removed ?? 0 });
        }
      }
    }
    for (const clips of this.byPath.values()) clips.sort((a, b) => a.start - b.start);
  }

  /** Finds the takes that a failing check is about, by the same rules as the stage finds the files. */
  private findFaults(): void {
    let latest: Clip[] = [];
    const open = new Set<Clip>();
    const clear = (at: number) => {
      for (const clip of open) clip.cleared = at;
      open.clear();
    };
    for (const { step, start, end } of this.plan.steps) {
      if (step.action === "edit") {
        const take = this.byPath.get(step.data.path)?.find((clip) => clip.kind === "take" && clip.start === start);
        if (!take) continue;
        for (const clip of open) {
          if (clip.path !== take.path) continue;
          clip.cleared = end;
          clip.replaced = true;
          open.delete(clip);
        }
        latest = [take, ...latest.filter((clip) => clip.path !== take.path)].slice(0, 4);
      }
      if (step.action === "end" && step.data.ok) clear(start);
      if (step.action !== "run" || !CHECKS.includes(step.data.class)) continue;
      const at = start + (end - start) * VERDICT;
      if (step.data.ok) {
        clear(at);
        latest = [];
      } else {
        for (const clip of latest) {
          if (open.has(clip)) continue;
          clip.faulty ??= at;
          delete clip.cleared;
          open.add(clip);
        }
      }
    }
  }

  private setMarks(): void {
    for (const [index, { step, start, end }] of this.plan.steps.entries()) {
      const set = (kind: Mark["kind"], share: number, paths: string[] = []) => {
        const at = start + (end - start) * share;
        this.marks.push({ kind, at, place: this.tape(at), paths });
      };
      if (step.action === "prompt" && index > 0) set("prompt", 0.1);
      if (step.action === "search") set("search", 0.4, step.data.paths);
      if (step.action === "run") set(step.data.ok ? (CHECKS.includes(step.data.class) ? "pass" : "done") : "fail", VERDICT);
      if (step.action === "web") set("web", 0.4);
      if (step.action === "commit") set("commit", 0.5);
      if (step.action === "spawn") set("spawn", 0.5);
    }
  }

  /** All clips of a track, in order of time. */
  on(path: string): Clip[] {
    return this.byPath.get(path) ?? [];
  }

  motif(path: string): Motif {
    return this.motifs.get(path) ?? motifOf(path);
  }

  /** How loud a clip is at a place on the tape. A take grows louder with the lines that come in, and the more of them, the louder it gets. */
  loud(clip: Clip, place: number): number {
    const k = part(place, clip.from, clip.to);
    const full = clip.kind === "listen" ? 0.9 : 0.68 + 0.32 * clamp(Math.log10(1 + clip.added + clip.removed * 0.4) / 2.2);
    const grown = clip.kind === "take" ? 0.55 + 0.45 * easeInOut(k) : 1;
    // Ends are faded, as a cut in the middle of a note would click.
    const ends = Math.min(1, (place - clip.from) / 0.02, (clip.to - place) / 0.04);
    return loudness(this.motif(clip.path), place) * full * grown * clamp(ends);
  }

  /** The level of a track right now, as its meter shows it: up at once, and down slowly. */
  level(path: string, t: number): number {
    const clips = this.on(path);
    const at = this.head(t);
    let most = 0;
    for (const clip of clips) {
      if (clip.from > at || clip.to < at - 0.4 || clip.start > t) continue;
      for (let back = 0; back < 9; back++) {
        const place = at - back * 0.045;
        if (place >= clip.from && place <= clip.to) most = Math.max(most, this.loud(clip, place) * Math.exp(-back * 0.3));
      }
    }
    return most * (1 - this.halted(t));
  }

  /**
   * The level of everything together, from 0 to 1, and above it when a check
   * fails: then the needles hit the end of the scale before the tape stops.
   */
  master(t: number): number {
    let sum = 0;
    for (const path of this.byPath.keys()) sum += this.level(path, t) ** 2;
    let most = Math.min(0.74, 0.72 * Math.sqrt(sum));
    // While a command runs, the needles keep time.
    for (const { step, start, end } of this.plan.steps) {
      if (step.action === "run" && t > start && t < start + (end - start) * VERDICT) most = Math.max(most, 0.5 * Math.exp(-((t - start) % 0.25) / 0.2));
    }
    for (const { kind, at } of this.marks) {
      if (t < at) continue;
      if (kind === "fail") most = Math.max(most, 1.12 * easeOut((t - at) / 0.1) * Math.exp(-Math.max(0, t - at - 0.35) / 0.3));
      if (kind === "pass" || kind === "commit") most = Math.max(most, 0.7 * easeOut((t - at) / 0.08) * Math.exp(-(t - at) / 0.5));
      if (kind === "done" || kind === "web" || kind === "spawn") most = Math.max(most, 0.45 * easeOut((t - at) / 0.08) * Math.exp(-(t - at) / 0.35));
    }
    return most;
  }

  /** Upper and lower edge of the tracks at a moment. */
  area(t: number): { top: number; bottom: number } {
    const team = this.teams.reduce((most, { start, end, count = 0 }) => Math.max(most, easeInOut((t - start) / 0.35) * (1 - easeInOut((t - end) / 0.35)) * this.room(count)), this.plan.frame.safe.y);
    const { floor, deck } = this.desk;
    const up = this.raised(t);
    const closing = this.finale(t) * (floor - (deck - 78));
    return { top: team + HEADROOM, bottom: floor + (raisedOf(this.plan.frame, team) - floor) * up - closing * (1 - up) };
  }

  /** How far the tracks of a square frame have moved up to make room for an edit, from 0 to 1. Edits close to each other share one stretch, so that the tracks do not pump. */
  raised(t: number): number {
    if (this.desk.wide) return 0;
    return this.edits.reduce((most, span) => Math.max(most, swell(t, span, 0.3, 0.5)), 0);
  }

  /** How far a track is open at a moment: all the way for a take, and less for the rest. */
  private openness(stops: Stop[], t: number): number {
    return stops.reduce((most, { kind, start, end }) => Math.max(most, { edit: 1, read: 0.8, search: 0.6, also: 0.5 }[kind] * swell(t, { start, end }, 0.28, 0.9)), 0);
  }

  /**
   * Stacks the tracks for every moment. They share the room evenly as long as
   * that leaves enough for their names. In a crowd, those in use open up, those
   * that were used keep room for a name, and the others share what is left.
   */
  private stackTracks(): void {
    const { stops } = this.plan;
    const { wide } = this.desk;
    const mine = new Map(this.order.map(({ path }) => [path, stops.filter((stop) => stop.path === path)]));
    const born = this.order.map(({ path, created }) => (created ? (stops.find((stop) => stop.path === path)?.start ?? 0) : -1));
    // A track that is never used comes into use long after the film.
    const firsts = this.order.map(({ path }) => mine.get(path)?.[0]?.start ?? 1e6);
    // A few tracks are allowed to be tall, so that the smallest film has something to look at too.
    const tallest = (wide ? 84 : 70) + 110 / Math.max(1, this.order.length);
    const size = this.slots.size;
    for (let index = 0; index < this.frames; index++) {
      const t = index / RATE;
      const { top, bottom } = this.area(t);
      const rewound = this.finale(t);
      const here = this.order.map((_, at) => ((born[at] as number) < 0 ? 1 : easeInOut(part(t, (born[at] as number) - 0.05, (born[at] as number) + 0.45))));
      const asked = this.order.map(({ path }, at) => this.openness(mine.get(path) ?? [], t) * (here[at] as number) * (1 - rewound));
      // The less room there is, the more of it goes to the track that is recorded.
      const tight = clamp((asked.reduce((sum, item) => sum + item, 0) * (wide ? 74 : 56)) / (0.5 * (bottom - top)) - 1);
      const open = asked.map((item) => item ** (1 + 2.5 * tight));
      const known = this.order.map((_, at) => easeInOut(part(t, (firsts[at] as number) - 0.28, (firsts[at] as number) + 0.1)) * ((here[at] as number) - (open[at] as number)));
      const total = (list: number[]) => list.reduce((sum, item) => sum + item, 0);
      const [count, opened, kept] = [Math.max(0.001, total(here)), total(open), total(known)];
      let nth = 0;
      const labels = this.folders.map(({ tracks }) => {
        const range = [nth, (nth += tracks.length)] as const;
        const busy = Math.max(...known.slice(...range), ...open.slice(...range));
        const least = clamp((bottom - top) / this.folders.length / 3.4, 3, 12);
        const spare = clamp((bottom - top - count * (wide ? 36 : 30)) / this.folders.length, least, 26);
        return Math.max(...here.slice(...range)) * (spare + (Math.max(spare, clamp(least * 1.65, 13, 20)) - spare) * busy);
      });
      const room = bottom - top - total(labels);
      const even = Math.min(room / count, tallest);
      let focus = clamp(even * 1.35, wide ? 74 : 56, Math.max(even, wide ? 124 : 100));
      // Many tracks in use at once share at most this much, so that the rest stays in sight.
      if (focus * opened > room * 0.6) focus = Math.max(even, (room * 0.6) / opened);
      const rest = Math.max(0, room - focus * opened);
      let [thin, mid] = [rest / Math.max(0.001, count - opened), NAMED];
      if (thin >= NAMED) mid = thin = Math.min(thin, even);
      else {
        thin = (rest - NAMED * kept) / Math.max(0.001, count - opened - kept);
        if (thin < THIN) [thin, mid] = [THIN, clamp((rest - THIN * (count - opened - kept)) / Math.max(0.001, kept), THIN, NAMED)];
      }
      const quiet = open.map((item, at) => (known[at] as number) * mid + Math.max(0, (here[at] as number) - item - (known[at] as number)) * thin);
      // Next to code there may be no room for all that. Then everything that is not in use shrinks.
      const [fixed, loose] = [focus * opened, total(quiet) + total(labels)];
      const squeeze = Math.min(1, Math.max(0, bottom - top - fixed) / Math.max(0.001, loose));
      const heights = open.map((item, at) => item * focus + (quiet[at] as number) * squeeze);
      const used = total(heights) + total(labels) * squeeze;
      let y = top + Math.max(0, bottom - top - used) * 0.4;
      let track = 0;
      for (const [at, { tracks }] of this.folders.entries()) {
        const label = (labels[at] as number) * squeeze;
        this.set(index, this.order.length + at, size, y, label);
        y += label;
        for (let step = 0; step < tracks.length; step++, track++) {
          this.set(index, track, size, y, heights[track] as number);
          y += heights[track] as number;
        }
      }
    }
  }

  private set(index: number, slot: number, size: number, y: number, h: number): void {
    this.rows[(index * size + slot) * 2] = y;
    this.rows[(index * size + slot) * 2 + 1] = h;
  }

  private row(key: string, t: number): Box {
    const size = this.slots.size;
    const slot = this.slots.get(key) ?? 0;
    const at = clamp(t * RATE, 0, this.frames - 1.001);
    const read = (index: number, side: number) => this.rows[((Math.floor(at) + index) * size + slot) * 2 + side] as number;
    const k = at % 1;
    return { x: 0, y: read(0, 0) + (read(1, 0) - read(0, 0)) * k, w: this.plan.frame.width, h: read(0, 1) + (read(1, 1) - read(0, 1)) * k };
  }

  /** The track of a file, across the whole frame. */
  lane(path: string, t: number): Box {
    return this.row(path, t);
  }

  /** The line with the name of a folder, above its tracks. */
  label(folder: Folder, t: number): Box {
    return this.row(`${folder.dir}/`, t);
  }

  /** What an agent does during the film, as places for its handle. */
  private callsOf(id: string): Call[] {
    const { steps, stops } = this.plan;
    const calls: Call[] = [];
    for (const [index, { step, start, end }] of steps.entries()) {
      if (step.agent === id) {
        for (const stop of stops) if (stop.step === index && (stop.kind === "read" || stop.kind === "edit")) calls.push({ from: stop.start, to: stop.end, goal: { path: stop.path } });
        if (step.action === "search") calls.push({ from: start, to: end, goal: "sweep" });
        if (step.action === "run" || step.action === "commit") calls.push({ from: start, to: end, goal: "deck" });
        if (step.action === "web") calls.push({ from: start, to: end, goal: "ruler" });
      }
    }
    for (const clip of this.clips) if (clip.agent === id && !calls.some(({ from, to }) => clip.start < to && from < clip.end)) calls.push({ from: clip.start, to: clip.end, goal: { path: clip.path } });
    return calls.sort((a, b) => a.from - b.from);
  }

  /** Works out the height of every handle ahead of time: a spring that follows its agent from track to track. */
  private moveHandles(): void {
    // Those who start together wait side by side.
    const teams = this.plan.steps.flatMap(({ step }) => (step.action === "spawn" ? [step.data.agents.map(({ id }) => id)] : []));
    for (const id of ["main", ...teams.flat()]) {
      const calls = this.callsOf(id);
      const team = teams.find((ids) => ids.includes(id)) ?? [];
      const own = team.indexOf(id);
      const goal = (t: number): number => {
        const { top, bottom } = this.area(t);
        const rest = top + (bottom - top) * (own < 0 ? 0.5 : (own + 0.5) / team.length);
        if (t > this.ending) {
          const clip = this.clips.findLast((item) => item.agent === "main" && item.from <= this.head(t));
          return clip ? this.middle(clip.path, t) : rest;
        }
        const call = calls.findLast(({ from }) => from <= t);
        if (!call || (own >= 0 && call === calls.at(-1) && t > call.to + 0.3)) return rest;
        if (call.goal === "sweep") return top + (bottom - top) * part(t, call.from + (call.to - call.from) * 0.15, call.to - (call.to - call.from) * 0.15);
        // Helpers stay above the main handle, which is often down there too.
        if (call.goal === "deck") return own < 0 ? bottom - 24 : bottom - 62 - 30 * (own % 3);
        if (call.goal === "ruler") return top + 4;
        return this.middle(call.goal.path, t);
      };
      const path = new Float32Array(this.frames);
      let [y, speed] = [goal(0), 0];
      for (let index = 0; index < this.frames; index++) {
        const t = index / RATE;
        const stiff = t > this.ending ? 7 : 15;
        for (let half = 0; half < 2; half++) {
          speed += (stiff * stiff * (goal(Math.min(t + 0.07, this.plan.duration)) - y) - 2 * stiff * speed) / (RATE * 2);
          y += speed / (RATE * 2);
        }
        path[index] = y;
      }
      this.handles.set(id, path);
    }
  }

  private middle(path: string, t: number): number {
    const { y, h } = this.lane(path, t);
    return y + h / 2;
  }

  agent(id: string, t: number): Point {
    const path = this.handles.get(id) ?? (this.handles.get("main") as Float32Array);
    const at = clamp(t * RATE, 0, this.frames - 1.001);
    const [a, b] = [path[Math.floor(at)] as number, path[Math.floor(at) + 1] as number];
    // The tracks may move up faster than a handle can follow.
    const { top, bottom } = this.area(t);
    return { x: this.headX(Math.max(0, t)), y: clamp(a + (b - a) * (at % 1), top, bottom) };
  }

  /** What other packs take for the file: the name of its track, which never leaves the frame. */
  place(file: FileInfo, t: number): Box {
    return { ...this.lane(file.path, t), w: this.desk.names };
  }

  camera(): Point & { zoom: number } {
    const { width, height } = this.plan.frame;
    return { x: width / 2, y: height / 2, zoom: 1 };
  }
}
