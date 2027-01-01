import { clamp, defineAnimation, easeInOut, easeOut, fade, mix, part, pulse, ring, shortName, write, type Brush, type FileState, type Point, type Scene } from "@atogaki/stage";
import { around, asked, label, line, onScreen, pop, wheelOn, type Shown } from "./kit.js";
import { bevel, cast, disc, jewel, paintWheel, ruby, sheen, tones, wheelPath } from "./metal.js";
import { movementOf } from "./movement.js";
import { metals } from "./plate.js";
import { world } from "./world.js";

/** Reading and searching: wheels are looked at closely, oiled, and measured, and a hand finds its way to what was looked for. */

const WHITE = "#ffffff";
const BLACK = "#000000";

/** Draws the movement once more, as large as if it was seen through a lens with its middle at a point. */
function enlarge(g: Brush, scene: Scene, at: Point, power: number): void {
  const { frame, camera } = scene;
  g.translate(at.x, at.y);
  g.scale(power, power);
  g.translate(-at.x, -at.y);
  g.translate(frame.width / 2, frame.height / 2);
  g.scale(camera.zoom, camera.zoom);
  g.translate(-camera.x, -camera.y);
  world.ground?.(g, scene);
  world.files(g, scene);
}

/** A watchmaker's loupe glides from wheel to wheel, and shows each of them enlarged. */
export const loupe = defineAnimation<"read">({
  id: "clockwork/loupe",
  handles: "read",
  draw(g, { visits, scene, theme, p, out, agent }) {
    const nth = visits.findLastIndex((visit) => visit.p >= 0);
    const now = visits[nth];
    if (!now) return;
    const movement = movementOf(scene);
    const shown = wheelOn(scene, now.file);
    const last = visits[nth - 1];
    const from = last ? wheelOn(scene, last.file) : { at: { x: agent.x, y: agent.y }, r: shown.r };
    const k = easeInOut(part(now.p, 0, last ? 0.5 : 0.35));
    const at = { x: from.at.x + (shown.at.x - from.at.x) * k, y: from.at.y + (shown.at.y - from.at.y) * k };
    const show = pop(part(p * visits.length, 0, 0.4)) * (1 - easeInOut(out));
    // Strong enough for the name on the wheel to be read, and wide enough for all of its rim.
    const size = (movement?.train.letters.file ?? 12) * scene.camera.zoom;
    const power = clamp(27 / size, 1.3, 2.2);
    const r = clamp((from.r + (shown.r - from.r) * k) * power * 1.16, 140, 270) * show;
    if (r < 2) return;
    const { gold, pocket } = metals(scene);
    const shade = new Path2D();
    shade.arc(at.x, at.y, r * 1.15, 0, Math.PI * 2);
    cast(g, shade, 30, 0.34);
    disc(g, at, r, pocket);
    g.save();
    g.beginPath();
    g.arc(at.x, at.y, r, 0, Math.PI * 2);
    g.clip();
    if (movement) enlarge(g, scene, at, 1 + (power - 1) * show);
    else paintWheel(g, { x: at.x + (shown.at.x - at.x) * power, y: at.y + (shown.at.y - at.y) * power }, shown.r * 1.5, shown.look, 2);
    // Light on the glass: two flat crescents.
    for (const [shift, strength] of [[0.16, 0.1], [0.07, 0.13]] as const) {
      g.beginPath();
      g.arc(at.x, at.y, r, 0, Math.PI * 2);
      g.arc(at.x + r * shift, at.y + r * shift * 1.1, r * 0.99, 0, Math.PI * 2, true);
      g.fillStyle = fade(WHITE, strength);
      g.fill();
    }
    g.restore();
    const tube = new Path2D();
    tube.arc(at.x, at.y, r * 1.16, 0, Math.PI * 2);
    tube.moveTo(at.x + r, at.y);
    tube.arc(at.x, at.y, r, 0, Math.PI * 2);
    bevel(g, tube, mix(theme.colors.panel, scene.scenery.line, 0.16), 2, "evenodd");
    sheen(g, at, r * 1.025, r * 1.15, 0.5);
    ring(g, at, r * 1.012, 3, gold);
    ring(g, at, r * 1.09, 2.5, fade(theme.colors.look, 0.9));
    if (size * power < 22 || !movement) label(g, scene, shortName(now.file.path), { at, r: r * 1.1, unit: 6, look: shown.look }, k * (1 - out));
  },
});

/** A drop of oil falls on the bearing, and spreads over the wheel as a film of light. */
export const oil = defineAnimation<"read">({
  id: "clockwork/oil",
  handles: "read",
  draw(g, { visits, scene, theme, out }) {
    const { look } = theme.colors;
    const { steel, gold } = metals(scene);
    for (const { file, p } of visits) {
      const alpha = (1 - part(p, 1.25, 2)) * (1 - out);
      if (p <= 0 || alpha <= 0) continue;
      const shown = wheelOn(scene, file);
      const { at, r, unit, look: wheel } = shown;
      const spread = easeOut(part(p, 0.34, 0.95)) * (r + unit);
      if (spread > 1) {
        // The film covers the metal and not the gaps in it.
        g.save();
        g.clip(wheelPath(at, r, wheel), "evenodd");
        const thin = 1 - 0.55 * part(p, 0.7, 1.25);
        disc(g, at, spread, fade(look, 0.45 * alpha * thin));
        for (const [back, strength] of [[0, 0.95], [0.16, 0.55], [0.34, 0.3]] as const) ring(g, at, spread - back * r, Math.max(2.5, r * 0.05), fade(mix(look, WHITE, 0.6), strength * alpha * thin));
        g.restore();
      }
      // The needle comes from the left, as the tweezers have the other side.
      const reach = easeOut(part(p, 0, 0.22)) * (1 - easeInOut(part(p, 0.6, 1)));
      if (reach > 0) {
        const away = 150 * (1 - reach);
        const tip = { x: at.x - 9 - away * 0.8, y: at.y - 12 - away * 0.6 };
        g.save();
        g.globalAlpha *= Math.min(1, reach * 1.6) * alpha;
        g.translate(tip.x, tip.y);
        g.rotate(-2.5);
        g.scale(1.5, 1.5);
        const needle = new Path2D();
        needle.moveTo(0, -1.1);
        needle.lineTo(66, -2.2);
        needle.lineTo(66, 2.2);
        needle.lineTo(0, 1.1);
        needle.closePath();
        const grip = new Path2D();
        grip.roundRect(62, -7, 100, 14, 6);
        for (const part of [needle, grip]) cast(g, part, 8, 0.35);
        bevel(g, needle, mix(steel, WHITE, 0.5), 0.7);
        bevel(g, grip, mix(look, BLACK, 0.5), 1.2);
        g.fillStyle = tones(gold).body;
        g.fillRect(66, -7, 7, 14);
        g.restore();
        const hang = part(p, 0.08, 0.3);
        if (p < 0.34) {
          const drop = { x: tip.x + 2 + 7 * part(p, 0.26, 0.34), y: tip.y + 5 + 8 * part(p, 0.26, 0.34) };
          disc(g, drop, 12.5 * hang, tones(look).edge);
          disc(g, drop, 11 * hang, mix(look, WHITE, 0.2));
          disc(g, { x: drop.x - 3.5 * hang, y: drop.y - 4 * hang }, 3 * hang, WHITE);
        }
      }
      label(g, scene, shortName(file.path), shown, alpha * part(p, 0.2, 0.4));
    }
  },
});

/** A gauge closes around a wheel and reads off how long its file is. */
export const gauge = defineAnimation<"read">({
  id: "clockwork/gauge",
  handles: "read",
  draw(g, { visits, scene, theme, out }) {
    const { colors } = theme;
    const metal = mix(metals(scene).steel, WHITE, 0.32);
    for (const { file, p } of visits) {
      const alpha = Math.min(part(p, 0.02, 0.18), 1 - part(p, 1.15, 1.6)) * (1 - out);
      if (alpha <= 0) continue;
      const shown = wheelOn(scene, file);
      const half = shown.r + shown.unit;
      const { at } = shown;
      const gap = 76 * (1 - easeOut(part(p, 0.12, 0.5)));
      // The beam lies above the wheel, unless there is no room in the frame.
      const up = at.y - half - 86 > Math.max(20, scene.inset) ? -1 : 1;
      const beam = at.y + up * (half + 46);
      const [left, right] = [at.x - half, at.x + half + gap];
      g.save();
      g.globalAlpha *= alpha;
      const rail = new Path2D();
      rail.rect(left - 22, beam - 11, half * 2 + 150, 22);
      const fixed = new Path2D();
      const jaw = (path: Path2D, x: number, side: 1 | -1) => {
        // A jaw gets thinner towards its tip, and is straight where it touches.
        path.moveTo(x, beam - up * 16);
        path.lineTo(x, at.y - up * 8);
        path.lineTo(x + side * 8, at.y - up * 4);
        path.lineTo(x + side * 24, beam + up * -24);
        path.lineTo(x + side * 24, beam + up * 20);
        path.lineTo(x, beam + up * 20);
        path.closePath();
      };
      jaw(fixed, left, -1);
      const slide = new Path2D();
      jaw(slide, right, 1);
      slide.roundRect(right - 2, beam - 20, 104, 40, 5);
      for (const path of [rail, fixed, slide]) cast(g, path, 10, 0.34);
      bevel(g, rail, metal, 1.2);
      for (let mark = 0; left + mark * 8 < at.x + half + 120; mark++) line(g, { x: left + mark * 8, y: beam - up * 11 }, { x: left + mark * 8, y: beam - up * (mark % 5 ? 5 : 0) }, 1.5, tones(metal).edge);
      bevel(g, fixed, metal, 1.4);
      bevel(g, slide, metal, 1.4);
      g.fillStyle = colors.panel;
      g.beginPath();
      g.roundRect(right + 6, beam - 15, 88, 30, 4);
      g.fill();
      const read = Math.round(file.lines * easeOut(part(p, 0.12, 0.5)));
      write(g, scene, read.toLocaleString("en-US"), right + 50, beam + 1, { size: 24, weight: 800, align: "center", color: colors.look });
      const touch = part(p, 0.46, 0.56) * (1 - part(p, 0.9, 1.3));
      for (const x of [left, right]) line(g, { x, y: at.y - 16 }, { x, y: at.y + 16 }, 4, fade(colors.look, touch));
      g.restore();
      label(g, scene, shortName(file.path), shown, alpha * part(p, 0.2, 0.42));
    }
  },
});

/** Marks a match on a wheel: a bright line in its rim, and a mark on each side, like those on a dial. */
function found(g: Brush, scene: Scene, file: FileState, k: number, alpha: number): void {
  if (k <= 0) return;
  const { look } = scene.theme.colors;
  const shown = wheelOn(scene, file);
  const far = shown.r + shown.unit + 7 + 26 * (1 - easeOut(k));
  ring(g, shown.at, far, 4, fade(look, alpha * k));
  for (let side = 0; side < 4; side++) {
    const angle = (side * Math.PI) / 2 + Math.PI / 4;
    g.beginPath();
    const [tip, a, b] = [around(shown.at, far - 9, angle), around(shown.at, far + 12, angle - 9 / far), around(shown.at, far + 12, angle + 9 / far)];
    g.moveTo(tip.x, tip.y);
    g.lineTo(a.x, a.y);
    g.lineTo(b.x, b.y);
    g.closePath();
    g.fillStyle = fade(mix(look, WHITE, 0.35), alpha * k);
    g.fill();
  }
  label(g, scene, shortName(file.path), shown, k * alpha);
}

/** A hand of blue steel, with its axis at a point. */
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

/** A hand on the barrel sweeps once around the whole movement, and then goes from match to match. Without any, it comes to rest where it began. */
export const regulator = defineAnimation<"search">({
  id: "clockwork/regulator",
  handles: "search",
  draw(g, shot) {
    const { visits, p, out, scene, theme, frame } = shot;
    const { look } = theme.colors;
    const { gold, blue } = metals(scene);
    const movement = movementOf(scene);
    const axis = movement ? onScreen(scene, movement.train.barrel) : { x: frame.width / 2, y: frame.height * 0.46 };
    const alpha = part(p, 0, 0.06) * (1 - out);
    const scale = clamp(Math.min(frame.width, frame.height) * 0.3, 200, 330);
    const top = -Math.PI / 2;
    const sweep = easeInOut(part(p, 0.05, 0.42)) * Math.PI * 2;
    let [angle, long] = [top + sweep, scale * 1.05];
    for (const [nth, { file, p: own }] of visits.entries()) {
      const k = easeInOut(part(own, 0, 0.5));
      const to = wheelOn(scene, file).at;
      const aim = Math.atan2(to.y - axis.y, to.x - axis.x);
      const turn = Math.atan2(Math.sin(aim - angle), Math.cos(aim - angle));
      if (own > 0 || nth === 0) [angle, long] = [angle + turn * k, long + (clamp(Math.hypot(to.x - axis.x, to.y - axis.y), 90, 900) - long) * k];
    }
    // The scale that it sweeps over, on a ring of dark enamel, lights up behind it.
    const enamel = new Path2D();
    enamel.arc(axis.x, axis.y, scale * 1.05, 0, Math.PI * 2);
    enamel.moveTo(axis.x + scale * 0.91, axis.y);
    enamel.arc(axis.x, axis.y, scale * 0.91, 0, Math.PI * 2);
    g.fillStyle = fade(theme.colors.panel, 0.78 * alpha);
    g.fill(enamel, "evenodd");
    for (const edge of [0.91, 1.05]) ring(g, axis, scale * edge, 2, fade(gold, 0.8 * alpha));
    g.lineCap = "butt";
    for (let mark = 0; mark < 60; mark++) {
      const turn = (mark / 60) * Math.PI * 2;
      const lit = sweep >= turn ? 1 - 0.65 * part(sweep - turn, 0, 2.4) : 0;
      const inner = scale * (mark % 5 ? 0.97 : 0.935);
      line(g, around(axis, inner, top + turn), around(axis, scale * 1.025, top + turn), mark % 5 ? 2.5 : 6, fade(mix(tones(gold).light, mix(look, WHITE, 0.3), lit), (0.45 + 0.55 * lit) * alpha));
    }
    for (const { file, p: own } of visits) found(g, scene, file, part(own, 0.3, 0.7), 1 - out);
    g.save();
    g.globalAlpha *= alpha;
    hand(g, axis, angle, long, mix(blue, look, 0.45), 12);
    jewel(g, axis, 15, gold, ruby(theme.colors));
    g.restore();
    asked(g, shot);
  },
});

/** Draws the outline of a wheel, as light that catches on all of its edges. */
function glint(g: Brush, { at, r, look }: Shown, width: number, color: string): void {
  g.lineWidth = width;
  g.lineJoin = "round";
  g.strokeStyle = color;
  g.stroke(wheelPath(at, r, look));
}

/** A low light is drawn across the plate. Every edge that it passes catches it for a moment, and matches keep it. */
export const raking = defineAnimation<"search">({
  id: "clockwork/raking",
  handles: "search",
  draw(g, shot) {
    const { visits, p, out, scene, theme, frame } = shot;
    const { look } = theme.colors;
    const alpha = 1 - out;
    const slant = frame.height * 0.34;
    const wide = frame.width * 0.17;
    const middle = -wide - slant / 2 + easeInOut(part(p, 0, 0.72)) * (frame.width + wide * 2 + slant);
    /** How far a point is from the middle of the band, as a share of its width. */
    const off = ({ x, y }: Point) => Math.abs(x + (y / frame.height - 0.5) * slant - middle) / wide;
    for (const [share, strength] of [[1, 0.07], [0.62, 0.08], [0.2, 0.12]] as const) {
      g.beginPath();
      g.moveTo(middle + slant / 2 - wide * share, 0);
      g.lineTo(middle + slant / 2 + wide * share, 0);
      g.lineTo(middle - slant / 2 + wide * share, frame.height);
      g.lineTo(middle - slant / 2 - wide * share, frame.height);
      g.closePath();
      g.fillStyle = fade(look, strength * alpha);
      g.fill();
    }
    for (const file of scene.files) {
      if (file.born < 0.5) continue;
      const shown = wheelOn(scene, file);
      const near = 1 - part(off(shown.at), 0.2, 1.1);
      if (near > 0) glint(g, shown, 1.2 + 1.3 * near, fade(mix(look, WHITE, 0.5 * near), 0.9 * near * alpha));
    }
    for (const { file, p: own } of visits) {
      const k = part(own, 0, 0.35);
      if (k <= 0) continue;
      const shown = wheelOn(scene, file);
      glint(g, shown, 2.6, fade(mix(look, WHITE, 0.3), k * alpha));
      // A star of light on the edge that faces it.
      const spot = around(shown.at, shown.r + shown.unit * 0.4, -2.3);
      const size = 46 * pulse(part(own, 0, 1.5)) + 12 * k;
      g.beginPath();
      for (let tip = 0; tip < 8; tip++) {
        const point = around(spot, tip % 2 ? size * 0.1 : tip % 4 ? size * 0.62 : size, (tip * Math.PI) / 4);
        tip === 0 ? g.moveTo(point.x, point.y) : g.lineTo(point.x, point.y);
      }
      g.closePath();
      g.fillStyle = fade(mix(look, WHITE, 0.75), alpha);
      g.fill();
      label(g, scene, shortName(file.path), shown, k * alpha);
    }
    asked(g, shot);
  },
});
