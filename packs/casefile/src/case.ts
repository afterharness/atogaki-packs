import { clamp, easeInOut, easeOut, part, phaseShares, pulse, stripRoom, type Box, type Course, type CoursePlan, type FileInfo, type Point } from "@atogaki/stage";
import { arrange, heightOf, PIN, type Layout, type Spot } from "./layout.js";

/** Share of a prompt after which it has been read, and goes up on the board. */
export const READ = 0.66;

/** Share of it at which it hangs there, and the world goes on drawing it. */
export const FILED = 0.94;

/** Share of the turning point at which the string that had snapped is tied and tight. */
export const TIED = 0.42;

/** Seconds that exploring has to last for the lamp to become a beam. */
const SEARCH = 2;

/** The share of its reach that the lamp loses as a beam: on sheets, which it is close to already, and with the whole board in view. */
const CLOSE = 0.4;
const WIDE = 0.56;

/** How far apart the paths of the camera and the lamp are worked out, per second. */
const RATE = 60;

/** Strings of one agent that stay fully visible, and how many more it takes until an old one is gone. */
const KEPT = 7;
const FADING = 9;

/** A string that an agent leaves between two pins. */
export interface Thread {
  agent: string;
  from: Point;
  to: Point;
  /** Paths of the files at both ends. The prompt has an empty one. */
  ends: [string, string];
  /** When the agent sets out with it, and when it is fixed. */
  start: number;
  end: number;
}

/** One way of an agent from pin to pin. */
interface Trip {
  start: number;
  end: number;
  from: Point;
  to: Point;
  path: string;
}

/** A string that snapped when something failed, and hangs loose until it is tied again. */
export interface Break {
  thread: Thread;
  at: number;
  mended: number;
}

/** What the camera and the lamp are aimed at, in world units. */
interface Aim extends Point {
  zoom: number;
  lampX: number;
  lampY: number;
  reach: number;
  /** From 0 to 1, how much of a beam with an edge its light is. */
  beam: number;
}

const pinOf = (box: Box): Point => ({ x: box.x + box.w / 2, y: box.y + PIN });

/**
 * The course of a case, planned as a whole: where everything hangs, which
 * strings the agents leave from pin to pin, and where the lamp and the camera
 * point. After that, every moment can be read from it on its own.
 */
export class Case implements Course {
  readonly layout: Layout;
  /** Every string of the film, in the order in which they are fixed. */
  readonly threads: Thread[] = [];
  /** The strings that snap, one for every failure as long as there are any left. */
  readonly breaks: Break[] = [];
  /** When commands that failed or passed told so. */
  readonly verdicts: { at: number; ok: boolean }[];
  /** When the first prompt is over. */
  readonly opening: number;
  /** When each prompt was pinned to the board. */
  readonly filed: number[];
  private readonly trips = new Map<string, Trip[]>();
  private readonly helpers: string[] = [];
  private readonly view: Aim[] = [];
  private readonly hidden: boolean;

  constructor(private readonly plan: CoursePlan) {
    const { steps, files, frame, rng } = plan;
    this.layout = arrange(files, frame, rng);
    const first = steps[0];
    this.opening = first?.step.action === "prompt" ? first.end : 0;
    this.filed = steps.flatMap(({ step, start, end }) => (step.action === "prompt" ? [start + (end - start) * FILED] : []));
    this.hidden = files.some(({ path }) => path.includes("█"));
    this.verdicts = steps.flatMap(({ step, start, end }) => (step.action === "run" ? [{ at: start + (end - start) * 0.45, ok: step.data.ok }] : []));
    this.travel();
    this.snap();
    this.film();
  }

  /** The sheet of a file. */
  spot(path: string): Spot {
    return this.layout.spots.get(path) ?? this.layout.note;
  }

  /** Everything that sends an agent somewhere, in order of time. An empty path is the prompt. */
  private errands(): { agent: string; start: number; end: number; path: string }[] {
    const { steps, stops } = this.plan;
    for (const { step } of steps) if (step.action === "spawn") for (const { id } of step.data.agents) this.helpers.push(id);
    const known = (id: string) => (this.helpers.includes(id) ? id : "main");
    const all: { agent: string; start: number; end: number; path: string }[] = [];
    const births = new Map(stops.filter(({ kind }) => kind === "edit" || kind === "also").toReversed().map(({ path, start }) => [path, start]));
    const created = new Set(this.plan.files.filter((file) => file.created).map(({ path }) => path));
    for (const { path, step, kind, start, end } of stops) {
      // Nobody can go to a sheet that does not hang there yet.
      if (created.has(path) && start < (births.get(path) ?? 0)) continue;
      if (kind === "read" || kind === "edit") all.push({ agent: known((steps[step] as CoursePlan["steps"][number]).step.agent), start, end, path });
    }
    const own = steps.map(({ step, start, end }) => ({ agent: known(step.agent), start, end }));
    for (const { step, start, end } of steps) {
      for (const [agent, deeds] of Map.groupBy(step.meanwhile ?? [], (deed) => deed.agent)) {
        const each = (end - start) / deeds.length;
        for (const [nth, { action, text }] of deeds.entries()) {
          const at = { start: start + nth * each, end: start + (nth + 1) * each };
          const busy = own.some((slot) => slot.agent === agent && at.start < slot.end && slot.start < at.end);
          if (this.helpers.includes(agent) && !busy && (action === "read" || action === "edit") && this.layout.spots.has(text)) all.push({ agent, ...at, path: text });
        }
      }
      if (step.action === "end" && known(step.agent) === "main") all.push({ agent: "main", start, end, path: "" });
    }
    return all.sort((a, b) => a.start - b.start);
  }

  /** Plans all trips, and the strings that they leave. A way that was gone before gets no second string. */
  private travel(): void {
    const known = new Set<string>();
    const at = new Map<string, { point: Point; path: string }>([["main", { point: pinOf(this.layout.note), path: "" }]]);
    for (const { agent, start, end, path } of this.errands()) {
      const from = at.get(agent) ?? (at.get("main") as { point: Point; path: string });
      const to = pinOf(this.spot(path));
      at.set(agent, { point: to, path });
      if (from.path === path) continue;
      const arrive = start + Math.min(0.5, (end - start) * 0.55);
      this.trips.set(agent, [...(this.trips.get(agent) ?? []), { start, end: arrive, from: from.point, to, path }]);
      const key = [agent, ...[from.path, path].sort()].join("\n");
      if (known.has(key)) continue;
      known.add(key);
      this.threads.push({ agent, from: from.point, to, ends: [from.path, path], start, end: arrive });
    }
  }

  /**
   * Finds the string that each failure snaps: the last one to the file that was
   * changed before it, as that is where the trouble is. It is tied again at the
   * turning point of the film, or else by the next command that passes, or at
   * the latest when the case is solved.
   */
  private snap(): void {
    for (const { at, ok } of this.verdicts) {
      if (ok) continue;
      const edit = this.plan.steps.findLast(({ step, start }) => step.action === "edit" && start < at)?.step;
      const culprit = edit?.action === "edit" ? edit.data.path : "";
      const free = this.threads.filter((thread) => thread.end < at && thread.agent === "main" && !this.breaks.some((item) => item.thread === thread));
      const thread = free.findLast(({ ends }) => ends.includes(culprit)) ?? free.at(-1);
      const turn = this.plan.steps.find(({ step, start }) => step.spotlight && start > at);
      const pass = this.verdicts.find((item) => item.ok && item.at > at);
      const solved = this.plan.steps.find(({ step }) => step.action === "end" && step.data.ok);
      const mended = Math.min(turn ? turn.start + (turn.end - turn.start) * TIED : Infinity, pass?.at ?? Infinity, solved ? solved.start + 0.2 : Infinity);
      if (thread) this.breaks.push({ thread, at, mended });
    }
  }

  /** How much of a string is left at a moment, as its agent's newer ones take its place. */
  strength(thread: Thread, t: number): number {
    let newer = 0;
    for (const other of this.threads) if (other.agent === thread.agent && other.end > thread.end) newer += part(t, other.start, other.end);
    const [kept, fading] = thread.agent === "main" ? [KEPT, FADING] : [2, 3];
    return 1 - 0.8 * part(newer, kept, kept + fading) - 0.2 * part(newer, kept + fading, kept + fading + 1);
  }

  /** When a subagent has nothing left to do. */
  private until(id: string): number {
    return Math.max(0, ...this.plan.steps.flatMap(({ step, end }) => (step.agent === id || step.meanwhile?.some((deed) => deed.agent === id) || (step.action === "spawn" && step.data.agents.some((agent) => agent.id === id)) ? [end] : [])));
  }

  /** The trip that an agent is on at a moment, or made last. */
  trip(id: string, t: number): Trip | undefined {
    return this.trips.get(id)?.findLast((trip) => trip.start <= t);
  }

  /** How far an agent's pin is off the board, from 0 to 1: it is pulled out, carried over, and pushed in. */
  lift(id: string, t: number): number {
    const trip = this.trip(id, t);
    return trip ? pulse(part(t, trip.start, trip.end)) ** 0.6 : 0;
  }

  agent(id: string, t: number): Point {
    const nth = this.helpers.indexOf(id);
    if (nth < 0) return this.carried("main", t, { x: 0, y: 0 });
    // Helpers stand around the main pin, and beside the pin of a file, so that none covers another.
    const turn = (nth / Math.max(3, this.helpers.length)) * Math.PI * 2 - 0.6;
    const beside = { x: Math.cos(turn) * 17, y: Math.sin(turn) * 9 + 6 };
    const main = this.agent("main", t);
    const around = { x: main.x + Math.cos(turn) * 30, y: main.y + Math.sin(turn) * 24 + 6 };
    const until = this.until(id);
    const blend = (a: Point, b: Point, k: number) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
    const trip = this.trip(id, t);
    const first = this.trips.get(id)?.[0];
    const here = !trip ? around : trip === first ? blend(around, { x: trip.to.x + beside.x, y: trip.to.y + beside.y }, easeInOut(part(t, trip.start, trip.end))) : this.carried(id, t, beside);
    return blend(here, main, easeInOut(part(t, until, until + 0.45)));
  }

  /** Where a pin is on its way, with what it is off the middle. */
  private carried(id: string, t: number, off: Point): Point {
    const trip = this.trip(id, t);
    if (!trip) return pinOf(this.layout.note);
    const k = easeInOut(part(t, trip.start, trip.end));
    return { x: trip.from.x + (trip.to.x - trip.from.x) * k + off.x, y: trip.from.y + (trip.to.y - trip.from.y) * k + off.y };
  }

  place(file: FileInfo): Box {
    const { x, y, w, h } = this.spot(file.path);
    return { x, y, w, h };
  }

  private at(t: number): Aim {
    const at = clamp(t * RATE, 0, this.view.length - 1.001);
    const [a, b] = [this.view[Math.floor(at)], this.view[Math.floor(at) + 1]] as [Aim, Aim];
    const k = at % 1;
    return Object.fromEntries(Object.keys(a).map((key) => [key, a[key as "x"] + (b[key as "x"] - a[key as "x"]) * k])) as unknown as Aim;
  }

  camera(t: number): Point & { zoom: number } {
    const { x, y, zoom } = this.at(t);
    return { x, y, zoom };
  }

  /**
   * The lamp at a moment: where it points, how far its light reaches, how
   * strong it is, and how much of a beam. It is turned on once the first prompt hangs on the board,
   * and dips a single time when something fails.
   */
  lamp(t: number): Point & { reach: number; power: number; beam: number } {
    const { lampX, lampY, reach, beam } = this.at(t);
    const on = this.opening > 0 ? 0.3 + 0.7 * easeOut(part(t, this.opening * READ, this.opening * (READ + 0.14))) : 1;
    const failure = this.verdicts.findLast((item) => item.at <= t && !item.ok);
    const since = failure ? t - failure.at : 9;
    const dip = 0.62 * part(since, 0, 0.1) * (1 - easeInOut(part(since, 0.16, 0.5)));
    return { x: lampX, y: lampY, reach, power: on * (1 - dip), beam: clamp(beam) };
  }

  /** Pixels that the overview of several subagents takes up at the top of the safe part. */
  private inset(t: number): number {
    let count = 0;
    for (const { step, start, end } of this.plan.steps) {
      if (step.action !== "spawn" || t < (start + end) / 2) continue;
      if (t < Math.max(...step.data.agents.map(({ id }) => this.until(id))) + 0.5) count += step.data.agents.length;
    }
    return count > 1 ? stripRoom(this.plan.frame, count) - this.plan.frame.safe.y : 0;
  }

  /**
   * How far the lamp is still a beam that looks for something, from 0 to 1.
   * That is over with the first lasting change, as by then it is known where
   * the trouble is. A team needs light everywhere.
   */
  private seeking(t: number): number {
    return this.inset(t) > 0 ? 0 : phaseShares({ steps: this.plan.steps, t }, { least: SEARCH, fade: 0.5 }).explore;
  }

  /**
   * What the camera and the lamp should point at. While the agent explores,
   * the lamp is a narrow beam. It sways a little around the sheets that are
   * read, and in a search it wanders over the board until there are matches,
   * and then goes from one to the next.
   */
  private aim(t: number): Aim {
    const aim = this.sight(t);
    const seeking = this.seeking(t);
    if (seeking <= 0) return aim;
    const now = this.plan.stops.filter(({ kind, start, end }) => kind !== "also" && start <= t && t < end).at(-1);
    const found = now?.kind === "search" ? this.spot(now.path) : undefined;
    const [x, y] = found ? [found.x + found.w / 2, found.y + found.h / 2] : [aim.lampX, aim.lampY];
    const reach = aim.reach * (1 - (now && !found ? CLOSE : WIDE) * seeking);
    const far = seeking * reach * (now ? 0.1 : 0.5);
    return {
      ...aim, beam: seeking, reach,
      lampX: aim.lampX + (x - aim.lampX) * seeking + far * Math.sin(t * 1.9),
      lampY: aim.lampY + (y - aim.lampY) * seeking + far * 0.6 * Math.sin(t * 2.7 + 0.8),
    };
  }

  /** What they point at when nobody is looking for anything. */
  private sight(t: number): Aim {
    const { frame, steps, stops } = this.plan;
    const { width, height, safe } = frame;
    const { board, view } = this.layout;
    const isWide = width > height;
    const inset = this.inset(t);
    const active = steps.flatMap((slot, index) => (slot.start <= t && t < slot.end ? [{ ...slot, index }] : []));
    const visits = stops.filter((stop) => (stop.kind === "read" || stop.kind === "edit") && stop.end > t && active.some((slot) => slot.index === stop.step));
    // While a team is at work the view stays as it is, as there is something to see everywhere.
    if (visits.length === 0 || inset > 0) {
      const zoom = view.zoom * (1 - (inset * 0.86) / safe.h);
      return { x: view.x, y: view.y - inset / 2 / zoom, zoom, lampX: view.x, lampY: view.y - height * 0.04 / zoom, reach: Math.hypot(width, height) * 0.56 / zoom, beam: 0 };
    }
    const spots = [...new Set(visits.slice(0, active.length > 1 ? 4 : 2).map((stop) => stop.path))].map((path) => this.spot(path));
    const [left, right] = [Math.min(...spots.map((spot) => spot.x)), Math.max(...spots.map((spot) => spot.x + spot.w))];
    const [up, down] = [Math.min(...spots.map((spot) => spot.y)), Math.max(...spots.map((spot) => spot.y + spot.h))];
    const box = { x: (left + right) / 2, y: (up + down) / 2, w: right - left, h: down - up };
    const edits = active.filter(({ step }) => step.action === "edit");
    const close = edits.some(({ step }) => step.spotlight) ? 1.7 : edits.length > 0 ? 1.5 : 1.28;
    const fit = Math.min((width * 0.62) / (box.w + 140), ((safe.h - inset) * 0.66) / (box.h + 90));
    const zoom = Math.max(view.zoom * (1 - (inset * 0.86) / safe.h), Math.min(close, fit));
    const code = edits.length === 1 && !this.hidden && edits[0]?.step.action === "edit" && edits[0].step.data.lines.length > 0;
    // The code goes beside the sheet, or below it in a square or upright frame, so the sheet makes room.
    const middle = [...this.layout.spots.values()].reduce((sum, spot) => sum + spot.x + spot.w / 2, 0) / this.layout.spots.size;
    const aside = code && isWide ? ((box.x > middle ? -1 : 1) * width * 0.19) / zoom : 0;
    const above = code && !isWide ? (width < height ? height / 2 - safe.y - inset - (safe.h - inset) * 0.27 : height * 0.23) / zoom : 0;
    // The view keeps to the board, as there is only a wall beyond it.
    const lower = height / 2 - safe.y - safe.h / 2;
    const half = { w: width / 2 / zoom, h: height / 2 / zoom };
    const keep = (value: number, from: number, size: number, reach: number) => (reach * 2 > size + 2 * EDGE ? from + size / 2 : clamp(value, from - EDGE + reach, from + size + EDGE - reach));
    const kept = keep(box.x + aside, board.x, board.w, half.w);
    // Only when that leaves no room for the code does it go a little further.
    const free = half.w - Math.sign(aside) * (box.x - kept) - box.w / 2;
    const lacking = aside ? clamp((width * 0.36 + 150) / zoom - free, 0, 130) * Math.sign(aside) : 0;
    return {
      x: kept + lacking,
      y: above ? box.y + above : keep(box.y + lower / zoom, board.y, board.h, half.h) - inset / 2 / zoom,
      zoom,
      lampX: box.x, lampY: box.y, reach: (height * 0.5) / zoom + Math.max(box.w, box.h) * 0.5, beam: 0,
    };
  }

  /** Works out the ways of the camera and the lamp: springs that follow what is going on, and look a little ahead. */
  private film(): void {
    const state = this.aim(0);
    const speed = Object.fromEntries(Object.keys(state).map((key) => [key, 0])) as unknown as Aim;
    // The lamp is quicker than the camera, so that the eye is led to where the view goes next.
    const stiff: Aim = { x: 6.2, y: 6.2, zoom: 4.6, lampX: 9, lampY: 9, reach: 5, beam: 5 };
    for (let at = 0; at <= Math.ceil((this.plan.duration + 1) * RATE) + 1; at++) {
      const goal = this.aim(Math.min(this.plan.duration - 0.01, at / RATE + 0.12));
      for (const key of Object.keys(stiff) as (keyof Aim)[]) {
        speed[key] += (stiff[key] ** 2 * (goal[key] - state[key]) - 2 * stiff[key] * speed[key]) / RATE;
        state[key] += speed[key] / RATE;
      }
      this.view.push({ ...state });
    }
  }
}

/** World units beyond the edge of the cork that may come into view, which is the frame of the board. */
const EDGE = 18;

/** The space that a file's sheet takes up at a number of lines. It hangs from its pin, and grows down. */
export const sheetBox = (place: Box, lines: number, kind: Spot["kind"]): Box => ({ ...place, h: heightOf(kind, lines) });
