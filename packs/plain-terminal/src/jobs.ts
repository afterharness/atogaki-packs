import { type CrewMember, type Scene } from "@atogaki/stage";
import type { Grid, Step } from "./grid.js";

type Deed = NonNullable<CrewMember["now"]>["action"];

/** One thing that a background job does, with its time in the film. */
export interface Act {
  start: number;
  end: number;
  action: Deed;
  text: string;
  /** Whether a command succeeded. */
  ok?: boolean | undefined;
  added: number;
  removed: number;
  /** The step of the film that it is, or nothing for what goes on while the film shows somebody else. */
  step?: number;
}

/** A subagent, as a line of the transcript that is written over again and again. */
export interface Job {
  id: string;
  name: string;
  /** The step that started it. */
  step: number;
  /** When its line is printed. */
  from: number;
  acts: Act[];
  /** The top of its line in the transcript, and its place among the lines that stay in view. */
  y: number;
  slot: number;
  team: Team;
}

/** Jobs that run at the same time. Their lines stay in view until all of them are done. */
export interface Team {
  start: number;
  end: number;
  jobs: Job[];
  /** Text size and line height. A crowd gets a little less of both, so that there is room left for its work. */
  size: number;
  row: number;
}

/** Seconds that the lines stay in view after the last job is done, and that they take to leave. */
const HOLD = 0.4;
export const LEAVE = 0.4;

/**
 * Whether a step of a background job gets lines of its own in the
 * transcript. Code has to be read, and so has what a command said. For
 * everything else the job's own line is enough.
 */
export const prints = (step: Step): boolean => (step.action === "edit" && step.data.lines.length > 0) || (step.action === "run" && step.data.output.length > 0);

/** What each step comes to in a job's line: one act, or one for every file. */
function actsOf({ step, start, end }: Scene["steps"][number], index: number): Act[] {
  const act = (action: Deed, text: string, over: Partial<Act> = {}): Act => ({ start, end, action, text, added: 0, removed: 0, step: index, ...over });
  switch (step.action) {
    case "read": {
      const each = (end - start) / step.data.paths.length;
      return step.data.paths.map((path, nth) => act("read", path, { start: start + nth * each, end: start + (nth + 1) * each }));
    }
    case "search": return [act("search", step.data.query)];
    case "edit": return [act("edit", step.data.path, { added: step.data.added, removed: step.data.removed })];
    case "run": return [act("run", step.data.command, { ok: step.data.ok })];
    case "web": return [act("web", step.data.host)];
    case "commit": return [act("commit", step.data.subject)];
    default: return [];
  }
}

/** When a job's line is printed: one after another, in the first half of the step that starts them. */
export const starting = (start: number, end: number, nth: number, count: number): number => start + (end - start) * (0.08 + (0.42 * nth) / count);

/**
 * Finds the jobs that run at the same time. A subagent on its own is not one
 * of them: nothing happens next to it, so what it does is printed like the
 * work of the main agent.
 */
export function teamsOf(steps: Scene["steps"], grid: Grid): Team[] {
  const acts = new Map<string, Act[]>();
  for (const { step } of steps) if (step.action === "spawn") for (const { id } of step.data.agents) acts.set(id, []);
  for (const [index, item] of steps.entries()) {
    acts.get(item.step.agent)?.push(...actsOf(item, index));
    for (const [id, deeds] of Map.groupBy(item.step.meanwhile ?? [], (deed) => deed.agent)) {
      const each = (item.end - item.start) / deeds.length;
      for (const [nth, { action, text, ok, added = 0, removed = 0 }] of deeds.entries()) acts.get(id)?.push({ start: item.start + nth * each, end: item.start + (nth + 1) * each, action, text, ok, added, removed });
    }
  }
  for (const list of acts.values()) list.sort((a, b) => a.start - b.start);
  const teams: Team[] = [];
  for (const [index, { step, start, end }] of steps.entries()) {
    if (step.action !== "spawn") continue;
    const last = teams.at(-1);
    const team = last && (start + end) / 2 < last.end ? last : { start, end, jobs: [], size: grid.size, row: grid.row };
    if (team !== last) teams.push(team);
    for (const [nth, { id, name }] of step.data.agents.entries()) {
      const own = acts.get(id) ?? [];
      team.jobs.push({ id, name, step: index, from: starting(start, end, nth, step.data.agents.length), acts: own, y: 0, slot: team.jobs.length, team });
      team.end = Math.max(team.end, end, ...own.map((item) => item.end));
    }
  }
  const crews = teams.filter(({ jobs }) => jobs.length > 1);
  for (const team of crews) {
    team.end += HOLD;
    const [size, row] = team.jobs.length > 5 ? [Math.round(grid.size * 0.84), Math.round(grid.row * 0.82)] : [grid.size, grid.row];
    Object.assign(team, { size, row });
  }
  return crews;
}
