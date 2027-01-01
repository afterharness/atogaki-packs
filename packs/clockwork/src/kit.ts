import { clamp, easeBack, fade, measure, middle, mix, part, rounded, shortName, tag, terminal, write, type Box, type Brush, type FileState, type Point, type Scene, type Shot, type TextStyle } from "@atogaki/stage";
import { MODULE, piercingFor, teethFor } from "./gears.js";
import { tones, type Look } from "./metal.js";
import { movementOf } from "./movement.js";
import { lookOf, paint } from "./world.js";

/** What the animations share: where wheels are on screen, letters cut into metal, and the texts that go with an action. */

/** `easeBack` for sizes: rounding can put its start a hair below zero, which no circle can have. */
export const pop = (k: number): number => Math.max(0, easeBack(k));

/** A small, stable number from 0 to 1 for a pair of whole numbers. */
export const noise = (a: number, b: number): number => ((Math.imul(a * 7919 + 13, b * 104729 + 7) >>> 0) % 1000) / 1000;

/** A wheel on screen, ready to be painted again somewhere else or in another size. */
export interface Shown {
  at: Point;
  /** Pitch radius and the size of a module, in pixels. */
  r: number;
  unit: number;
  look: Look;
  /** Middle of the plate with its name, if there is one on it. */
  name?: Point;
}

/** A point of the movement on screen. */
export const onScreen = ({ camera, frame }: Scene, { x, y }: Point): Point => ({ x: (x - camera.x) * camera.zoom + frame.width / 2, y: (y - camera.y) * camera.zoom + frame.height / 2 });

/** The wheel of a file as it is on screen right now. In the worlds of other packs, the file gets a wheel for the moment. */
export function wheelOn(scene: Scene, file: FileState): Shown {
  const movement = movementOf(scene);
  const wheel = movement?.train.wheels.get(file.path);
  const at = middle(file.view);
  if (movement && wheel) return { at, r: wheel.r * scene.camera.zoom, unit: MODULE * scene.camera.zoom, look: lookOf(scene, movement, file, wheel), name: onScreen(scene, wheel.name) };
  const teeth = teethFor(Math.max(file.before, file.after));
  const r = clamp(Math.min(file.view.w, file.view.h) / 2, 30, 110);
  return { at, r, unit: (2 * r) / teeth, look: { teeth, phase: scene.t * 0.3, metal: paint(scene, file), piercing: piercingFor(file.index, teeth), pivot: { steel: scene.scenery.line } } };
}

/** A point at a distance from another one. */
export const around = (at: Point, far: number, angle: number): Point => ({ x: at.x + Math.cos(angle) * far, y: at.y + Math.sin(angle) * far });

/** Strokes a line between two points. */
export function line(g: Brush, a: Point, b: Point, width: number, color: string): void {
  g.beginPath();
  g.moveTo(a.x, a.y);
  g.lineTo(b.x, b.y);
  g.lineWidth = width;
  g.strokeStyle = color;
  g.stroke();
}

/** Writes text as if it was cut into metal: dark letters, with light on their lower edge. */
export function engrave(g: Brush, scene: Scene, text: string, x: number, y: number, style: Omit<TextStyle, "color">, metal: string): void {
  const lip = Math.max(1, (style.size ?? 26) * 0.035);
  write(g, scene, text, x + lip * 0.8, y + lip, { ...style, color: tones(metal).shine, alpha: 0.8 * (style.alpha ?? 1) });
  write(g, scene, text, x, y, { ...style, color: mix(metal, "#000000", 0.82) });
}

/** Breaks a text into lines that fit a width, by the real width of its letters. */
export function fitLines(g: Brush, scene: Scene, text: string, wide: number, style: TextStyle): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    for (let rest = word; rest; ) {
      const next = line ? `${line} ${rest}` : rest;
      if (measure(g, scene, next, style) <= wide) {
        line = next;
        break;
      }
      if (line) {
        lines.push(line);
        line = "";
        continue;
      }
      // A word that is wider than a whole line is cut.
      let count = rest.length;
      while (count > 1 && measure(g, scene, rest.slice(0, count), style) > wide) count--;
      lines.push(rest.slice(0, count));
      rest = rest.slice(count);
    }
  }
  return line ? [...lines, line] : lines;
}

export const summary = (path: string, { added, removed }: { added: number; removed: number }): string =>
  `${shortName(path)}  +${Math.ceil(added).toLocaleString("en-US")}${removed ? ` −${Math.ceil(removed).toLocaleString("en-US")}` : ""}`;

/** Names a file, for what goes on with it: over the small plate on its wheel, or below a wheel that has none. */
export function label(g: Brush, scene: Scene, text: string, { at, r, unit, name }: Shown, alpha: number, size = 24): void {
  if (alpha > 0) tag(g, scene, text, name ?? { x: at.x, y: at.y + r + unit + 12 }, { size, anchor: name ? "center" : "top", alpha });
}

/** The command of a step, with what it said once it is done. */
export function command(g: Brush, { data, p, out, scene, theme }: Pick<Shot<"run">, "data" | "p" | "out" | "scene" | "theme">): void {
  const color = data.ok ? theme.colors.good : theme.colors.bad;
  const said = data.output.length > 0 ? data.output : data.ok || data.exit === null ? [] : [String(data.exit)];
  terminal(g, scene, data.command, part(p, 0, 0.3), { alpha: 1 - out, ...(p > 0.45 ? { mark: color, lines: said.map((text) => ({ text, color })) } : {}) });
}

/** What was looked for, with the number of matches when there is one. */
export function asked(g: Brush, { data, p, out, scene, theme }: Shot<"search">): void {
  const found = data.hits !== null && p > 0.6 ? [{ text: String(data.hits), color: theme.colors.look }] : [];
  terminal(g, scene, data.query, part(p, 0, 0.35), { from: "/", mark: theme.colors.look, lines: found, alpha: 1 - out });
}

/** The numbers at the end of a film. */
export const totals = ({ files, added, removed }: Shot<"end">["data"]): { files: string; lines: string } => ({
  files: files.toLocaleString("en-US"),
  lines: `+${added.toLocaleString("en-US")}${removed ? ` −${removed.toLocaleString("en-US")}` : ""}`,
});

/** Fine curls that come off when metal is cut, flying away from a point and falling. They live for as long as `span`. */
export function chips(g: Brush, at: Point, direction: number, age: number, key: number, color: string, alpha: number, count = 10): void {
  const [span, every] = [0.55, 0.55 / count];
  g.lineCap = "round";
  for (let chip = 0; chip < count; chip++) {
    // Each of the chips starts over and over again, in turn, and never before the cutting begins.
    const shifted = age - chip * every;
    if (shifted < 0) continue;
    const round = Math.floor(shifted / span);
    const k = (shifted % span) / span;
    const [spread, speed, curl] = [noise(key + chip, round + 1) - 0.5, 0.5 + noise(key + chip, round + 7), noise(chip + 3, round + key)];
    const angle = direction + spread * 1.5;
    const far = 74 * speed * (1 - (1 - k) ** 2);
    const spot = { x: at.x + Math.cos(angle) * far, y: at.y + Math.sin(angle) * far + 46 * k * k };
    g.beginPath();
    g.arc(spot.x, spot.y, 2.2 + 2.6 * curl, curl * 6 + k * 9, curl * 6 + k * 9 + 2.6);
    g.lineWidth = 1.7;
    g.strokeStyle = fade(chip % 3 ? color : mix(color, "#ffffff", 0.6), alpha * (1 - k) ** 0.7);
    g.stroke();
  }
}

/** A calm backing in the panel's color. */
export function backing(g: Brush, scene: Scene, box: Box, round: number, strength = 0.94): void {
  g.fillStyle = fade(scene.theme.colors.panel, strength);
  rounded(g, box, round);
  g.fill();
}

/** Files that were changed until now. */
export function changedFiles(scene: Scene): FileState[] {
  const paths = new Set(scene.steps.flatMap(({ step, start }) => (start > scene.t ? [] : [...(step.action === "edit" ? [step.data.path] : []), ...(step.also ?? []).map(({ path }) => path)])));
  return scene.files.filter((file) => file.born > 0.5 && paths.has(file.path));
}
