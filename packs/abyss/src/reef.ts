import { clamp, easeInOut, easeOut, part, phaseShares, safeBottom, stripRoom, type Box, type Course, type CoursePlan, type FileInfo, type Point, type Scene } from "@atogaki/stage";
import { FACE, terrace, type Ledge, type Spot, type Tier } from "./ledges.js";
import { heightOf } from "./species.js";

/** How often the ways of the camera and of everybody in the water are worked out, per second. */
const RATE = 60;

/** Seconds by which a vessel sets off before it is needed, and over which it weighs what comes next. */
const AHEAD = 0.22;
const SPAN = 0.55;

/** Seconds that exploring has to last for the lamp to be a searchlight. */
const SEARCH = 2;

/** How a vessel lies in the water at one moment, in world units. */
export interface Pose extends Point {
  /** Where its bow points: −1 to the left, 1 to the right, and through the middle while it turns. */
  facing: number;
  vx: number;
  vy: number;
  /** What its lamp is on. */
  aim: Point;
  /** How much of its light is on something, from 0 while it only drifts to 1. */
  beam: number;
  /** Radius of the lit spot. */
  spot: number;
}

/** Something that an agent is at for a while. */
interface Errand {
  agent: string;
  start: number;
  end: number;
  kind: "read" | "edit" | "rest" | "rise";
  /** Whether there is code to read next to it, which needs room. */
  isCode?: boolean;
  /** Whether something rises through the open water meanwhile, which needs it to be free. */
  isRising?: boolean;
  spot?: Spot;
}

/** A failure, and when the trouble it began was over. */
interface Trouble {
  /** When commands failed, one after another. */
  hits: number[];
  over: number;
  /** When the lamp comes back before that, at the turning point. */
  relit: number;
}

type View = Point & { zoom: number };

/** Whether a step shows code that can be read. In abstract mode its lines are hidden, and nothing takes up their room. */
const hasCode = ({ step }: CoursePlan["steps"][number]): boolean => step.action === "edit" && step.data.lines.length > 0 && !step.data.lines.some(({ text }) => text.includes("█"));

/** A value that follows another one like something heavy: it takes time to start, and to stop. */
class Heavy {
  speed = 0;
  constructor(public value: number, private readonly stiff: number) {}
  to(goal: number, step = 1 / RATE): number {
    this.speed += (this.stiff * this.stiff * (goal - this.value) - 2 * this.stiff * this.speed) * step;
    this.value += this.speed * step;
    return this.value;
  }
}

/**
 * The reef of a film, and the way of everybody through it, planned as a whole.
 * Under water nothing starts or stops at once, so the submarine glides through
 * the middle of what it has to do, and its lamp does the fast part.
 */
export class Reef implements Course {
  readonly spots: Map<string, Spot>;
  readonly ledges: Ledge[];
  readonly tiers: Tier[];
  readonly width: number;
  /** How large the whole reef is on screen when all of it is in view, in pixels for each unit. */
  readonly overall: number;
  /** World heights of the top of the highest growth, and of the sea floor. */
  readonly top: number;
  readonly floor: number;
  /** World height of the surface, which is just in view at the end of the film. */
  readonly surface: number;
  private readonly center: number;
  /** World x of the most open water near the middle of the reef, through which something can rise without hiding much. */
  readonly channel: number;
  /** Where drones go first when they are sent out. */
  readonly posts = new Map<string, Point>();
  /** When the submarine gets to the surface, at the end of a film that went well. */
  readonly surfaced: number;
  private readonly errands: Errand[];
  private readonly helpers: string[] = [];
  private readonly ways = new Map<string, Pose[]>();
  private readonly view: View[] = [];
  private readonly troubles: Trouble[] = [];

  constructor(private readonly plan: CoursePlan) {
    const { files, stops, frame, rng } = plan;
    const { spots, ledges, tiers, width } = terrace(files, stops, frame, rng);
    [this.spots, this.ledges, this.tiers, this.width] = [spots, ledges, tiers, width];
    const last = tiers.at(-1) as Tier;
    this.top = last.y - last.high;
    this.floor = FACE;
    this.overall = clamp(Math.min((frame.width * 0.94) / width, (frame.safe.h - 300) / (this.floor - this.top)), 0.3, 1.6);
    this.center = [...spots.values()].reduce((sum, { x }) => sum + x, 0) / Math.max(1, spots.size);
    this.channel = this.widest();
    this.errands = this.list();
    this.judge();
    this.film();
    const end = this.around(plan.duration);
    this.surface = end.y - (frame.height / 2 - frame.safe.y - 92) / end.zoom;
    const main = this.steer("main");
    this.ways.set("main", main);
    this.lineUp();
    for (const id of this.helpers) this.ways.set(id, this.steer(id));
    const rise = plan.steps.find(({ step }) => step.action === "end" && step.data.ok);
    const at = rise ? main.findIndex(({ y }, index) => index / RATE > rise.start && y < this.surface + 26 / end.zoom) : -1;
    this.surfaced = at < 0 ? Infinity : at / RATE;
  }

  /** Finds the open water. Only the upper half of the reef counts, as what rises does so from the middle of the frame. */
  private widest(): number {
    const upper = [...this.spots.values()].filter(({ y }) => y < (this.top + this.floor) / 2 + 60);
    const reach = (this.plan.frame.width * 0.22) / this.overall;
    const ways = Array.from({ length: 41 }, (_, index) => (index / 20 - 1) * reach);
    const cost = (x: number) => Math.abs(x) * 0.12 + upper.reduce((sum, spot) => sum + Math.max(0, Math.max(52, 10 + spot.high * 0.3) + 58 - Math.abs(spot.x - x)), 0);
    return ways.reduce((best, x) => (cost(x) < cost(best) ? x : best), 0);
  }

  /** Everything that sends somebody somewhere, in order of time. */
  private list(): Errand[] {
    const { steps, stops } = this.plan;
    for (const { step } of steps) if (step.action === "spawn") for (const { id } of step.data.agents) this.helpers.push(id);
    const known = (id: string) => (this.helpers.includes(id) ? id : "main");
    const all: Errand[] = [];
    for (const { path, step, kind, start, end } of stops) {
      const spot = this.spots.get(path);
      const slot = steps[step] as CoursePlan["steps"][number];
      if (spot && (kind === "read" || kind === "edit")) all.push({ agent: known(slot.step.agent), start, end, kind, isCode: hasCode(slot), spot });
    }
    for (const { step, start, end } of steps) {
      if (step.action === "end" && known(step.agent) === "main") all.push({ agent: "main", start, end, kind: "rise" });
      // While something goes on in the whole reef, it lies back where it hides nothing.
      else if (known(step.agent) === "main" && ["search", "run", "web", "commit", "spawn"].includes(step.action)) all.push({ agent: "main", start, end, kind: "rest", isRising: step.action === "commit" });
      for (const [agent, deeds] of Map.groupBy(step.meanwhile ?? [], (deed) => deed.agent)) {
        const each = (end - start) / deeds.length;
        for (const [nth, { action, text }] of deeds.entries()) {
          const slot = { start: start + nth * each, end: start + (nth + 1) * each };
          const busy = steps.some((other) => other.step.agent === agent && slot.start < other.end && other.start < slot.end);
          const spot = this.spots.get(text);
          if (this.helpers.includes(agent) && !busy && spot && (action === "read" || action === "edit")) all.push({ agent, ...slot, kind: action, spot });
        }
      }
    }
    return all.sort((a, b) => a.start - b.start);
  }

  /** Finds the stretches during which something is broken. */
  private judge(): void {
    let open: (Trouble & { check: boolean }) | undefined;
    for (const { step, start, end } of this.plan.steps) {
      const at = start + (end - start) * 0.45;
      if (step.action === "edit" && step.spotlight && open) open.relit = Math.min(open.relit, start + (end - start) * 0.12);
      if (step.action === "end" && step.data.ok && open) [open.over, open] = [start, undefined];
      if (step.action !== "run") continue;
      const check = ["test", "build", "lint"].includes(step.data.class);
      if (!step.data.ok) {
        if (!open) {
          open = { hits: [], over: Infinity, relit: Infinity, check };
          this.troubles.push(open);
        }
        open.hits.push(at);
        open.check ||= check;
        open.relit = Infinity;
      } else if (open && (check || !open.check)) [open.over, open] = [at, undefined];
    }
  }

  /**
   * How cracked the glass is: a whole number for every failure in a row, less
   * as it closes. `hit` is 1 right after the latest one.
   */
  cracks(t: number): { count: number; closed: number; hit: number } {
    const trouble = this.troubles.findLast(({ hits }) => (hits[0] ?? Infinity) <= t);
    if (!trouble || t > trouble.over + 1.1) return { count: 0, closed: 0, hit: 0 };
    const past = trouble.hits.filter((at) => at <= t);
    return {
      count: past.reduce((sum, at) => sum + easeOut((t - at) / 0.45), 0),
      closed: easeInOut((t - trouble.over) / 1.1),
      hit: Math.exp(-(t - (past.at(-1) ?? 0)) / 0.5),
    };
  }

  /** How bright lamps are. They go down softly when something breaks, and come back with the turning point or with a pass. */
  lamp(t: number): number {
    const trouble = this.troubles.findLast(({ hits }) => (hits[0] ?? Infinity) <= t);
    if (!trouble) return 1;
    const last = trouble.hits.findLast((at) => at <= t) ?? 0;
    const back = Math.max(easeInOut((t - trouble.over) / 0.7), easeInOut((t - trouble.relit) / 0.5));
    const down = Math.max(easeOut((t - last) / 0.3), trouble.hits.length > 1 && last !== trouble.hits[0] ? 0.6 : 0) * (1 - back);
    const unsure = 0.5 + 0.3 * Math.sin(t * 9.1) * Math.sin(t * 5.3 + 1) * Math.exp(-(t - last) / 0.9);
    return 1 - down * (1 - unsure * 0.84);
  }

  /** On which side of a file its code goes, as `roomySide` of the stage has it. */
  private side(spot: Spot): 1 | -1 {
    return spot.x > this.center ? -1 : 1;
  }

  /** How much a vessel would hide at a place, in world units: growths and their names. Zero in open water. */
  private clash({ x, y }: Point): number {
    const size = 42;
    let sum = 0;
    for (const spot of this.spots.values()) {
      if (Math.abs(spot.x - x) > 150 || y < spot.y - spot.high - 60 || y > spot.y + 100) continue;
      const wide = 10 + spot.high * 0.3;
      const name = spot.y + 18 + (spot.nth % 2) * 24;
      for (const [half, top, bottom] of [[wide, spot.y - spot.high - 18, spot.y], [52, name - 8, name + 18]] as const) {
        const [over, under] = [half + size - Math.abs(spot.x - x), Math.min(y + size - top, bottom + size - y)];
        if (over > 0 && under > 0) sum += Math.min(over, under);
      }
    }
    return sum;
  }

  /**
   * Where a vessel lies to look at a growth: off to one side and above, so
   * that its light falls on it. Of all such places it takes the one in which
   * it hides the least, and which is not far from where it comes from.
   */
  private berth({ spot, kind, isCode = false, isRising = false }: Errand, from: Point, nth: number): Point {
    const { width, height } = this.plan.frame;
    const isWide = width > height;
    const edge = this.width / 2 + (kind === "edit" ? 130 : 20);
    const places: { at: Point; cost: number }[] = [];
    const add = (at: Point, cost: number) => places.push({ at, cost: cost + 3.2 * this.clash(at) + (Math.abs(at.x) > edge ? 900 : 0) + (isRising && Math.abs(at.x - this.channel) < 130 ? 400 : 0) });
    if (!spot) {
      for (let x = -10; x <= 10; x++) for (let y = -6; y <= 5; y++) add({ x: from.x + x * 28, y: from.y + y * 24 }, Math.hypot(x * 28, y * 24) * 0.55);
    } else {
      // With code beside the growth it takes the other side. Without code there is more going on around the growth, so it keeps away.
      const ways = isCode && isWide ? [-this.side(spot)] : [-1, 1];
      const off = 128 + spot.high * 0.16 + nth * 26 + (kind === "edit" && !isCode ? 84 : 0);
      const up = spot.high * 0.62 + 46 + nth * 18;
      // In a square frame the growth is close to the top while its code is below.
      const most = isCode && !isWide ? spot.high * 0.45 + 150 : 1e6;
      for (const way of ways) {
        for (let x = -2; x <= 6; x++) {
          for (let y = -3; y <= 5; y++) {
            const at = { x: spot.x + way * (off + x * 24), y: spot.y - up - y * 20 };
            add(at, Math.abs(at.x - from.x) * (isCode && isWide ? 0 : 0.36) + Math.abs(x) * 19 + Math.abs(y) * 12 + (spot.y - at.y > most ? 500 : 0));
          }
        }
      }
    }
    return places.reduce((best, place) => (place.cost < best.cost ? place : best)).at;
  }

  /** The middle of what the film shows at a moment, for those who have nothing to look at. */
  private around(t: number): View {
    return this.view[Math.min(this.view.length - 1, Math.max(0, Math.round(t * RATE)))] as View;
  }

  /** Where everybody starts: in the cleft between two of the lowest ledges that is closest to the middle, where it is darkest. */
  private get home(): Point {
    const low = this.ledges.filter((ledge) => ledge.tier === 0);
    const clefts = low.slice(1).map((ledge, index) => ((low[index] as Ledge).x + (low[index] as Ledge).w + ledge.x) / 2);
    const { width, height } = this.plan.frame;
    const { x, y, zoom } = this.around(0);
    const alone = low[0] ? low[0].x - 70 : x;
    const at = clefts.length > 0 ? clefts.reduce((best, cleft) => (Math.abs(cleft - x) < Math.abs(best - x) ? cleft : best)) : alone;
    return { x: clamp(at, x - (width * 0.38) / zoom, x + (width * 0.3) / zoom), y: y + (height * 0.15) / zoom };
  }

  /** Gives every new drone a place below the submarine: in rows in a wide frame, and in two columns in others. */
  private lineUp(): void {
    const { width, height } = this.plan.frame;
    for (const { step, start, end } of this.plan.steps) {
      if (step.action !== "spawn") continue;
      const { agents } = step.data;
      const view = this.around(end);
      const sub = (this.ways.get("main") as Pose[])[Math.round(start * RATE)] as Pose;
      const isWide = width > height;
      const columns = isWide ? Math.min(4, agents.length) : Math.min(2, agents.length);
      const rows = Math.ceil(agents.length / columns);
      const gap = isWide ? 128 : Math.min(128, (height * 0.56) / rows);
      const top = clamp((sub.y - view.y) * view.zoom + height / 2 + 120, this.inset(end) + 96, Math.max(this.inset(end) + 96, safeBottom(this.plan.frame, 0) - 120 - rows * gap));
      for (const [index, { id }] of agents.entries()) {
        const row = Math.floor(index / columns);
        const own = row === rows - 1 ? agents.length - row * columns : columns;
        const at = { x: ((index % columns) - (own - 1) / 2) * (isWide ? 420 : 480), y: top + row * gap - height / 2 };
        this.posts.set(id, { x: view.x + at.x / view.zoom, y: view.y + at.y / view.zoom });
      }
    }
  }

  /** The growth that was changed last, which the lamp goes back to while it turns out whether the change worked. */
  private changed(t: number): Spot | undefined {
    const stop = this.plan.stops.findLast(({ kind, start }) => kind === "edit" && start <= t);
    return stop ? this.spots.get(stop.path) : undefined;
  }

  /**
   * Works out the way of one vessel through the whole film. The lamp of the
   * submarine is a searchlight as long as the agent explores: wide, and sweeping
   * over the reef when it has nothing to look at. For a change it is a narrow
   * work light.
   */
  private steer(id: string): Pose[] {
    const { duration, steps, frame } = this.plan;
    const own = this.errands.filter((errand) => errand.agent === id);
    const nth = this.helpers.indexOf(id) + 1;
    const spawn = steps.find(({ step }) => step.action === "spawn" && step.data.agents.some((agent) => agent.id === id));
    const mother = nth > 0 ? (this.ways.get("main") as Pose[]) : undefined;
    // It is under way before the stage shows it, so that it is at its place when its name is.
    const from = spawn ? spawn.start : -1;
    const until = mother ? this.until(id) : Infinity;
    const poses: Pose[] = [];
    const origin = mother ? (mother[Math.max(0, Math.round(from * RATE))] ?? this.home) : this.home;
    const [x, y] = [new Heavy(origin.x, 5.4), new Heavy(origin.y, 5.4)];
    const facing = new Heavy(1, 6.5);
    const [aimX, aimY, beam, size] = [new Heavy(origin.x + 200, 13), new Heavy(origin.y + 120, 13), new Heavy(0, 7), new Heavy(60, 9)];
    // Where it lies for each errand depends on where it comes from, so this goes in order of time.
    let last: Point = origin;
    const berths = own.map((errand) => (last = this.berth(errand, last, nth)));
    for (let at = 0; at <= Math.ceil((duration + 1) * RATE) + 1; at++) {
      const t = at / RATE;
      const main = mother?.[at];
      // A team first lines up so that everybody's name can be read, and then waits around the submarine.
      const rest = !main || !spawn ? origin : t < spawn.end + 0.3 ? (this.posts.get(id) as Point) : { x: main.x + Math.sin(nth * 2.4) * (70 + nth * 12), y: main.y + 74 + 26 * (nth % 3) };
      const goalAt = (time: number): Point => {
        if (main && (time < from || time > until)) return main;
        const index = own.findLastIndex((errand) => errand.start <= time);
        if (index < 0) return rest;
        if (own[index]?.kind !== "rise") return berths[index] as Point;
        // It comes up into the air if all went well. Otherwise it stays below.
        const { x, zoom } = this.around(duration);
        const isFine = steps.findLast(({ step }) => step.action === "end")?.step.data as { ok?: boolean } | undefined;
        return { x: x + (frame.width * 0.17) / zoom, y: this.surface + (isFine?.ok ? 4 : 120) / zoom };
      };
      const goal = { x: 0, y: 0 };
      for (let sample = 0; sample < 6; sample++) {
        const point = goalAt(Math.min(duration, t + AHEAD + (SPAN * sample) / 5));
        goal.x += point.x / 6;
        goal.y += point.y / 6;
      }
      // On its way past a growth it goes over it.
      goal.y -= Math.min(90, 0.9 * this.clash(goal));
      if (mother && t < from && main) [x.value, y.value, x.speed, y.speed] = [main.x, main.y, 0, 0];
      const now = own.findLast((errand) => errand.start - 0.05 <= t);
      const target = now && now.spot && t < now.end + 0.25 ? now.spot : undefined;
      const moment = { steps, t };
      const searching = mother ? 0 : phaseShares(moment, { least: SEARCH }).explore;
      const checked = mother || target || phaseShares(moment).verify < 0.5 ? undefined : this.changed(t);
      const bob = { x: Math.sin(t * 0.6 + nth * 1.9) * 7, y: Math.sin(t * 0.95 + nth * 2.7) * 6 };
      const spot = { x: x.to(goal.x), y: y.to(goal.y) };
      const ahead = target ? target.x - spot.x : x.speed * 0.4;
      const way = Math.abs(ahead) > (target ? 24 : 16) ? Math.sign(ahead) : Math.sign(facing.value || 1);
      facing.to(way);
      const grown = target ? heightOf(this.linesAt(target.path, t)) : 0;
      const sweep = Math.sin(t * 2.1);
      const look = target
        ? { x: target.x + 26 * searching * sweep, y: target.y - grown * 0.48 }
        : checked
          ? { x: checked.x, y: checked.y - heightOf(this.linesAt(checked.path, t)) * 0.48 }
          : { x: spot.x + Math.sign(facing.value || 1) * (250 + 90 * searching * sweep), y: spot.y + 120 + 130 * searching * Math.cos(t * 2.1) };
      const pose: Pose = {
        x: spot.x + bob.x, y: spot.y + bob.y, facing: clamp(facing.value, -1, 1), vx: x.speed, vy: y.speed,
        aim: { x: aimX.to(look.x), y: aimY.to(look.y) }, beam: clamp(beam.to(target || checked ? 1 : 0.8 * searching)), spot: size.to((target ? 30 + grown * 0.5 : 74) * (1 + 0.7 * searching)),
      };
      poses.push(pose);
    }
    return poses;
  }

  /** Roughly how long a file is at a moment, for what has to be planned before the film plays. */
  private linesAt(path: string, t: number): number {
    const file = this.plan.files.find((item) => item.path === path);
    if (!file) return 0;
    const edits = this.plan.stops.filter((stop) => stop.path === path && (stop.kind === "edit" || stop.kind === "also"));
    const done = edits.reduce((sum, { start, end }) => sum + part(t, start, end), 0) / Math.max(1, edits.length);
    return file.before + (file.after - file.before) * done;
  }

  /** When a subagent has nothing left to do. */
  private until(id: string): number {
    return Math.max(0, ...this.plan.steps.flatMap(({ step, end }) => (step.agent === id || step.meanwhile?.some((deed) => deed.agent === id) || (step.action === "spawn" && step.data.agents.some((agent) => agent.id === id)) ? [end] : [])));
  }

  /** How a vessel lies at a moment. */
  pose(id: string, t: number): Pose {
    const way = (this.ways.get(id) ?? this.ways.get("main")) as Pose[];
    const at = clamp(t * RATE, 0, way.length - 1.001);
    const [a, b] = [way[Math.floor(at)], way[Math.floor(at) + 1]] as [Pose, Pose];
    const k = at % 1;
    const between = (from: number, to: number) => from + (to - from) * k;
    return {
      x: between(a.x, b.x), y: between(a.y, b.y), facing: between(a.facing, b.facing), vx: between(a.vx, b.vx), vy: between(a.vy, b.vy),
      aim: { x: between(a.aim.x, b.aim.x), y: between(a.aim.y, b.aim.y) }, beam: between(a.beam, b.beam), spot: between(a.spot, b.spot),
    };
  }

  agent(id: string, t: number): Point {
    const { x, y } = this.pose(id, t);
    return { x, y };
  }

  place(file: FileInfo): Box {
    const { x, y, room, high } = this.spots.get(file.path) as Spot;
    return { x: x - room / 2, y: y - high, w: room, h: high };
  }

  camera(t: number): View {
    const at = clamp(t * RATE, 0, this.view.length - 1.001);
    const [a, b] = [this.view[Math.floor(at)], this.view[Math.floor(at) + 1]] as [View, View];
    const k = at % 1;
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, zoom: a.zoom + (b.zoom - a.zoom) * k };
  }

  /** Pixels at the top that are not for the reef: what is above the safe part, or the overview of several subagents. */
  private inset(t: number): number {
    let count = 0;
    for (const { step, start, end } of this.plan.steps) {
      if (step.action !== "spawn" || t < (start + end) / 2) continue;
      if (t < Math.max(...step.data.agents.map(({ id }) => this.until(id))) + 0.5) count += step.data.agents.length;
    }
    return count > 1 ? stripRoom(this.plan.frame, count) : this.plan.frame.safe.y;
  }

  /** The highest row of ledges that anybody has been to. */
  private reached(t: number): number {
    const tiers = this.plan.stops.filter((stop) => stop.start <= t).map((stop) => this.ledges[this.spots.get(stop.path)?.ledge ?? 0]?.tier ?? 0);
    return Math.max(0, ...tiers);
  }

  /** What the camera should have in view at a moment. */
  private aim(t: number): View {
    const { frame, steps, stops, duration } = this.plan;
    const { width, height } = frame;
    const isWide = width > height;
    const bottom = safeBottom(frame, 0);
    const inset = this.inset(t);
    const first = steps[0];
    const active = steps.flatMap((slot, index) => (slot.start <= t && t < slot.end ? [{ ...slot, index }] : []));
    const ending = active.some(({ step }) => step.action === "end") || t >= duration;
    // It starts at the bottom, and only looks as high as somebody has come.
    const row = ending ? this.tiers.length - 1 : Math.min(this.tiers.length - 1, Math.max(1, this.reached(t + 0.2)));
    const upper = (this.tiers[row] as Tier).y - (this.tiers[row] as Tier).high;
    const [above, below] = [inset + (ending ? 160 : 104), height - bottom + (ending ? 184 : 128)];
    const tall = this.floor - upper;
    const whole = this.floor - this.top;
    const wide = clamp(Math.min((width * 0.94) / this.width, (height - above - below) / (ending ? whole : tall)), 0.25, 1.6);
    // Under a low reef there is more rock to see, and above it more water.
    const spare = Math.max(0, height - above - below - tall * wide);
    const over: View = { x: 0, y: this.floor - (height / 2 - below - spare * 0.36) / wide, zoom: wide };
    if (first?.step.action === "prompt" && t < first.end - 0.1) return { x: over.x, y: over.y, zoom: over.zoom * 1.06 };
    const visits = stops.filter((stop) => (stop.kind === "read" || stop.kind === "edit") && stop.end > t && active.some((slot) => slot.index === stop.step));
    // A team works all over the reef at once, so there is no part of it to look at more closely.
    if (visits.length === 0 || (isWide && inset > 0)) return over;
    const spots = [...new Set(visits.slice(0, active.length > 1 ? 4 : 3).map((stop) => stop.path))].map((path) => this.spots.get(path) as Spot);
    const [left, right] = [Math.min(...spots.map(({ x }) => x)) - 90, Math.max(...spots.map(({ x }) => x)) + 90];
    const [up, down] = [Math.min(...spots.map(({ y, high }) => y - high)) - 60, Math.max(...spots.map(({ y }) => y)) + FACE];
    const edits = active.filter(({ step }) => step.action === "edit");
    const close = edits.some(({ step }) => step.spotlight) ? 2 : edits.length > 0 ? 1.8 : 1.6;
    const zoom = Math.max(wide, Math.min(close, wide * (edits.length > 0 ? 1.55 : 1.22), (width * 0.7) / (right - left), ((bottom - inset) * 0.72) / (down - up)));
    const edit = edits.length === 1 && edits[0] !== undefined && hasCode(edits[0]);
    const spot = spots[0] as Spot;
    if (edit) {
      // The code goes beside the growth, or below it in a square or upright frame, so the growth makes room.
      const at = isWide ? { x: this.side(spot) * width * 0.2, y: -height * 0.07 } : { x: 0, y: width < height ? height / 2 - inset - (bottom - inset) * 0.27 : height * 0.19 - inset * 0.3 };
      return { x: spot.x + at.x / zoom, y: spot.y - spot.high * 0.45 + at.y / zoom - (isWide ? inset / 2 / zoom : 0), zoom };
    }
    // Otherwise it stays over the reef, as there is nothing to see beyond its edges.
    const half = width / 2 / zoom;
    const loose = Math.max(0, this.width / 2 + 70 - half);
    const low = this.floor + (below - height / 2) / zoom;
    const middle = { x: (left + right) / 2, y: (up + down) / 2 - (inset - (height - bottom)) / 2 / zoom };
    return { x: clamp(middle.x, -loose, loose), y: Math.min(low, over.y + (middle.y - over.y) * 0.7), zoom };
  }

  /** Works out the camera's way: a slow spring that follows what is going on, and looks a little ahead. */
  private film(): void {
    const start = this.aim(0);
    const [x, y, zoom] = [new Heavy(start.x, 5), new Heavy(start.y, 5), new Heavy(start.zoom, 4)];
    for (let at = 0; at <= Math.ceil((this.plan.duration + 1) * RATE) + 1; at++) {
      const goal = this.aim(Math.min(this.plan.duration - 0.01, at / RATE + 0.14));
      this.view.push({ x: x.to(goal.x), y: y.to(goal.y), zoom: zoom.to(goal.zoom) });
    }
  }
}

/** Whether a film plays on the reef. Animations can join other worlds, in which there is no submarine to draw. */
export const isReef = (scene: Scene): boolean => scene.course instanceof Reef;
