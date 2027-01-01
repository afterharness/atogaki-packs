import { clamp, easeInOut, easeOut, panel, part, safeBottom, stripRoom, type Box, type Course, type CoursePlan, type FileInfo, type Point, type Scene } from "@atogaki/stage";
import { divide, makeUp, sheetOf, type Makeup, type Sheet, type Stack } from "./grid.js";

/** Share of a prompt's time after which it has been read, and moves to its place at the head of the page. */
export const ASKED = 0.66;

/** Share of a prompt's time at which it is there, and is printed on the page from then on. */
export const LANDED = 0.92;

/** How finely the ways of the camera and of the pencils are worked out, per second. */
const RATE = 60;

/** Seconds that the page takes to make room for a new article. */
const OPENING = 0.55;

/** How close the camera is while files are read: all articles are in view from top to bottom, and the headline is not. */
const READING = 1.3;

/** Seconds that a step has to last for the camera to come closer. */
const GLANCE = 0.9;

/** How much of the table the camera shows at most beyond the edge of the page, in world units. */
const RIM = 40;

/** Share of the page from which on an article is so wide that its code cannot go next to it. */
export const BROAD = 0.55;

/** Pixels between an article and the slip with its code. */
export const PROOF_GAP = 64;

/** How far down an article its text begins, in world units. */
const HEAD = 30;

/** Something that sends an agent somewhere, with its time in the film. */
interface Errand {
  agent: string;
  kind: "read" | "edit" | "search" | "home";
  path?: string;
  start: number;
  end: number;
}

/** Whether an edit has code to show. There is none to read in a film with hidden text. */
const hasCode = (step: Step): boolean => step.action === "edit" && step.data.lines.length > 0 && !step.data.path.includes("█");

/** A place, and for the camera also how close it is. */
interface View extends Point {
  zoom: number;
}

type Step = CoursePlan["steps"][number]["step"];

const KEYS = ["x", "y", "zoom"] as const;

/** The view at a moment of a way that was worked out before. */
function along(way: View[], t: number): View {
  const at = clamp(t * RATE, 0, way.length - 1.001);
  const [a, b] = [way[Math.floor(at)], way[Math.floor(at) + 1]] as [View, View];
  const k = at % 1;
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, zoom: a.zoom + (b.zoom - a.zoom) * k };
}

/**
 * Follows a goal like something heavy on a spring that does not swing. Steps
 * that are short come out as one flowing move that way, and nothing ever jumps.
 */
function chase(goal: (t: number) => View, seconds: number, stiff: number): View[] {
  const state = { ...goal(0) };
  const speed = { x: 0, y: 0, zoom: 0 };
  const way: View[] = [];
  for (let at = 0; at <= Math.ceil(seconds * RATE) + 1; at++) {
    const aim = goal(at / RATE);
    for (const key of KEYS) {
      speed[key] += (stiff * stiff * (aim[key] - state[key]) - 2 * stiff * speed[key]) / RATE;
      state[key] += speed[key] / RATE;
    }
    way.push({ ...state });
  }
  return way;
}

/**
 * The page over the whole film: where every article is at any moment, and the
 * ways of the pencils and the camera. It is a course and not a fixed layout,
 * as the page makes room for new articles, and the headline at its head has to
 * stay in view, which the stage's own camera knows nothing of.
 */
export class Page implements Course {
  readonly sheet: Sheet;
  readonly makeup: Makeup;
  /** When the files that the session creates come onto the page. */
  private readonly births = new Map<string, number>();
  private readonly stackOf = new Map<string, Stack>();
  /** How much the session does to each file, which decides what the lead story is. */
  private readonly work = new Map<string, number>();
  private readonly errands: Errand[];
  private readonly helpers: string[];
  private readonly view: View[];
  private readonly ways = new Map<string, View[]>();
  /** The latest division of the page, since a frame asks for it many times. It depends on the time alone. */
  private divided: { t: number; places: Map<string, Box> } = { t: NaN, places: new Map() };

  constructor(private readonly plan: CoursePlan) {
    const { frame, files, steps, duration } = plan;
    this.sheet = sheetOf(frame);
    for (const { step } of steps) {
      const changes = [...(step.action === "edit" ? [{ ...step.data, worth: step.spotlight ? 3 : 1 }] : []), ...(step.also ?? []).map((change) => ({ ...change, worth: 0.2 }))];
      for (const { path, added, removed, worth } of changes) this.work.set(path, (this.work.get(path) ?? 0) + worth * (2 + Math.log2(1 + added + removed)));
    }
    this.makeup = makeUp(files, this.sheet.body, frame.width > frame.height, this.done);
    for (const stack of this.makeup.stacks) for (const file of stack.files) this.stackOf.set(file.path, stack);
    for (const { step, start, end } of steps) {
      const changes = [...(step.action === "edit" ? [step.data] : []), ...(step.also ?? [])];
      for (const [nth, change] of changes.entries()) {
        const late = nth === 0 && step.action === "edit" ? 0.2 : 0.1 + (0.5 * nth) / changes.length;
        if (!this.births.has(change.path)) this.births.set(change.path, start + (end - start) * late);
      }
    }
    this.helpers = steps.flatMap(({ step }) => (step.action === "spawn" ? step.data.agents.map(({ id }) => id) : []));
    this.errands = this.findErrands();
    this.view = chase((t) => this.aim(Math.min(duration - 0.01, t + 0.12)), duration + 1, 6.2);
    for (const id of ["main", ...this.helpers]) this.ways.set(id, chase((t) => ({ ...this.goal(id, t), zoom: 1 }), duration + 1, 11));
  }

  /** What was done to a file, compared to the one with the most work. */
  private readonly done = (file: FileInfo): number => (this.work.get(file.path) ?? 0) / Math.max(1, ...this.work.values());

  /** How far a file's article has come onto the page, from 0 to 1. */
  opened(file: FileInfo, t: number): number {
    if (!file.created) return 1;
    const born = this.births.get(file.path) ?? 0;
    return easeInOut(part(t, born - 0.12, born - 0.12 + OPENING));
  }

  /** Whether an article has a place to itself, which is then kept empty until it is there. */
  hasHole(file: FileInfo): boolean {
    return this.stackOf.get(file.path)?.files.every((other) => other.created) ?? false;
  }

  private places(t: number): Map<string, Box> {
    if (this.divided.t !== t) this.divided = { t, places: new Map(this.makeup.stacks.flatMap((stack) => [...divide(stack, (file) => this.opened(file, t), this.done)])) };
    return this.divided.places;
  }

  place(file: FileInfo, t: number): Box {
    return this.places(t).get(file.path) ?? { x: 0, y: 0, w: 60, h: 60 };
  }

  /** How many columns an article is wide. */
  spanOf(file: FileInfo): number {
    return this.stackOf.get(file.path)?.span ?? 1;
  }

  /** Height of the label above an article that begins a section within a column. */
  labelAbove(file: FileInfo): number {
    return this.stackOf.get(file.path)?.label ?? 0;
  }

  /** Which of the wide articles this is. Each has another picture than its neighbors. */
  pictureOf(file: FileInfo): number {
    return this.makeup.stacks.filter(({ span }) => span > 1).findIndex(({ files }) => files.some(({ path }) => path === file.path)) + this.plan.files.length;
  }

  /** How much of the layout is on the page during the opening prompt, from 0 to 1. */
  laid(t: number): number {
    const first = this.plan.steps[0];
    if (first?.step.action !== "prompt") return 1;
    return part(t, first.start + (first.end - first.start) * (ASKED - 0.04), first.end + 0.3);
  }

  /** The prompt that is the headline at a moment, and how much of it is printed. */
  headline(t: number): { text: string; commit?: string; ink: number } | undefined {
    const prompts = this.plan.steps.filter(({ step }) => step.action === "prompt");
    const at = prompts.findLastIndex(({ start }) => start <= t);
    const now = prompts[at];
    if (!now || now.step.action !== "prompt") return undefined;
    const lands = now.start + (now.end - now.start) * LANDED;
    const before = prompts[at - 1]?.step;
    if (t < lands && before?.action === "prompt") return { ...before.data, ink: 1 - part(t, now.start, now.start + 0.18) };
    return { ...now.step.data, ink: t < lands ? 0 : 1 };
  }

  /** When the overview of a team is there, and how many are in it. */
  private team(t: number): number {
    let count = 0;
    for (const { step, start, end } of this.plan.steps) {
      if (step.action !== "spawn" || t < (start + end) / 2) continue;
      if (t < Math.max(...step.data.agents.map(({ id }) => this.until(id))) + 0.5) count += step.data.agents.length;
    }
    return count > 1 ? count : 0;
  }

  /** When a subagent has nothing left to do. */
  private until(id: string): number {
    return Math.max(0, ...this.plan.steps.flatMap(({ step, end }) => (step.agent === id || step.meanwhile?.some((deed) => deed.agent === id) || (step.action === "spawn" && step.data.agents.some((agent) => agent.id === id)) ? [end] : [])));
  }

  private findErrands(): Errand[] {
    const { steps, stops } = this.plan;
    const known = (id: string) => (this.helpers.includes(id) ? id : "main");
    const all: Errand[] = [];
    for (const { path, step, kind, start, end } of stops) {
      if (kind === "read" || kind === "edit") all.push({ agent: known((steps[step] as CoursePlan["steps"][number]).step.agent), kind, path, start, end });
    }
    const own = steps.map(({ step, start, end }) => ({ agent: known(step.agent), start, end }));
    for (const { step, start, end } of steps) {
      if (step.action === "search") all.push({ agent: known(step.agent), kind: "search", start, end });
      if (["prompt", "commit", "spawn", "end"].includes(step.action)) all.push({ agent: "main", kind: "home", start, end });
      // Between its own steps, a subagent goes wherever it was at work meanwhile.
      for (const [agent, deeds] of Map.groupBy(step.meanwhile ?? [], (deed) => deed.agent)) {
        const each = (end - start) / deeds.length;
        for (const [nth, { action, text }] of deeds.entries()) {
          const at = { start: start + nth * each, end: start + (nth + 1) * each };
          const busy = own.some((slot) => slot.agent === agent && at.start < slot.end && slot.start < at.end);
          if (this.helpers.includes(agent) && !busy && (action === "read" || action === "edit") && this.stackOf.has(text)) all.push({ agent, kind: action, path: text, ...at });
        }
      }
    }
    return all.sort((a, b) => a.start - b.start);
  }

  /**
   * Where a pencil wants to be. It goes down the lines of an article as it
   * reads, moves along the last ones as it writes, and runs across all columns
   * in a search. In between it stays where it is.
   */
  private goal(id: string, t: number): Point {
    const { page, folio, body } = this.sheet;
    const errand = this.errands.findLast((item) => item.agent === id && item.start <= t + 0.06);
    const nth = this.helpers.indexOf(id);
    // A pencil that is not needed lies at the edge of the page, where it hides nothing.
    const rest = { x: page.x + page.w - 30, y: folio.y + folio.h * 0.6 };
    if (nth >= 0 && (!errand || t > this.until(id))) {
      // Editors wait at the edge of the page, one below the other, and go back there.
      const room = Math.min(66, (body.h - 90) / Math.max(1, this.helpers.length));
      return { x: rest.x, y: rest.y + 70 + room * nth };
    }
    const k = errand ? part(t, errand.start, errand.end) : 0;
    if (!errand || errand.kind === "home") return rest;
    if (errand.kind === "search") {
      const way = easeInOut(part(k, 0.02, 0.72));
      return { x: body.x + body.w * (0.02 + 0.94 * way), y: body.y + body.h * (0.5 - 0.36 * Math.cos(way * Math.PI * 3)) };
    }
    const box = this.places(t).get(errand.path as string) ?? { x: 0, y: 0, w: 60, h: 60 };
    const text = { y: box.y + Math.min(HEAD, box.h * 0.4), h: Math.max(8, box.h - HEAD) };
    if (errand.kind === "read") return { x: box.x + box.w * (0.66 + 0.1 * Math.sin(k * Math.PI * 4)), y: text.y + text.h * (0.08 + 0.8 * k) };
    return { x: box.x + box.w * (0.3 + 0.5 * (0.5 - 0.5 * Math.cos(k * Math.PI * 6))), y: text.y + text.h * (0.62 + 0.3 * easeOut(k)) };
  }

  agent(id: string, t: number): Point {
    const { x, y } = along(this.ways.get(id) ?? (this.ways.get("main") as View[]), t);
    return { x, y };
  }

  camera(t: number): View {
    return along(this.view, t);
  }

  /** The middle of all articles, which decides on which side of one its code goes. */
  private center(t: number): number {
    const places = this.places(t);
    return [...places.values()].reduce((sum, { x, w }) => sum + x + w / 2, 0) / Math.max(1, places.size);
  }

  /** How wide the slip with the code of an edit is going to be, in pixels. The size of a panel depends only on the frame. */
  private proofWidth(steps: Step[]): number {
    const bare = { frame: this.plan.frame, inset: 0 } as Scene;
    return Math.max(0, ...steps.map((step) => (step.action === "edit" && hasCode(step) ? panel(bare, step.data.lines, { title: step.data.path.split("/").slice(-2).join("/") }).w : 0)));
  }

  /** What the camera should have in view at a moment: the whole page, or an article with the page around it. */
  private aim(t: number): View {
    const { width, height, safe } = this.plan.frame;
    const { page } = this.sheet;
    const { steps, stops } = this.plan;
    const isWide = width > height;
    const count = this.team(t);
    const isUpright = width < height;
    const bottom = safeBottom(this.plan.frame, 0);
    const inset = count > 0 ? stripRoom(this.plan.frame, count) : safe.y;
    /** How far the middle of what is free is below that of the frame. */
    const lower = (inset - (height - bottom)) / 2;
    // The margins of the page may be outside of the safe part, as there is nothing on them.
    const wide = Math.min(1, (width - 40) / page.w, (bottom - inset + (isUpright ? 104 : -16)) / page.h);
    const whole = { x: 0, y: -lower / wide, zoom: wide };
    const active = steps.flatMap((slot, index) => (slot.start <= t && t < slot.end ? [{ ...slot, index }] : []));
    const visits = stops.filter((stop) => (stop.kind === "read" || stop.kind === "edit") && stop.end > t && active.some((slot) => slot.index === stop.step));
    // A glance is over before the camera would be there.
    const isBrief = active.every(({ step }) => step.action !== "edit" && step.seconds < GLANCE);
    if (visits.length === 0 || isBrief) return whole;
    const boxes = [...new Set(visits.slice(0, active.length > 1 ? 4 : 2).map((stop) => stop.path))].map((path) => this.places(t).get(path) as Box);
    const [left, right] = [Math.min(...boxes.map(({ x }) => x)), Math.max(...boxes.map(({ x, w }) => x + w))];
    const [up, down] = [Math.min(...boxes.map(({ y }) => y)), Math.max(...boxes.map(({ y, h }) => y + h))];
    const edits = active.filter(({ step }) => step.action === "edit");
    const code = edits.some(({ step }) => hasCode(step));
    // A team is followed from far enough away to see everybody.
    if (count > 0) return whole;
    const near = edits.some(({ step }) => step.spotlight) ? 1.7 : edits.length > 0 ? (code ? 1.5 : 1.7) : READING;
    // An article that is as wide as most of the page is best seen with all of the page.
    if (isWide && right - left > page.w * BROAD) return whole;
    const proof = code && isWide ? this.proofWidth(edits.map(({ step }) => step)) : 0;
    const free = { w: width - (proof > 0 ? proof + PROOF_GAP + 90 : width * 0.2), h: safe.h * (code && !isWide ? 0.46 : 0.94) };
    const fits = Math.min(free.w / (right - left), free.h / (down - up + 60));
    const zoom = clamp(Math.max(near, edits.length > 0 ? 420 / (right - left) : 0), Math.min(1, fits), Math.max(1, Math.min(2.1, fits)));
    const middle = { x: (left + right) / 2, y: (up + down) / 2 };
    // The code goes beside the article, or below it in a square or upright frame, so the article makes room.
    const side = middle.x > this.center(t) ? 1 : -1;
    const room = (right - left) * zoom;
    // It is in the middle of what the code leaves free, but never closer to it than the gap.
    const aside = proof > 0 ? Math.max(proof + 48 + PROOF_GAP + room / 2, (width + proof + PROOF_GAP) / 2) - width / 2 : 0;
    const above = code && !isWide ? (isUpright ? height / 2 - inset - (bottom - inset) * 0.27 : height * 0.22) : 0;
    const half = { x: width / 2 / zoom, y: height / 2 / zoom };
    const reach = Math.max(0, page.w / 2 + RIM - half.x);
    // The view begins below the headline, so that its lines are never cut in half.
    const top = zoom < READING - 0.01 ? whole.y : this.sheet.folio.y - 12 + half.y;
    const low = Math.max(top, page.y + page.h + RIM - half.y);
    if (isUpright) {
      // There is room above the article for the headline too, so nothing has to be kept out of view.
      const loose = Math.max(0, page.h / 2 + RIM - safe.h / 2 / zoom);
      return { x: clamp(middle.x, -reach, reach), y: above ? middle.y + above / zoom : clamp(middle.y, -loose, loose) - lower / zoom, zoom };
    }
    return {
      x: proof > 0 ? middle.x - (side * aside) / zoom : clamp(middle.x, -reach, reach),
      y: above ? Math.max(top, middle.y + above / zoom) : clamp(middle.y, top, low),
      zoom,
    };
  }
}
