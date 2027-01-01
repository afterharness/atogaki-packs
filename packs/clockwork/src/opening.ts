import { clamp, defineAnimation, easeInOut, easeOut, fade, measure, mix, part, write, type Brush, type Point, type Scene, type Shot, type TextStyle } from "@atogaki/stage";
import { around, chips, engrave, fitLines, line, pop } from "./kit.js";
import { bevel, cast, disc, groove, screw, sheen, tones } from "./metal.js";
import { metals } from "./plate.js";

/** Prompts: what was asked for is engraved on the watch, before it is opened. */

const BLACK = "#000000";

/** Share of the opening prompt after which it has been read, and the case opens. */
const ASKED = 0.68;

/** Share of a prompt by which all of it is engraved. The sounds of the graver go by it too. */
const CUT = 0.46;

/** Whether a prompt opens the film. It then has the frame to itself, and later ones leave the work in view. */
const isFirst = ({ scene, age }: Shot<"prompt">): boolean => scene.t - age < 0.01;

/** The gold of the case. It stays the same while the plate inside gets warmer. */
const caseGold = ({ theme }: Scene): string => mix(theme.colors.files[0] as string, "#ffffff", 0.12);

/** The text of a prompt in lines, in the largest size that fits. */
function layText(g: Brush, scene: Scene, text: string, room: { w: number; h: number }, most: number, least: number): { lines: string[]; style: TextStyle; row: number } {
  for (let size = most; ; size -= 2) {
    const style: TextStyle = { size, weight: 800, font: scene.theme.fonts.display, color: BLACK };
    const lines = fitLines(g, scene, text, room.w, style);
    const row = size * 1.16;
    if (lines.length * row <= room.h || size <= least) return { lines, style, row };
  }
}

/**
 * Engraves lines around a middle, as far as they have got. The letters that
 * were just cut are still bright. Returns where the graver is.
 */
function engraveLines(g: Brush, scene: Scene, { lines, style, row }: ReturnType<typeof layText>, at: Point, done: number, metal: string): Point {
  const total = lines.reduce((sum, { length }) => sum + length, 0);
  let left = clamp(done) * total;
  let tip = { x: at.x, y: at.y };
  for (const [index, text] of lines.entries()) {
    const y = at.y + (index - (lines.length - 1) / 2) * row;
    const x = at.x - measure(g, scene, text, style) / 2;
    const shown = text.slice(0, Math.max(0, Math.round(left)));
    if (shown) {
      engrave(g, scene, shown, x, y, style, metal);
      const fresh = shown.length < text.length || left < text.length + 3 ? shown.slice(-3) : "";
      const before = measure(g, scene, shown.slice(0, shown.length - fresh.length), style);
      if (fresh && done < 1) write(g, scene, fresh, x + before, y, { ...style, color: tones(metal).shine, alpha: 0.85 });
      if (left > 0) tip = { x: x + measure(g, scene, shown, style), y: y + (style.size ?? 26) * 0.2 };
    }
    left -= text.length;
  }
  return tip;
}

/** A graver: a fine blade in a wooden handle, whose tip is at a point. */
function graver(g: Brush, scene: Scene, at: Point, size: number, alpha: number): void {
  if (alpha <= 0) return;
  const { steel } = metals(scene);
  g.save();
  g.globalAlpha *= alpha;
  g.translate(at.x, at.y);
  g.rotate(0.72);
  g.scale(size, size);
  const blade = new Path2D();
  blade.moveTo(0, 0);
  blade.lineTo(13, -4.5);
  blade.lineTo(92, -4.5);
  blade.lineTo(92, 4.5);
  blade.lineTo(5, 4.5);
  blade.closePath();
  const grip = new Path2D();
  grip.moveTo(88, -6);
  grip.bezierCurveTo(112, -8, 122, -22, 150, -20);
  grip.bezierCurveTo(176, -18, 178, 18, 150, 20);
  grip.bezierCurveTo(122, 22, 112, 8, 88, 6);
  grip.closePath();
  for (const path of [blade, grip]) cast(g, path, 9, 0.35);
  bevel(g, blade, mix(steel, "#ffffff", 0.35), 1);
  bevel(g, grip, mix(scene.theme.colors.files[3] as string, BLACK, 0.45), 1.6);
  g.restore();
}

/** Covers everything outside of a circle with the bench that the watch lies on. */
function bench(g: Brush, scene: Scene, at: Point, r: number): void {
  const { width, height } = scene.frame;
  const { sky, horizon } = scene.scenery;
  g.beginPath();
  g.rect(0, 0, width, height);
  g.moveTo(at.x + r, at.y);
  g.arc(at.x, at.y, r, 0, Math.PI * 2, true);
  g.fillStyle = mix(sky, horizon, 0.1);
  g.fill();
}

/** The case around the lid: lugs, a crown, and a polished ring. */
function watchCase(g: Brush, scene: Scene, at: Point, r: number, gold: string): void {
  const depth = r * 0.008;
  const parts = new Path2D();
  // The crown is at the side, and the lugs for the strap at the top and the bottom.
  const [w, h] = [r * 0.1, r * 0.24];
  parts.roundRect(at.x + r * 1.02, at.y - h / 2, w, h, r * 0.025);
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
    const put = (x: number, y: number): [number, number] => [at.x + sx * x * r, at.y + sy * y * r];
    parts.moveTo(...put(0.36, 0.9));
    parts.lineTo(...put(0.4, 1.1));
    parts.quadraticCurveTo(...put(0.42, 1.15), ...put(0.48, 1.13));
    parts.lineTo(...put(0.58, 1.08));
    parts.quadraticCurveTo(...put(0.66, 0.96), ...put(0.74, 0.7));
    parts.closePath();
  }
  cast(g, parts, r * 0.03, 0.4);
  bevel(g, parts, mix(gold, BLACK, 0.12), depth);
  g.fillStyle = tones(gold).dark;
  for (let ridge = 0; ridge < 9; ridge++) g.fillRect(at.x + r * 1.025, at.y - h / 2 + (ridge + 0.6) * (h / 9.4), w * 0.94, h * 0.032);
  const ring = new Path2D();
  ring.arc(at.x, at.y, r * 1.045, 0, Math.PI * 2);
  ring.moveTo(at.x + r * 0.95, at.y);
  ring.arc(at.x, at.y, r * 0.95, 0, Math.PI * 2);
  cast(g, ring, r * 0.03, 0.4, "evenodd");
  bevel(g, ring, gold, depth, "evenodd");
  sheen(g, at, r * 0.955, r * 1.04, 1);
}

/** The lid of the case, as large as the case lets it be, with a border of fine beads. */
function lidFace(g: Brush, at: Point, r: number, gold: string): void {
  disc(g, at, r, tones(gold).edge);
  disc(g, { x: at.x - r * 0.003, y: at.y - r * 0.003 }, r * 0.994, tones(gold).shine);
  disc(g, at, r * 0.988, gold);
  sheen(g, at, 0, r * 0.988, 0.42);
  groove(g, at, r * 0.945, r * 0.004, gold);
  groove(g, at, r * 0.875, r * 0.004, gold);
  for (let bead = 0; bead < 120; bead++) {
    const spot = around(at, r * 0.91, (bead / 120) * Math.PI * 2);
    disc(g, spot, r * 0.0105, tones(gold).edge);
    disc(g, { x: spot.x - r * 0.003, y: spot.y - r * 0.003 }, r * 0.0075, tones(gold).light);
  }
}

/**
 * The case with its lid, which swings open on its hinge at the left. Then the
 * view goes in, until the case is out of sight and only the movement is left.
 *
 * @param open from 0 for a closed case to 1 for the movement alone.
 * @param face draws what is engraved on the lid.
 */
function openCase(g: Brush, scene: Scene, open: number, face: (at: Point, r: number, gold: string) => void): void {
  const { width, height } = scene.frame;
  const gold = caseGold(scene);
  const swing = easeInOut(part(open, 0, 0.62));
  const enter = easeInOut(part(open, 0.34, 1));
  const size = 1 + 3.2 * enter ** 1.4;
  const at = { x: width / 2, y: height * 0.44 + (height * 0.06) * enter };
  const r = Math.min(width, height) * 0.385 * size;
  g.save();
  g.globalAlpha *= 1 - part(open, 0.93, 1);
  bench(g, scene, at, r * 0.96);
  watchCase(g, scene, at, r, gold);
  // The movement lies in the shade of the lid until that is out of the way.
  disc(g, at, r * 0.95, fade(BLACK, 0.62 * (1 - part(swing, 0.25, 0.9))));
  const wide = Math.cos(swing * Math.PI * 0.86);
  g.save();
  g.translate(at.x - r * 0.95, at.y);
  g.scale(Math.abs(wide) < 0.012 ? 0.012 : wide, 1);
  g.translate(r * 0.95, 0);
  const inside = wide < 0;
  if (inside) lidFace(g, { x: 0, y: 0 }, r * 0.95, mix(gold, BLACK, 0.35));
  else {
    lidFace(g, { x: 0, y: 0 }, r * 0.95, gold);
    face({ x: 0, y: 0 }, r * 0.95, gold);
    // It gets darker as it turns away from the light.
    disc(g, { x: 0, y: 0 }, r * 0.95, fade(BLACK, 0.5 * (1 - wide)));
  }
  g.restore();
  g.restore();
}

/** A small plate for the prompts that come later. It comes down from the top, hangs there, and goes up again. Returns its middle. */
function smallPlate(g: Brush, shot: Shot<"prompt">, w: number, h: number, gold: string, shape: (path: Path2D, x: number, y: number) => void): Point {
  const { p, out, scene } = shot;
  const come = easeOut(part(p, 0, 0.16)) * (1 - easeInOut(out));
  const y = Math.max(34, scene.inset) - (1 - come) * (h + 80);
  const path = new Path2D();
  shape(path, (scene.frame.width - w) / 2, y);
  cast(g, path, 14, 0.4);
  bevel(g, path, gold, 2);
  return { x: scene.frame.width / 2, y: y + h / 2 };
}

/** The prompt is engraved on the back of the case. Then the lid opens, and there is the movement. */
export const caseback = defineAnimation<"prompt">({
  id: "clockwork/caseback",
  handles: "prompt",
  abstract: false,
  draw(g, shot) {
    const { data, p, out, scene, frame } = shot;
    const gold = caseGold(scene);
    const commit = data.commit ?? "";
    if (!isFirst(shot)) {
      const text = layText(g, scene, data.text, { w: frame.width * 0.56, h: 150 }, 42, 26);
      const head = commit ? 40 : 0;
      const wide = Math.max(...text.lines.map((item) => measure(g, scene, item, text.style)), 200) + 130;
      const high = text.lines.length * text.row + 46 + head;
      const at = smallPlate(g, shot, wide, high, gold, (path, x, y) => path.roundRect(x, y, wide, high, high / 2));
      const rim = new Path2D();
      rim.roundRect(at.x - wide / 2 + 9, at.y - high / 2 + 9, wide - 18, high - 18, (high - 18) / 2);
      g.lineWidth = 1.5;
      g.strokeStyle = fade(tones(gold).edge, 0.7);
      g.stroke(rim);
      if (commit) engrave(g, scene, commit, at.x, at.y - high / 2 + 38, { size: 24, weight: 800, align: "center" }, gold);
      engraveLines(g, scene, text, { x: at.x, y: at.y + head / 2 }, 0.15 + part(p, 0.08, CUT), gold);
      return;
    }
    openCase(g, scene, part(p + out * 0.25, ASKED, 1.1), (at, r) => {
      const text = layText(g, scene, data.text, { w: r * 1.44, h: r * (commit ? 0.86 : 0.98) }, 74, 30);
      // Two fine lines with a lozenge, above and below what is written.
      const edge = (text.lines.length * text.row) / 2 + r * 0.09;
      for (const side of [-1, 1]) {
        const y = at.y + side * edge + (commit ? 20 : 0);
        for (const way of [-1, 1]) line(g, { x: at.x + way * 22, y }, { x: at.x + way * r * 0.34, y }, 2, fade(tones(gold).edge, 0.75));
        g.beginPath();
        g.moveTo(at.x - 9, y);
        g.lineTo(at.x, y - 7);
        g.lineTo(at.x + 9, y);
        g.lineTo(at.x, y + 7);
        g.closePath();
        g.fillStyle = fade(tones(gold).edge, 0.8);
        g.fill();
      }
      if (commit) engrave(g, scene, commit, at.x, at.y - edge - 24, { size: 28, weight: 800, align: "center" }, gold);
      engraveLines(g, scene, text, { x: at.x, y: at.y + (commit ? 20 : 0) }, 0.3 + 0.7 * part(p, 0, CUT), gold);
    });
  },
});

/** The outline of a plate with corners that are cut out round. */
function notched(path: Path2D, x: number, y: number, w: number, h: number, round: number): void {
  path.moveTo(x + round, y);
  path.lineTo(x + w - round, y);
  path.arc(x + w, y, round, Math.PI, Math.PI / 2, true);
  path.lineTo(x + w, y + h - round);
  path.arc(x + w, y + h, round, -Math.PI / 2, Math.PI, true);
  path.lineTo(x + round, y + h);
  path.arc(x, y + h, round, 0, -Math.PI / 2, true);
  path.lineTo(x, y + round);
  path.arc(x, y, round, Math.PI / 2, 0, true);
  path.closePath();
}

/** A graver cuts the prompt into a plate that is screwed on over the movement. When it is done, the screws come out, and it is taken off. */
export const graverPlate = defineAnimation<"prompt">({
  id: "clockwork/graver",
  handles: "prompt",
  abstract: false,
  draw(g, shot) {
    const { data, p, out, age, scene, frame } = shot;
    const first = isFirst(shot);
    const { blue } = metals(scene);
    const gold = caseGold(scene);
    const isWide = frame.width > frame.height;
    const text = layText(g, scene, data.text, first ? { w: Math.min(frame.width * (isWide ? 0.56 : 0.72), frame.safe.w - 184), h: 440 } : { w: frame.width * 0.54, h: 150 }, first ? 78 : 42, first ? 34 : 26);
    const head = data.commit ? 44 : 0;
    const corner = first ? 46 : 24;
    const w = Math.max(...text.lines.map((item) => measure(g, scene, item, text.style)), first ? 380 : 200) + corner * 4;
    const h = text.lines.length * text.row + corner * (first ? 3 : 2.2) + head;
    const lift = first ? easeInOut(part(p + out * 0.25, ASKED + 0.1, 1.06)) : 0;
    if (lift >= 1) return;
    let at = { x: frame.width / 2, y: frame.height * 0.45 };
    if (first) {
      g.fillStyle = fade(scene.scenery.sky, 0.72 * (1 - lift));
      g.fillRect(0, 0, frame.width, frame.height);
      // Taken off, it comes towards the viewer and leaves through the top.
      g.globalAlpha *= 1 - part(lift, 0.6, 1);
      const size = 1 + 0.5 * lift;
      g.translate(at.x, at.y - lift * frame.height * 0.75);
      g.rotate(-0.12 * lift);
      g.scale(size, size);
      at = { x: 0, y: 0 };
      const path = new Path2D();
      notched(path, -w / 2, -h / 2, w, h, corner);
      cast(g, path, 16 + 90 * lift, 0.45 - 0.25 * lift);
      bevel(g, path, gold, 2.6);
    } else at = smallPlate(g, shot, w, h, gold, (path, x, y) => notched(path, x, y, w, h, corner));
    const rim = new Path2D();
    notched(rim, at.x - w / 2 + 11, at.y - h / 2 + 11, w - 22, h - 22, corner * 1.05);
    g.lineWidth = 1.8;
    g.strokeStyle = fade(tones(gold).edge, 0.7);
    g.stroke(rim);
    // Flat light across the plate, which does not move with it.
    g.save();
    const shape = new Path2D();
    notched(shape, at.x - w / 2, at.y - h / 2, w, h, corner);
    g.clip(shape);
    for (const [from, wide, share] of [[-0.34, 0.2, 0.1], [-0.28, 0.08, 0.14], [0.24, 0.13, 0.08]] as const) {
      g.beginPath();
      const x = at.x + from * w;
      g.moveTo(x + h * 0.3, at.y - h / 2);
      g.lineTo(x + h * 0.3 + wide * w, at.y - h / 2);
      g.lineTo(x - h * 0.3 + wide * w, at.y + h / 2);
      g.lineTo(x - h * 0.3, at.y + h / 2);
      g.closePath();
      g.fillStyle = fade("#ffffff", share);
      g.fill();
    }
    g.restore();
    if (data.commit) engrave(g, scene, data.commit, at.x, at.y - h / 2 + corner * 1.3 + 6, { size: 26, weight: 800, align: "center" }, gold);
    const done = (first ? 0.3 : 0.15) + part(p, first ? 0 : 0.08, CUT) * (first ? 0.7 : 0.85);
    const tip = engraveLines(g, scene, text, { x: at.x, y: at.y + head / 2 }, done, gold);
    for (const [index, [sx, sy]] of ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).entries()) {
      // The screws turn out one after another.
      const turn = first ? easeInOut(part(p, ASKED - 0.14 + index * 0.03, ASKED + 0.08 + index * 0.03)) : 0;
      const r = (first ? 15 : 8) * (1 + 0.5 * turn) * (1 - part(turn, 0.85, 1));
      const spot = { x: at.x + sx * (w / 2 - corner * 1.28), y: at.y + sy * (h / 2 - corner * 1.28) };
      disc(g, spot, (first ? 15 : 8) * 0.55, mix(gold, BLACK, 0.7));
      if (r > 0.5) screw(g, spot, r, blue, 0.6 + index * 1.7 - turn * 7);
    }
    const work = part(p, 0, 0.04) * (1 - part(p, CUT, CUT + 0.08)) * (1 - out);
    if (work > 0) chips(g, tip, -2.4, age, 5, tones(gold).shine, work * (done < 1 ? 1 : 0), 8);
    graver(g, scene, { x: tip.x + 60 * part(p, CUT, CUT + 0.08), y: tip.y + 60 * part(p, CUT, CUT + 0.08) }, first ? 1.25 : 0.8, (first ? 1 : part(p, 0.05, 0.1)) * (1 - part(p, CUT + 0.02, CUT + 0.08)));
  },
});

/**
 * In abstract mode there is nothing to read, so the lid gets a pattern instead,
 * the kind that is cut with a machine, one closed line after another. Every
 * line is a wave around the middle, shifted a little against the last.
 */
export const rosette = defineAnimation<"prompt">({
  id: "clockwork/rosette",
  handles: "prompt",
  abstract: true,
  draw(g, shot) {
    const { data, p, out, scene } = shot;
    const gold = caseGold(scene);
    // Longer prompts make a finer pattern, so no two lids are alike.
    const waves = 8 + (data.text.length % 7) * 2;
    const pattern = (at: Point, r: number, done: number) => {
      const lines = 30;
      for (let index = 0; index < lines; index++) {
        const k = clamp(done * lines - index);
        if (k <= 0) break;
        const far = r * (0.12 + 0.72 * (index / lines));
        const swell = r * 0.03 * (0.5 + index / lines);
        const points = 220;
        for (const [shift, color] of [[r * 0.0045, fade(tones(gold).shine, 0.75)], [0, k < 1 ? tones(gold).shine : fade(tones(gold).edge, 0.85)]] as const) {
          g.beginPath();
          for (let step = 0; step <= points * k; step++) {
            const angle = (step / points) * Math.PI * 2 - Math.PI / 2;
            const spot = around(at, far + swell * Math.sin(angle * waves + index * 0.45), angle);
            step === 0 ? g.moveTo(spot.x + shift, spot.y + shift) : g.lineTo(spot.x + shift, spot.y + shift);
          }
          g.lineWidth = r * 0.0052;
          g.lineJoin = "round";
          g.strokeStyle = color;
          g.stroke();
        }
      }
      const head = clamp(done * lines - Math.floor(done * lines - 1e-6));
      const index = Math.min(lines - 1, Math.floor(done * lines - 1e-6));
      const angle = head * Math.PI * 2 - Math.PI / 2;
      return around(at, r * (0.12 + 0.72 * (index / lines)) + r * 0.03 * (0.5 + index / lines) * Math.sin(angle * waves + index * 0.45), angle);
    };
    const middle = (at: Point, r: number) => {
      disc(g, at, r * 0.075 * pop(part(p, 0, 0.1)), tones(gold).edge);
      disc(g, at, r * 0.065 * pop(part(p, 0, 0.1)), tones(gold).light);
    };
    if (isFirst(shot)) {
      openCase(g, scene, part(p + out * 0.25, ASKED, 1.1), (at, r) => {
        const tip = pattern(at, r, 0.3 + 0.7 * part(p, 0, 0.6));
        middle(at, r);
        graver(g, scene, tip, 1.1, 1 - part(p, 0.58, 0.64));
      });
      return;
    }
    const size = 250;
    const at = smallPlate(g, shot, size, size, gold, (path, x, y) => path.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2));
    groove(g, at, size * 0.47, 1.4, gold);
    const tip = pattern(at, size * 0.52, part(p, 0.1, 0.66));
    middle(at, size * 0.52);
    graver(g, scene, tip, 0.7, part(p, 0.08, 0.14) * (1 - part(p, 0.62, 0.7)));
  },
});
