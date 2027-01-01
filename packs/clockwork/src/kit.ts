import { clamp, easeBack, fade, measure, middle, mix, part, ring, rounded, shortName, tag, terminal, write, type Animation, type Box, type Brush, type FileState, type Point, type Scene, type Shot, type TextStyle } from "@atogaki/stage";
import { MODULE, piercingFor, teethFor } from "./gears.js";
import { bevel, button, cast, disc, paintWheel, tones, type Look } from "./metal.js";
import { movementOf, nameBox, nameSize } from "./movement.js";
import { barrel, metals } from "./plate.js";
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

/** Draws in the units of the movement, where it is on screen. */
export function inMovement(g: Brush, { frame, camera }: Scene, draw: () => void): void {
  g.save();
  g.translate(frame.width / 2, frame.height / 2);
  g.scale(camera.zoom, camera.zoom);
  g.translate(-camera.x, -camera.y);
  draw();
  g.restore();
}

/**
 * Takes a wheel out of the movement, so that an animation can hold it, turn
 * it over, or put it together from parts: what is left is its recess, with
 * the teeth of its neighbors reaching into it. `alpha` brings that in gently.
 */
export function takeOut(g: Brush, scene: Scene, file: FileState, { at, r, unit }: Shown, alpha = 1): void {
  const movement = movementOf(scene);
  if (!movement || alpha <= 0) return;
  const { pocket, steel } = metals(scene);
  const reach = r + unit * 1.35;
  g.save();
  g.globalAlpha *= alpha;
  g.beginPath();
  g.arc(at.x, at.y, reach, 0, Math.PI * 2);
  g.clip();
  disc(g, at, reach, pocket);
  for (let circle = 0.25; circle < 0.95; circle += 0.17) ring(g, at, r * circle, 1, fade(scene.scenery.line, 0.1));
  disc(g, at, unit * 1.9, mix(pocket, "#000000", 0.5));
  button(g, at, unit * 1.2, steel, 1);
  const { barrel: drum } = movement.train;
  const center = onScreen(scene, drum);
  if (Math.hypot(center.x - at.x, center.y - at.y) < reach + drum.tip * scene.camera.zoom) inMovement(g, scene, () => barrel(g, scene, movement, movement.clock.swing(scene.t)));
  for (const other of scene.files) {
    if (other.path === file.path || other.born < 0.5) continue;
    const near = wheelOn(scene, other);
    if (Math.hypot(near.at.x - at.x, near.at.y - at.y) < near.r + near.unit + reach) paintWheel(g, near.at, near.r, near.look, 1);
  }
  g.restore();
}

/** Keeps what is drawn next off the small plates with names, so that light on a wheel never makes its name hard to read. */
export function clearOfNames(g: Brush, scene: Scene): void {
  const movement = movementOf(scene);
  if (!movement) return;
  const { width, height } = scene.frame;
  const size = nameSize(movement, scene.camera.zoom);
  const path = new Path2D();
  path.rect(0, 0, width, height);
  for (const file of scene.files) {
    const wheel = movement.train.wheels.get(file.path);
    if (!wheel || file.seen < 0.5) continue;
    const box = nameBox(wheel, size);
    const { x, y } = onScreen(scene, box);
    path.roundRect(x, y, box.w * scene.camera.zoom, box.h * scene.camera.zoom, (box.h * scene.camera.zoom) / 2);
  }
  g.clip(path, "evenodd");
}

/** Where on the rim an edit is at work, as an angle around the wheel. */
export function workAngle({ scene, age }: Shot<"edit">, file: FileState, { look }: Shown): number {
  const tooth = movementOf(scene)?.working(file.path, scene.t - age, scene.t) ?? 0;
  return look.phase + (tooth * Math.PI * 2) / look.teeth;
}

/** A point at a distance from another one. */
export const around = (at: Point, far: number, angle: number): Point => ({ x: at.x + Math.cos(angle) * far, y: at.y + Math.sin(angle) * far });

/** A hand of a watch, with its axis at a point. */
export function hand(g: Brush, at: Point, angle: number, long: number, metal: string, height = 9): void {
  const wide = clamp(long * 0.022, 5, 9);
  const path = new Path2D();
  const put = (along: number, across: number): [number, number] => [at.x + Math.cos(angle) * along - Math.sin(angle) * across, at.y + Math.sin(angle) * along + Math.cos(angle) * across];
  const eye = long * 0.76;
  const open = wide * 2.1;
  path.moveTo(...put(-long * 0.16, -wide * 0.9));
  path.lineTo(...put(eye - open, -wide * 0.5));
  path.lineTo(...put(eye - open, wide * 0.5));
  path.lineTo(...put(-long * 0.16, wide * 0.9));
  path.closePath();
  const [x, y] = put(eye, 0);
  path.moveTo(x + open * 1.12, y);
  path.arc(x, y, open * 1.12, 0, Math.PI * 2);
  path.moveTo(x + open * 0.62, y);
  path.arc(x, y, open * 0.62, 0, Math.PI * 2, true);
  path.moveTo(...put(eye + open * 0.9, -wide * 0.75));
  path.lineTo(...put(long, 0));
  path.lineTo(...put(eye + open * 0.9, wide * 0.75));
  path.closePath();
  cast(g, path, height, 0.4);
  bevel(g, path, metal, 1.3);
}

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
  const movement = movementOf(scene);
  // Never smaller than the name that it covers.
  if (movement && name) size = Math.max(size, Math.ceil(nameSize(movement, scene.camera.zoom) * scene.camera.zoom) + 1);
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

/** Files that were changed since the commit before the one that plays, or at all, if none was. */
export function changedFiles(scene: Scene): FileState[] {
  const commits = scene.steps.filter(({ step, start }) => step.action === "commit" && start <= scene.t);
  const since = commits.at(-2)?.start ?? 0;
  const changed = (from: number) => {
    const paths = new Set(scene.steps.flatMap(({ step, start }) => (start > scene.t || start < from ? [] : [...(step.action === "edit" ? [step.data.path] : []), ...(step.also ?? []).map(({ path }) => path)])));
    return scene.files.filter((file) => file.born > 0.5 && paths.has(file.path));
  };
  const recent = changed(since);
  return recent.length > 0 ? recent : changed(0);
}

/** Whether another step has code on screen right now, so that there is no room for anything large. */
export const isCrowded = ({ scene, step }: Pick<Shot, "scene" | "step">): boolean =>
  scene.steps.some((slot) => slot.step.id !== step.id && slot.step.action === "edit" && slot.start < scene.t + 0.2 && scene.t < slot.end + 0.1);

/**
 * Keeps an animation below the overview of a team. The stage draws that before
 * the animations, and what they do to wheels at the top would cover it.
 */
export function underTray(animation: Animation): Animation {
  return {
    ...animation,
    draw(g, shot) {
      const { crew, inset, frame } = shot.scene;
      if (crew) {
        g.beginPath();
        g.rect(0, inset - 12, frame.width, frame.height);
        g.clip();
      }
      animation.draw(g, shot);
    },
  };
}
