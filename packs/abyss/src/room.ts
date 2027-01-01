import { besideFile, keepInside, panel, part, shortName, terminal, type Box, type Brush, type Scene, type Shot } from "@atogaki/stage";
import { Reef } from "./reef.js";

/** Seconds that code lingers after its step. */
const LINGER = 0.35;

/** An edit whose code is on screen at some time, and the part of the frame it has to itself if others write at the same time. */
interface Writing {
  path: string;
  start: number;
  end: number;
  fit: { w: number; h: number };
  board?: Box;
}

/**
 * All code of a film that can be read, and its place. While several subagents
 * edit, the stage gives each a lane of its own, which an animation is only
 * told about itself. So that others know too, this shares the room in the
 * same way.
 */
function writings(scene: Scene): Writing[] {
  if (scene.abstract) return [];
  const { width, height } = scene.frame;
  const edits = scene.steps.flatMap(({ step, start, end }) => (step.action === "edit" && step.data.lines.length > 0 ? [{ data: step.data, start, end }] : []));
  // Edits that overlap, also by way of others, are one group.
  const groups: { edit: (typeof edits)[number]; lane: number }[][] = [];
  let ends: number[] = [];
  for (const edit of edits) {
    if (ends.every((end) => end <= edit.start + 0.01)) {
      ends = [];
      groups.push([]);
    }
    const free = ends.findIndex((end) => end <= edit.start + 0.01);
    const lane = free < 0 ? ends.length : free;
    ends[lane] = edit.end;
    groups.at(-1)?.push({ edit, lane });
  }
  return groups.flatMap((group) => {
    const count = Math.max(...group.map(({ lane }) => lane)) + 1;
    const top = Math.max(36, scene.inset);
    const wide = Math.min((width - 72 - 24 * (count - 1)) / count, width * 0.36);
    const high = (height * 0.6 - 60 - 24 * (count - 1)) / count;
    return group.map(({ edit: { data, start, end }, lane }) => {
      const board = width > height
        ? { x: 36 + (lane * (width - 72 - wide)) / (count - 1), y: top + 10, w: wide, h: Math.min(height * 0.7, height - top - 150) }
        : { x: 36, y: height * 0.4 + lane * (high + 24), w: width - 72, h: high };
      const own = count > 1 ? { board } : {};
      const fit = panel({ ...scene, ...own }, data.lines, { title: `${shortName(data.path)}  +${data.added}${data.removed ? ` −${data.removed}` : ""}` });
      return { path: data.path, start, end, fit, ...own };
    });
  });
}

/** Where code is on screen right now, for everybody who writes some, and how far it has appeared. */
function codeBoxes(scene: Scene): { box: Box; show: number }[] {
  return writings(scene).flatMap(({ path, start, end, fit, board }) => {
    const file = scene.file(path);
    if (!file || scene.t < start || scene.t > end + LINGER) return [];
    const own = board ? { ...scene, board } : scene;
    const { x, y, w, h } = keepInside(own, { ...besideFile(own, file, fit), w: fit.w, h: fit.h });
    const show = Math.min(1, (scene.t - start) / 0.2, 1 - (scene.t - end) / LINGER);
    return [{ box: { x: x - 11, y: y - 11, w: w + 22, h: h + 22 }, show }];
  });
}

/**
 * Draws everywhere but over code and over the overview of a team, as others
 * may be writing while something goes on in the whole reef. `least` is how
 * many panels it takes: an edit itself only has to keep clear of the others.
 */
export function offCode(g: Brush, scene: Scene, draw: () => void, least = 1): void {
  const boxes = codeBoxes(scene);
  const top = scene.crew ? scene.inset : 0;
  g.save();
  if (boxes.length >= least || top > 0) {
    g.beginPath();
    g.rect(0, top, scene.frame.width, scene.frame.height - top);
    for (const { box: { x, y, w, h } } of boxes.length >= least ? boxes : []) g.roundRect(x, y, w, h, 20);
    g.clip("evenodd");
  }
  draw();
  g.restore();
}

/** The height at which a typed line ends. In a square frame others may have code where it usually goes. Then it is above that code for as long as it is shown, so that it neither hides the code nor jumps. */
function seat(scene: Scene, start: number, end: number): number {
  const { width, height } = scene.frame;
  let bottom = height - 56;
  if (width > height) return bottom;
  const taken = writings(scene).filter((other) => other.start < end - 0.01 && start < other.end - 0.01).map(({ board, fit }) => ({ top: (board?.y ?? height - fit.h - 60) - 11, h: fit.h + 22 }));
  for (const { top, h } of taken.sort((a, b) => b.top - a.top)) if (top < bottom && top + h > bottom - 68) bottom = top - 16;
  return bottom;
}

/** Where typed lines are on screen right now, and how far they are still there. */
function typedBoxes(scene: Scene): { box: Box; show: number }[] {
  return scene.steps.flatMap(({ step, start, end }) => {
    if (scene.t < start || scene.t > end + LINGER || !["run", "search", "commit"].includes(step.action)) return [];
    const isLater = scene.t > start + (end - start) * 0.42;
    const text = step.action === "run" ? step.data.command : step.action === "search" ? step.data.query : step.action === "commit" ? step.data.subject : "";
    const lines = step.action === "run" && isLater ? step.data.output : [];
    const count = step.action === "search" && isLater && step.data.hits !== null ? 1 : lines.length || Number(step.action === "run" && isLater && !step.data.ok);
    const w = Math.min(scene.frame.width - 90, Math.max((text.length + 2) * 19.2, ...lines.map((line) => line.length * 15.6)) + 56);
    const h = 68 + count * 40 + (count ? 10 : 0);
    return [{ box: { x: (scene.frame.width - w) / 2, y: seat(scene, start, end) - h, w, h }, show: Math.min(1, (scene.t - start) / 0.12, 1 - (3 * (scene.t - end)) / LINGER) }];
  }).filter(({ show }) => show > 0);
}

/** When the name of a new drone comes up, as a share of the step that sends them out. They leave one after another. */
export const leaving = (index: number, count: number): number => 0.04 + (index / count) * 0.24;

/** Where the names of new drones are on screen right now. */
function tagBoxes(scene: Scene): { box: Box; show: number }[] {
  const { course: reef, camera, frame } = scene;
  if (!(reef instanceof Reef)) return [];
  return scene.steps.flatMap(({ step, start, end }) => (step.action !== "spawn" || scene.t < start || scene.t > end + LINGER ? [] : step.data.agents.flatMap(({ id, name }, index) => {
    const post = reef.posts.get(id);
    if (!post || !name) return [];
    const from = leaving(index, step.data.agents.length);
    const w = name.length * 14.4 + 26;
    const box = { x: (post.x - camera.x) * camera.zoom + (frame.width - w) / 2, y: (post.y - camera.y) * camera.zoom + frame.height / 2 + 30, w, h: 41 };
    return [{ box, show: Math.min(part((scene.t - start) / (end - start), from + 0.1, from + 0.24), 1 - (scene.t - end) / LINGER) }];
  })));
}

/** Everything that lies over the reef right now and has something to read on it. */
export const covers = (scene: Scene): { box: Box; show: number }[] => [...codeBoxes(scene), ...typedBoxes(scene), ...tagBoxes(scene)];

/** A line that somebody types, at the bottom of the frame or above the code of others. */
export function typed(g: Brush, { scene, age, seconds }: Pick<Shot, "scene" | "age" | "seconds">, text: string, k: number, options: NonNullable<Parameters<typeof terminal>[4]>): void {
  const start = scene.t - age;
  g.save();
  g.translate(0, seat(scene, start, start + seconds) - scene.frame.height + 56);
  terminal(g, scene, text, k, options);
  g.restore();
}

/** How much of something written on the reef is left to see where code comes to lie over it, from 1 to 0. A name that is cut in half says less than none. */
export function clearOf(boxes: { box: Box; show: number }[], { x, y, w, h }: Box): number {
  return boxes.reduce((left, { box, show }) => (x < box.x + box.w && x + w > box.x && y < box.y + box.h && y + h > box.y ? Math.min(left, 1 - show) : left), 1);
}
