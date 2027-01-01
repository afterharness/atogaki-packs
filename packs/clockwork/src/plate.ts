import { clamp, contrast, easeInOut, fade, mix, rounded, write, type Box, type Brush, type Point, type Scene } from "@atogaki/stage";
import { bevel, button, cast, disc, groove, jewel, ruby, screw, sheen, tones, wheelPath, type Look } from "./metal.js";
import { MODULE } from "./gears.js";
import type { Movement } from "./movement.js";
import { BALANCE_RADIUS, ESCAPE, ESCAPE_RADIUS, MARGIN, SCREW } from "./train.js";

/** The plate that carries everything, and the parts on it that are no files: the barrel, the escapement, and the balance. */

const BLACK = "#000000";
const WHITE = "#ffffff";

/** Width of one stripe of the engraving, in world units. */
const STRIPE = 62;

/** The metals of the movement at one moment: the surroundings decide how dark the plate and its recesses are. */
export function metals({ scenery, theme }: Scene) {
  const plate = scenery.ground;
  const bright = clamp((contrast(plate, BLACK) - 4.5) / 8);
  return {
    plate,
    /** A recess in the plate, which always stays dark, so that the wheels in it stand out in every light. */
    pocket: mix(mix(plate, scenery.sky, 0.5), BLACK, 0.3 + 0.42 * bright),
    steel: mix(mix(scenery.line, plate, 0.45), "#808080", 0.25),
    /** Dull steel of a wheel that nobody has worked on yet. */
    blank: mix(mix(plate, BLACK, 0.38), scenery.line, 0.1),
    gold: mix(theme.colors.files[0] as string, scenery.horizon, 0.15),
    /** Screws are blue from the heat that hardens them. */
    blue: mix(mix(theme.colors.look, BLACK, 0.45), plate, 0.1),
  };
}

/** The edge of the plate, in world units. */
export const plateBox = ({ train: { bounds } }: Movement): Box => ({ x: bounds.x - MARGIN, y: bounds.y - MARGIN, w: bounds.w + MARGIN * 2, h: bounds.h + MARGIN * 2 });

const ROUND = 74;

/** A part of the plate that is safely inside of its rounded edge, so that nothing below it has to be drawn. */
const core = (box: Box): Box => ({ x: box.x + ROUND * 0.4, y: box.y + ROUND * 0.4, w: box.w - ROUND * 0.8, h: box.h - ROUND * 0.8 });

/** The inside of the case, which the plate lies in. */
export function caseback(g: Brush, scene: Scene, movement?: Movement): void {
  const { width, height } = scene.frame;
  const { scenery, camera } = scene;
  const light = g.createRadialGradient(width * 0.42, height * 0.36, 0, width / 2, height / 2, Math.hypot(width, height) * 0.62);
  light.addColorStop(0, mix(scenery.sky, scenery.horizon, 0.3));
  light.addColorStop(1, scenery.sky);
  const path = new Path2D();
  path.rect(0, 0, width, height);
  if (movement) {
    const { x, y, w, h } = core(plateBox(movement));
    path.rect((x - camera.x) * camera.zoom + width / 2, (y - camera.y) * camera.zoom + height / 2, w * camera.zoom, h * camera.zoom);
  }
  g.fillStyle = light;
  g.fill(path, "evenodd");
  if (movement && !scene.abstract) grain(g, scene, movement);
}

/** Overlapping rounds ground into the floor of the case, row by row, wherever the plate leaves it bare. */
function grain(g: Brush, scene: Scene, movement: Movement): void {
  const { frame: { width, height }, camera: { x, y, zoom }, scenery } = scene;
  const box = plateBox(movement);
  const hidden = core(box);
  // In units of the plate, but as many of them in a film with few files as in one with many.
  const step = Math.max(box.w, box.h) / 24;
  const r = step * 0.66;
  const [left, right] = [Math.floor((x - width / 2 / zoom) / step) - 1, Math.ceil((x + width / 2 / zoom) / step) + 1];
  const [up, down] = [Math.floor((y - height / 2 / zoom) / step) - 1, Math.ceil((y + height / 2 / zoom) / step) + 1];
  const rounds = new Path2D();
  const edges = new Path2D();
  for (let row = up; row <= down; row++) {
    for (let column = left; column <= right; column++) {
      const at = { x: (column + (row % 2 ? 0.5 : 0)) * step, y: row * step };
      if (at.x - r > hidden.x && at.x + r < hidden.x + hidden.w && at.y - r > hidden.y && at.y + r < hidden.y + hidden.h) continue;
      const [sx, sy] = [(at.x - x) * zoom + width / 2, (at.y - y) * zoom + height / 2];
      rounds.moveTo(sx + r * zoom, sy);
      rounds.arc(sx, sy, r * zoom, 0, Math.PI * 2);
      // Each round is cut by the next ones, so that only its upper left edge is left.
      edges.moveTo(sx + Math.cos(2.5) * r * zoom, sy + Math.sin(2.5) * r * zoom);
      edges.arc(sx, sy, r * zoom, 2.5, 5.2);
    }
  }
  g.fillStyle = fade(scenery.horizon, 0.035);
  g.fill(rounds, "evenodd");
  g.lineWidth = Math.max(1, 1.1 * zoom);
  g.strokeStyle = fade(scenery.horizon, 0.09);
  g.stroke(edges);
}

/** How clearly what is written on the plate shows, as code in a square frame lies over some of it. */
export function inSight(scene: Scene, movement: Movement, y: number): number {
  const { from, strength } = movement.covered(scene.t);
  return 1 - strength * clamp((((y - scene.camera.y) * scene.camera.zoom + scene.frame.height / 2) - from) / 24 + 1);
}

/** The plate itself: striped, with a polished edge, and with a screw in every corner. */
export function plate(g: Brush, scene: Scene, movement: Movement): void {
  const { scenery, camera, mood, theme } = scene;
  const { plate: metal, blue } = metals(scene);
  const box = plateBox(movement);
  const px = camera.zoom;
  const inside = core(box);
  const layer = (edge: Box, round: number, color: string) => {
    const path = new Path2D();
    path.roundRect(edge.x, edge.y, edge.w, edge.h, round);
    path.rect(inside.x, inside.y, inside.w, inside.h);
    g.fillStyle = color;
    g.fill(path, "evenodd");
  };
  // Its shadow is cast on the case, and lies beyond the plate on the far side of the light only.
  layer({ ...box, x: box.x + 9, y: box.y + 13 }, ROUND, fade(BLACK, 0.5));
  layer(box, ROUND, mix(metal, scenery.horizon, 0.75));
  layer({ x: box.x + 2.6, y: box.y + 2.8, w: box.w - 3.6, h: box.h - 3.8 }, ROUND - 2, mix(metal, BLACK, 0.45));
  const face = { x: box.x + 4, y: box.y + 4.2, w: box.w - 8, h: box.h - 8.4 };
  rounded(g, face, ROUND - 4);
  g.fillStyle = metal;
  g.fill();
  g.save();
  g.clip();
  // Broad stripes, each brighter towards one side, as if a wheel had been drawn over the plate again and again.
  const slant = 0.32;
  const reach = box.h * slant;
  for (let tone = 1; tone < 5; tone++) {
    // All parts of one brightness are one shape, which costs a fraction of drawing them one by one.
    g.beginPath();
    for (let at = Math.floor((box.x - reach) / STRIPE) * STRIPE; at < box.x + box.w; at += STRIPE) {
      const [left, right] = [at + (tone / 5) * STRIPE, at + ((tone + 1) / 5) * STRIPE];
      g.moveTo(left + reach, box.y);
      g.lineTo(right + reach, box.y);
      g.lineTo(right, box.y + box.h);
      g.lineTo(left, box.y + box.h);
      g.closePath();
    }
    g.fillStyle = mix(metal, scenery.horizon, 0.035 + tone * 0.036);
    g.fill();
  }
  if (Math.abs(mood) > 0.02) {
    g.fillStyle = mood < 0 ? fade(theme.colors.bad, -0.07 * mood) : fade(theme.colors.good, 0.04 * mood);
    g.fillRect(box.x, box.y, box.w, box.h);
  }
  g.restore();
  for (const inset of [13, 17]) {
    rounded(g, { x: box.x + inset, y: box.y + inset, w: box.w - inset * 2, h: box.h - inset * 2 }, ROUND - inset);
    g.lineWidth = Math.max(0.9, 0.7 / px);
    g.strokeStyle = fade(scenery.line, inset === 13 ? 0.4 : 0.22);
    g.stroke();
  }
  for (const [index, [x, y]] of ([[0, 0], [1, 0], [1, 1], [0, 1]] as const).entries()) {
    const at = { x: box.x + SCREW + x * (box.w - SCREW * 2), y: box.y + SCREW + y * (box.h - SCREW * 2) };
    disc(g, at, 13, mix(metal, BLACK, 0.5));
    screw(g, at, 10.5, blue, 0.5 + index * 1.9);
  }
}

/** Small parts in the plate, where there is nothing else. */
export function fittings(g: Brush, scene: Scene, { train }: Movement): void {
  const { plate: metal, blue, steel, gold } = metals(scene);
  for (const { x, y, r, kind, turn } of train.fittings) {
    const at = { x, y };
    disc(g, at, r + 2.4, mix(metal, BLACK, 0.5));
    if (kind === "screw") screw(g, at, r, blue, turn);
    else if (kind === "pin") button(g, at, r, mix(steel, metal, 0.3), 0.7);
    else if (kind === "jewel") jewel(g, at, r, gold, ruby(scene.theme.colors));
    else disc(g, at, r, mix(metal, BLACK, 0.78));
  }
}

/** Recesses for all round parts as one shape, so that those that touch become one, with a polished edge all around. */
export function pockets(g: Brush, scene: Scene, discs: (Point & { r: number; isOpen: boolean })[]): void {
  const { pocket, plate: metal } = metals(scene);
  const fill = (grow: number, color: string, shift = 0) => {
    g.beginPath();
    for (const { x, y, r } of discs) {
      if (r + grow <= 0) continue;
      g.moveTo(x + shift + r + grow, y + shift);
      g.arc(x + shift, y + shift, r + grow, 0, Math.PI * 2);
    }
    g.fillStyle = color;
    g.fill();
  };
  fill(2.2, mix(metal, scene.scenery.horizon, 0.55));
  fill(0.8, mix(pocket, BLACK, 0.4));
  // The wall of the recess throws its shadow on the side of the light.
  fill(-0.6, mix(pocket, BLACK, 0.35));
  fill(-3.4, pocket, 2.2);
  // The bottom is turned as well, which shows where the wheel above it has windows.
  g.beginPath();
  for (const { x, y, r, isOpen } of discs) {
    for (let ring = 20; isOpen && ring < r - 14; ring += 16) {
      g.moveTo(x + ring, y);
      g.arc(x, y, ring, 0, Math.PI * 2);
    }
  }
  g.lineWidth = 1;
  g.strokeStyle = fade(scene.scenery.line, 0.07);
  g.stroke();
}

/**
 * Names of the folders, cut into the plate next to their wheels. On a dark
 * plate the letters are filled with a light color, and on a bright one they
 * are dark, as in any engraving.
 */
export function engravings(g: Brush, scene: Scene, movement: Movement): void {
  const { train } = movement;
  const { theme, scenery } = scene;
  const { plate: metal } = metals(scene);
  const bright = easeInOut(clamp((contrast(metal, BLACK) - 2.9) / 0.9));
  for (const { group, text, x, y } of train.engravings) {
    const own = theme.colors.files[group % theme.colors.files.length] as string;
    const there = Math.max(...scene.files.filter((file) => file.group === group).map((file) => file.born));
    // What is said about a hidden file goes below its wheel, where the sign of its folder may be.
    const aside = text.includes("█") ? 1 - Math.max(...scene.files.filter((file) => file.group === group).map((file) => file.heat)) : 1;
    if (there * aside <= 0) continue;
    const style = { size: Math.min(train.letters.folder, 44 / scene.camera.zoom), weight: 800 as const, font: theme.fonts.display, align: "center" as const, scenery: true, alpha: there * aside * inSight(scene, movement, y) };
    const [filled, dark] = [mix(own, WHITE, 0.35), mix(metal, BLACK, 0.78)];
    write(g, scene, text, x + 0.9, y + 1.1, { ...style, color: mix(dark, mix(metal, WHITE, 0.55), bright) });
    write(g, scene, text, x, y, { ...style, color: mix(filled, dark, bright) });
  }
}

/** The barrel: a drum with the mainspring in it, which drives everything. Its spring is wound tight while the movement runs. */
export function barrel(g: Brush, scene: Scene, movement: Movement, wound: number): void {
  const { barrel: wheel } = movement.train;
  const { gold, steel, blue, pocket } = metals(scene);
  const { phase, still } = { phase: movement.phase(wheel, scene.t), still: movement.stalled(wheel, scene.t) };
  const metal = mix(mix(gold, steel, 0.55), pocket, 0.35 * still);
  const look: Look = { teeth: wheel.teeth, phase, metal, piercing: wheel.piercing };
  const path = wheelPath(wheel, wheel.r, look);
  cast(g, path, 5, 0.4);
  bevel(g, path, metal, 1);
  const rim = wheel.r - 2.6 * MODULE;
  groove(g, wheel, rim + 3, 1, metal);
  disc(g, wheel, rim, mix(pocket, BLACK, 0.3));
  spring(g, wheel, rim - 4, 17, 8 - 1.6 * (1 - wound), phase, mix(steel, WHITE, 0.25), 2);
  // Three arms hold the cover, and turn with the drum.
  for (let arm = 0; arm < 3; arm++) {
    const angle = phase + (arm * Math.PI * 2) / 3;
    const bar = new Path2D();
    const [x, y] = [Math.cos(angle), Math.sin(angle)];
    bar.moveTo(wheel.x - y * 7, wheel.y + x * 7);
    bar.lineTo(wheel.x + x * (rim + 2) - y * 9, wheel.y + y * (rim + 2) + x * 9);
    bar.lineTo(wheel.x + x * (rim + 2) + y * 9, wheel.y + y * (rim + 2) - x * 9);
    bar.lineTo(wheel.x + y * 7, wheel.y - x * 7);
    bevel(g, bar, metal, 0.9);
    screw(g, { x: wheel.x + x * (rim - 8), y: wheel.y + y * (rim - 8) }, 4.6, blue, angle + 0.7);
  }
  // The ratchet wheel, with which it is wound.
  const ratchet = { teeth: 20, r: 29 };
  const wheelTop = wheelPath(wheel, ratchet.r, { ...look, teeth: ratchet.teeth, phase: -phase * 0.5 });
  cast(g, wheelTop, 3, 0.35);
  bevel(g, wheelTop, mix(steel, WHITE, 0.15), 0.9);
  groove(g, wheel, 20, 0.9, steel);
  screw(g, wheel, 13, blue, phase + 0.4);
}

/** A flat spiral spring, from `inner` to `outer`, that goes around `turns` times. */
export function spring(g: Brush, at: Point, outer: number, inner: number, turns: number, phase: number, color: string, width: number): void {
  const steps = Math.ceil(turns * (outer * 1.2 > 60 ? 44 : 28));
  for (const [shift, tone] of [[width * 0.5, fade(BLACK, 0.5)], [0, color]] as const) {
    g.beginPath();
    for (let step = 0; step <= steps; step++) {
      const k = step / steps;
      const angle = phase - (1 - k) * turns * Math.PI * 2;
      const r = inner + (outer - inner) * k;
      const [x, y] = [at.x + shift + Math.cos(angle) * r, at.y + shift + Math.sin(angle) * r];
      step === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
    }
    g.lineWidth = width;
    g.lineJoin = "round";
    g.lineCap = "round";
    g.strokeStyle = tone;
    g.stroke();
  }
}

/** How far the balance has turned out of its rest, in radians. It passes its rest with every tick. */
export const swingOf = ({ clock }: Movement, t: number): number => 1.9 * clock.swing(t) * Math.sin(clock.ticks(t) * Math.PI);

/** The escapement: with every swing of the balance, the fork lets half a tooth of the escape wheel pass. */
export function escapement(g: Brush, scene: Scene, movement: Movement): void {
  const { wheel, balance, angle } = movement.train.escapement;
  const { gold, steel, blue, pocket } = metals(scene);
  const { colors } = scene.theme;
  const { t } = scene;
  const still = movement.stalled(wheel, t);
  const dim = (color: string) => mix(color, pocket, 0.3 * still);
  const bright = dim(mix(steel, WHITE, 0.3));
  const phase = movement.phase(wheel, t);
  const teeth = new Path2D();
  const put = (r: number, turn: number): [number, number] => [wheel.x + Math.cos(turn) * r, wheel.y + Math.sin(turn) * r];
  const step = (Math.PI * 2) / ESCAPE;
  // Teeth like hooks, which lean into the direction in which the wheel turns.
  const lean = wheel.way;
  for (let tooth = 0; tooth < ESCAPE; tooth++) {
    const at = phase + tooth * step;
    tooth === 0 ? teeth.moveTo(...put(28, at - lean * 0.2)) : teeth.lineTo(...put(28, at - lean * 0.2));
    teeth.quadraticCurveTo(...put(33, at), ...put(ESCAPE_RADIUS, at + lean * 0.13));
    teeth.lineTo(...put(ESCAPE_RADIUS - 2, at + lean * 0.2));
    teeth.quadraticCurveTo(...put(32, at + lean * 0.12), ...put(28, at + lean * 0.15));
  }
  teeth.closePath();
  for (let hole = 0; hole < 4; hole++) {
    const turn = phase + (hole * Math.PI) / 2;
    teeth.moveTo(...put(23, turn + 0.2));
    teeth.arc(wheel.x, wheel.y, 23, turn + 0.2, turn + Math.PI / 2 - 0.2);
    teeth.arc(wheel.x, wheel.y, 11, turn + Math.PI / 2 - 0.34, turn + 0.34, true);
    teeth.closePath();
  }
  cast(g, teeth, 5, 0.4, "evenodd");
  bevel(g, teeth, bright, 0.8, "evenodd");
  jewel(g, wheel, 8, dim(gold), dim(ruby(colors)));
  // The fork rocks from one side to the other with each tick.
  const ticks = movement.clock.ticks(t);
  const side = Math.floor(ticks) % 2 ? 1 : -1;
  const rock = side * 0.15 * clamp(-1 + 2 * clamp((ticks % 1) / 0.25), -1, 1);
  const fork = { x: wheel.x + Math.cos(angle) * (ESCAPE_RADIUS + 15), y: wheel.y + Math.sin(angle) * (ESCAPE_RADIUS + 15) };
  g.save();
  g.translate(fork.x, fork.y);
  g.rotate(angle + rock);
  const lever = new Path2D();
  lever.moveTo(-15, -25);
  lever.quadraticCurveTo(-3, -17, 3, -5);
  lever.lineTo(40, -2.4);
  lever.lineTo(46, -6);
  lever.lineTo(46, 6);
  lever.lineTo(40, 2.4);
  lever.lineTo(3, 5);
  lever.quadraticCurveTo(-3, 17, -15, 25);
  lever.lineTo(-19, 20);
  lever.quadraticCurveTo(-9, 9, -7, 0);
  lever.quadraticCurveTo(-9, -9, -19, -20);
  lever.closePath();
  cast(g, lever, 3, 0.35);
  bevel(g, lever, bright, 0.8);
  for (const up of [-1, 1]) {
    g.save();
    g.translate(-18, up * 23);
    g.rotate(up * 0.5);
    g.fillStyle = dim(ruby(colors));
    g.fillRect(-6, -2.6, 10, 5.2);
    g.restore();
  }
  disc(g, { x: 0, y: 0 }, 3.2, tones(bright).edge);
  g.restore();
  balanceWheel(g, scene, { ...balance }, balance.r, swingOf(movement, t), { rim: dim(gold), spring: dim(mix(blue, WHITE, 0.35)), screws: dim(mix(gold, WHITE, 0.3)) });
  // The bridge that holds the balance comes in from outside, over a foot with a screw and two pins.
  const [dx, dy] = [Math.cos(angle), Math.sin(angle)];
  const spot = (along: number, across: number): [number, number] => [balance.x + dx * along - dy * across, balance.y + dy * along + dx * across];
  const arm = new Path2D();
  const foot = BALANCE_RADIUS + 8;
  arm.moveTo(...spot(0, -13));
  arm.bezierCurveTo(...spot(22, -13), ...spot(28, -7), ...spot(foot - 22, -9));
  arm.quadraticCurveTo(...spot(foot - 7, -12), ...spot(foot - 7, -26));
  arm.quadraticCurveTo(...spot(foot - 5, -34), ...spot(foot + 5, -33));
  arm.quadraticCurveTo(...spot(foot + 19, -18), ...spot(foot + 20, 0));
  arm.quadraticCurveTo(...spot(foot + 19, 18), ...spot(foot + 5, 33));
  arm.quadraticCurveTo(...spot(foot - 5, 34), ...spot(foot - 7, 26));
  arm.quadraticCurveTo(...spot(foot - 7, 12), ...spot(foot - 22, 9));
  arm.bezierCurveTo(...spot(28, 7), ...spot(22, 13), ...spot(0, 13));
  arm.arc(balance.x, balance.y, 13, angle + Math.PI / 2, angle - Math.PI / 2);
  const bridge = dim(mix(gold, scene.scenery.ground, 0.25));
  cast(g, arm, 6, 0.4);
  bevel(g, arm, bridge, 1.1);
  const at = (along: number, across: number): Point => ({ x: spot(along, across)[0], y: spot(along, across)[1] });
  screw(g, at(foot + 6, 0), 7.5, dim(blue), angle + 1);
  for (const side of [-1, 1]) button(g, at(foot + 3, side * 22), 3.4, bright, 0.5);
  jewel(g, balance, 9.5, dim(gold), dim(ruby(colors)));
}

/** The balance: a ring with screws on it, and the hairspring that swings it back. */
export function balanceWheel(g: Brush, _scene: Scene, at: Point, r: number, turn: number, { rim, spring: wire, screws }: { rim: string; spring: string; screws: string }): void {
  const ring = new Path2D();
  const wide = r * 0.11;
  const body = r * 0.92;
  ring.arc(at.x, at.y, body, 0, Math.PI * 2);
  ring.moveTo(at.x + body - wide, at.y);
  ring.arc(at.x, at.y, body - wide, 0, Math.PI * 2);
  const arms = new Path2D();
  for (let arm = 0; arm < 3; arm++) {
    const angle = turn + (arm * Math.PI * 2) / 3;
    const [x, y] = [Math.cos(angle), Math.sin(angle)];
    const half = r * 0.045;
    arms.moveTo(at.x - y * half, at.y + x * half);
    arms.lineTo(at.x + x * (body - wide * 0.5) - y * half * 1.5, at.y + y * (body - wide * 0.5) + x * half * 1.5);
    arms.lineTo(at.x + x * (body - wide * 0.5) + y * half * 1.5, at.y + y * (body - wide * 0.5) - x * half * 1.5);
    arms.lineTo(at.x + y * half, at.y - x * half);
    arms.closePath();
  }
  cast(g, ring, r * 0.07, 0.4, "evenodd");
  cast(g, arms, r * 0.07, 0.3);
  for (let nut = 0; nut < 12; nut++) {
    const angle = turn + ((nut + 0.5) * Math.PI) / 6;
    button(g, { x: at.x + Math.cos(angle) * body, y: at.y + Math.sin(angle) * body }, r * 0.062, screws, r * 0.01);
  }
  bevel(g, arms, rim, r * 0.012);
  bevel(g, ring, rim, r * 0.014, "evenodd");
  sheen(g, at, body - wide, body, 1);
  // The spring winds up and opens with every swing.
  spring(g, at, r * 0.52, r * 0.14, 6 + turn / (Math.PI * 2) * 1.6, turn, wire, r * 0.019);
}
