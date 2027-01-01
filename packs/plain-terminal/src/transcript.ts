import { clamp, easeInOut, part, scrolled, shortName, streamLines, wrapped, type Box, type Course, type CoursePlan, type FileInfo, type Point, type Row, type Scene } from "@atogaki/stage";
import { change, CHAR, crop, fold, gridOf, shorten, type Grid, type Step } from "./grid.js";
import { LEAVE, prints, teamsOf, type Act, type Job, type Team } from "./jobs.js";
import { listingOf, type Listing } from "./listing.js";

/**
 * When things happen within a step, as shares of it. The sounds of the pack
 * and its animations go by the same numbers.
 */
export const TIMES = {
  /** A first line is typed, or printed for files. */
  typed: { prompt: [0.03, 0.56], search: [0, 0.3], edit: [0, 0.08], run: [0, 0.28], web: [0, 0.24], commit: [0, 0.34] },
  /** The answer to it arrives at the right edge. */
  answer: { search: 0.42, run: 0.45, web: 0.6, commit: 0.5 },
  /** The opening prompt has been read, and the listing of the repo follows. */
  listing: [0.8, 0.97],
  /** The lines of an edit. */
  body: [0.1, 0.78],
  /** Other files that changed along with it. */
  also: [0.8, 0.94],
} as const;

/** How much of a step's first line has been typed. */
export const typed = (action: keyof typeof TIMES.typed, p: number): number => part(p, TIMES.typed[action][0], TIMES.typed[action][1]);

/** When a line of a command's output is printed, as a share of the step. */
export const said = (nth: number, count: number): number => TIMES.answer.run + 0.01 + (0.16 * nth) / count;

/** How long before a step the page begins to move for it, in seconds. */
const LEAD = 0.14;

/** How far apart the path of the page is worked out, per second. */
const RATE = 60;

/** Half the time over which the cursor's path is evened out. It makes a glide of every jump. */
const GLIDE = 0.07;

/** Lines of code that go by faster than this many seconds each are printed, and not typed. */
const TYPED = 0.2;

/** Room above and below the lines of jobs that stay in view. */
const PIN = 22;

/** Room that the large numbers at the end leave below them, for the rules that close the bill and for the credit. */
const ENDING = 285;

/** One line about a file. */
export interface Entry {
  path: string;
  /** What is shown of the path. */
  text: string;
  x: number;
  y: number;
  h: number;
  /** Where the line's answer ends. */
  right: number;
  start: number;
  end: number;
  /** How long the file is at that time. Nothing if it is not there yet. */
  lines: number;
  change?: { added: number; removed: number; created: boolean };
}

/** What one step prints. All positions are in the transcript, which is as wide as the frame and has no end. */
export interface Block {
  index: number;
  step: Step;
  start: number;
  end: number;
  y: number;
  h: number;
  /** The first line, or several if it is long. */
  head: string[];
  /** The files it names, each on a line of its own. */
  entries: Entry[];
  /** Output of a command, or the lines of a change, with their text size and line height. */
  rows: Row[];
  size: number;
  line: number;
  /** Where the rows begin, and how much of them is in view at once. */
  body: number;
  window: number;
  /** Whether the cursor writes the rows letter by letter, or they are printed above it. */
  typed: boolean;
  /** When the trouble that a failed check began was over. */
  healed: number;
}

/** The cursor: its left edge, the middle of its line, and the size of the text it stands in. */
interface Caret extends Point {
  size: number;
}

/** Signs of a change whose lines are not known: one for each line, as long as there is room for them. */
export function tally(added: number, removed: number, most: number): { plus: number; minus: number } {
  const scale = Math.min(1, most / Math.max(1, added + removed));
  return { plus: added > 0 ? Math.max(1, Math.round(added * scale)) : 0, minus: removed > 0 ? Math.max(1, Math.floor(removed * scale)) : 0 };
}

/** The large numbers at the end: which there are, and how large they can be. */
export function sums(step: Extract<Step, { action: "end" }>, grid: Grid): { size: number; row: number; items: { sign: "file" | "added" | "removed"; value: number }[] } {
  const { files, added, removed } = step.data;
  const items = ([["file", files], ["added", added], ["removed", removed]] as const).filter(([, value]) => value > 0).map(([sign, value]) => ({ sign, value }));
  const longest = Math.max(1, ...items.map(({ value }) => value.toLocaleString("en-US").length));
  const size = Math.round(Math.min(grid.size * 4.1, (grid.right - grid.left) / ((longest + 2) * CHAR)));
  return { size, row: Math.round(size * 1.14), items };
}

/**
 * The whole transcript of a film, set before the first frame is drawn: what
 * every step prints and on which line, how the page moves up, and where the
 * cursors are. The world and the animations only read from it.
 */
export class Transcript implements Course {
  readonly grid: Grid;
  readonly blocks: Block[] = [];
  readonly listing: (Listing & { y: number; start: number; end: number }) | undefined;
  readonly teams: Team[];
  readonly jobs = new Map<string, Job>();
  private readonly byStep = new Map<number, Block>();
  /** Every line about a file, in order of time. In a job's line there is always the latest thing it does. */
  private readonly lines = new Map<string, { at: number; entry?: Entry; job?: Job; act?: Act }[]>();
  private readonly listed = new Map<string, Box>();
  private readonly page: number[] = [];

  constructor(private readonly plan: CoursePlan) {
    const { steps, files, frame } = plan;
    this.grid = gridOf(frame);
    const { grid } = this;
    this.teams = teamsOf(steps, grid);
    for (const team of this.teams) for (const job of team.jobs) this.jobs.set(job.id, job);
    let y = grid.top;
    let loose = true;
    const list = (start: number, end: number) => {
      const listing = listingOf(files, grid, grid.head + (grid.foot - grid.head) * 0.9 - y - grid.row * 0.7);
      if (!listing) return undefined;
      const placed = { ...listing, y: y + (y > grid.top ? Math.round(grid.row * 0.7) : 0), start, end };
      for (const file of listing.files) this.listed.set(file.path, { x: file.x, y: placed.y + file.y, w: file.w, h: listing.row });
      y = placed.y + listing.h;
      loose = true;
      return placed;
    };
    const opening = steps[0]?.step.action === "prompt" ? steps[0] : undefined;
    let listing = opening ? undefined : list(0, 0.4);
    for (const [index, { step, start, end }] of steps.entries()) {
      if (this.jobs.has(step.agent) && !prints(step)) {
        this.follow(index);
        continue;
      }
      const airy = step.action === "prompt" || step.action === "end" || step.action === "spawn" || step.action === "commit" || prints(step) || (step.action === "search" && step.data.paths.length > 0) || (step.also?.length ?? 0) > 0;
      // A prompt begins a new page, so what was before it has to fit above the frame.
      if (index > 0) y += step.action === "prompt" ? grid.top : Math.round(grid.row * (step.action === "end" ? 1.4 : airy || loose ? 0.6 : 0));
      const block = this.print(index, step, start, end, y);
      this.blocks.push(block);
      this.byStep.set(index, block);
      y += block.h;
      loose = airy;
      if (index === 0 && opening) listing = list(start + (end - start) * TIMES.listing[0], start + (end - start) * TIMES.listing[1]);
    }
    this.listing = listing;
    for (const list of this.lines.values()) list.sort((a, b) => a.at - b.at);
    this.move();
  }

  /** Notes that a file is on a line from some moment on. */
  private note(path: string, line: { at: number; entry?: Entry; job?: Job; act?: Act }): void {
    this.lines.set(path, [...(this.lines.get(path) ?? []), line]);
  }

  /** A step of a background job that prints nothing: its files are in the job's own line. */
  private follow(index: number): void {
    const { step, start } = this.plan.steps[index] as Scene["steps"][number];
    const job = this.jobs.get(step.agent) as Job;
    for (const act of job.acts) if (act.step === index && (act.action === "read" || act.action === "edit")) this.note(act.text, { at: act.start, job, act });
    const others = [...(step.action === "search" ? step.data.paths : []), ...(step.also ?? []).map(({ path }) => path)];
    for (const path of others) this.note(path, { at: start, job });
  }

  /** How long a file is once everything that ended by `t` has changed it. */
  private length(path: string, t: number): number {
    const file = this.plan.files.find((item) => item.path === path);
    let lines = file?.before ?? 0;
    for (const { step, end } of this.plan.steps) {
      if (end > t + 0.001) continue;
      for (const item of [...(step.action === "edit" ? [step.data] : []), ...(step.also ?? [])]) if (item.path === path) lines += item.added - item.removed;
    }
    return Math.max(0, Math.round(lines));
  }

  /** Lists files below a line, in two columns if there are many. */
  private list(paths: { path: string; start: number; end: number; change?: Entry["change"] }[], y: number, right: number): Entry[] {
    const { grid } = this;
    const columns = paths.length > 4 ? 2 : 1;
    const wide = (right - grid.left + grid.size) / columns;
    return paths.map(({ path, start, end, change: changed }, index) => {
      const x = grid.left + (index % columns) * wide;
      const answer = changed ? change(changed.added, changed.removed).length + 2 : 0;
      const room = Math.floor((wide - grid.size) / (grid.size * CHAR)) - answer;
      return {
        path, start, end, x, y: y + Math.floor(index / columns) * grid.row, h: grid.row, right: x + wide - grid.size,
        text: shorten(path, room), lines: this.length(path, start), ...(changed ? { change: changed } : {}),
      };
    });
  }

  /** Sets what one step prints, from `y` down. */
  private print(index: number, step: Step, start: number, end: number, y: number): Block {
    const { grid, plan } = this;
    const { row, size, left, right, cols } = grid;
    const block: Block = { index, step, start, end, y, h: row, head: [], entries: [], rows: [], size, line: row, body: y + row, window: 0, typed: false, healed: Infinity };
    const at = (share: number) => start + (end - start) * share;
    const below = () => y + block.head.length * row;
    switch (step.action) {
      case "prompt":
        block.head = fold(step.data.text, cols);
        block.h = block.head.length * row;
        break;
      case "read": {
        const { paths, total } = step.data;
        const each = (end - start) / paths.length;
        block.entries = paths.map((path, nth) => ({ path, text: shorten(path, cols - 8), x: left, y: y + nth * row, h: row, right, start: start + nth * each, end: start + (nth + 1) * each, lines: this.length(path, start) }));
        block.h = (paths.length + (total > paths.length ? 1 : 0)) * row;
        break;
      }
      case "search": {
        const { query, paths } = step.data;
        const each = (end - at(0.4)) / Math.max(1, paths.length);
        block.head = fold(query, cols - 8);
        block.body = below();
        block.entries = this.list(paths.map((path, nth) => ({ path, start: at(0.4) + nth * each, end: at(0.4) + (nth + 1) * each })), below(), right);
        block.h = block.head.length * row + new Set(block.entries.map((entry) => entry.y)).size * row;
        break;
      }
      case "edit": this.change(block, step); break;
      case "run": {
        block.head = fold(step.data.command, cols - 6);
        block.rows = step.data.output.flatMap((text) => wrapped([{ op: " ", text }], cols));
        block.body = below();
        block.window = block.rows.length * row;
        block.h = block.head.length * row + block.window;
        const isCheck = (item: Step) => item.action === "run" && ["test", "build", "lint"].includes(item.data.class) && item.data.ok;
        const cure = plan.steps.find((item) => item.start >= end - 0.001 && isCheck(item.step));
        if (cure) block.healed = cure.start + (cure.end - cure.start) * TIMES.answer.run;
        break;
      }
      case "web": block.head = [crop(`${step.data.method} ${step.data.host}`, cols - 6)]; break;
      case "commit":
        block.head = fold(step.data.subject, cols - 14);
        block.h = block.head.length * row;
        break;
      case "spawn": {
        const own = step.data.agents.map(({ id }) => this.jobs.get(id));
        let top = y;
        for (const job of own) {
          if (job) job.y = top;
          top += job?.team.row ?? row;
        }
        block.h = top - y;
        break;
      }
      case "end": {
        const { items, row: high } = sums(step, grid);
        block.h = Math.max(1, items.length) * high;
        break;
      }
    }
    for (const entry of block.entries) this.note(entry.path, { at: entry.start, entry });
    return block;
  }

  /**
   * Sets an edit: the file, its changed lines, and the other files that
   * changed meanwhile. Short changes are set in the size of the shell, and
   * the turning point in a larger one. Long ones get smaller text, but never
   * so small that nobody can read it. If two agents write at the same time,
   * each has only half of the page, in which its lines move up.
   */
  private change(block: Block, step: Extract<Step, { action: "edit" }>): void {
    const { grid, plan } = this;
    const { row, left, right, cols } = grid;
    const { path, added, removed, created, lines } = step.data;
    const { index, start, end, y } = block;
    const own = { added, removed, created: created ?? false };
    block.entries = [{ path, text: shorten(path, cols - 2 - change(added, removed).length), x: left, y, h: row, right, start, end, lines: this.length(path, start), change: own }];
    const pad = Math.round(row * 0.14);
    block.body = y + row + pad;
    const wide = right - left;
    const longest = Math.max(1, ...lines.map(({ text }) => text.length));
    const set = (size: number) => {
      block.size = size;
      block.line = Math.round(size * 1.5);
      block.rows = wrapped(lines, Math.floor(wide / (size * CHAR)));
    };
    const most = step.spotlight && lines.length <= 4 ? grid.size * 1.6 : grid.size;
    set(Math.round(clamp(wide / (longest * CHAR), grid.least, most)));
    if (block.rows.length > 12) {
      // Long code may wrap a line now and then, but most of its lines should not.
      const usual = lines.map(({ text }) => text.length).sort((a, b) => a - b)[Math.floor(lines.length * 0.85)] ?? 1;
      set(Math.round(clamp(wide / (usual * CHAR), grid.least, block.rows.length > 32 ? grid.least : grid.least + 4)));
    }
    const team = this.teams.find((item) => item.start <= start && start < item.end);
    const rivals = plan.steps.some((item, at) => at !== index && item.step.agent !== step.agent && prints(item.step) && item.start < end - 0.05 && start < item.end - 0.05);
    const visible = rivals ? Math.max(3, Math.floor(((grid.rest - (team ? this.pinned(team) : grid.top)) / 2 - row * 1.6 - pad * 2) / block.line)) : Infinity;
    block.window = Math.min(block.rows.length, visible) * block.line;
    if (lines.length === 0) block.window = added + removed > 0 ? row : 0;
    const changed = block.rows.filter(({ op }) => op !== " ").length;
    block.typed = changed === 0 || ((end - start) * (TIMES.body[1] - TIMES.body[0])) / changed >= TYPED;
    const also = step.also ?? [];
    const each = ((end - start) * (TIMES.also[1] - TIMES.also[0])) / Math.max(1, also.length);
    const from = start + (end - start) * TIMES.also[0];
    const next = block.body + block.window + (block.window > 0 ? pad : 0);
    const others = this.list(also.map((item, nth) => ({ path: item.path, start: from + nth * each, end: from + (nth + 1) * each, change: { added: item.added, removed: item.removed, created: item.created ?? false } })), next, right);
    block.entries.push(...others);
    block.h = next + new Set(others.map((entry) => entry.y)).size * row - y;
  }

  /** Height of the lines of a team at the top of the frame, with the space around them. */
  pinned(team: Team): number {
    return this.grid.pin + team.jobs.length * team.row + PIN;
  }

  /** What a step printed, if it printed something of its own. */
  block(index: number): Block | undefined {
    return this.byStep.get(index);
  }

  /** The block for a step that an animation is given. */
  blockOf(step: Step): Block | undefined {
    return this.blocks.find((block) => block.step === step);
  }

  /** What a job is at, or did last. A step of the film goes before what is said to happen meanwhile. */
  act(job: Job, t: number): Act | undefined {
    return job.acts.findLast((act) => act.step !== undefined && act.start <= t && t < act.end) ?? job.acts.findLast((act) => act.start <= t);
  }

  /** How much the lines of a team are held in view, from 0 to 1. They make way for a prompt, and for the end. */
  held(team: Team, t: number): number {
    const { steps } = this.plan;
    let hold = 1 - easeInOut(part(t, team.end, team.end + LEAVE));
    for (const { step, start, end } of steps) {
      if (start < team.start) continue;
      if (step.action === "end") hold = Math.min(hold, 1 - easeInOut(part(t, start, start + LEAVE)));
      if (step.action === "prompt") hold = Math.min(hold, 1 - Math.min(part(t, start, start + 0.2), 1 - part(t, end, end + 0.2)));
    }
    return hold;
  }

  /** The top of a job's line: where it was printed, or at the top of the frame once the page has moved past that. */
  jobY(job: Job, t: number): number {
    const pin = this.above(t) + this.grid.pin + job.slot * job.team.row;
    return job.y + Math.max(0, pin - job.y) * this.held(job.team, t);
  }

  /**
   * The upper end of what is in view, below the lines of jobs if they are held
   * there. Jobs that join a team later are printed further down, so every line
   * counts from when it gets to the top, and not only the lowest.
   */
  ceiling(t: number): number {
    const top = this.above(t);
    return this.teams.reduce((most, team) => {
      if (t < team.start || t > team.end + LEAVE) return most;
      const held = team.jobs.filter((job) => t >= job.from && this.jobY(job, t) - job.y > 0.5);
      return Math.max(most, ...held.map((job) => this.jobY(job, t) + team.row + PIN * this.held(team, t)));
    }, top);
  }

  /** The top of an edit's first line, which stays in view as long as there is something of the edit below it. */
  headY(block: Block, t: number): number {
    if (block.step.action !== "edit" || block.window <= this.grid.row) return block.y;
    const top = this.ceiling(t);
    const pin = top + this.grid.row * (top > this.above(t) + 1 ? 0.14 : 0.4);
    return clamp(pin, block.y, Math.max(block.y, block.body + block.window - this.grid.row - block.line));
  }

  /** How far the lines of an edit have been written. */
  written(block: Block, t: number): number {
    return part(part(t, block.start, block.end), TIMES.body[0], TIMES.body[1]);
  }

  /** Rows that have moved out of the part of the page that an edit has to itself. */
  passed(block: Block, t: number): number {
    const visible = Math.round(block.window / block.line);
    return block.rows.length > visible && block.step.action === "edit" ? scrolled(block.rows, visible, this.written(block, t)) : 0;
  }

  /** The upper edge of the frame in the transcript. */
  above(t: number): number {
    const at = clamp(t * RATE, 0, this.page.length - 1.001);
    const [a, b] = [this.page[Math.floor(at)] as number, this.page[Math.floor(at) + 1] as number];
    // Whole pixels keep the letters sharp.
    return Math.round(a + (b - a) * (at % 1));
  }

  camera(t: number): Point & { zoom: number } {
    return { x: this.grid.width / 2, y: this.above(t) + this.grid.height / 2, zoom: 1 };
  }

  /** Where the upper edge of the frame should be for what goes on at `t`. */
  private aim(t: number): number {
    const { grid, listing } = this;
    const { head, foot, rest, row } = grid;
    const seen = this.blocks.filter((block) => block.start <= t + LEAD);
    const open = seen.filter((block) => block.end > t);
    const team = this.teams.find((item) => item.start <= t && t < item.end);
    const room = rest - (team ? this.pinned(team) : row);
    let goal = listing && t + LEAD >= listing.start ? listing.y + listing.h - head - (foot - head) * 0.94 : 0;
    for (const block of open.length > 0 ? open : seen.slice(-1)) {
      const { action } = block.step;
      const bottom = block.y + block.h;
      if (action === "prompt") goal = Math.max(goal, block.y - grid.top);
      else if (action === "end") goal = Math.max(goal, bottom - (foot - ENDING));
      else if (block.h <= room) goal = Math.max(goal, bottom - rest);
      else {
        const progress = streamLines(block.rows, this.written(block, t + LEAD));
        const at = progress.findIndex((done) => done < 1);
        const front = block.body + (at < 0 ? block.rows.length : at + (progress[at] as number)) * block.line;
        const also = t > block.start + (block.end - block.start) * (TIMES.body[1] - 0.04) ? bottom : front + block.line * 2;
        goal = Math.max(goal, Math.min(bottom, also) - rest);
      }
    }
    return goal;
  }

  /** Works out the path of the page: a spring that is pulled up by whatever is printed next, and never goes back. */
  private move(): void {
    const stiff = 11;
    let [at, speed, goal] = [0, 0, 0];
    for (let tick = 0; tick <= Math.ceil((this.plan.duration + 1) * RATE) + 1; tick++) {
      goal = Math.max(goal, this.aim(tick / RATE));
      speed += (stiff * stiff * (goal - at) - 2 * stiff * speed) / RATE;
      at += speed / RATE;
      this.page.push(at);
    }
  }

  /** The line below everything that has been printed, where the next one will begin. `gap` is the room above it, in lines. */
  private next(t: number, gap = 0.6): Caret {
    const { grid, listing } = this;
    let y = listing && t >= listing.start ? listing.y + listing.h * part(t, listing.start, listing.end) : grid.top;
    for (const block of this.blocks) if (block.start <= t) y = Math.max(y, block.y + block.h);
    return { x: grid.left, y: y + grid.row * (gap + 0.5), size: grid.size };
  }

  /** A place in a text of several lines, `k` of the way through it. */
  private along(lines: string[], k: number, y: number): Caret {
    const { left, row, size } = this.grid;
    let rest = clamp(k) * lines.reduce((sum, line) => sum + line.length, 0);
    for (const [index, line] of lines.entries()) {
      if (rest <= line.length || index === lines.length - 1) return { x: left + rest * size * CHAR, y: y + (index + 0.5) * row, size };
      rest -= line.length;
    }
    return { x: left, y: y + row / 2, size };
  }

  /** Where the cursor is while it prints a block. */
  private inside(block: Block, t: number): Caret {
    const { grid, listing } = this;
    const { left, row, size } = grid;
    const { step, head, y } = block;
    const p = part(t, block.start, block.end);
    switch (step.action) {
      case "prompt":
        if (block.index === 0 && listing && t >= listing.start) return this.next(t);
        return this.along(head, typed("prompt", p), y);
      case "read": {
        const entry = block.entries[Math.min(block.entries.length - 1, Math.floor(p * block.entries.length))] as Entry;
        return { x: entry.x + (entry.text.length + 1) * size * CHAR, y: entry.y + row / 2, size };
      }
      case "edit": {
        const entry = block.entries[0] as Entry;
        const headline = this.headY(block, t) + row / 2;
        const k = this.written(block, t);
        const wide = entry.text.length * size * CHAR;
        if (k <= 0) return { x: left + wide * typed("edit", p), y: headline, size };
        if (block.rows.length === 0) {
          const { plus, minus } = tally(step.data.added, step.data.removed, grid.cols - 2);
          return block.window > 0 ? { x: left + (plus + minus) * k * size * CHAR, y: block.body + row / 2, size } : { x: left + wide, y: headline, size };
        }
        const progress = streamLines(block.rows, k);
        const now = progress.findIndex((done) => done < 1);
        const at = now < 0 ? block.rows.length - 1 : now;
        const lines = (at + 0.5 - this.passed(block, t)) * block.line;
        const letters = (block.rows[at] as Row).text.length * block.size * CHAR;
        if (now < 0) return { x: left + letters, y: block.body + lines, size: block.size };
        if (!block.typed) return { x: left, y: block.body + Math.min(lines + block.line, block.window + block.line / 2), size: block.size };
        return { x: left + letters * (progress[at] as number), y: block.body + lines, size: block.size };
      }
      case "spawn": {
        const jobs = step.data.agents.map(({ id }) => this.jobs.get(id)).filter((job) => job !== undefined);
        const job = jobs.findLast(({ from }) => from <= t);
        if (!job || p > 0.55) return this.next(t);
        return { x: left + (job.name.length + 1) * job.team.size * CHAR, y: job.y + job.team.row / 2, size: job.team.size };
      }
      case "end": {
        const { size: large, row: high, items } = sums(step, grid);
        if (items.length === 0) return { x: left, y: y + high / 2, size: large };
        const at = Math.min(items.length - 1, Math.floor(part(p, 0.04, 0.34) * items.length));
        return { x: left + large * 0.86 + (items[at]?.value.toLocaleString("en-US").length ?? 1) * large * CHAR, y: y + (at + 0.5) * high, size: large };
      }
      default: {
        // As in any shell, it goes to the next line when a command is sent off, and waits there for the answer.
        const { action } = step;
        if (p <= TIMES.typed[action][1] + 0.04) return this.along(head, typed(action, p), y);
        const printed = action === "run" ? block.rows.filter((_, nth) => p > said(nth, block.rows.length)).length : Math.max(0, ...block.entries.filter((entry) => entry.start <= t).map((entry) => (entry.y - block.body) / row + 1));
        return { x: left, y: y + (head.length + printed + 0.5) * row, size };
      }
    }
  }

  /** The columns of a job's line: how many characters its name gets, and where the rest of the line begins. */
  columns(team: Team): { name: number; from: number; room: number } {
    const char = team.size * CHAR;
    const cols = Math.floor((this.grid.right - this.grid.left) / char);
    const name = Math.min(Math.max(...team.jobs.map((job) => job.name.length)), Math.floor(cols * 0.42));
    return { name, from: this.grid.left + (name + 2) * char, room: cols - name - 2 - 11 };
  }

  /** What a job's line says about an act: files go by their name, as there is no room for their folders. */
  said(team: Team, act: Act): string {
    const { room } = this.columns(team);
    return act.action === "read" || act.action === "edit" ? shorten(shortName(act.text), room) : crop(act.text, room);
  }

  /** Where an agent's cursor would be if it could jump. */
  private caret(id: string, t: number): Caret {
    const job = this.jobs.get(id);
    if (job && t >= job.from) {
      const act = this.act(job, t);
      const block = act?.step === undefined || t >= act.end ? undefined : this.byStep.get(act.step);
      if (block) return this.inside(block, t);
      const { size, row } = job.team;
      const { name, from } = this.columns(job.team);
      const x = act ? from + (this.said(job.team, act).length + 1) * size * CHAR : this.grid.left + (Math.min(name, job.name.length) + 1) * size * CHAR;
      return { x, y: this.jobY(job, t) + row / 2, size };
    }
    const own = this.blocks.findLast((block) => block.start <= t && (block.step.agent === id || (id === "main" && !this.known(block.step.agent))));
    if (!own) return id === "main" ? { x: this.grid.left, y: this.grid.top + this.grid.row / 2, size: this.grid.size } : this.caret("main", t);
    // While it waits for somebody else, it keeps a little more distance from their cursor.
    return t < own.end || own.step.action === "end" ? this.inside(own, t) : this.next(t, 1.1);
  }

  /** Whether a step belongs to somebody else than the main agent. */
  private known(id: string): boolean {
    return id !== "main" && this.plan.steps.some(({ step }) => step.action === "spawn" && step.data.agents.some((agent) => agent.id === id));
  }

  /** The cursor of an agent, with its jumps evened out into quick glides. */
  cursor(id: string, t: number): Caret {
    const sum = { x: 0, y: 0, size: 0 };
    const steps = 16;
    for (let step = 0; step <= steps; step++) {
      const weight = (1 - Math.cos(((step + 1) / (steps + 2)) * Math.PI * 2)) / (steps + 2);
      const { x, y, size } = this.caret(id, Math.max(0, t + ((step / steps) * 2 - 1) * GLIDE));
      sum.x += x * weight;
      sum.y += y * weight;
      sum.size += size * weight;
    }
    return sum;
  }

  agent(id: string, t: number): Point {
    const { x, y, size } = this.cursor(id, t);
    return { x: x + (size * CHAR) / 2, y };
  }

  /** The latest line about a file, if there has been one. */
  latest(path: string, t: number): { entry?: Entry; job?: Job; act?: Act } | undefined {
    return this.lines.get(path)?.findLast(({ at }) => at <= t);
  }

  /**
   * The line that a file is on: the latest that names it, or its place in
   * the listing. When that has moved out of the frame, the file waits at
   * the edge, next to the others, so that there is always something to point
   * at.
   */
  place(file: FileInfo, t: number): Box {
    const { grid } = this;
    const char = grid.size * CHAR;
    const line = this.latest(file.path, t) ?? (this.listed.has(file.path) ? undefined : this.lines.get(file.path)?.[0]);
    let box = this.listed.get(file.path) ?? { x: grid.left, y: grid.top, w: char * 8, h: grid.row };
    if (line?.job) {
      const { team } = line.job;
      const { from } = this.columns(team);
      box = { x: from, y: this.jobY(line.job, t), w: (line.act ? this.said(team, line.act).length : 8) * team.size * CHAR, h: team.row };
    } else if (line?.entry) {
      const { entry } = line;
      const own = this.blocks.find((block) => block.step.action === "edit" && block.entries[0] === entry);
      box = { x: entry.x, y: own ? this.headY(own, t) : entry.y, w: entry.text.length * char, h: entry.h };
    }
    const top = line?.job ? this.above(t) : this.ceiling(t) + 8;
    const bottom = this.above(t) + grid.height - 8;
    const spare = { w: Math.min(box.w, char * 4), h: grid.row * 0.6 };
    const count = this.plan.files.length;
    const x = grid.left + ((file.index + 0.5) / count) * (grid.right - grid.left) - spare.w / 2;
    // It moves over while it still is on its way out, so that it does not jump at the edge.
    const away = Math.max(1 - part(box.y - top, 0, grid.row * 2), part(box.y + box.h, bottom - grid.row * 2, bottom));
    const k = easeInOut(line?.job ? 0 : away);
    return { x: box.x + (x - box.x) * k, y: clamp(box.y, top, bottom - spare.h), w: box.w + (spare.w - box.w) * k, h: box.h + (spare.h - box.h) * k };
  }
}
