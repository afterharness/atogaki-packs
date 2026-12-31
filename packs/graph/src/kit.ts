import { easeBack, easeInOut, middle, part, shortName, tag, terminal, type Brush, type FileState, type Point, type Scene, type Shot } from "@atogaki/stage";
import { ASKED, Network } from "./network.js";
import { sizeOf } from "./wires.js";

/** `easeBack` for sizes: rounding can put its start a hair below zero, which no circle can have. */
export const pop = (k: number): number => Math.max(0, easeBack(k));

/** A small, stable number from 0 to 1 for a pair of whole numbers. */
export const noise = (a: number, b: number): number => ((Math.imul(a * 7919 + 13, b * 104729 + 7) >>> 0) % 1000) / 1000;

export const summary = (path: string, { added, removed }: { added: number; removed: number }): string =>
  `${shortName(path)}  +${Math.ceil(added).toLocaleString("en-US")}${removed ? ` −${Math.ceil(removed).toLocaleString("en-US")}` : ""}`;

/** Names a file below its node, clear of its symbols. */
export function label(g: Brush, scene: Scene, text: string, file: FileState, alpha: number, size = 22): void {
  if (alpha > 0) tag(g, scene, text, { x: middle(file.view).x, y: middle(file.view).y + sizeOf(file) + 16 }, { size, anchor: "top", alpha });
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

/** How far the opening prompt has folded up, from 0 to 1. It is gone before the network comes out of the same spot. */
export const folded = (p: number): number => easeInOut(part(p, ASKED - 0.08, ASKED + 0.06));

/** Where the opening prompt folds up to: the node that the network grows from, or the agent in other worlds. */
export function origin(scene: Scene, agent: Point): Point {
  const root = scene.course instanceof Network && scene.course.root ? scene.file(scene.course.root.path) : undefined;
  return root ? middle(root.view) : agent;
}
