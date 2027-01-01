import { besideFile, clamp, easeBack, easeOut, fade, keepInside, middle, mix, panel, part, shortName, tag, terminal, type Box, type Brush, type FileState, type Point, type Scene, type Shot } from "@atogaki/stage";
import { Reef } from "./reef.js";
import { drawPlant, type Look } from "./species.js";
import { lookOf } from "./world.js";

/** What the animations have in common: where things are, how they are named, and the small things that float in the water. */

/** `easeBack` for sizes, which cannot be below zero. */
export const pop = (k: number): number => Math.max(0, easeBack(k));

/** A small, stable number from 0 to 1 for a pair of whole numbers. */
export const noise = (a: number, b: number): number => ((Math.imul(a * 7919 + 13, b * 104729 + 7) >>> 0) % 1000) / 1000;

/** A color as light: the brighter the water, the closer to white it has to be to be seen. */
export const glowing = (scene: Scene, color: string, most = 0.6): string => mix(color, "#ffffff", 0.18 + most * scene.light);

export const summary = (path: string, { added, removed }: { added: number; removed: number }): string =>
  `${shortName(path)}  +${Math.ceil(added).toLocaleString("en-US")}${removed ? ` −${Math.ceil(removed).toLocaleString("en-US")}` : ""}`;

/** Names a file in other worlds. On the reef the names of files in use come forward by themselves. */
export function label(g: Brush, scene: Scene, text: string, file: FileState, alpha: number, size = 24): void {
  if (alpha > 0 && !(scene.course instanceof Reef)) tag(g, scene, text, { x: middle(file.view).x, y: file.view.y + file.view.h + 6 }, { size, anchor: "top", alpha });
}

/** The command of a step, with what it said once it is done. */
export function command(g: Brush, { data, p, out, scene, theme }: Pick<Shot<"run">, "data" | "p" | "out" | "scene" | "theme">): void {
  const color = data.ok ? theme.colors.good : theme.colors.bad;
  const said = data.output.length > 0 ? data.output : data.ok ? [] : [data.exit === null ? "failed" : `exit ${data.exit}`];
  terminal(g, scene, data.command, part(p, 0, 0.3), { alpha: 1 - out, ...(p > 0.42 ? { mark: color, lines: said.map((text) => ({ text, color })) } : {}) });
}

/** The numbers at the end of a film. */
export function totals(g: Brush, { data, p, scene, theme, frame }: Pick<Shot<"end">, "data" | "p" | "scene" | "theme" | "frame">): void {
  if (data.files === 0) return;
  const text = `${data.files.toLocaleString("en-US")} ${data.files === 1 ? "file" : "files"}  +${data.added.toLocaleString("en-US")}${data.removed ? ` −${data.removed.toLocaleString("en-US")}` : ""}`;
  tag(g, scene, text, { x: frame.width / 2, y: frame.height - 48 }, { size: 32, alpha: part(p, 0.3, 0.42), color: data.ok ? theme.colors.onPanel : theme.colors.bad });
}

export const isCheck = (kind: string): boolean => ["test", "build", "lint"].includes(kind);

/** Files that are there and have been found or made, from the lowest to the highest. */
export const known = (scene: Scene): FileState[] => scene.files.filter((file) => (file.created ? file.born : file.seen) > 0.5).sort((a, b) => b.view.y + b.view.h - a.view.y - a.view.h);

/** The files that were changed until now, or all known ones if none was. */
export function changed(scene: Scene): FileState[] {
  const paths = new Set(scene.steps.flatMap(({ step, start }) => (start > scene.t ? [] : [...(step.action === "edit" ? [step.data.path] : []), ...(step.also ?? []).map(({ path }) => path)])));
  const all = known(scene);
  const own = all.filter((file) => paths.has(file.path));
  return own.length > 0 ? own : all;
}

/** Draws in the units of the reef, with the root of a growth at the origin. Does nothing in another world. */
function atRoot<T>(g: Brush | null, scene: Scene, file: FileState, draw: (reef: Reef, spot: NonNullable<ReturnType<Reef["spots"]["get"]>>) => T): T | undefined {
  const reef = scene.course;
  const spot = reef instanceof Reef ? reef.spots.get(file.path) : undefined;
  if (!(reef instanceof Reef) || !spot) return undefined;
  if (!g) return draw(reef, spot);
  const { camera, frame } = scene;
  g.save();
  g.translate((spot.x - camera.x) * camera.zoom + frame.width / 2, (spot.y - camera.y) * camera.zoom + frame.height / 2);
  g.scale(camera.zoom, camera.zoom);
  const result = draw(reef, spot);
  g.restore();
  return result;
}

/** Draws the growth of a file once more, as it is or with another look, for light that is on it alone. */
export function regrow(g: Brush, scene: Scene, file: FileState, change: (look: Look) => Partial<Look> = () => ({})): void {
  atRoot(g, scene, file, (reef, spot) => {
    const look = lookOf(scene, reef, file, spot);
    drawPlant(g, spot.plant, { ...look, ...change(look) });
  });
}

/** Where the tips of a growth are on screen, from the root upwards. In other worlds they are along the top of the file. */
export function tipsOf(scene: Scene, file: FileState): Point[] {
  const { camera, frame } = scene;
  const tips = atRoot(null, scene, file, (reef, spot) =>
    drawPlant(null, spot.plant, lookOf(scene, reef, file, spot)).map(({ x, y }) => ({ x: (spot.x + x - camera.x) * camera.zoom + frame.width / 2, y: (spot.y + y - camera.y) * camera.zoom + frame.height / 2 })),
  );
  if (tips && tips.length > 0) return tips.sort((a, b) => b.y - a.y);
  const { x, y, w, h } = file.view;
  return Array.from({ length: 7 }, (_, index) => ({ x: x + (w * (index + 0.5)) / 7, y: y + h * 0.3 * noise(index, 3) }));
}

/** Some of the items, spread evenly over all of them. */
export const spread = <T>(items: T[], count: number): T[] => (items.length <= count ? items : Array.from({ length: count }, (_, index) => items[Math.floor(((index + 0.5) * items.length) / count)] as T));

/** Something tiny that shines: a bright grain in a faint ball of light. Cheap enough for dozens of them. */
export function mote(g: Brush, at: Point, size: number, color: string, alpha: number): void {
  if (size <= 0 || alpha <= 0) return;
  for (const [wide, strength] of [[3.2, 0.13], [1.9, 0.2], [1, 1]] as const) {
    g.beginPath();
    g.arc(at.x, at.y, size * wide, 0, Math.PI * 2);
    g.fillStyle = fade(wide === 1 ? mix(color, "#ffffff", 0.45) : color, alpha * strength);
    g.fill();
  }
}

/** A bubble of air: a thin skin with light on it. */
export function bubble(g: Brush, at: Point, size: number, color: string, alpha: number): void {
  if (size <= 0.4 || alpha <= 0) return;
  g.beginPath();
  g.arc(at.x, at.y, size, 0, Math.PI * 2);
  g.fillStyle = fade(color, 0.12 * alpha);
  g.fill();
  g.lineWidth = clamp(size * 0.14, 1.2, 2.6);
  g.strokeStyle = fade(color, 0.8 * alpha);
  g.stroke();
  if (size < 5) return;
  g.beginPath();
  g.arc(at.x, at.y, size * 0.66, Math.PI * 1.08, Math.PI * 1.42);
  g.lineCap = "round";
  g.strokeStyle = fade("#ffffff", 0.85 * alpha);
  g.stroke();
}

/** A number of bubbles that rise from a spot, which is the same at every moment. `k` runs from 0 to 1 over all of them. */
export function burst(g: Brush, from: Point, count: number, high: number, k: number, color: string, alpha: number, key = 1, size = 9): void {
  for (let index = 0; index < count; index++) {
    const own = part(k, (0.4 * index) / count, 0.6 + (0.4 * index) / count);
    if (own <= 0 || own >= 1) continue;
    const aside = (noise(index + key, 5) - 0.5) * high * 0.3;
    const at = { x: from.x + aside * easeOut(own) + Math.sin(own * 9 + index) * 5, y: from.y - high * (0.5 + 0.5 * noise(index + key, 7)) * own ** 1.3 };
    bubble(g, at, size * (0.25 + 0.75 * noise(index + key, 9)) * Math.min(1, own * 6), color, alpha * (1 - own ** 3));
  }
}

/** A small fish that swims along `angle`, as a shape in the current path, so that a shoal is one fill. */
export function traceFish(g: Brush, at: Point, size: number, angle: number, beat: number): void {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const put = (x: number, y: number): [number, number] => [at.x + (x * cos - y * sin) * size, at.y + (x * sin + y * cos) * size];
  g.moveTo(...put(1, 0));
  g.quadraticCurveTo(...put(0.25, -0.52), ...put(-0.62, -0.05));
  g.lineTo(...put(-1.12, -0.36 + beat * 0.2));
  g.lineTo(...put(-0.94, beat * 0.14));
  g.lineTo(...put(-1.12, 0.36 + beat * 0.2));
  g.lineTo(...put(-0.62, 0.05));
  g.quadraticCurveTo(...put(0.25, 0.52), ...put(1, 0));
}

/** A polyp that is open: a small flower on a tip. */
export function flower(g: Brush, at: Point, size: number, turn: number, petals: string, heart: string, alpha: number): void {
  if (size <= 0.5 || alpha <= 0) return;
  g.beginPath();
  for (let petal = 0; petal < 6; petal++) {
    const angle = (petal / 6) * Math.PI * 2 + turn;
    g.moveTo(at.x + Math.cos(angle) * size * 0.34, at.y + Math.sin(angle) * size * 0.34);
    g.lineTo(at.x + Math.cos(angle) * size * 0.72, at.y + Math.sin(angle) * size * 0.72);
  }
  g.lineWidth = size * 0.5;
  g.lineCap = "round";
  g.strokeStyle = fade(petals, alpha);
  g.stroke();
  g.beginPath();
  g.arc(at.x, at.y, size * 0.3, 0, Math.PI * 2);
  g.fillStyle = fade(heart, alpha);
  g.fill();
}

/** Seconds that code lingers after its step. */
const LINGER = 0.35;

/**
 * Where code is on screen right now, for everybody who writes some. While
 * several subagents edit, the stage gives each a lane of its own, so this has
 * to share the room in the same way.
 */
function codeBoxes(scene: Scene): Box[] {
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
    return group.flatMap(({ edit: { data, start, end }, lane }) => {
      const file = scene.file(data.path);
      if (!file || scene.t < start || scene.t > end + LINGER) return [];
      const top = Math.max(36, scene.inset);
      const wide = Math.min((width - 72 - 24 * (count - 1)) / count, width * 0.36);
      const high = (height * 0.6 - 60 - 24 * (count - 1)) / count;
      const board = width > height
        ? { x: 36 + (lane * (width - 72 - wide)) / (count - 1), y: top + 10, w: wide, h: Math.min(height * 0.7, height - top - 150) }
        : { x: 36, y: height * 0.4 + lane * (high + 24), w: width - 72, h: high };
      const own = count > 1 ? { ...scene, board } : scene;
      const fit = panel(own, data.lines, { title: `${shortName(data.path)}  +${data.added}${data.removed ? ` −${data.removed}` : ""}` });
      const box = keepInside(own, { ...besideFile(own, file, fit), w: fit.w, h: fit.h });
      return [{ x: box.x - 11, y: box.y - 11, w: box.w + 22, h: box.h + 22 }];
    });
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
    for (const { x, y, w, h } of boxes.length >= least ? boxes : []) g.roundRect(x, y, w, h, 20);
    g.clip("evenodd");
  }
  draw();
  g.restore();
}
