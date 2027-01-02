import { clamp, easeInOut, part, safeBottom, stripRoom, type Box, type Course, type CoursePlan, type FileInfo, type Point } from "@atogaki/stage";
import { settle, stacked, type Shore } from "./shore.js";

/** How far apart the moments are that the weather and the camera are worked out for, per second. */
const RATE = 60;

/** How far above a column the agent hangs while it writes. */
const HOVER = 26;

/** Pixels at the bottom of the frame that commands and the credit take up. */
const LOW = 164;

/** Share of a command after which its result is in. */
const VERDICT = 0.4;

/** Pace of the rain while a result is waited for, and right after a good one. */
const WAITING = 0.24;
const BURST = 2;

type View = Point & { zoom: number };

/** One stretch of an agent's way: a leap in an arc, a fall through a column, or a glide. */
interface Leg {
  kind: "leap" | "fall" | "glide";
  start: number;
  end: number;
  from: Point;
  to(t: number): Point;
}

/** Something that sends an agent to a file. */
interface Errand {
  agent: string;
  kind: "read" | "edit";
  start: number;
  end: number;
  path: string;
  /** Whether the agent goes on to another file right after it. */
  onward: boolean;
}

/** What the sky does at one moment. */
interface Sky {
  /**
   * The rain's own clock, in seconds. All drops go by it. It runs slower or
   * faster than the film, stands still for a commit, and runs backwards when
   * something fails, so that the rain falls up.
   */
  clock: number;
  /** How fast that clock runs: 1 in ordinary rain. */
  pace: number;
  /** How far the wind leans the rain, as a slope. */
  wind: number;
  /** From 0 to 1, how far the rain steps back behind something to read. */
  hush: number;
  /** From 0 to 1, whether there is code to read, which lies over the scene in a frame that is not wide. */
  code: number;
  /** From 0 to 1, how far it has stopped at the end. */
  dry: number;
}

const SKY = ["pace", "wind", "hush", "code", "dry"] as const;

/** Whether a step shows code that can be read: there is some, and it is not hidden. */
const hasCode = ({ step }: CoursePlan["steps"][number]): boolean => step.action === "edit" && step.data.lines.length > 0 && !step.data.lines.some(({ text }) => text.includes("█"));

/**
 * The course of the film as weather. It knows where every column stands, when
 * the rain slows, turns, or stops, how the agents fall and leap, and where the
 * camera looks. All of it is planned once, and can be asked for any moment.
 */
export class Weather implements Course {
  readonly shore: Shore;
  private readonly sky: Sky[] = [];
  private readonly view: View[] = [];
  private readonly legs = new Map<string, Leg[]>();
  private readonly helpers: string[] = [];
  private readonly infos: Map<string, FileInfo>;
  /** What adds lines to each file or takes some away, with its time. */
  private readonly changes = new Map<string, { start: number; end: number; by: number }[]>();
  /** The time in which the rain settles into the first and the last column, which the opening prompt is waited for. */
  private readonly opening: { start: number; end: number } | undefined;
  /** When somebody first looks at each file. */
  private readonly found = new Map<string, number>();

  constructor(private readonly plan: CoursePlan) {
    this.shore = settle(plan.files, plan.frame);
    this.infos = new Map(plan.files.map((file) => [file.path, file]));
    const first = plan.steps[0];
    if (first?.step.action === "prompt") this.opening = { start: first.end * 0.6, end: first.end + 0.1 };
    for (const { path, start } of plan.stops) this.found.set(path, Math.min(this.found.get(path) ?? Infinity, start));
    for (const { step, start, end } of plan.steps) {
      const long = end - start;
      const all = [...(step.action === "edit" ? [step.data] : []), ...(step.also ?? [])];
      for (const [nth, { path, added, removed }] of all.entries()) {
        const late = nth === 0 && step.action === "edit" ? 0.2 : 0.1 + (0.5 * nth) / all.length;
        this.changes.set(path, [...(this.changes.get(path) ?? []), { start: start + long * late, end: end + 0.1, by: added - removed }]);
      }
    }
    this.forecast();
    this.travel();
    this.film();
  }

  /** The top of a file's column, which moves while the file grows. */
  private crest(path: string, t: number): Point {
    const file = this.infos.get(path) as FileInfo;
    const place = this.shore.places[file.index] as Box;
    const lines = (this.changes.get(path) ?? []).reduce((sum, { start, end, by }) => sum + by * easeInOut((t - start) / (end - start)), file.before);
    return { x: place.x + place.w / 2, y: place.y - stacked(Math.max(3, lines), place.h) };
  }

  /** The foot of a file's column, where it stands in the water. */
  private foot(path: string): Point {
    const place = this.shore.places[(this.infos.get(path) as FileInfo).index] as Box;
    return { x: place.x + place.w / 2, y: place.y + 2 };
  }

  /**
   * What the rain is meant to do at a moment, before it takes its time to get
   * there. While the agent checks its work, which begins with writing a test,
   * the rain nearly hangs in the air until the result is in. Then it comes down
   * all at once, or falls up. It never quite stops, as it does for a commit.
   */
  private wish(t: number): Omit<Sky, "clock"> {
    const wish = { pace: 1, wind: 0.03, hush: 0, code: 0, dry: 0 };
    for (const [index, slot] of this.plan.steps.entries()) {
      const { step, start, end } = slot;
      const p = (t - start) / (end - start);
      const isOut = step.action === "run" && p > VERDICT;
      if (step.action === "run" && step.data.ok && step.phase === "verify" && isOut && t < start + (end - start) * VERDICT + 0.55) wish.pace = BURST;
      if (step.action === "run" && !step.data.ok && isOut && t < Math.max(end + 0.15, start + (end - start) * VERDICT + 1)) wish.pace = -0.85;
      if (step.action === "commit") {
        if (p > 0.24 && p < 0.72) wish.pace = 0;
        else if (p >= 0.72 && t < end + 0.25) wish.pace = 2.1;
      }
      if (step.action === "end" && p > 0) [wish.dry, wish.pace] = [1, 0.8];
      if (p < 0 || p >= 1) continue;
      if (step.action === "search") wish.wind = (index % 2 ? -1 : 1) * 0.42 * (p > 0.06 && p < 0.66 ? 1 : 0.1);
      if (step.action === "edit") [wish.hush, wish.pace] = [step.spotlight ? 0.55 : 0.7, Math.min(wish.pace, 0.62)];
      if (step.phase === "verify" && !isOut) wish.pace = Math.min(wish.pace, WAITING);
      if (hasCode(slot)) wish.code = 1;
      if (step.action === "prompt") [wish.hush, wish.pace] = [0.45, 0.8];
    }
    return wish;
  }

  /** Works out the weather for the whole film. Wind and pace change smoothly, as there is a lot of rain to turn around. */
  private forecast(): void {
    const { duration } = this.plan;
    let now: Sky = { clock: 40, ...this.wish(0) };
    for (let at = 0; at <= Math.ceil((duration + 1.5) * RATE) + 1; at++) {
      this.sky.push(now);
      const wish = this.wish(at / RATE);
      const next = { ...now };
      for (const key of SKY) next[key] += (wish[key] - now[key]) * (key === "dry" ? 1.6 : key === "pace" ? 9 : 6) / RATE;
      next.clock = now.clock + ((now.pace + next.pace) / 2) / RATE;
      now = next;
    }
  }

  /** The weather at a moment. */
  at(t: number): Sky {
    const at = clamp(t * RATE, 0, this.sky.length - 1.001);
    const [a, b] = [this.sky[Math.floor(at)], this.sky[Math.floor(at) + 1]] as [Sky, Sky];
    const k = at % 1;
    return Object.fromEntries((["clock", ...SKY] as const).map((key) => [key, a[key] + (b[key] - a[key]) * k])) as unknown as Sky;
  }

  /** How much of a column the rain has left standing during the opening, from 0 to 1. It goes from one end of the shore to the other. */
  risen(file: FileInfo, t: number): number {
    if (!this.opening) return 1;
    const { start, end } = this.opening;
    const { x, w } = this.shore.bounds;
    const share = clamp(((this.shore.places[file.index] as Box).x - x) / w);
    const from = start + (end - start) * 0.5 * share;
    return easeInOut(part(t, from, from + (end - start) * 0.5));
  }

  /**
   * How far the rain has yet to run through a column until it comes to rest,
   * in seconds of the rain's clock. For a file that nobody opens it never does.
   */
  loose(path: string, t: number): number {
    const from = this.found.get(path);
    const { clock } = this.at(t);
    if (from === undefined) return clock;
    // The signs slow down while `seen` rises, which takes this long.
    const slow = 0.4;
    const k = clamp((t - from) / slow);
    const rest = this.at(from + slow / 4).clock;
    return t < from ? clock - rest : this.at(from + (slow / 4) * (1 - (1 - k) ** 4)).clock - rest;
  }

  /** Everything that sends an agent to a file, in order of time. */
  private errands(): Errand[] {
    const { steps, stops } = this.plan;
    for (const { step } of steps) if (step.action === "spawn") for (const { id } of step.data.agents) this.helpers.push(id);
    const known = (id: string) => (this.helpers.includes(id) ? id : "main");
    const all: Errand[] = [];
    for (const [index, { path, step, kind, start, end }] of stops.entries()) {
      if (kind !== "read" && kind !== "edit") continue;
      const onward = stops.slice(index + 1).some((stop) => stop.step === step && stop.kind === kind);
      all.push({ agent: known((steps[step] as CoursePlan["steps"][number]).step.agent), kind, start, end, path, onward });
    }
    const own = steps.map(({ step, start, end }) => ({ agent: known(step.agent), start, end }));
    for (const { step, start, end } of steps) {
      for (const [agent, deeds] of Map.groupBy(step.meanwhile ?? [], (deed) => deed.agent)) {
        const each = (end - start) / deeds.length;
        for (const [nth, { action, text }] of deeds.entries()) {
          const at = { start: start + nth * each, end: start + (nth + 1) * each };
          const busy = own.some((slot) => slot.agent === agent && at.start < slot.end && slot.start < at.end);
          if (this.helpers.includes(agent) && !busy && (action === "read" || action === "edit") && this.infos.has(text)) all.push({ agent, kind: action, ...at, path: text, onward: false });
        }
      }
    }
    return all.sort((a, b) => a.start - b.start);
  }

  /** Adds a stretch to an agent's way, from wherever it is by then. */
  private go(agent: string, kind: Leg["kind"], start: number, end: number, to: Leg["to"]): void {
    const legs = this.legs.get(agent) ?? [];
    this.legs.set(agent, [...legs, { kind, start, end, from: this.spot(agent, start), to }]);
  }

  /**
   * Plans how agents get around. They leap from column to column. To read one,
   * they fall through it into the water, unless the next one is waiting. To
   * change one, they hang above it, and fall when it is done.
   */
  private travel(): void {
    const { steps, duration } = this.plan;
    const errands = this.errands();
    const wide = this.wide(0);
    this.legs.set("main", [{ kind: "glide", start: -2, end: -1, from: { x: 0, y: 0 }, to: () => ({ x: 0, y: wide.y - (this.plan.frame.height * 0.22) / wide.zoom }) }]);
    const visit = ({ agent, kind, path, start, end, onward }: Errand, next: number) => {
      const long = end - start;
      const hop = long < 0.4 ? long * 0.75 : Math.min(kind === "edit" ? 0.5 : 0.42, long * 0.5);
      const arrive = start + hop;
      this.go(agent, "leap", start, arrive, (t) => ({ x: this.foot(path).x, y: this.crest(path, t).y - (kind === "edit" ? HOVER : 4) }));
      const drop = kind === "edit" ? end : arrive;
      if (drop < next && !(onward && long < 0.4)) this.go(agent, "fall", drop, drop + 0.5, () => this.foot(path));
    };
    const follow = (agent: string) => {
      const own = errands.filter((errand) => errand.agent === agent);
      const splits = agent === "main" ? steps.filter(({ step }) => step.action === "spawn") : [];
      const moves = [...own, ...splits].sort((a, b) => a.start - b.start);
      for (const [index, move] of moves.entries()) {
        if ("path" in move) visit(move, moves[index + 1]?.start ?? duration);
        else this.burst(move);
      }
    };
    follow("main");
    for (const { step, start, end } of steps) {
      if (step.action !== "spawn") continue;
      const agents = step.data.agents;
      for (const [nth, { id }] of agents.entries()) {
        const from = start + (end - start) * 0.5;
        this.legs.set(id, [{ kind: "glide", start: -2, end: -1, from: { x: 0, y: 0 }, to: (t) => this.spot("main", Math.min(t, from)) }]);
        this.go(id, "leap", from, Math.max(end, from + 0.45), () => this.perch(nth, agents.length, end));
        follow(id);
        const until = this.until(id);
        this.go(id, "leap", until, until + 0.45, (t) => this.spot("main", t));
      }
    }
  }

  /** The main agent jumps up and falls into the water, which is where its subagents splash out of. */
  private burst({ start, end }: { start: number; end: number }): void {
    const half = start + (end - start) * 0.5;
    const here = this.spot("main", start);
    const water = this.floats("main", start) ? here.y : 0;
    this.go("main", "glide", start, start + (half - start) * 0.5, () => ({ x: here.x, y: Math.min(here.y, water - 130) }));
    this.go("main", "fall", start + (half - start) * 0.5, half, () => ({ x: here.x, y: water }));
  }

  /** Where a new subagent waits for its work: next to the others, with room for its name. */
  private perch(nth: number, count: number, t: number): Point {
    const { width, height } = this.plan.frame;
    const view = this.wide(this.inset(t));
    const columns = width > height ? (count <= 4 ? count : Math.ceil(count / 2)) : Math.min(count, width < height || count === 4 ? 2 : 3);
    const row = Math.floor(nth / columns);
    const inRow = Math.min(columns, count - row * columns);
    const across = Math.min(360, (width * 0.94) / columns);
    const x = ((nth % columns) - (inRow - 1) / 2) * across;
    return { x: view.x + x / view.zoom, y: view.y + (this.inset(t) / 2 - height * 0.18 + row * 120) / view.zoom };
  }

  /** Where an agent is, without the bobbing. */
  private spot(id: string, t: number): Point {
    const legs = this.legs.get(id) ?? this.legs.get("main") ?? [];
    const leg = legs.findLast((item) => item.start <= t) ?? legs[0];
    if (!leg) return { x: 0, y: 0 };
    const { kind, from } = leg;
    const to = leg.to(t);
    const k = (t - leg.start) / (leg.end - leg.start);
    if (k >= 1) return to;
    // A fall gathers speed and is caught by the water at the end.
    const eased = kind === "fall" ? easeInOut(clamp(k) ** 0.9) : easeInOut(k);
    const far = Math.hypot(to.x - from.x, to.y - from.y);
    const lift = kind === "leap" ? Math.min(150, 14 + far * 0.24) : 0;
    return { x: from.x + (to.x - from.x) * eased, y: from.y + (to.y - from.y) * eased - Math.sin(clamp(eased) * Math.PI) * lift };
  }

  agent(id: string, t: number): Point {
    const { x, y } = this.spot(id, t);
    return { x, y: y + Math.sin(t * 2.4 + this.helpers.indexOf(id)) * 1.6 };
  }

  /** Whether an agent lies on the water, rather than being on its way or up in the air. */
  floats(id: string, t: number): boolean {
    const leg = this.legs.get(id)?.findLast((item) => item.start <= t);
    return leg?.kind === "fall" && t >= leg.end - 0.08;
  }

  place(file: FileInfo): Box {
    return this.shore.places[file.index] as Box;
  }

  camera(t: number): View {
    const at = clamp(t * RATE, 0, this.view.length - 1.001);
    const [a, b] = [this.view[Math.floor(at)], this.view[Math.floor(at) + 1]] as [View, View];
    const k = at % 1;
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, zoom: a.zoom + (b.zoom - a.zoom) * k };
  }

  /** When a subagent has nothing left to do. */
  private until(id: string): number {
    return Math.max(0, ...this.plan.steps.flatMap(({ step, end }) => (step.agent === id || step.meanwhile?.some((deed) => deed.agent === id) || (step.action === "spawn" && step.data.agents.some((agent) => agent.id === id)) ? [end] : [])));
  }

  /** Pixels at the top that the shore keeps clear of: above the safe part, or the overview of several subagents. */
  private inset(t: number): number {
    let count = 0;
    for (const { step, start, end } of this.plan.steps) {
      if (step.action !== "spawn" || t < (start + end) / 2) continue;
      if (t < Math.max(...step.data.agents.map(({ id }) => this.until(id))) + 0.5) count += step.data.agents.length;
    }
    return count > 1 ? stripRoom(this.plan.frame, count) : this.plan.frame.safe.y;
  }

  /** The view that puts a point of the world at a point of the frame. */
  private aimed(point: Point, zoom: number, x: number, y: number): View {
    const { width, height } = this.plan.frame;
    return { x: point.x - (x - width / 2) / zoom, y: point.y - (y - height / 2) / zoom, zoom };
  }

  /** The view of everything. */
  private wide(inset: number): View {
    const { width } = this.plan.frame;
    const { x, y, w, h } = this.shore.bounds;
    const [top, bottom] = [inset + 34, safeBottom(this.plan.frame, 0) - LOW];
    const zoom = clamp(Math.min((width * 0.88) / w, (bottom - top) / h), 0.25, 1.75);
    return this.aimed({ x: x + w / 2, y: y + h / 2 }, zoom, width / 2, (top + bottom) / 2);
  }

  /** What the camera should have in view at a moment. It stays far away as a rule, since the whole shore is the picture. */
  private aim(t: number): View {
    const { frame: { width, height }, steps, stops, files } = this.plan;
    const inset = this.inset(t);
    const bottom = safeBottom(this.plan.frame, 0);
    const all = this.wide(inset);
    const active = steps.flatMap((slot, index) => (slot.start <= t && t < slot.end ? [{ ...slot, index }] : []));
    const visits = stops.filter((stop) => (stop.kind === "read" || stop.kind === "edit") && active.some((slot) => slot.index === stop.step));
    // What a command says needs more room at the bottom than its name does.
    const said = active.some(({ step }) => step.action === "run" && step.data.output.length > 1) ? 26 : 0;
    if (visits.length === 0) return { ...all, y: all.y + said / all.zoom };
    const boxes = visits.map(({ path }) => {
      const [foot, crest] = [this.foot(path), this.crest(path, t)];
      return { x: foot.x, top: crest.y - HOVER * 2, foot: foot.y };
    });
    const [left, right] = [Math.min(...boxes.map(({ x }) => x)), Math.max(...boxes.map(({ x }) => x))];
    const [top, foot] = [Math.min(...boxes.map((box) => box.top)), Math.max(...boxes.map((box) => box.foot))];
    const edits = active.filter(({ step }) => step.action === "edit");
    const only = edits.length === 1 ? edits[0] : undefined;
    if (only && hasCode(only) && active.length === 1) {
      const isWide = width > height;
      const close = Math.max(all.zoom, clamp(all.zoom * 1.4, 1.15, only.step.spotlight ? 1.75 : 1.55));
      // The code goes next to the column, or below its foot in a square or upright frame.
      const line = isWide ? height * 0.7 : width < height ? inset + (bottom - inset) * 0.47 : Math.max(height * 0.47, inset + 190);
      const zoom = Math.max(0.4, Math.min(close, (line - inset - 40) / (foot - top)));
      const center = files.reduce((sum, file) => sum + this.foot(file.path).x, 0) / Math.max(1, files.length);
      return this.aimed({ x: left, y: foot }, zoom, width * (isWide ? (left > center ? 0.68 : 0.32) : 0.5), line);
    }
    // Without code, what happens is in the sky above the column, which needs room for it.
    if (only && active.length === 1) {
      const zoom = Math.min(all.zoom * 1.06, 1.75);
      return { ...this.aimed({ x: left, y: foot }, zoom, 0, bottom - this.plan.frame.safe.h * 0.25), x: all.x + (left - all.x) * 0.5 };
    }
    const zoom = Math.max(all.zoom, Math.min(all.zoom * 1.18, 1.75, (width * 0.7) / (right - left + 80), ((bottom - LOW - inset) * 0.72) / (foot - top)));
    // It leans towards what is read, and not all the way.
    const middle = { x: (left + right) / 2, y: (top + foot) / 2 };
    return { x: all.x + (middle.x - all.x) * 0.35, y: all.y + (middle.y - all.y) * 0.3 * (zoom / all.zoom - 1) * 2, zoom };
  }

  /** Works out the camera's path: a slow spring that follows what is going on, and looks a little ahead. */
  private film(): void {
    const state = this.aim(0);
    const speed = { x: 0, y: 0, zoom: 0 };
    for (let at = 0; at <= Math.ceil((this.plan.duration + 1) * RATE) + 1; at++) {
      const goal = this.aim(Math.min(this.plan.duration - 0.01, at / RATE + 0.14));
      for (const [key, stiff] of [["x", 5.6], ["y", 5.6], ["zoom", 4.4]] as const) {
        speed[key] += (stiff * stiff * (goal[key] - state[key]) - 2 * stiff * speed[key]) / RATE;
        state[key] += speed[key] / RATE;
      }
      this.view.push({ ...state });
    }
  }
}
