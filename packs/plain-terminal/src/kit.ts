import { clamp, measure, middle, part, safeArea, safeBottom, shortName, terminal, write, type Brush, type FileState, type Point, type Scene, type Shot } from "@atogaki/stage";
import { CHAR, shades } from "./grid.js";
import { Transcript, type Block } from "./transcript.js";

/**
 * The line that a step is about, in pixels of the frame. In this pack's own
 * world that is a line of the transcript, or the line of a job. Anywhere else
 * it is a command at the bottom of the frame, so that every animation here
 * also works in the worlds of other packs.
 */
export interface Line {
  /** The transcript and the step's block in it, in this pack's own world. */
  script?: Transcript;
  block?: Block;
  /** Where its text begins and ends, and where its answer ends. */
  left: number;
  end: number;
  right: number;
  /** The middle of the line. */
  y: number;
  size: number;
  row: number;
}

/** From places in the world to places on screen. It follows the camera, so it also moves along when that is shaken. */
export const onScreen = ({ camera, frame }: Scene, { x, y }: Point): Point => ({ x: (x - camera.x) * camera.zoom + frame.width / 2, y: (y - camera.y) * camera.zoom + frame.height / 2 });

/** The transcript, if the film plays in this pack's own world. */
export const scriptOf = ({ course }: Scene): Transcript | undefined => (course instanceof Transcript ? course : undefined);

/** Finds the line of a step in the transcript. */
export function homeLine(scene: Scene, step: Shot["step"]): Line | undefined {
  const script = scriptOf(scene);
  if (!script) return undefined;
  const { grid } = script;
  const block = script.blockOf(step);
  if (block) {
    const rows = Math.max(1, block.head.length);
    const { x, y } = onScreen(scene, { x: grid.left, y: script.headY(block, scene.t) + (rows - 0.5) * grid.row });
    const letters = block.head.at(-1)?.length ?? block.entries[0]?.text.length ?? 0;
    return { script, block, left: x, end: x + letters * grid.size * CHAR, right: x + grid.right - grid.left, y, size: grid.size, row: grid.row };
  }
  const job = script.jobs.get(step.agent);
  if (!job) return undefined;
  const { size, row } = job.team;
  const act = script.act(job, scene.t);
  const { from, room } = script.columns(job.team);
  const { x, y } = onScreen(scene, { x: from, y: script.jobY(job, scene.t) + row / 2 });
  return { script, left: x, end: x + (act ? script.said(job.team, act).length : 0) * size * CHAR, right: x + room * size * CHAR, y, size, row };
}

/**
 * The line of a step, wherever the film plays. In other worlds this prints
 * it too, as nobody else does there.
 *
 * @param from the sign in front of it.
 * @param lines what appears below it once the answer is there.
 */
export function lineOf<A extends Shot["step"]["action"]>(g: Brush, { scene, step, p, out }: Shot<A>, text: string, typed: number, from: string, { lines = [], mark }: { lines?: { text: string; color: string }[]; mark?: string } = {}): Line {
  const home = homeLine(scene, step as Shot["step"]);
  if (home) return home;
  const box = terminal(g, scene, text, part(p, 0, typed), { alpha: 1 - out, from, lines, ...(mark ? { mark } : {}) });
  const left = box.x + 28 + 32 * 1.2;
  return { left, end: box.x + box.w - 28, right: box.x + box.w, y: box.y + 35, size: 32, row: 50 };
}

/** The color of the ground that everything is printed on, to cover something with. */
export const groundOf = (scene: Scene): string => shades(scene).ground;

/**
 * A text in inverse video: dark letters on a light bar. Only the part of it
 * between two edges is there, so that the bar can come and go like a
 * selection that is drawn with the cursor.
 */
export function inverse(g: Brush, scene: Scene, text: string, at: Point, size: number, { from, to, color, high = size * 1.3 }: { from: number; to: number; color: string; high?: number }): void {
  if (to <= from) return;
  g.save();
  g.beginPath();
  g.rect(from, at.y - high / 2, to - from, high);
  g.clip();
  g.fillStyle = color;
  g.fillRect(from, at.y - high / 2, to - from, high);
  write(g, scene, text, at.x, at.y, { size, color: groundOf(scene) });
  g.restore();
}

/**
 * The name of a file that a step is at, as it stands on screen: on a line of
 * the transcript, or below the file in another world. Nothing if its line says
 * something else by now.
 */
export function nameOf(g: Brush, scene: Scene, file: FileState, step: Shot["step"]): (Point & { text: string; w: number; size: number }) | undefined {
  const script = scriptOf(scene);
  const entry = script?.blockOf(step)?.entries.find(({ path }) => path === file.path);
  if (script && entry) {
    const { size } = script.grid;
    return { text: entry.text, ...onScreen(scene, { x: entry.x, y: entry.y + entry.h / 2 }), w: entry.text.length * size * CHAR, size };
  }
  if (script) {
    const job = script.jobs.get(step.agent);
    const act = job && script.act(job, scene.t);
    if (!job || act?.text !== file.path || act.action !== step.action) return undefined;
    const { size, row } = job.team;
    const text = script.said(job.team, act);
    return { text, ...onScreen(scene, { x: script.columns(job.team).from, y: script.jobY(job, scene.t) + row / 2 }), w: text.length * size * CHAR, size };
  }
  const text = shortName(file.path);
  const w = measure(g, scene, text, { size: 24, color: "" });
  const area = safeArea(scene.frame);
  return { text, x: clamp(middle(file.view).x - w / 2, area.x, area.x + area.w - w), y: clamp(file.view.y + file.view.h + 30, scene.inset + 40, safeBottom(scene.frame, 60)), w, size: 24 };
}
