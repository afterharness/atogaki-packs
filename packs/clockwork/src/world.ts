import { clamp, crewStrip, easeOut, fade, mix, part, rounded, stripRoom, write, type Box, type Brush, type Crew, type FileState, type Scene, type World } from "@atogaki/stage";
import { MODULE, traceWindows } from "./gears.js";
import { cast, disc, paintWheel, ruby, screw, wheelPath, type Look } from "./metal.js";
import { Movement, movementOf, nameBox, nameSize, wheelName } from "./movement.js";
import { barrel, caseback, engravings, escapement, fittings, inSight, metals, plate, pockets } from "./plate.js";
import { tool } from "./tools.js";
import type { Wheel } from "./train.js";

const WHITE = "#ffffff";

/** The color of a file's folder. */
export const paint = ({ theme }: Scene, { group }: Pick<FileState, "group">): string => theme.colors.files[group % theme.colors.files.length] as string;

/**
 * What a wheel looks like right now. A file that nobody has opened is a blank
 * of dull steel. As soon as somebody has, it gets the metal of its folder, its
 * windows, and its teeth. It has as many teeth as its lines are worth, out of
 * those that it has when it is longest, so an edit cuts some more.
 */
export function lookOf(scene: Scene, movement: Movement, file: FileState, wheel: Wheel): Look {
  const { colors } = scene.theme;
  const { blank, pocket, gold, steel } = metals(scene);
  const known = file.seen;
  const still = Math.max(movement.stalled(wheel, scene.t), 0.8 * movement.clock.slack(scene.t));
  const waking = movement.waking(wheel, scene.t);
  const lines = Math.max(file.before, file.after, 1);
  const cut = Movement.cut(file, file.lines) * wheel.teeth;
  const own = mix(paint(scene, file), WHITE, 0.05 * scene.light + 0.22 * file.heat);
  const metal = mix(mix(blank, mix(own, pocket, 0.38 * still * (1 - file.heat)), known), WHITE, 0.35 * waking * known);
  const jewelled = movement.jewelled(file.path, scene.t);
  const fresh = (file.fresh / lines) * wheel.teeth;
  const bent = movement.bent(wheel, scene.t);
  return {
    teeth: wheel.teeth,
    phase: movement.phase(wheel, scene.t),
    cut: cut * known,
    piercing: wheel.piercing,
    open: known,
    polish: known,
    metal,
    ...(file.bad > 0.01 ? { bent: { tooth: bent, by: 0.75 * file.bad }, hot: { tooth: bent, color: colors.bad, strength: file.bad } } : {}),
    ...(file.heat > 0.02 && file.touch !== "none" ? { inlay: { color: file.touch === "edit" ? colors.good : colors.look, strength: file.heat } } : {}),
    ...(fresh > 0.05 ? { fresh: { count: Math.max(1, fresh), color: mix(colors.good, WHITE, 0.45), strength: clamp(file.fresh / 3) } } : {}),
    ...(known > 0.05 ? { pivot: { steel: mix(steel, WHITE, 0.2), ruby: jewelled > 0 ? { gold, stone: ruby(colors), set: jewelled } : undefined } } : {}),
  };
}

/** The wheels of all files, over their shadows, with their names on top. */
function wheels(g: Brush, scene: Scene, movement: Movement): void {
  const { colors } = scene.theme;
  const px = scene.camera.zoom;
  const { width, height } = scene.frame;
  const inView = ({ view }: FileState) => view.x < width + 30 && view.x + view.w > -30 && view.y < height + 30 && view.y + view.h > -30;
  const shown = scene.files.filter((file) => file.born > 0 && inView(file)).sort((a, b) => a.seen - b.seen || a.heat - b.heat).map((file) => {
    const wheel = movement.train.wheels.get(file.path) as Wheel;
    // A new wheel comes down onto the plate.
    const r = wheel.r * (1 + 0.35 * (1 - file.born));
    const look = lookOf(scene, movement, file, wheel);
    return { file, wheel, r, look, path: wheelPath(wheel, r, look) };
  });
  for (const { file, path } of shown) cast(g, path, 3 + 30 * (1 - file.born), 0.42 * file.born, "evenodd");
  for (const { file, wheel, r, look, path } of shown) {
    g.save();
    g.globalAlpha *= clamp(file.born * 2);
    paintWheel(g, wheel, r, look, px, path);
    if (file.seen < 1) marks(g, scene, file, wheel, 1 - file.seen);
    g.restore();
  }
  const size = nameSize(movement, px);
  for (const { file, wheel } of shown) {
    const alpha = part(file.seen, 0.5, 1) * part(file.born, 0.6, 1) * inSight(scene, movement, wheel.name.y) * (1 - movement.titled(wheel, scene.t));
    if (alpha <= 0) continue;
    rounded(g, nameBox(wheel, size), size * 0.85);
    g.fillStyle = fade(colors.panel, 0.86 * alpha);
    g.fill();
    g.lineWidth = 0.9;
    g.strokeStyle = fade(mix(paint(scene, file), colors.bad, file.bad), 0.7 * alpha);
    g.stroke();
    write(g, scene, wheelName(file.path), wheel.name.x, wheel.name.y + 0.6, { size, align: "center", color: mix(colors.mutedOnPanel, colors.onPanel, 0.4 + 0.6 * file.heat), alpha, scenery: true });
  }
}

/** What is scribed on a blank: a line in the metal that its folder gets, and the windows that will be sawn out. */
function marks(g: Brush, scene: Scene, file: FileState, wheel: Wheel, strength: number): void {
  const { blank } = metals(scene);
  const own = paint(scene, file);
  const px = scene.camera.zoom;
  if (px * wheel.r > 30) {
    const windows = new Path2D();
    traceWindows(windows, wheel, wheel.r, (2 * wheel.r) / wheel.teeth, wheel.phase, wheel.piercing);
    g.lineWidth = Math.max(0.7, 0.7 / px);
    g.strokeStyle = fade(scene.scenery.line, 0.16 * strength);
    g.stroke(windows);
  }
  g.beginPath();
  g.arc(wheel.x, wheel.y, wheel.r - 2.4 * MODULE, 0, Math.PI * 2);
  g.lineWidth = Math.max(1, 0.9 / px);
  g.strokeStyle = fade(own, 0.34 * strength);
  g.stroke();
  disc(g, wheel, 4.2, fade(mix(blank, "#000000", 0.7), strength));
}

/** The overview of a team: a tray with a compartment for everyone, edged in the color of their tool. */
function team(g: Brush, scene: Scene, crew: Crew): void {
  const { colors } = scene.theme;
  const { gold, blue } = metals(scene);
  crewStrip(g, scene, crew, (box: Box, { color, done, index }) => {
    g.fillStyle = mix(gold, "#000000", 0.55);
    rounded(g, { x: box.x - 2, y: box.y - 2, w: box.w + 4, h: box.h + 4 }, 12);
    g.fill();
    g.fillStyle = fade(colors.panel, 0.97);
    rounded(g, box, 10);
    g.fill();
    g.fillStyle = mix(color, colors.panel, 0.55 * done);
    g.fillRect(box.x + 12, box.y, box.w - 24, 4);
    screw(g, { x: box.x + box.w - 15, y: box.y + 18 }, 6.5, blue, index * 1.3 + easeOut(done) * 2.4);
  });
}

/**
 * The world of this pack: the movement of a watch, from above. Whoever opens
 * a file sets its wheel in the train, and everything turns, from the barrel to
 * the last wheel, until a check fails.
 */
export const world: World = {
  // The course has the places, as it knows in which order the wheels are needed.
  layout: (files) => files.map(() => ({ x: 0, y: 0, w: 100, h: 100 })),
  // A wheel has its final size from the start, and only its teeth are cut later.
  box: (place) => place,
  course: (plan) => new Movement(plan),
  zoom: { near: 2, far: 0.3 },
  backdrop: (g, scene) => caseback(g, scene, movementOf(scene)),
  ground(g, scene) {
    const movement = movementOf(scene);
    if (!movement) return;
    const { barrel: drum, escapement: parts } = movement.train;
    plate(g, scene, movement);
    pockets(g, scene, [
      { ...drum, r: drum.tip + 5, isOpen: false }, { ...parts.wheel, r: parts.wheel.tip + 5, isOpen: false }, { ...parts.balance, r: parts.balance.r + 7, isOpen: true },
      ...scene.files.filter((file) => file.born > 0).map((file) => {
        const wheel = movement.train.wheels.get(file.path) as Wheel;
        return { x: wheel.x, y: wheel.y, r: (wheel.tip + 5) * easeOut(file.born), isOpen: file.seen > 0 };
      }),
    ]);
    fittings(g, scene, movement);
    engravings(g, scene, movement);
  },
  files(g, scene) {
    const movement = movementOf(scene);
    if (!movement) return;
    barrel(g, scene, movement, movement.clock.swing(scene.t));
    wheels(g, scene, movement);
    escapement(g, scene, movement);
  },
  agent: tool,
  crew: { room: stripRoom, draw: team },
};
