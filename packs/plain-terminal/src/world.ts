import { clamp, easeInOut, fade, safeArea, type AgentState, type Box, type Brush, type Frame, type Point, type Scene, type World } from "@atogaki/stage";
import { CHAR, gridOf, shades } from "./grid.js";
import { transcript } from "./print.js";
import { Transcript } from "./transcript.js";

/** Seconds from one blink of a resting cursor to the next. */
const BLINK = 1.1;

/** Draws a block cursor. `x` and `y` are its middle, and `size` is that of the text it stands in. */
export function caret(g: Brush, x: number, y: number, size: number, color: string, alpha = 1): void {
  g.fillStyle = fade(color, alpha);
  g.fillRect(x - (size * CHAR) / 2, y - size * 0.61, size * CHAR, size * 1.22);
}

/** What the eye keeps of a cursor that moves fast: the area it has just passed over, from one place to the other. */
function smear(g: Brush, one: Point, other: Point, size: number, color: string): void {
  const [a, b] = one.x <= other.x ? [one, other] : [other, one];
  const [w, h] = [(size * CHAR) / 2, size * 0.61 * (b.y >= a.y ? 1 : -1)];
  g.beginPath();
  for (const [index, [x, y]] of ([[a.x - w, a.y + h], [a.x - w, a.y - h], [a.x + w, a.y - h], [b.x + w, b.y - h], [b.x + w, b.y + h], [b.x - w, b.y + h]] as const).entries()) g[index === 0 ? "moveTo" : "lineTo"](x, y);
  g.closePath();
  g.fillStyle = color;
  g.fill();
}

/**
 * An agent is a cursor. It stands solid as long as it writes or moves, and
 * blinks softly when it has nothing to do. What it leaves behind on a fast
 * move is gone within a few frames.
 */
function cursor(g: Brush, agent: AgentState, scene: Scene): void {
  const { course, t, theme } = scene;
  if (!(course instanceof Transcript)) return;
  const color = agent.id === "main" ? theme.colors.agent : (agent.color ?? theme.colors.look);
  const { size } = course.cursor(agent.id, t);
  const before = [0.15, 0.3, 0.45].map((back) => course.agent(agent.id, t - back));
  const here = course.agent(agent.id, t);
  const still = before.every(({ x, y }) => Math.hypot(x - here.x, y - here.y) < 1);
  const wave = (t % BLINK) / BLINK;
  const lit = still ? 0.25 + 0.75 * clamp(Math.min(easeInOut(wave / 0.16), 1 - easeInOut((wave - 0.56) / 0.16))) : 1;
  for (const back of [0.03, 0.015]) {
    const at = scene.agentAt(agent.id, t - back);
    if (Math.hypot(at.x - agent.x, at.y - agent.y) > size * 0.3) smear(g, at, agent, size, fade(color, 0.12 * agent.presence));
  }
  caret(g, agent.x, agent.y, size, color, lit * agent.presence);
}

/** Code of other packs goes where the transcript has the least: on the right, or above the line at work in others. */
function board(frame: Frame, inset: number): Box {
  const { width, height, safe } = frame;
  const top = Math.max(40, inset + 12);
  if (width > height) return { x: width * 0.5, y: top, w: width * 0.46, h: height * 0.7 - top };
  const { x, w } = safeArea(frame);
  return { x, y: top, w, h: safe.y + safe.h * 0.52 - top };
}

/**
 * The world of this pack: one shell that fills the frame, without a window
 * around it. All that ever happens is that lines are printed, and that the
 * page moves up to make room for more.
 */
export const world: World = {
  layout: (files) => files.map(() => ({ x: 0, y: 0, w: 100, h: 50 })),
  box: (place) => place,
  course: (plan) => new Transcript(plan),
  board,
  zoom: { near: 1, far: 1 },
  backdrop(g, scene) {
    g.fillStyle = shades(scene).ground;
    g.fillRect(0, 0, scene.frame.width, scene.frame.height);
  },
  files(g, scene) {
    const { course, t, steps } = scene;
    if (!(course instanceof Transcript)) return;
    transcript(g, scene, course);
    // The stage brings in the agent when the opening is over, but somebody has to type the prompt.
    const main = scene.agents.find(({ id }) => id === "main");
    const typing = 1 - (main?.presence ?? 0);
    if (typing <= 0 || steps[0]?.step.action !== "prompt") return;
    const { x, y } = course.agent("main", t);
    caret(g, x, y, course.cursor("main", t).size, scene.theme.colors.agent, typing);
  },
  agent: cursor,
  // The lines of the jobs are part of the transcript, so there is nothing left to draw over it.
  crew: { room: (frame, count) => (count > 5 ? 0.82 : 1) * count * (frame.width > frame.height ? 56 : 50) + gridOf(frame).pin + 22, draw() {} },
};
