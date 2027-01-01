import type { CoursePlan } from "@atogaki/stage";

/** A stretch of the film. `count` is the size of a team, for stretches in which one is at work. */
export interface Span {
  start: number;
  end: number;
  count?: number;
}

/** Seconds that the overview of a team stays when everybody is done. */
const HOLD = 0.5;

/**
 * When teams are at work, by the same rules as the stage shows their
 * overview. A course does not get to know that, but the tracks have to make
 * room for it in time.
 */
export function crewSpans(steps: CoursePlan["steps"]): Span[] {
  const ending = steps.find(({ step }) => step.action === "end")?.start ?? Infinity;
  const teams: (Span & { count: number })[] = [];
  for (const slot of steps) {
    if (slot.step.action !== "spawn") continue;
    const ids = new Set(slot.step.data.agents.map(({ id }) => id));
    const busy = steps.filter(({ step }) => ids.has(step.agent) || step.meanwhile?.some(({ agent }) => ids.has(agent)));
    const start = (slot.start + slot.end) / 2;
    const end = Math.max(slot.end, ...busy.map((other) => other.end));
    const team = teams.at(-1);
    if (team && start < team.end) {
      team.count += ids.size;
      team.end = Math.max(team.end, end);
    } else teams.push({ start, end, count: ids.size });
  }
  const shown = teams.filter(({ count }) => count > 1);
  for (const [index, team] of shown.entries()) {
    team.end += HOLD;
    for (const { step, start, end } of steps) if (step.action === "edit" && start < team.end && team.end < end) team.end = end;
    team.end = Math.min(team.end, ending, (shown[index + 1]?.start ?? Infinity) - 0.35);
  }
  // A prompt has the frame to itself.
  return shown.flatMap((team) => {
    const asked = steps.find(({ step, start }) => step.action === "prompt" && start > team.start && start < team.end);
    return asked ? [{ ...team, end: asked.start }, { ...team, start: asked.end }].filter(({ start, end }) => end > start) : [team];
  });
}
