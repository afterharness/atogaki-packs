import { besideFile, clamp, defineAnimation, diff, easeInOut, easeOut, fade, glyph, keepInside, mix, panel, part, pulse, ring, rounded, shortName, type Brush, type FileState, type Point, type Scene, type Shot } from "@atogaki/stage";
import { around, chips, clearOfNames, label, line, noise, pop, summary, takeOut, wheelOn, workAngle, type Shown } from "./kit.js";
import { bevel, button, cast, disc, groove, jewel, paintWheel, ruby, screw, sheen, tones, wheelPath, type Look } from "./metal.js";
import { movementOf, type Movement } from "./movement.js";
import { metals, spring } from "./plate.js";

/** Edits: what an agent writes is cut, pressed, or wound into a wheel. */

const WHITE = "#ffffff";
const BLACK = "#000000";

/**
 * The code beside a wheel, `gap` pixels away. Returns whether there was any.
 * In a frame that is not wide, the panel of `diff` lets through what is behind
 * it. Here that is bright brass full of teeth, so a firm plate goes below it.
 */
function code(g: Brush, { scene, data, p, out }: Shot<"edit">, file: FileState, gap = 90): boolean {
  if (scene.abstract || data.lines.length === 0) return false;
  const title = summary(file.path, data);
  const { w, h } = panel(scene, data.lines, { title });
  const at = keepInside(scene, { ...besideFile(scene, file, { w, h }, gap), w, h });
  const alpha = part(p, 0, 0.12) * (1 - out);
  if (scene.frame.width <= scene.frame.height) {
    rounded(g, at, 10);
    g.fillStyle = fade(scene.theme.colors.panel, 0.82 * alpha);
    g.fill();
  }
  diff(g, scene, data.lines, at, (p - 0.1) / 0.7, { title, alpha });
  return true;
}

/** The code beside the wheel, or its name if there is no code to read. A wheel that stays in its place has its name on it as well. */
function finish(g: Brush, shot: Shot<"edit">, file: FileState, shown: Shown, isInPlace = false): void {
  if (!code(g, shot, file)) name(g, shot, file, shown);
  else if (isInPlace) own(g, shot, file, shown);
}

/** Only the name, on the wheel. */
function own(g: Brush, { scene, p, out }: Shot<"edit">, file: FileState, shown: Shown): void {
  if (shown.name) label(g, scene, shortName(file.path), shown, part(p, 0, 0.08) * (1 - out));
}

function name(g: Brush, shot: Shot<"edit">, file: FileState, shown: Shown): void {
  label(g, shot.scene, summary(file.path, shot.data), shown, part(shot.p, 0.05, 0.2) * (1 - shot.out));
}

/** The same with more room between the code and the wheel, for the work of a hammer. */
function finishApart(g: Brush, shot: Shot<"edit">, file: FileState, shown: Shown): void {
  if (!code(g, shot, file, shown.unit * 12)) name(g, shot, file, shown);
  else own(g, shot, file, shown);
}

/** The teeth are cut one after another with a mill, which backs off after each, and the chips fly. */
export const mill = defineAnimation<"edit">({
  id: "clockwork/mill",
  handles: "edit",
  draw(g, shot) {
    const { visits, data, p, out, age, scene, theme } = shot;
    const file = visits[0]?.file;
    if (!file) return;
    const { good } = theme.colors;
    const { steel, gold } = metals(scene);
    const shown = wheelOn(scene, file);
    const { at, r, unit } = shown;
    const alpha = part(p, 0.04, 0.12) * (1 - out);
    const angle = workAngle(shot, file, shown);
    const work = part(p, 0.1, 0.16) * (1 - part(p, 0.84, 0.9));
    // A bite for every few lines, at a pace that the eye can follow.
    const bites = clamp(Math.round(data.added / 3), 4, 9) * shot.seconds * 0.6;
    const bite = (p * bites) % 1;
    const back = unit * (2.6 * (1 - work) * 3 + 2.2 * work * (1 - pulse(bite) ** 0.6));
    const size = clamp(unit / 9, 0.8, 1.7);
    const spot = around(at, r - unit * 1.2 + back, angle);
    g.save();
    g.globalAlpha *= alpha;
    g.translate(spot.x, spot.y);
    g.rotate(angle);
    g.scale(size, size);
    // Seen from above, the mill is a disc on its edge, with its axle across.
    const housing = new Path2D();
    housing.roundRect(62, -25, 128, 50, 9);
    const fork = new Path2D();
    for (const side of [-1, 1]) fork.roundRect(18, side * 20 - 6, 60, 12, 4);
    const axle = new Path2D();
    axle.roundRect(33, -32, 11, 64, 4);
    for (const path of [housing, fork]) cast(g, path, 13, 0.34);
    bevel(g, fork, mix(steel, WHITE, 0.15), 1.4);
    bevel(g, axle, mix(steel, WHITE, 0.35), 1.2);
    const blade = new Path2D();
    blade.moveTo(0, -3.2);
    blade.lineTo(6, -7);
    blade.lineTo(72, -7);
    blade.lineTo(72, 7);
    blade.lineTo(6, 7);
    blade.lineTo(0, 3.2);
    blade.closePath();
    bevel(g, blade, mix(steel, WHITE, 0.5), 1);
    g.save();
    g.clip(blade);
    for (let tooth = 0; tooth < 9; tooth++) {
      const x = ((tooth * 9 - scene.t * 95) % 81 + 81) % 81 - 4;
      line(g, { x, y: -8 }, { x: x + 4, y: 8 }, 2.6, tones(steel).edge);
    }
    g.restore();
    bevel(g, housing, mix(theme.colors.files[1] as string, BLACK, 0.5), 2);
    for (const y of [-13, 13]) screw(g, { x: 92, y }, 6, gold, y);
    g.fillStyle = tones(gold).body;
    g.fillRect(176, -25, 7, 50);
    g.restore();
    if (work > 0) chips(g, around(at, r + unit * 0.6, angle), angle + 0.9, age, 11, mix(shown.look.metal, good, 0.35), work * alpha, 12);
    finish(g, shot, file, shown, true);
  },
});

/** The wheel as it looks on its other side: plain, with fine rings. */
const reverse = (look: Look): Look => ({ ...look, metal: mix(look.metal, BLACK, 0.22), inlay: undefined, fresh: undefined });

/** The wheel is taken out, turned over, worked on, and set back among the others. */
export const overhaul = defineAnimation<"edit">({
  id: "clockwork/overhaul",
  handles: "edit",
  draw(g, shot) {
    const { visits, p, out, scene, theme } = shot;
    const file = visits[0]?.file;
    if (!file) return;
    const { good } = theme.colors;
    const shown = wheelOn(scene, file);
    const { at, r, unit, look } = shown;
    const lift = easeInOut(part(p, 0.06, 0.22)) * (1 - easeInOut(part(p, 0.74, 0.9)));
    if (lift > 0 && out < 1) {
      takeOut(g, scene, file, shown, part(lift, 0, 0.12));
      // Two half turns: to its other side, and back again.
      const turn = (easeInOut(part(p, 0.2, 0.4)) + easeInOut(part(p, 0.54, 0.74))) * Math.PI;
      const wide = Math.cos(turn);
      const size = 1 + 0.26 * lift;
      const spot = { x: at.x, y: at.y - lift * unit * 2.2 };
      const back = wide < 0;
      const dull = part(back ? 1 : 0, 0, 1);
      const own: Look = { ...(back ? reverse(look) : look), phase: back ? -look.phase : look.phase };
      g.save();
      g.translate(spot.x + 42 * lift, spot.y + 52 * lift);
      g.scale(Math.max(0.02, Math.abs(wide)) * size, size);
      g.fillStyle = fade(BLACK, 0.34);
      g.fill(wheelPath({ x: 0, y: 0 }, r, own), "evenodd");
      g.restore();
      g.save();
      g.translate(spot.x, spot.y);
      // Seen from the side, a wheel is as thick as its rim.
      const thick = unit * 1.1 * Math.sin(turn) ** 2;
      if (thick > 0.5) {
        g.save();
        g.translate(Math.sign(wide || 1) * thick * 0.5, 0);
        g.scale(Math.max(0.02, Math.abs(wide)) * size, size);
        g.fillStyle = tones(look.metal).edge;
        g.fill(wheelPath({ x: 0, y: 0 }, r, own), "evenodd");
        g.restore();
      }
      g.scale(Math.max(0.02, Math.abs(wide)) * size, size);
      paintWheel(g, { x: 0, y: 0 }, r, own);
      if (dull > 0) {
        // While it lies on its back, a burnisher goes around its face.
        const sweep = part(p, 0.32, 0.6) * Math.PI * 4;
        for (let trail = 0; trail < 16; trail++) {
          const angle = sweep - trail * 0.11;
          g.beginPath();
          g.arc(0, 0, r * 0.83, angle - 0.12, angle);
          g.lineWidth = r * 0.15;
          g.strokeStyle = fade(mix(good, WHITE, 0.4), 0.7 * (1 - trail / 16) * pulse(part(p, 0.3, 0.62)));
          g.stroke();
        }
      }
      g.restore();
    }
    const home = part(p, 0.88, 0.94) * (1 - out);
    if (home > 0) ring(g, at, r + unit * (1.6 + 2.4 * easeOut(part(p, 0.88, 1))), 4 * (1 - part(p, 0.88, 1)), fade(good, home));
    finish(g, shot, file, { ...shown, ...(shown.name ? { name: { x: shown.name.x, y: shown.name.y + lift * unit * 2 } } : {}) });
  },
});

/** Marks around a dial, one for every few letters of a change, each with the color of its line. */
function marksOf({ lines, added, removed }: Shot<"edit">["data"], key: number): { op: "+" | "-" | " "; long: number }[] {
  const places = 72;
  const all = lines.length > 0 ? lines.map(({ op, text }) => ({ op, size: text.trim().length + 4 })) : [{ op: "-" as const, size: removed }, { op: "+" as const, size: added + 1 }];
  const total = all.reduce((sum, { size }) => sum + size, 0);
  let upTo = 0;
  let place = 0;
  return all.flatMap(({ op, size }, line) => {
    upTo += size;
    const marks = [];
    // The last place of a line stays short, so that lines can be told apart.
    for (const end = Math.round((upTo / total) * places); place < end; place++) marks.push({ op, long: place === end - 1 ? 0.12 : 0.35 + 0.65 * noise(place * 3 + line, key) });
    return marks;
  });
}

/** A ring of dark enamel is laid on the wheel, and the change is marked on it, all the way around: long lines take up more of it. */
export const chapter = defineAnimation<"edit">({
  id: "clockwork/chapter",
  handles: "edit",
  draw(g, shot) {
    const { visits, data, p, out, scene, theme } = shot;
    const file = visits[0]?.file;
    if (!file) return;
    const { good, bad, panel, mutedOnPanel, agent } = theme.colors;
    const { gold } = metals(scene);
    const shown = wheelOn(scene, file);
    const { at, r } = shown;
    const set = pop(part(p, 0.03, 0.16)) * (1 - easeInOut(out));
    const [inner, outer] = [r * 0.38, r * 0.88];
    if (set > 0) {
      const enamel = new Path2D();
      enamel.arc(at.x, at.y, outer * set, 0, Math.PI * 2);
      cast(g, enamel, 5, 0.35);
      bevel(g, enamel, gold, 1.4);
      disc(g, at, outer * 0.975 * set, panel);
      button(g, at, inner * set, gold, 1.4);
      groove(g, at, inner * 0.8 * set, 1, gold);
      const marks = marksOf(data, file.index);
      const step = (Math.PI * 2) / marks.length;
      const done = part(p, 0.12, 0.8) * marks.length;
      const reach = (outer - inner) * 0.8;
      for (const [index, { op, long }] of marks.entries()) {
        const k = clamp(done - index) * set;
        const angle = -Math.PI / 2 + index * step;
        if (k <= 0) {
          line(g, around(at, outer * 0.93, angle), around(at, outer * 0.89, angle), 1.6, fade(mutedOnPanel, 0.55 * set));
          continue;
        }
        const color = op === "+" ? good : op === "-" ? bad : mutedOnPanel;
        // What is removed is ground away right after.
        const left = op === "-" ? 1 - 0.72 * part(done - index, 4, 14) : 1;
        line(g, around(at, outer * 0.93, angle), around(at, outer * 0.93 - reach * long * k * left, angle), step * r * 0.42, fade(mix(color, WHITE, 0.6 * (1 - part(done - index, 0, 7))), op === " " ? 0.7 : 1));
      }
      const show = 1 - part(p, 0.8, 0.88);
      if (show > 0) {
        const angle = -Math.PI / 2 + Math.min(done, marks.length) * step;
        const [tip, a, b] = [around(at, inner * 1.02, angle), around(at, inner * 0.72, angle - 0.16), around(at, inner * 0.72, angle + 0.16)];
        line(g, around(at, inner, angle), around(at, outer * 0.95, angle), 2, fade(agent, 0.8 * set * show));
        const path = new Path2D();
        path.moveTo(tip.x, tip.y);
        path.lineTo(a.x, a.y);
        path.lineTo(b.x, b.y);
        path.closePath();
        g.fillStyle = fade(tones(gold).edge, show);
        g.fill(path);
      }
      jewel(g, at, inner * 0.42 * set, gold, ruby(theme.colors));
    }
    finish(g, shot, file, shown);
  },
});

/** The wheel comes apart along its axis, as in the drawing of a movement, and its parts go back together one by one. */
export const exploded = defineAnimation<"edit">({
  id: "clockwork/exploded",
  handles: "edit",
  draw(g, shot) {
    const { visits, data, p, out, scene, theme } = shot;
    const file = visits[0]?.file;
    if (!file) return;
    const { good } = theme.colors;
    const { gold, steel, blue } = metals(scene);
    const shown = wheelOn(scene, file);
    const { at, r, unit, look } = shown;
    const open = easeInOut(part(p, 0.04, 0.24));
    const closed = easeInOut(part(p, 0.84, 0.96));
    const tilt = open * (1 - closed);
    if (tilt > 0 && out < 1) {
      takeOut(g, scene, file, shown, part(tilt, 0, 0.15));
      const flat = 1 - 0.58 * tilt;
      const extra = clamp(Math.round(Math.sqrt(data.added) / 1.6), 1, 3);
      const parts: ((spot: Point, k: number) => void)[] = [
        (spot) => button(g, spot, r * 0.5, mix(steel, BLACK, 0.2), 2),
        (spot) => paintWheel(g, spot, r * 0.4, { teeth: 14, phase: look.phase, metal: mix(steel, WHITE, 0.15), piercing: { kind: "solid", count: 0 } }),
        (spot) => paintWheel(g, spot, r, look),
        ...Array.from({ length: extra }, (_, index) => (spot: Point, k: number) => {
          const size = r * (0.66 - index * 0.13);
          const path = new Path2D();
          path.arc(spot.x, spot.y, size, 0, Math.PI * 2);
          path.moveTo(spot.x + size * 0.72, spot.y);
          path.arc(spot.x, spot.y, size * 0.72, 0, Math.PI * 2);
          bevel(g, path, mix(mix(gold, good, 0.75), WHITE, 0.25 * (1 - k)), 1.6, "evenodd");
          sheen(g, spot, size * 0.73, size, 0.8);
        }),
        (spot) => jewel(g, spot, r * 0.24, gold, ruby(theme.colors)),
        (spot) => screw(g, spot, r * 0.15, blue, 0.6 + p * 7),
      ];
      // The parts hang over each other as far as there is room above the wheel.
      const room = Math.max(120, at.y - Math.max(40, scene.inset) - r * flat * 0.5);
      const gap = Math.min(r * 0.62, room / (parts.length - 1));
      const foot = { x: at.x, y: at.y + r * 0.34 * tilt };
      const axis = gap * (parts.length - 1);
      g.setLineDash([9, 7]);
      line(g, foot, { x: foot.x, y: foot.y - axis * tilt - 26 * tilt }, 2, fade(theme.colors.agent, 0.75 * tilt));
      g.setLineDash([]);
      for (const [index, paint] of parts.entries()) {
        // The lowest ones are the first to go home.
        const home = easeInOut(part(p, 0.3 + (index / parts.length) * 0.42, 0.44 + (index / parts.length) * 0.42));
        const away = gap * index * open * (1 - home);
        const spot = { x: foot.x, y: foot.y - away - index * unit * 0.5 * tilt };
        g.save();
        g.translate(spot.x, spot.y);
        g.scale(1, flat);
        if (away > 3) disc(g, { x: 0, y: 14 }, r * (index === 2 ? 1 : 0.5), fade(BLACK, 0.2));
        g.translate(0, unit * 0.45 * tilt);
        // All but the wheel are hidden in it, and only show once it is open.
        if (index !== 2) g.globalAlpha *= part(tilt, 0.1, 0.5);
        paint({ x: 0, y: 0 }, home);
        g.restore();
      }
    }
    finish(g, shot, file, shown);
  },
});

/** A small hammer, with the middle of its face at a point. `swing` is how far it is raised. */
function hammer(g: Brush, scene: Scene, at: Point, angle: number, size: number, swing: number): void {
  const { steel, gold } = metals(scene);
  g.save();
  g.translate(at.x, at.y);
  g.rotate(angle);
  g.scale(size, size);
  // It turns around the far end of its handle.
  g.translate(18, 176);
  g.rotate(0.42 * swing);
  g.translate(-18, -176);
  const head = new Path2D();
  head.moveTo(0, -13);
  head.lineTo(13, -13);
  head.lineTo(18, -9);
  head.lineTo(38, -7);
  head.lineTo(52, -2);
  head.lineTo(52, 2);
  head.lineTo(38, 7);
  head.lineTo(18, 9);
  head.lineTo(13, 13);
  head.lineTo(0, 13);
  head.closePath();
  const handle = new Path2D();
  handle.moveTo(21, 0);
  handle.lineTo(31, 0);
  handle.lineTo(33, 110);
  handle.quadraticCurveTo(40, 150, 33, 178);
  handle.lineTo(19, 178);
  handle.quadraticCurveTo(12, 150, 19, 110);
  handle.closePath();
  for (const path of [handle, head]) cast(g, path, 12 + 16 * swing, 0.34);
  bevel(g, handle, mix(scene.theme.colors.files[3] as string, BLACK, 0.5), 1.4);
  bevel(g, head, mix(gold, WHITE, 0.1), 1.6);
  g.fillStyle = tones(steel).light;
  g.fillRect(0, -13, 4, 26);
  g.restore();
}

/** The moments at which the hammer strikes, as shares of the step. The sounds strike with it. */
const STRIKES = [0.26, 0.42, 0.58];

/** Share of the turning point at which the tooth is true again. */
const TRUE = 0.62;

/**
 * The turning point. The tooth that blocks the movement glows, and is brought
 * back into shape with three careful strokes. Then light runs out from it,
 * from wheel to wheel through the whole train, and everything begins to move.
 */
export const trued = defineAnimation<"edit">({
  id: "clockwork/trued",
  handles: "edit",
  spotlight: true,
  draw(g, shot) {
    const { visits, p, out, scene, theme } = shot;
    const file = visits[0]?.file;
    if (!file) return;
    const { good, bad, agent } = theme.colors;
    const shown = wheelOn(scene, file);
    const { at, r, unit, look } = shown;
    const movement = movementOf(scene);
    const alpha = 1 - out;
    const angle = workAngle(shot, file, shown);
    const tooth = Math.round(((angle - look.phase) * look.teeth) / (Math.PI * 2));
    const straight = STRIKES.reduce((sum, hit) => sum + easeOut(part(p, hit, hit + 0.04)) / STRIKES.length, 0);
    const cool = part(p, TRUE, 0.8);
    const color = mix(mix(bad, WHITE, 0.3 * straight), good, cool);
    if (out < 1) {
      // The same wheel in the same place, but with a tooth that gives way.
      takeOut(g, scene, file, shown, part(p, 0, 0.06) * alpha);
      g.save();
      g.globalAlpha *= part(p, 0, 0.06) * alpha;
      const own: Look = { ...look, metal: mix(look.metal, WHITE, 0.12), bent: { tooth, by: 0.85 * (1 - straight) }, hot: { tooth, color, strength: 1 - 0.35 * cool } };
      paintWheel(g, at, r, own);
      g.restore();
    }
    const spot = around(at, r, angle);
    // The light narrows down to the one tooth that it is about.
    const focus = easeOut(part(p, 0.03, 0.2));
    const close = unit * (7.5 - 3.6 * focus);
    ring(g, spot, close, 2.5, fade(mix(agent, color, 0.3), 0.9 * focus * alpha * (1 - part(p, TRUE, 0.72))));
    for (let side = 0; side < 4; side++) line(g, around(spot, close + 5, (side * Math.PI) / 2 + angle), around(spot, close + 17, (side * Math.PI) / 2 + angle), 2.5, fade(agent, focus * alpha * (1 - part(p, TRUE, 0.72))));
    for (const [index, hit] of STRIKES.entries()) {
      const k = part(p, hit, hit + 0.13);
      if (k <= 0 || k >= 1) continue;
      for (let spark = 0; spark < 9; spark++) {
        const way = angle + (noise(spark, index + 3) - 0.5) * 2.4;
        const far = unit * (1.5 + 5.5 * easeOut(k) * (0.5 + noise(spark, index + 9)));
        line(g, around(spot, far, way), around(spot, far + unit * 1.1 * (1 - k), way), 2.4 * (1 - k), fade(mix(color, WHITE, 0.55), alpha));
      }
    }
    const come = easeOut(part(p, 0.08, 0.22)) * (1 - easeInOut(part(p, TRUE, 0.76)));
    if (come > 0) {
      const raised = Math.min(...STRIKES.map((hit) => (p < hit ? 1 - easeInOut(part(p, hit - 0.05, hit)) : easeOut(part(p, hit + 0.01, hit + 0.09)))), 1);
      // It strikes against the side to which the tooth leans.
      g.save();
      g.globalAlpha *= come * alpha;
      const face = around(spot, unit * 1.1, angle + Math.PI / 2);
      hammer(g, scene, { x: face.x + (1 - come) * 60, y: face.y + (1 - come) * 60 }, angle + Math.PI / 2, clamp(unit / 9, 1, 2), raised);
      g.restore();
    }
    if (cool > 0) {
      ring(g, spot, unit * (2 + 9 * easeOut(cool)), 5 * (1 - cool), fade(mix(good, WHITE, 0.4), alpha));
      if (movement) wave(g, scene, movement, file, part(p, TRUE + 0.06, 1) + out * 0.3, alpha);
    }
    finishApart(g, shot, file, shown);
  },
  affect: ({ p }) => ({ dark: 0.3 * part(p, 0, 0.14) * (1 - part(p, TRUE, 0.8)), shake: Math.max(...STRIKES.map((hit) => 3 * part(p, hit, hit + 0.01) * (1 - part(p, hit + 0.02, hit + 0.08)))) }),
});

/** Light that runs along the edges of all wheels, outwards from one, in the order in which they drive each other. */
function wave(g: Brush, scene: Scene, movement: Movement, from: FileState, k: number, alpha: number): void {
  const { good } = scene.theme.colors;
  const ways = movement.reach(from.path);
  const far = Math.max(1, ...[...ways.values()].map(({ steps }) => steps));
  g.save();
  clearOfNames(g, scene);
  for (const [{ path }, { steps }] of ways) {
    const file = scene.file(path);
    const own = part(k, (steps / far) * 0.6, (steps / far) * 0.6 + 0.4);
    if (!file || file.seen < 0.5 || own <= 0 || own >= 1) continue;
    const { at, r, look } = wheelOn(scene, file);
    g.lineWidth = 1 + 3.2 * (1 - own);
    g.lineJoin = "round";
    g.strokeStyle = fade(mix(good, WHITE, 0.45), pulse(Math.min(1, own * 1.2)) * alpha);
    g.stroke(wheelPath(at, r, { ...look, bent: undefined }));
  }
  g.restore();
}

/** In abstract mode: signs are punched into a ring around the wheel, one after another, and old ones drop out of it. */
export const punch = defineAnimation<"edit">({
  id: "clockwork/punch",
  handles: "edit",
  abstract: true,
  draw(g, shot) {
    const { visits, data, p, out, scene, theme } = shot;
    const file = visits[0]?.file;
    if (!file) return;
    const { good, bad, panel } = theme.colors;
    const { gold, steel } = metals(scene);
    const shown = wheelOn(scene, file);
    const { at, r, unit } = shown;
    const set = pop(part(p, 0.02, 0.16)) * (1 - easeInOut(out));
    if (set <= 0) return;
    const count = clamp(Math.round(6 + 1.9 * Math.sqrt(data.added + data.removed)), 8, 22);
    const outer = Math.max(r + unit * 3.4, 128);
    const inner = outer - clamp((Math.PI * 2 * outer) / count, 30, 46);
    const middle = (outer + inner) / 2;
    const band = new Path2D();
    band.arc(at.x, at.y, outer * set, 0, Math.PI * 2);
    band.moveTo(at.x + inner * set, at.y);
    band.arc(at.x, at.y, inner * set, 0, Math.PI * 2);
    cast(g, band, 9, 0.38, "evenodd");
    bevel(g, band, mix(gold, panel, 0.12), 2, "evenodd");
    sheen(g, at, inner * set, outer * set, 0.5);
    for (const edge of [inner + 3, outer - 3]) groove(g, at, edge * set, 1.2, gold);
    const old = Math.min(Math.round((count * data.removed) / Math.max(1, data.added + data.removed)), count - 2);
    const done = part(p, 0.14, 0.82) * count;
    // The ring turns on by one place for every stroke of the punch.
    const turned = Math.floor(Math.min(done, count - 0.001)) + easeInOut(part(done % 1, 0.45, 1)) * (done < count ? 1 : 0);
    const step = (Math.PI * 2) / count;
    const size = (outer - inner) * 0.95;
    for (let index = 0; index < count; index++) {
      const angle = -Math.PI / 2 + (index - turned) * step;
      const k = clamp((done - index) * 4);
      const spot = around(at, middle * set, angle);
      const turn = (draw: () => void) => {
        g.save();
        g.translate(spot.x, spot.y);
        g.rotate(angle + Math.PI / 2);
        draw();
        g.restore();
      };
      if (index < old) {
        // An old sign is there until its turn comes, and then falls out.
        const fall = part(done - index, 0, 1.6);
        if (fall < 1) glyph(g, { x: spot.x, y: spot.y + 90 * fall * fall }, size * (1 - 0.5 * fall), file.index * 7 + index, fade(mix(bad, BLACK, 0.25 * (1 - fall)), 1 - fall));
      }
      if (k > 0) {
        turn(() => {
          glyph(g, { x: 1.2, y: 1.4 }, size, file.index * 13 + index * 5, fade(tones(gold).shine, 0.8 * k));
          glyph(g, { x: 0, y: 0 }, size, file.index * 13 + index * 5, mix(mix(good, WHITE, 0.3), tones(gold).edge, part(done - index, 1.5, 5)));
        });
      }
    }
    // The punch stands still at the top.
    const down = p < 0.14 || done >= count ? 0 : pulse(part(done % 1, 0, 0.4)) ** 0.7;
    const show = part(p, 0.05, 0.14) * (1 - part(p, 0.84, 0.92)) * (1 - out);
    const foot = at.y - outer - 8 - 20 * (1 - down);
    const ram = new Path2D();
    ram.roundRect(at.x - size * 0.5, foot - 46, size, 46, 3);
    const head = new Path2D();
    head.roundRect(at.x - size * 0.85, foot - 84, size * 1.7, 42, 6);
    g.save();
    g.globalAlpha *= show;
    for (const path of [ram, head]) cast(g, path, 9, 0.35);
    bevel(g, ram, mix(steel, WHITE, 0.45), 1.4);
    bevel(g, head, mix(theme.colors.files[1] as string, BLACK, 0.45), 1.8);
    g.restore();
    label(g, scene, summary(file.path, data), { ...shown, at, r: outer, unit: 0, name: { x: at.x, y: at.y + outer + 26 } }, part(p, 0.08, 0.22) * (1 - out));
  },
});

/** In abstract mode: a spring is wound into the wheel, with more coils the more was added, and the old one springs out of it. */
export const coil = defineAnimation<"edit">({
  id: "clockwork/coil",
  handles: "edit",
  abstract: true,
  draw(g, shot) {
    const { visits, data, p, out, scene, theme } = shot;
    const file = visits[0]?.file;
    if (!file) return;
    const { good, bad, panel } = theme.colors;
    const { gold, pocket } = metals(scene);
    const shown = wheelOn(scene, file);
    const { at, r, unit } = shown;
    const alpha = 1 - out;
    const show = pop(part(p, 0.02, 0.14)) * (1 - easeInOut(out));
    if (show <= 0) return;
    const cup = Math.max(r * 0.98, 92);
    const drum = new Path2D();
    drum.arc(at.x, at.y, cup * show, 0, Math.PI * 2);
    cast(g, drum, 7, 0.36);
    bevel(g, drum, gold, 2);
    groove(g, at, cup * 0.94 * show, 1.4, gold);
    disc(g, at, cup * 0.88 * show, mix(pocket, panel, 0.5));
    const turns = clamp(1.6 + Math.sqrt(data.added) * 0.55, 2, 7.5);
    if (data.removed > 0) {
      // The old spring opens up and flies out.
      const loose = easeOut(part(p, 0.12, 0.34));
      if (loose < 1) spring(g, { x: at.x, y: at.y - 60 * loose }, cup * (0.8 + 0.9 * loose), cup * (0.16 + 0.6 * loose), clamp(1 + Math.sqrt(data.removed) * 0.5, 1.5, 5) * (1 - 0.6 * loose), 1 - loose * 5, fade(mix(bad, WHITE, 0.15), 1 - loose), 4);
    }
    const wound = easeInOut(part(p, 0.2, 0.8));
    const spin = wound * turns * Math.PI * 2;
    if (wound > 0) {
      const inner = cup * 0.17;
      const outer = inner + (cup * 0.84 - inner) * (1 - (1 - wound) ** 1.5);
      spring(g, at, outer, inner, Math.max(0.1, turns * wound), spin, mix(good, WHITE, 0.15 + 0.4 * (1 - wound)), clamp(cup / turns / 4.5, 3, 7));
      // What is still to be wound comes in as a straight band from the side.
      const tip = around(at, outer, spin);
      const left = 1 - wound;
      if (left > 0.01) {
        const way = spin + Math.PI / 2;
        const long = 240 * left;
        line(g, tip, around(tip, long, way), clamp(cup / turns / 4.5, 3, 7), fade(mix(good, WHITE, 0.5), alpha));
      }
    }
    button(g, at, cup * 0.15 * show, gold, 1.4);
    screw(g, at, cup * 0.1 * show, metals(scene).blue, spin);
    label(g, scene, summary(file.path, data), { ...shown, name: { x: at.x, y: at.y + cup + unit * 0.5 + 24 } }, part(p, 0.08, 0.22) * alpha);
  },
});
