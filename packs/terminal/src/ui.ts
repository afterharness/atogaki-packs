import { clamp, easeBack, fade, middle, mix, part, rounded, type Box, type Brush, type Crew, type Frame, type Scene, type Theme } from "@atogaki/stage";

/** Where each part of the screen is, in pixels. */
export interface Panes {
  tree: Box;
  tabs: Box;
  editor: Box;
  status: Box;
  shell: Box;
  /** Where the subagents are listed. It has no size while there is no team. */
  crew: Box;
  windows: Box;
  /** What the shell has below its safe part in an upright frame. It has no height in others. */
  below: Box;
}

/**
 * Splits the frame: files at the left, the editor over a shell, and a bar
 * below. A team of subagents gets a pane of its own beside the shell, which
 * leaves the editor as it is. Others are too narrow for that, so there the
 * pane goes under the shell, and the editor gives up some height. In an upright
 * frame, all that changes while an agent works is in the safe part, and the
 * files and the shell go on below it.
 */
export function panes({ width, height, safe }: Frame, crew?: Crew): Panes {
  const wide = width > height;
  const [side, tabs, status, windows] = [wide ? 430 : 280, 56, 42, 46];
  const shown = crew?.presence ?? 0;
  const list = wide ? 0 : shown * crewHeight(crew?.members.length ?? 0);
  const shell = wide ? 268 : 300 + list * 0.5;
  const [x, w] = [side + 2, width - side - 2];
  const floor = height - windows;
  const base = Math.min(floor, safe.y + safe.h);
  const top = safe.y + tabs;
  return {
    tree: { x: 0, y: top, w: side, h: floor - top },
    tabs: { x, y: safe.y, w, h: tabs },
    editor: { x, y: top, w, h: base - shell - status - top },
    status: { x, y: base - shell - status, w, h: status },
    shell: { x, y: base - shell, w: wide ? w * (1 - 0.54 * shown) : w, h: shell - list },
    crew: wide ? { x: x + w * (1 - 0.54 * shown), y: base - shell, w: w * 0.54, h: shell } : { x, y: base - list, w, h: crewHeight(crew?.members.length ?? 0) },
    windows: { x: 0, y: floor, w: width, h: windows },
    below: { x, y: base, w, h: floor - base },
  };
}

/** Height of the list of subagents in a frame that is not wide. */
const crewHeight = (count: number) => (count > 3 ? count * 36 : count * 70) + 16;

/** The shades of the screen, all made from a theme's panel colors, so that every theme works. */
export function shades({ colors }: Theme) {
  return {
    base: colors.panel,
    side: mix(colors.panel, "#000000", 0.22),
    bar: mix(colors.panel, colors.onPanel, 0.1),
    line: mix(colors.panel, colors.onPanel, 0.2),
    faint: mix(colors.panel, colors.onPanel, 0.32),
  };
}

export function fill(g: Brush, { x, y, w, h }: Box, color: string): void {
  g.fillStyle = color;
  g.fillRect(x, y, w, h);
}

/** Signs that the code font does not have, drawn so they look the same everywhere. */
export type Sign = "prompt" | "check" | "cross" | "open" | "dot" | "out";

const SIGNS: Record<Exclude<Sign, "dot">, [number, number][]> = {
  prompt: [[-0.25, -0.5], [0.25, 0], [-0.25, 0.5]],
  check: [[-0.45, 0.02], [-0.12, 0.38], [0.48, -0.4]],
  cross: [[-0.36, -0.36], [0.36, 0.36], [0, 0], [-0.36, 0.36], [0.36, -0.36]],
  open: [[-0.38, -0.18], [0, 0.22], [0.38, -0.18]],
  out: [[-0.35, 0.35], [0.35, -0.35], [-0.2, -0.35], [0.35, -0.35], [0.35, 0.2]],
};

/** Draws a sign around its middle. */
export function sign(g: Brush, kind: Sign, x: number, y: number, size: number, color: string): void {
  g.beginPath();
  if (kind === "dot") {
    g.arc(x, y, size * 0.28, 0, Math.PI * 2);
    g.fillStyle = color;
    g.fill();
    return;
  }
  for (const [index, [dx, dy]] of SIGNS[kind].entries()) g[index === 0 ? "moveTo" : "lineTo"](x + dx * size, y + dy * size);
  g.lineWidth = size * 0.16;
  g.lineCap = "round";
  g.lineJoin = "round";
  g.strokeStyle = color;
  g.stroke();
}

/** A floating window with a border, over whatever is there. */
export function float(g: Brush, scene: Scene, box: Box, color: string): void {
  g.save();
  g.shadowColor = "rgba(0,0,0,.55)";
  g.shadowBlur = 50;
  g.shadowOffsetY = 18;
  g.fillStyle = scene.theme.colors.panel;
  rounded(g, box, 12);
  g.fill();
  g.restore();
  rounded(g, box, 12);
  g.lineWidth = 3;
  g.strokeStyle = color;
  g.stroke();
}

/** Darkens everything drawn so far. */
export function dim(g: Brush, scene: Scene, amount: number): void {
  g.fillStyle = fade(shades(scene.theme).side, amount);
  g.fillRect(0, 0, scene.frame.width, scene.frame.height);
}

/** Shortens text from the end. */
export const crop = (text: string, max: number) => (text.length <= max ? text : `${text.slice(0, Math.max(1, max - 1))}…`);

/** A stable number for a string. */
export function hash(text: string): number {
  let value = 7;
  for (let i = 0; i < text.length; i++) value = (Math.imul(value, 31) + text.charCodeAt(i)) >>> 0;
  // Spread out, since short names differ only in their last bits.
  return Math.imul(value, 0x9e3779b1) >>> 7;
}

/** `1,284` */
export const count = (value: number) => Math.round(value).toLocaleString("en-US");

/** `+38 −2` */
export const change = (added: number, removed: number) => `+${count(added)}${Math.round(removed) ? ` −${count(removed)}` : ""}`;

/** Whether the film plays in this pack's own world, which shows files and commands by itself. */
export const atHome = (scene: Scene) => scene.world === "terminal";

/** Draws something that pops open from its middle and closes the same way. */
export function pop(g: Brush, box: Box, p: number, out: number, draw: () => void): void {
  const k = easeBack(part(p, 0, 0.14));
  if (k <= 0 || out >= 1) return;
  const at = middle(box);
  g.save();
  g.globalAlpha *= clamp(k) * (1 - out);
  g.translate(at.x, at.y);
  g.scale(0.9 + 0.1 * k, 0.9 + 0.1 * k);
  g.translate(-at.x, -at.y);
  draw();
  g.restore();
}
