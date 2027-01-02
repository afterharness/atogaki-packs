import { clamp, easeInOut, phaseShares, type Scene } from "@atogaki/stage";

/** The time that the movement keeps: when it ticks, when it is jammed, and how far its wheels have turned. */

/** Seconds between two ticks. The sounds tick at the same pace, and start each step in time with it. */
export const BEAT = 0.4;

/** Teeth that pass with every tick. */
const STEP = 0.5;

/** Share of a command after which it has passed or failed. The stage and the sounds go by the same one. */
export const VERDICT = 0.45;

/** Share of the turning point after which the mended movement begins to creep. */
export const MENDED = 0.8;

const isCheck = (kind: string): boolean => ["test", "build", "lint"].includes(kind);

/** One tick, and how far it has moved the train. */
interface Beat {
  at: number;
  /** When the next one comes. */
  next: number;
  /** Teeth that have passed before it, and that pass with it. */
  from: number;
  size: number;
}

/** A time during which nothing turns. */
export interface Jam {
  start: number;
  /** When it comes loose, or Infinity if it never does. */
  end: number;
  /** When it begins to creep, after the fix at the turning point. */
  creep: number;
  /** Whether a check failed. Other commands only make it stumble. */
  isCheck: boolean;
}

/** Progress of something that starts at a moment and takes some seconds. The moment may be Infinity, for what never comes. */
export const since = (t: number, start: number, seconds: number): number => clamp((t - start) / seconds);

/** Something in the film that stops the movement, or lets it go on. */
interface Mark {
  at: number;
  kind: "pass" | "fail" | "fix";
  /** Whether it is a check, or at least as good as one. */
  real: boolean;
}

/** How far a wheel has got within a tick: a jump, and then a slow creep up to the next. */
const tick = (age: number, length: number): number => 0.42 * clamp(age / length) + 0.58 * easeInOut(age / Math.min(0.26, length * 0.7));

/**
 * The clock of a film, planned from its steps. It ticks through everything
 * until a check fails. Then it stands still, whatever else goes on, until a
 * check passes: that is the one thing that this world is about. After the edit
 * at the turning point it already creeps, as a first sign that the fix holds.
 */
export class Clock {
  readonly jams: Jam[] = [];
  private readonly beats: Beat[] = [];

  constructor(private readonly steps: Scene["steps"], duration: number) {
    this.listen(steps, duration);
    this.plan(steps, duration);
  }

  /** Finds when the movement jams, and when it comes loose. */
  private listen(steps: Scene["steps"], duration: number): void {
    let open: Jam | undefined;
    const marks = steps.flatMap(({ step, start, end }): Mark[] => {
      const at = (share: number) => start + (end - start) * share;
      if (step.action === "run") return [{ at: at(VERDICT), kind: step.data.ok ? "pass" : "fail", real: isCheck(step.data.class) }];
      if (step.action === "edit" && step.spotlight) return [{ at: at(MENDED), kind: "fix", real: true }];
      return step.action === "end" && step.data.ok ? [{ at: start, kind: "pass", real: true }] : [];
    });
    for (const { at, kind, real } of marks.sort((a, b) => a.at - b.at)) {
      if (kind === "fail" && !real && !open) this.jams.push({ start: at, end: at + 0.6, creep: Infinity, isCheck: false });
      if (kind === "fail" && real) {
        // A second failure takes back the creeping, and nothing else, as it stands already.
        if (open && open.creep === Infinity) continue;
        if (open) open.end = at;
        open = { start: at, end: Infinity, creep: Infinity, isCheck: true };
        this.jams.push(open);
      }
      if (kind === "fix" && open) open.creep = Math.min(open.creep, at);
      if (kind === "pass" && real && open) {
        open.end = at;
        open = undefined;
      }
    }
    for (const jam of this.jams) if (jam.end > duration + 2) jam.end = Infinity;
  }

  /**
   * Sets the ticks. Every step begins with one and has as many as fit, evenly,
   * which is how the sounds place an even beat as well, so that what is seen
   * and what is heard are in step.
   */
  private plan(steps: Scene["steps"], duration: number): void {
    const times: number[] = [];
    let covered = 0;
    const fill = (from: number, to: number) => {
      const length = to - from;
      const count = Math.max(1, Math.floor(length / BEAT + 0.001));
      for (let at = 0; at < count; at++) times.push(from + (at / count) * length);
    };
    for (const { step, start, end } of steps) {
      const from = Math.max(start, covered);
      if (end - from < 0.05) continue;
      const turn = start + (end - start) * (step.action === "run" ? VERDICT : step.action === "edit" && step.spotlight ? MENDED : 2);
      if (turn > from + 0.05 && turn < end) {
        fill(from, turn);
        fill(turn, end);
      } else fill(from, end);
      covered = end;
    }
    fill(covered, Math.max(covered, duration) + 1.2);
    let from = 0;
    for (const [index, at] of times.entries()) {
      const jam = this.jamAt(at);
      if (jam && at < jam.creep) continue;
      const next = times[index + 1] ?? at + BEAT;
      // A tick that is cut short by the next step moves the train less, and not faster.
      this.beats.push({ at, next, from, size: STEP * (jam ? 0.5 : 1) * Math.min(1, (next - at) / 0.3) });
      from = this.turned(next - 1e-6);
    }
  }

  /** The jam at a moment, if there is one. */
  jamAt(t: number): Jam | undefined {
    return this.jams.find((jam) => jam.start <= t && t < jam.end);
  }

  /** Whether the movement stands still. */
  isStuck(t: number): boolean {
    const jam = this.jamAt(t);
    return jam !== undefined && t < jam.creep;
  }

  /** Teeth that have passed until a moment, without what a jam does to them. */
  private turned(t: number): number {
    const beat = this.beats.findLast(({ at }) => at <= t);
    if (!beat) return 0;
    const jam = this.jams.findLast(({ start }) => start <= t);
    const stop = jam && jam.start >= beat.at ? jam.start : Infinity;
    return beat.from + beat.size * tick(Math.min(t, stop) - beat.at, beat.next - beat.at);
  }

  /**
   * Teeth that have passed until a moment. When it jams, the train runs into
   * the obstacle and bounces back. After that, every beat still pushes against
   * it, by no more than the play between the teeth.
   */
  teeth(t: number): number {
    const jam = this.jams.findLast(({ start }) => start <= t);
    if (!jam || t >= jam.end) return this.turned(t);
    const age = t - jam.start;
    const bounce = 0.13 * Math.sin(age * 24) * Math.exp(-age * 8);
    const until = Math.min(jam.end, jam.creep);
    const push = since(age, 0.7, 0.3) * (1 - since(t, until - 0.12, 0.12)) * 0.035 * Math.max(0, Math.sin((age * Math.PI * 2) / (BEAT * 2))) ** 6;
    return this.turned(t) + (bounce + push) * (1 - since(t, until - 0.05, 0.05));
  }

  /** Ticks until a moment, for the parts that swing and not turn. Whole numbers are the ticks themselves. */
  ticks(t: number): number {
    const index = this.beats.findLastIndex(({ at }) => at <= t);
    const beat = this.beats[index];
    if (!beat) return 0;
    const jam = this.jams.findLast(({ start }) => start <= t);
    const stop = jam && jam.start >= beat.at ? jam.start : Infinity;
    return index + clamp((Math.min(t, stop) - beat.at) / (beat.next - beat.at));
  }

  /**
   * How little the movement is wound, from 0 to 1. It only just runs while the
   * agent looks around, and gets its full strength with the first lasting
   * change. It keeps its beat, as the sounds do.
   */
  slack(t: number): number {
    return phaseShares({ steps: this.steps, t }, { least: 2, fade: 0.7 }).explore;
  }

  /** How far the balance swings, from 0 to 1. It dies down in a jam, and gets going again slowly. */
  swing(t: number): number {
    return this.driven(t) * (1 - 0.62 * this.slack(t));
  }

  /** How far it would swing in a movement that is fully wound. */
  private driven(t: number): number {
    const jam = this.jams.findLast(({ start }) => start <= t);
    if (!jam) return since(t, 0, 0.5);
    const stopped = jam.isCheck ? 1 - easeInOut(since(t, jam.start, 0.5)) : 1 - 0.7 * since(t, jam.start, 0.2);
    const creeping = 0.35 * since(t, jam.creep, 0.5);
    const going = since(t, jam.end, 0.9);
    return Math.max(stopped, creeping) * (1 - going) + going;
  }
}
