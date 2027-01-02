import { clamp, easeInOut, easeOut, part, safeBottom, stripRoom, type Box, type Course, type CoursePlan, type FileInfo, type Frame, type Point } from "@atogaki/stage";
import { NORTH, TURN, along, longOf, spot, turnTo, type Dial, type Polar, type Way } from "./dial.js";
import { CHANNEL, layOut, spread, type Floor, type Plate } from "./plan.js";

/** Share of the opening prompt after which it has been read, and makes way for the vault. */
export const ASKED = 0.82;

/** Share of a command after which its outcome is known, as the stage has it. */
export const VERDICT = 0.45;

/** Seconds that the bars take to line up, and to close, and that an alarm takes to go off. */
const [LINING, CLOSING, CALMING] = [0.5, 0.35, 0.2];

/** How close the bars come to lining up by themselves while a result is waited for, and the longest time that takes. */
const ALMOST = 0.6;
const CREEPING = 1.6;

/** How far a bar turns when it clicks on by one notch. */
const NOTCH = TURN / 40;

/** How fast an agent goes over the pins of a plate, in units per second. */
const FEEL = 300;

/** How often the camera's path is worked out, per second. */
const RATE = 60;

const CHECKS = ["test", "build", "lint"];

/** A place where an agent stands: in one of the lanes, or beyond them at a distance of its own. */
interface Stand extends Polar {
  lane: number;
}

/** One way of an agent, and what it does when it is there: it feels its way along the plate. */
interface Trip {
  start: number;
  arrive: number;
  until: number;
  way: Way;
  lane: number;
  sweep: number;
}

/** Something that the vault remembers on its scale, at the time it happened. */
export interface Mark {
  at: number;
  kind: "pass" | "fail" | "commit";
}

/** The line that a failure sends from the rim to whoever caused it. */
export interface Trace {
  at: number;
  /** When it has caught up with them. */
  caught: number;
  /** When it is cleared: by the next pass, or never. */
  until: number;
  way: Way;
}

/** What the vault is told when a command ends: whether its bars line up, and whether it is locked down. */
interface Turn {
  at: number;
  open: number;
  alarm: number;
}

/** Whether a step has code to read, which the vault has to make room for. In abstract mode there is none. */
const hasCode = (step: CoursePlan["steps"][number]["step"]): boolean => step.action === "edit" && step.data.lines.length > 0 && !step.data.path.includes("█");

/** Where the code begins in a square or upright frame, below the vault and whatever is at the top. An upright one has room for both. */
export const boardTop = ({ width, height }: Frame, inset: number): number => (width < height ? inset + 540 : Math.max(566, inset + 330));

const center: Dial = { x: 0, y: 0, zoom: 1 };

/**
 * The vault of a film, planned as a whole: how agents get from plate to plate,
 * when the bars line up and when they close, and where the camera is. After
 * that, every moment can be read from it on its own.
 *
 * Plates never move. What turns are the bars between the rings, which have one
 * gap each. A passing check brings all gaps in line with the channel, so that
 * there is a straight way to the core, and it stays open until a check fails.
 */
export class Vault implements Course {
  readonly floor: Floor;
  /** When the opening is over and the whole vault is there. */
  readonly opening: number;
  readonly marks: Mark[] = [];
  readonly traces: Trace[] = [];
  /** Whether the film opens with a prompt, which the vault waits for. */
  private readonly asked: boolean;
  private readonly turns: Turn[] = [];
  /** When the agent sees whether its work holds, each up to the moment at which that is known. */
  private readonly trials: { start: number; end: number }[] = [];
  private readonly trips = new Map<string, Trip[]>();
  /** Where each subagent comes in, as a direction. */
  private readonly doors = new Map<string, number>();
  private readonly loose: number[];
  /** Radii of all lanes, the way around the rim included. */
  private readonly lanes: number[];
  private readonly view: (Point & { zoom: number })[] = [];

  constructor(private readonly plan: CoursePlan) {
    const { steps, files, frame, rng } = plan;
    const first = steps[0];
    this.asked = first?.step.action === "prompt";
    this.opening = first && this.asked ? first.end : 0.7;
    this.floor = layOut(files, frame, rng);
    this.lanes = [...this.floor.lanes, this.floor.size + 20];
    this.loose = this.floor.locks.map((_, index) => (index % 2 ? -1 : 1) * rng.between(0.22, 0.86) * Math.PI);
    for (const { step } of steps) {
      if (step.action !== "spawn") continue;
      const { agents } = step.data;
      for (const [index, { id }] of agents.entries()) this.doors.set(id, NORTH + (TURN * (index + 0.5)) / agents.length);
    }
    this.travel();
    this.judge();
    this.film();
  }

  /** Works out from the commands when the vault is open and when it is locked down. */
  private judge(): void {
    const { steps, duration } = this.plan;
    let now = { open: 0, alarm: 0 };
    for (const { step, start, end } of steps) {
      if (step.action === "commit") this.marks.push({ at: start + (end - start) * 0.7, kind: "commit" });
      if (step.action === "end") this.turns.push({ at: start + (end - start) * 0.1, open: Number(step.data.ok), alarm: Number(!step.data.ok) });
      if (step.action !== "run") continue;
      const at = start + (end - start) * VERDICT;
      const lasts = CHECKS.includes(step.data.class);
      if (!step.data.ok) {
        const pass = steps.find((slot) => slot.start >= end - 0.01 && ((slot.step.action === "run" && slot.step.data.ok && CHECKS.includes(slot.step.data.class)) || (slot.step.action === "end" && slot.step.data.ok)));
        const until = !lasts ? end + 0.3 : pass ? pass.start + (pass.end - pass.start) * (pass.step.action === "run" ? VERDICT : 0.1) : duration + 1;
        this.traces.push({ at, caught: start + (end - start) * 0.82, until, way: this.hunt(step.agent, at) });
        this.turns.push({ at, open: 0, alarm: 1 });
        // Only a check says something about the work. Any other failure is over with its step.
        if (!lasts) this.turns.push({ at: end + 0.3, ...now });
      } else if (lasts) this.turns.push({ at, open: 1, alarm: 0 });
      if (lasts) now = { open: Number(step.data.ok), alarm: Number(!step.data.ok) };
      if (lasts || !step.data.ok) this.marks.push({ at, kind: step.data.ok ? "pass" : "fail" });
    }
    this.turns.sort((a, b) => a.at - b.at);
    for (const { step, start, end } of steps) {
      if (step.phase !== "verify") continue;
      const isRun = step.action === "run";
      const last = this.trials.at(-1);
      const until = isRun ? start + (end - start) * VERDICT : end;
      // Writing a test and running it is one trial, and the next run is another.
      if (last && Math.abs(last.end - start) < 0.01) last.end = until;
      else this.trials.push({ start, end: until });
    }
  }

  private state(key: "open" | "alarm", t: number): number {
    let [value, goal, since] = [0, 0, 0];
    const reach = (at: number) => value + (goal - value) * easeInOut((at - since) / (key === "open" && goal > value ? LINING : key === "alarm" && goal < value ? CALMING : CLOSING));
    for (const turn of this.turns) {
      if (turn.at > t) break;
      [value, goal, since] = [reach(turn.at), turn[key], turn.at];
    }
    return reach(t);
  }

  /** How far the way to the core is open, from 0 to 1. */
  open = (t: number): number => this.state("open", t);

  /**
   * How far the bars have crept towards the open way while the agent checks its
   * work, from 0 to 1. They never get there on their own: the result either
   * lines them up or lets go of them.
   */
  private tried(t: number): number {
    return this.trials.reduce((most, { start, end }) => Math.max(most, ALMOST * easeInOut((t - start) / Math.min(CREEPING, end - start + 0.1)) * (1 - easeInOut((t - end) / CLOSING))), 0);
  }

  /** How far the vault is locked down, from 0 to 1. */
  alarm = (t: number): number => this.state("alarm", t);

  /** How much of the vault is there in the opening, from 0 to 1. */
  risen(t: number): number {
    const from = this.asked ? this.opening * ASKED : -0.4;
    return part(t, from, Math.max(from + 0.5, this.opening + 0.35));
  }

  /** The gap of a bar: where it is, and half its width, both as angles. */
  gap(lock: number, t: number): { a: number; half: number } {
    const { locks } = this.floor;
    const clicks = this.plan.steps.reduce((sum, { start }, index) => {
      if (index % locks.length !== lock || start > t) return sum;
      return sum + (Math.floor(index / locks.length) % 2 ? -1 : 1) * easeOut((t - start) / 0.3);
    }, 0);
    // The outermost bar goes first, and the others follow it in.
    const late = t - lock * 0.035;
    const open = 1 - (1 - this.open(late)) * (1 - this.tried(late));
    const winding = (1 - easeOut(this.risen(t))) * (lock % 2 ? 1.6 : -1.6);
    const off = (this.loose[lock] as number) + clicks * NOTCH + winding;
    return { a: NORTH + off * (1 - open), half: spread(CHANNEL, locks[lock] as number) * (1 - this.alarm(t)) };
  }

  /** The shortest way along the lanes, and through the cuts of the rings between them. */
  private route(from: Stand, to: Stand): Way {
    const { cuts, rings, lanes } = this.floor;
    const step = Math.sign(to.lane - from.lane);
    // Beyond the lanes there is only the rim, which everybody goes around at a distance of their own.
    const [start, last] = [from, to].map((stand) => (stand.lane === lanes.length ? stand.r : (lanes[stand.lane] as number))) as [number, number];
    let ways: { cost: number; turns: number[]; a: number }[] = [{ cost: 0, turns: [], a: from.a }];
    for (let lane = from.lane; lane !== to.lane; lane += step) {
      const ring = step > 0 ? lane : lane - 1;
      // The scale around the vault can be crossed anywhere.
      const doors = ring < rings.length ? (cuts[ring] as number[]) : [step > 0 ? to.a : from.a];
      const r = lane === from.lane ? start : (this.lanes[lane] as number);
      ways = doors.map((door) =>
        ways.reduce<(typeof ways)[number]>((best, way) => {
          const turn = turnTo(way.a, door);
          const cost = way.cost + Math.abs(turn) * r;
          return cost < best.cost ? { cost, turns: [...way.turns, turn], a: door } : best;
        }, { cost: Infinity, turns: [], a: door }),
      );
    }
    const best = ways.reduce((a, b) => (a.cost + Math.abs(turnTo(a.a, to.a)) * last <= b.cost + Math.abs(turnTo(b.a, to.a)) * last ? a : b));
    const way: Way = [{ r: from.r, a: from.a }];
    let [a, lane] = [from.a, from.lane];
    const go = (r: number, next: number) => {
      const here = way.at(-1) as Polar;
      if (Math.abs(here.r - r) > 0.01) way.push({ r, a: here.a });
      if (Math.abs(here.a - next) > 0.0001) way.push({ r, a: next });
    };
    for (const turn of best.turns) {
      go(lane === from.lane ? start : (this.lanes[lane] as number), (a += turn));
      lane += step;
    }
    go(last, a + turnTo(a, to.a));
    if (Math.abs(to.r - last) > 0.01) way.push({ r: to.r, a: (way.at(-1) as Polar).a });
    return way.length > 1 ? way : [...way, { ...(way[0] as Polar) }];
  }

  /** The way from a point of the rim to the plate of a file, for what comes in from outside. */
  wayIn(path: string, a: number): Way {
    const plate = this.floor.plates.get(path);
    if (!plate) return [];
    const lane = plate.ring + 1;
    const way = this.route({ lane: this.floor.lanes.length, r: this.floor.size + 4, a }, { lane, r: this.lanes[lane] as number, a: plate.a });
    return [...way, { r: plate.r + this.floor.thick * 0.3, a: (way.at(-1) as Polar).a }];
  }

  /** The way from a point of the rim to where an agent is, for lines that it lays out of the vault. */
  wayTo(id: string, t: number, a: number): Way {
    return this.route({ lane: this.floor.lanes.length, r: this.floor.size + 4, a }, { ...this.polar(id, t), lane: this.laneAt(id, t) });
  }

  /** The way of a trace: in at the rim far away from the agent, and then after it through the rings. */
  private hunt(agent: string, at: number): Way {
    const goal = this.polar(agent, at);
    const lane = this.laneAt(agent, at);
    const start = goal.a + (Math.cos(goal.a) > 0 ? -1 : 1) * 2.3;
    const { size, lanes } = this.floor;
    const entry = { r: size + 4, a: start };
    if (lane >= lanes.length) return [entry, { r: size + 4, a: goal.a }, goal];
    return this.route({ ...entry, lane: lanes.length }, { ...goal, lane });
  }

  private readonly known = (id: string): string => (this.doors.has(id) ? id : "main");

  /** Everything that sends an agent somewhere, in order of time. `core` is the middle, and `rim` the outside. */
  private errands(): { agent: string; start: number; end: number; to: string | "core" | "rim" }[] {
    const { steps, stops } = this.plan;
    const all: { agent: string; start: number; end: number; to: string }[] = [];
    for (const { path, step, kind, start, end } of stops) {
      if (kind === "read" || kind === "edit") all.push({ agent: this.known((steps[step] as CoursePlan["steps"][number]).step.agent), start, end, to: path });
    }
    const own = steps.map(({ step, start, end }) => ({ agent: this.known(step.agent), start, end }));
    for (const { step, start, end } of steps) {
      for (const [agent, deeds] of Map.groupBy(step.meanwhile ?? [], (deed) => deed.agent)) {
        const each = (end - start) / deeds.length;
        for (const [nth, { action, text }] of deeds.entries()) {
          const at = { start: start + nth * each, end: start + (nth + 1) * each };
          const busy = own.some((slot) => slot.agent === agent && at.start < slot.end && slot.start < at.end);
          if (this.doors.has(agent) && !busy && (action === "read" || action === "edit") && this.floor.plates.has(text)) all.push({ agent, ...at, to: text });
        }
      }
      if (this.known(step.agent) !== "main") continue;
      if (step.action === "commit") all.push({ agent: "main", start, end, to: "core" });
      if (step.action === "end") all.push({ agent: "main", start, end, to: step.data.ok ? "core" : "rim" });
    }
    return all.sort((a, b) => a.start - b.start);
  }

  /** Plans all trips. At a plate, an agent comes in at the closer end and goes along its pins to the other. */
  private travel(): void {
    const { plates, lanes } = this.floor;
    const outside = lanes.length;
    for (const { agent, start, end, to } of this.errands()) {
      const trips = this.trips.get(agent) ?? [];
      this.trips.set(agent, trips);
      const from: Stand = { ...this.polar(agent, start), lane: this.laneAt(agent, start) };
      const plate = plates.get(to);
      if (!plate) {
        const goal = to === "core" ? { lane: 0, r: this.floor.core + 14, a: NORTH } : { lane: outside, r: this.lanes[outside] as number, a: NORTH };
        trips.push({ start, arrive: start + Math.min(0.7, (end - start) * 0.6), until: end, way: this.route(from, goal), lane: goal.lane, sweep: 0 });
        continue;
      }
      const arrive = start + Math.min(0.5, (end - start) * 0.5);
      const lane = plate.ring + 1;
      const reach = plate.half * 0.72;
      const ends = [-1, 1].map((side) => this.route(from, { lane, r: this.lanes[lane] as number, a: plate.a + side * reach }));
      const near = longOf(ends[0] as Way) <= longOf(ends[1] as Way) ? 0 : 1;
      const sweep = Math.min(2 * reach, (FEEL * (end - arrive)) / plate.r) * (near ? -1 : 1);
      trips.push({ start, arrive, until: arrive + (end - arrive) * 0.9, way: ends[near] as Way, lane, sweep });
    }
    for (const [id, a] of this.doors) {
      const until = this.until(id);
      const from: Stand = { ...this.polar(id, until), lane: this.laneAt(id, until) };
      const trips = this.trips.get(id) ?? [];
      this.trips.set(id, [...trips, { start: until, arrive: until + 0.45, until: until + 0.45, way: this.route(from, { lane: outside, r: this.lanes[outside] as number, a }), lane: outside, sweep: 0 }]);
    }
  }

  /** When a subagent has nothing left to do. */
  private until(id: string): number {
    return Math.max(0, ...this.plan.steps.flatMap(({ step, end }) => (step.agent === id || step.meanwhile?.some((deed) => deed.agent === id) || (step.action === "spawn" && step.data.agents.some((agent) => agent.id === id)) ? [end] : [])));
  }

  private laneAt(id: string, t: number): number {
    return this.trips.get(this.known(id))?.findLast((trip) => trip.start <= t)?.lane ?? this.floor.lanes.length;
  }

  /** Where an agent is on the dial. Before it has been anywhere, it waits at the rim. */
  polar(id: string, t: number): Polar {
    const own = this.known(id);
    const trip = this.trips.get(own)?.findLast((item) => item.start <= t);
    if (!trip) return { r: this.lanes.at(-1) as number, a: this.doors.get(own) ?? NORTH };
    if (t < trip.arrive) return along(trip.way, easeInOut(part(t, trip.start, trip.arrive)));
    const { r, a } = trip.way.at(-1) as Polar;
    return { r, a: a + trip.sweep * easeInOut(part(t, trip.arrive, trip.until)) };
  }

  /** Whether an agent is on its way to somewhere, from 0 to 1. */
  busy(id: string, t: number): number {
    const trip = this.trips.get(this.known(id))?.findLast((item) => item.start <= t);
    return trip ? Math.min(part(t, trip.start, trip.start + 0.06), 1 - part(t, trip.arrive - 0.02, trip.arrive + 0.12)) : 0;
  }

  agent(id: string, t: number): Point {
    const { r, a } = this.polar(id, t);
    return spot(center, r, a);
  }

  /** The space of a plate, as a box around it that is not turned. */
  place(file: FileInfo): Box {
    const { r, a, half } = this.floor.plates.get(file.path) as Plate;
    const { x, y } = spot(center, r, a);
    const [long, thick] = [2 * Math.sin(half) * r, this.floor.thick];
    const [cos, sin] = [Math.abs(Math.cos(a)), Math.abs(Math.sin(a))];
    const [w, h] = [cos * thick + sin * long, sin * thick + cos * long];
    return { x: x - w / 2, y: y - h / 2, w, h };
  }

  /** How far the code has taken over its part of the frame, from 0 to 1. */
  coding(t: number): number {
    return this.plan.steps.reduce((most, { step, start, end }) => (hasCode(step) ? Math.max(most, Math.min(part(t, start - 0.05, start + 0.2), 1 - part(t, end, end + 0.35))) : most), 0);
  }

  /** How far the names step back, from 0 to 1, as a new crew is named in the same place. */
  hushed(t: number): number {
    return this.plan.steps.reduce((most, { step, start, end }) => (step.action === "spawn" ? Math.max(most, Math.min(part(t, start, start + 0.2), 1 - part(t, end, end + 0.3))) : most), 0);
  }

  camera(t: number): Point & { zoom: number } {
    const at = clamp(t * RATE, 0, this.view.length - 1.001);
    const [a, b] = [this.view[Math.floor(at)], this.view[Math.floor(at) + 1]] as [Point & { zoom: number }, Point & { zoom: number }];
    const k = at % 1;
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, zoom: a.zoom + (b.zoom - a.zoom) * k };
  }

  /** Pixels at the top that the vault keeps clear of: above the safe part, or the overview of several subagents. */
  private inset(t: number): number {
    let count = 0;
    for (const { step, start, end } of this.plan.steps) {
      if (step.action !== "spawn" || t < (start + end) / 2) continue;
      if (t < Math.max(...step.data.agents.map(({ id }) => this.until(id))) + 0.5) count += step.data.agents.length;
    }
    return count > 1 ? stripRoom(this.plan.frame, count) : this.plan.frame.safe.y;
  }

  /**
   * What the camera should have in view at a moment. The vault is always seen
   * as a whole, or nearly so: it makes room for the code, and leans towards the
   * plates that are in use.
   */
  private aim(t: number): Point & { zoom: number } {
    const { frame: { width, height }, steps, stops } = this.plan;
    const wide = width > height;
    const inset = this.inset(t);
    const isTeam = inset > this.plan.frame.safe.y;
    const room = safeBottom(this.plan.frame, 0) - inset;
    const { size, plates } = this.floor;
    /** Puts a point of the vault at a place in the frame. */
    const show = (point: Point, at: Point, zoom: number) => ({ x: point.x - (at.x - width / 2) / zoom, y: point.y - (at.y - height / 2) / zoom, zoom });
    const middle = { x: 0, y: 0 };
    const whole = Math.min(1, (room - 24) / (2 * size + 40));
    const active = steps.flatMap((slot, index) => (slot.start <= t && t < slot.end ? [{ ...slot, index }] : []));
    const stop = stops.find((item) => (item.kind === "read" || item.kind === "edit") && item.start <= t && t < item.end && active.some(({ index }) => index === item.step));
    const plate = stop && plates.get(stop.path);
    const edit = active.find(({ step }) => step.action === "edit")?.step;
    if (plate && edit?.action === "edit") {
      const point = spot(center, plate.r, plate.a);
      const code = hasCode(edit);
      const lean = { x: point.x * 0.1, y: point.y * 0.1 };
      if (code && wide) return edit.spotlight ? show(point, { x: 560, y: inset + room * 0.48 }, 1.5) : show({ x: 0, y: lean.y }, { x: 668, y: inset + room * 0.47 }, whole);
      // In others the code is below, and the vault has what is left above it.
      const above = boardTop(this.plan.frame, inset) - inset;
      if (code) return edit.spotlight ? show(point, { x: width / 2, y: inset + above * 0.53 }, Math.min(1.2, above / 440)) : show({ x: lean.x, y: 0 }, { x: width / 2, y: inset + above / 2 }, (above - 30) / (2 * size + 20));
      if (edit.spotlight && !isTeam) return show({ x: point.x * 0.7, y: point.y * 0.7 }, { x: width / 2, y: inset + room * 0.46 }, wide ? 1.55 : 1.3);
      return show({ x: point.x * (wide ? 0.3 : 0.06), y: point.y * 0.2 }, { x: width / 2, y: inset + room * 0.47 }, whole * (wide && !isTeam ? 1.14 : 1));
    }
    if (plate) {
      const point = spot(center, plate.r, plate.a);
      return show({ x: point.x * (wide ? 0.3 : 0.06), y: point.y * 0.2 }, { x: width / 2, y: inset + room * 0.47 }, whole * (wide && !isTeam ? 1.16 : 1));
    }
    // Commands are written below the vault, and at the end its numbers.
    const low = active.some(({ step }) => ["run", "search", "commit", "end"].includes(step.action)) ? (wide ? 74 : 60) : active.some(({ step }) => step.action === "web") ? -26 : 30;
    return show(middle, { x: width / 2, y: inset + room / 2 - low * (isTeam ? 0.6 : 1) }, whole);
  }

  /** Works out the camera's path: a slow spring that follows what is going on, and looks a little ahead. */
  private film(): void {
    const state = this.aim(0);
    const speed = { x: 0, y: 0, zoom: 0 };
    for (let at = 0; at <= Math.ceil((this.plan.duration + 1) * RATE) + 1; at++) {
      const goal = this.aim(Math.min(this.plan.duration - 0.01, at / RATE + 0.12));
      for (const [key, stiff] of [["x", 6], ["y", 6], ["zoom", 4.6]] as const) {
        speed[key] += (stiff * stiff * (goal[key] - state[key]) - 2 * stiff * speed[key]) / RATE;
        state[key] += speed[key] / RATE;
      }
      this.view.push({ ...state });
    }
  }
}
