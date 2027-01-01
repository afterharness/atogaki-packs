import { clamp, easeInOut, easeOut, part, safeBottom, shortName, stripRoom, typeOnly, type Box, type Course, type CoursePlan, type FileInfo, type Frame, type Point, type Scene } from "@atogaki/stage";
import { Clock, MENDED, since, VERDICT, type Jam } from "./clock.js";
import { assemble, BALANCE_RADIUS, hops, MARGIN, type Reach, type Train, type Wheel } from "./train.js";

/** Middle and size of what closes the watch. It leaves the lower edge of the frame to the credit. */
export const closing = ({ width, height, safe }: Frame): { at: Point; r: number } => ({ at: { x: width / 2, y: safe.y + safe.h * 0.418 }, r: Math.min(width, height) * 0.375 });

/** How often the camera's path is worked out, per second. */
const RATE = 60;

/** Longest name that is put on a wheel, in letters. */
const LONGEST = 24;

type View = Point & { zoom: number };

/** Something that sends an agent to a wheel, with the time it has for it. */
interface Errand {
  agent: string;
  start: number;
  end: number;
  path: string;
  kind: "read" | "edit" | "home";
}

/** A change to a file, as the stage plays it. */
interface Change {
  start: number;
  end: number;
  lines: number;
}

/** What a jam looks like to one wheel. */
interface Strike {
  jam: Jam;
  /** The wheel that blocks the others. */
  source: Wheel;
  /** Meshes between that and every other wheel. */
  hops: Map<Wheel, Reach>;
  /** Seconds that the jam, and the restart, take from one wheel to the next. */
  pace: number;
}

/** A name as it is shown on a wheel: cut in the middle if it is long, since its end says what it is. */
export function wheelName(path: string): string {
  const name = typeOnly(shortName(path));
  return name.length <= LONGEST ? name : `${name.slice(0, LONGEST - 11)}…${name.slice(-10)}`;
}

/** Size of the names on the wheels, in world units. They are made to be read from afar, and do not get larger than that up close. */
export const nameSize = ({ train }: Movement, zoom: number): number => Math.min(train.letters.file, 29 / zoom);

type Step = CoursePlan["steps"][number]["step"];

/** Whether the code of a step is going to be on a panel. In abstract films every letter of it is a block, and none is. */
const showsCode = (step: Step): step is Extract<Step, { action: "edit" }> =>
  step.action === "edit" && step.data.lines.some(({ text }) => /[^█\s]/.test(text));

/** The small plate with the name of a wheel's file, in world units. */
export function nameBox({ path, name }: Wheel, size: number): Box {
  const w = wheelName(path).length * size * 0.6 + size;
  return { x: name.x - w / 2, y: name.y - size * 0.85, w, h: size * 1.7 };
}

/**
 * The movement of a film, planned as a whole: where its wheels are, when they
 * turn and when they stand still, where everybody is, and what the camera
 * looks at. After that, every moment can be read from it on its own.
 */
export class Movement implements Course {
  readonly train: Train;
  readonly clock: Clock;
  /** When the opening prompt is over, and the case is open. */
  readonly opening: number;
  /** Whether the film opens with a prompt. */
  readonly asked: boolean;
  private readonly strikes: Strike[];
  private readonly errands: Errand[];
  private readonly helpers: string[] = [];
  private readonly changes = new Map<string, Change[]>();
  private readonly before = new Map<string, number>();
  private readonly view: View[] = [];

  constructor(private readonly plan: CoursePlan) {
    const { steps, files, stops, frame, rng, duration } = plan;
    const first = steps[0];
    this.asked = first?.step.action === "prompt";
    this.opening = first && this.asked ? first.end : 0;
    for (const { step } of steps) if (step.action === "spawn") for (const { id } of step.data.agents) this.helpers.push(id);
    const seen = new Map<string, number>();
    for (const { path, step, kind, start } of stops) {
      const slot = steps[step] as CoursePlan["steps"][number];
      // All files that change on the side are touched at once, a little into the step.
      const at = kind === "also" ? slot.start + (slot.end - slot.start) * 0.3 : start;
      seen.set(path, Math.min(seen.get(path) ?? Infinity, at));
    }
    this.train = assemble(files, seen, new Map(files.map(({ path }) => [path, wheelName(path).length])), frame, rng);
    this.clock = new Clock(steps, duration);
    this.strikes = this.clock.jams.map((jam) => this.strike(jam));
    this.errands = this.errandsOf();
    this.noteChanges();
    this.present();
    this.film();
  }

  /** What blocks the movement in a jam: the file that was changed last before it, or the barrel itself. */
  private strike(jam: Jam): Strike {
    const last = this.plan.stops.findLast((stop) => stop.kind === "edit" && stop.start < jam.start);
    const source = (jam.isCheck && last && this.train.wheels.get(last.path)) || this.train.barrel;
    const found = hops(this.train, source);
    return { jam, source, hops: found, pace: Math.min(0.09, 0.75 / Math.max(1, ...[...found.values()].map(({ steps }) => steps))) };
  }

  /** The changes of every file at the times at which the stage plays them, since the tool follows the tooth that is being cut. */
  private noteChanges(): void {
    for (const file of this.plan.files) this.before.set(file.path, file.before);
    for (const { step, start, end } of this.plan.steps) {
      if (step.action !== "edit") continue;
      const { path, added, removed } = step.data;
      this.changes.set(path, [...(this.changes.get(path) ?? []), { start: start + (end - start) * 0.2, end: end + 0.1, lines: added - removed }]);
    }
  }

  /**
   * Turns the wheels that get longer by whole teeth, which changes nothing
   * about how they mesh, until the place where their new teeth are cut is on
   * the far side of the code, in the middle of the work.
   */
  private present(): void {
    const all = [...this.train.wheels.values()];
    const center = all.reduce((sum, { x }) => sum + x, 0) / Math.max(1, all.length);
    for (const wheel of all) {
      const change = (this.changes.get(wheel.path) ?? []).reduce<Change | undefined>((most, item) => (item.lines > (most?.lines ?? 0) ? item : most), undefined);
      if (!change) continue;
      const t = (change.start + change.end) / 2;
      const step = (Math.PI * 2) / wheel.teeth;
      const aim = this.plan.frame.width <= this.plan.frame.height ? -Math.PI / 2 : wheel.x > center ? -0.5 : Math.PI + 0.5;
      wheel.phase += Math.round((aim - this.phase(wheel, t)) / step - this.working(wheel.path, change.start, t)) * step;
    }
  }

  /** Everything that sends an agent somewhere, in order of time. */
  private errandsOf(): Errand[] {
    const { steps, stops } = this.plan;
    const known = (id: string) => (this.helpers.includes(id) ? id : "main");
    const all: Errand[] = [];
    for (const { path, step, kind, start, end } of stops) {
      if (kind === "read" || kind === "edit") all.push({ agent: known((steps[step] as CoursePlan["steps"][number]).step.agent), start, end, path, kind });
    }
    const own = steps.map(({ step, start, end }) => ({ agent: known(step.agent), start, end }));
    for (const { step, start, end } of steps) {
      for (const [agent, deeds] of Map.groupBy(step.meanwhile ?? [], (deed) => deed.agent)) {
        const each = (end - start) / deeds.length;
        for (const [nth, { action, text }] of deeds.entries()) {
          const at = { start: start + nth * each, end: start + (nth + 1) * each };
          const busy = own.some((slot) => slot.agent === agent && at.start < slot.end && slot.start < at.end);
          if (this.helpers.includes(agent) && !busy && (action === "read" || action === "edit") && this.train.wheels.has(text)) all.push({ agent, ...at, path: text, kind: action });
        }
      }
      if (step.action === "commit" || step.action === "end" || step.action === "spawn" || step.action === "web") all.push({ agent: known(step.agent), start, end, path: "", kind: "home" });
    }
    return all.sort((a, b) => a.start - b.start);
  }

  /** The angle of a wheel's first tooth. This one line is why all teeth stay in step: everybody turns by the same number of teeth. */
  phase(wheel: Wheel, t: number): number {
    return wheel.phase + (wheel.way * this.clock.teeth(t) * Math.PI * 2) / wheel.teeth;
  }

  /** The tooth of a wheel that stands between those of its driver at a moment. */
  contact(wheel: Wheel, t: number): number {
    const other = wheel.driver ?? { x: wheel.x + 1, y: wheel.y };
    const angle = Math.atan2(other.y - wheel.y, other.x - wheel.x);
    const tooth = Math.round(((angle - this.phase(wheel, t)) * wheel.teeth) / (Math.PI * 2));
    return ((tooth % wheel.teeth) + wheel.teeth) % wheel.teeth;
  }

  /** The tooth that is bent in a jam: the one that is in the way when it happens. */
  bent(wheel: Wheel, t: number): number {
    const jam = this.clock.jams.findLast(({ start, isCheck }) => isCheck && start <= t);
    return this.contact(wheel, jam?.start ?? t);
  }

  /**
   * How far a wheel is taken by a jam, from 0 to 1. It starts at the wheel
   * that blocks and runs back through the train, from one wheel to the next,
   * and that is how it leaves again.
   */
  stalled(wheel: Wheel, t: number): number {
    const strike = this.strikes.findLast(({ jam }) => jam.start <= t);
    if (!strike || !strike.jam.isCheck) return 0;
    const { jam, hops: steps, pace } = strike;
    const late = (steps.get(wheel)?.steps ?? 0) * pace;
    const taken = easeOut(since(t, jam.start + late * 0.7, 0.3));
    const creeping = 0.55 * easeInOut(since(t, jam.creep + late, 0.35));
    return taken * (1 - Math.max(creeping, easeInOut(since(t, jam.end + late, 0.35))));
  }

  /** The light that runs over a wheel as it starts again, from 1 down to 0. */
  waking(wheel: Wheel, t: number): number {
    return this.strikes.reduce((most, { jam, hops: steps, pace }) => {
      if (!jam.isCheck) return most;
      const late = (steps.get(wheel)?.steps ?? 0) * pace;
      const flash = (from: number) => since(t, from + late, 0.12) * (1 - easeInOut(since(t, from + late + 0.12, 0.7)));
      return Math.max(most, flash(jam.end), flash(jam.creep) * 0.8);
    }, 0);
  }

  /** The way from one file's wheel to all others, or from the barrel, for animations that run through the train. */
  reach(path = ""): Map<Wheel, Reach> {
    return hops(this.train, this.train.wheels.get(path) ?? this.train.barrel);
  }

  /** Files that were committed until a moment have a ruby for a bearing. Returns how far it is set, from 0 to 1. */
  jewelled(path: string, t: number): number {
    for (const { step, start, end } of this.plan.steps) {
      if (step.action !== "commit" || start > t) continue;
      const changed = this.plan.stops.some((stop) => stop.path === path && (stop.kind === "edit" || stop.kind === "also") && stop.start < start);
      if (changed) return easeOut(part(t, start + (end - start) * 0.5, start + (end - start) * 0.5 + 0.25));
    }
    return 0;
  }

  /** Share of a wheel's teeth that are cut for a number of lines. */
  static cut(file: Pick<FileInfo, "before" | "after">, lines: number): number {
    return clamp(lines / Math.max(file.before, file.after, 1));
  }

  private linesAt(path: string, t: number): number {
    return (this.changes.get(path) ?? []).reduce((sum, { start, end, lines }) => sum + lines * easeInOut((t - start) / (end - start)), this.before.get(path) ?? 0);
  }

  /**
   * The tooth that an edit is about, while it plays: the one that is being cut,
   * or the bent one, if the movement was jammed when the edit began. A share
   * of a tooth is a place between two.
   */
  working(path: string, start: number, t: number): number {
    const wheel = this.train.wheels.get(path);
    const file = this.plan.files.find((item) => item.path === path);
    if (!wheel || !file) return 0;
    return this.clock.jamAt(start)?.isCheck ? this.bent(wheel, start) : Movement.cut(file, this.linesAt(path, t)) * wheel.teeth - 0.5;
  }

  /** Where an agent works on a wheel: over its arbor to read, and at the tooth in question to change it. */
  private post({ path, kind, start }: Errand, t: number): Point {
    const wheel = this.train.wheels.get(path);
    if (kind === "home" || !wheel) return this.home(t);
    if (kind === "read") return { x: wheel.x + Math.cos(t * 3.1) * 2.5, y: wheel.y + Math.sin(t * 2.3) * 2.5 };
    const angle = this.phase(wheel, t) + (this.working(path, start, t) * Math.PI * 2) / wheel.teeth;
    return { x: wheel.x + Math.cos(angle) * wheel.r, y: wheel.y + Math.sin(angle) * wheel.r };
  }

  /** Where the main agent rests: above the barrel, hardly moving. */
  private home(t: number): Point {
    const { barrel } = this.train;
    return { x: barrel.x + Math.cos(t * 0.9) * 7, y: barrel.y + Math.sin(t * 1.3) * 5 };
  }

  /** When a subagent has nothing left to do. */
  private until(id: string): number {
    return Math.max(0, ...this.plan.steps.flatMap(({ step, end }) => (step.agent === id || step.meanwhile?.some((deed) => deed.agent === id) || (step.action === "spawn" && step.data.agents.some((agent) => agent.id === id)) ? [end] : [])));
  }

  agent(id: string, t: number): Point {
    const helper = this.helpers.indexOf(id);
    const isMain = helper < 0;
    const own = this.errands.filter((errand) => errand.agent === (isMain ? "main" : id) && errand.start <= t);
    const wait = (at: number): Point => {
      if (isMain) return this.home(at);
      const main = this.agent("main", at);
      const angle = helper * 2.4 + 0.6;
      return { x: main.x + Math.cos(angle) * 46, y: main.y + Math.sin(angle) * 46 };
    };
    const glide = (from: Point, to: Point, k: number): Point => {
      const ease = easeInOut(k);
      return { x: from.x + (to.x - from.x) * ease, y: from.y + (to.y - from.y) * ease };
    };
    // Goes on from wherever the last trip has got to, so that a short step never makes it jump.
    const at = (nth: number, moment: number): Point => {
      const errand = own[nth];
      if (!errand) return wait(moment);
      const arrive = errand.start + clamp((errand.end - errand.start) * 0.6, 0.12, 0.5);
      const goal = this.post(errand, moment);
      if (moment >= arrive) return goal;
      const before = at(nth - 1, errand.start);
      return glide(before, goal, part(moment, errand.start, arrive));
    };
    const here = at(own.length - 1, t);
    if (isMain) return here;
    const until = this.until(id);
    return t <= until ? here : glide(at(own.length - 1, until), wait(t), part(t, until, until + 0.45));
  }

  place(file: FileInfo): Box {
    const { x, y, tip } = this.train.wheels.get(file.path) as Wheel;
    return { x: x - tip, y: y - tip, w: tip * 2, h: tip * 2 };
  }

  camera(t: number): View {
    const at = clamp(t * RATE, 0, this.view.length - 1.001);
    const [a, b] = [this.view[Math.floor(at)], this.view[Math.floor(at) + 1]] as [View, View];
    const k = at % 1;
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, zoom: a.zoom + (b.zoom - a.zoom) * k };
  }

  /** Pixels at the top that the plate keeps clear of: above the safe part, or the overview of several subagents. */
  private inset(t: number): number {
    let count = 0;
    for (const { step, start, end } of this.plan.steps) {
      if (step.action !== "spawn" || t < (start + end) / 2) continue;
      if (t < Math.max(...step.data.agents.map(({ id }) => this.until(id))) + 0.5) count += step.data.agents.length;
    }
    return count > 1 ? stripRoom(this.plan.frame, count) : this.plan.frame.safe.y;
  }

  /** Whether the code of an edit shares its room with that of another one, which takes up more of a square or upright frame. */
  private isShared(index: number): boolean {
    const { steps } = this.plan;
    const own = steps[index] as CoursePlan["steps"][number];
    return steps.some(({ step, start, end }, at) => at !== index && showsCode(step) && start < own.end - 0.01 && own.start < end - 0.01);
  }

  /**
   * How much a wheel can do without the small plate with its name, as the code
   * of an edit names the file. It would stick out from under what animations
   * put on the wheel, and those that leave the wheel in sight name it themselves.
   */
  titled({ path }: Wheel, t: number): number {
    return Math.max(0, ...this.plan.steps.map(({ step, start, end }) =>
      showsCode(step) && step.data.path === path ? clamp((t - start) / 0.15) * (1 - clamp((t - end) / 0.25)) : 0));
  }

  /**
   * The part of a square or upright frame that code lies over at a moment: where it
   * begins, and how much of it is there. What is written on the plate makes
   * way for it, as the two could not be told apart.
   */
  covered(t: number): { from: number; strength: number } {
    const { frame, steps } = this.plan;
    let [from, strength] = [frame.height, 0];
    if (frame.width > frame.height) return { from, strength };
    for (const [index, { step, start, end }] of steps.entries()) {
      if (!showsCode(step) || t < start || t > end + 0.3) continue;
      // About as high as the stage makes a panel for this many lines, along the bottom of the frame.
      const high = Math.min(frame.safe.h * 0.44, (step.data.lines.length + 1.15) * 42 + 26);
      from = Math.min(from, this.isShared(index) ? frame.safe.y + frame.safe.h * 0.42 : safeBottom(frame, 66) - high);
      strength = Math.max(strength, clamp((t - start) / 0.2) * (1 - clamp((t - end) / 0.3)));
    }
    return { from, strength };
  }

  /** What the camera should have in view at a moment. */
  private aim(t: number): View {
    const { frame, steps, stops } = this.plan;
    const { width, height } = frame;
    const isWide = width > height;
    const { bounds, barrel, escapement } = this.train;
    const inset = this.inset(t);
    const bottom = safeBottom(frame, 0);
    /** How far the middle of what is free is below that of the frame. */
    const lower = (inset - (height - bottom)) / 2;
    const fit = ({ w, h }: { w: number; h: number }, room: number) => Math.min((width * room) / w, ((bottom - inset) * room) / h);
    const wide = clamp(fit({ w: bounds.w + MARGIN * 2, h: bounds.h + MARGIN * 2 }, 0.94), 0.25, 1.7);
    // The case opens on the beating heart of the movement, and the rest comes into view after that.
    if (this.asked && t < this.opening * 0.96) {
      const { balance } = escapement;
      return { x: (barrel.x + balance.x) / 2, y: (barrel.y + balance.y) / 2, zoom: clamp(Math.min(width, height) / 520, wide, 1.9) };
    }
    const active = steps.flatMap((slot, index) => (slot.start <= t && t < slot.end ? [{ ...slot, index }] : []));
    const visits = stops.filter((stop) => (stop.kind === "read" || stop.kind === "edit") && stop.end > t && active.some((slot) => slot.index === stop.step));
    if (active.some(({ step }) => step.action === "end")) {
      // The watch is closed a little above the middle of the frame, so the movement moves into that place.
      const zoom = Math.min(wide, (Math.min(width, height) * 0.7) / (bounds.h + MARGIN * 2));
      return { x: 0, y: (width < height ? height / 2 - closing(frame).at.y : height * 0.082) / zoom, zoom };
    }
    if (visits.length === 0) {
      const low = active.some(({ step }) => ["run", "search", "commit"].includes(step.action)) ? 40 : 0;
      return { x: 0, y: (low - lower) / wide, zoom: wide };
    }
    const edits = active.filter(({ step }) => step.action === "edit");
    const edit = edits.length === 1 && edits[0] && showsCode(edits[0].step);
    // Above the code in a square or upright frame, there is only room for the wheel that it belongs to.
    const near = edit && !isWide ? visits.filter((stop) => stop.step === edits[0]?.index) : [];
    const wheels = [...new Set((near.length > 0 ? near : visits).slice(0, active.length > 1 ? 4 : 3).map((stop) => stop.path))].map((path) => this.train.wheels.get(path) as Wheel);
    const [left, right] = [Math.min(...wheels.map(({ x, tip }) => x - tip)), Math.max(...wheels.map(({ x, tip }) => x + tip))];
    const [up, down] = [Math.min(...wheels.map(({ y, tip }) => y - tip)), Math.max(...wheels.map(({ y, tip }) => y + tip))];
    const box = { x: (left + right) / 2, y: (up + down) / 2, w: right - left, h: down - up };
    // Small wheels are looked at from closer, so that the work on each can be seen.
    const size = Math.max(...wheels.map(({ tip }) => tip)) * 2;
    const close = edits.some(({ step }) => step.spotlight) ? clamp(440 / size, 2.2, 3.4) : edits.length > 0 ? clamp(370 / size, 1.7, 2.9) : clamp(320 / size, 1.5, 2.3);
    const room = edit && isWide ? { w: 0.44, h: 0.62 } : { w: 0.66, h: 0.66 };
    // In a square or upright frame, the code takes up the lower half, and a team the top.
    const shelf = { from: inset, to: edit && !isWide ? frame.safe.y + frame.safe.h * (this.isShared(edits[0]?.index ?? 0) ? 0.4 : 0.53) : bottom };
    const zoom = Math.max(wide, Math.min(close, (width * room.w) / box.w, ((shelf.to - shelf.from) * (edit && !isWide ? 0.84 : room.h)) / box.h));
    // The code goes beside the wheel, or below it in others, so the wheel makes room.
    const all = [...this.train.wheels.values()];
    const center = all.reduce((sum, { x }) => sum + x, 0) / all.length;
    const aside = edit && isWide && !this.isShared(edits[0]?.index ?? 0) ? (box.x > center ? -1 : 1) * width * 0.2 : 0;
    const above = edit && !isWide ? height / 2 - (shelf.from + shelf.to) / 2 : 0;
    // Otherwise it leans towards the middle of the plate, as there is nothing to see beyond its edge.
    const lean = (from: number, most: number) => clamp(-from, -most / zoom, most / zoom);
    return {
      x: box.x + (aside ? aside / zoom : lean(box.x, width * 0.2)),
      y: box.y + (edit && !isWide ? above / zoom : lean(box.y, height * 0.17) - lower / zoom),
      zoom,
    };
  }

  /** Works out the camera's path: a spring that follows what is going on, and looks a little ahead. */
  private film(): void {
    const state = this.aim(0);
    const speed = { x: 0, y: 0, zoom: 0 };
    for (let at = 0; at <= Math.ceil((this.plan.duration + 1) * RATE) + 1; at++) {
      const goal = this.aim(Math.min(this.plan.duration - 0.01, at / RATE + 0.12));
      for (const [key, stiff] of [["x", 5.6], ["y", 5.6], ["zoom", 4.2]] as const) {
        speed[key] += (stiff * stiff * (goal[key] - state[key]) - 2 * stiff * speed[key]) / RATE;
        state[key] += speed[key] / RATE;
      }
      this.view.push({ ...state });
    }
  }
}

/** The movement behind a scene, if this pack made its world. Animations can also play in the worlds of others. */
export const movementOf = (scene: Scene): Movement | undefined => (scene.course instanceof Movement ? scene.course : undefined);

/** When the stage knows how a command went, and when the turning point is over, for animations that go by them. */
export { MENDED, VERDICT, BALANCE_RADIUS };
