import { clamp, defineAnimation, easeInOut, easeOut, fade, mix, part, pulse, rounded, streamLines, type Box, type Brush, type Point, type Scene, type Shot } from "@atogaki/stage";
import { disc, line, paint, plate } from "./hardware.js";
import { bench, ownColor, pop, solos } from "./kit.js";
import { loudness, motifOf, noise, traceWave, type Motif } from "./wave.js";

/** Edits: the code comes in, and above it is what happens to the tape. */

/** The backing of a picture, as dark as the panel with the code below it. */
function slot(g: Brush, scene: Scene, box: Box, show: number): void {
  plate(g, box, 10, fade(scene.theme.colors.panel, 0.95 * show));
}

/** Seconds of sound that a picture shows from its left edge to its right one. */
const SPAN = 3;

/** How loud a change is: the more lines, the louder, but never silent. */
const force = ({ added, removed }: { added: number; removed: number }): number => 0.62 + 0.38 * clamp(Math.log10(1 + added + removed * 0.4) / 2.2);

/** Places along a picture where the added lines end, from 0 to 1, so that the picture and the code are at the same line at the same time. */
function ends({ data }: Shot<"edit">): { at: number; op: "+" | "-"; long: number }[] {
  const found: { at: number; op: "+" | "-"; long: number }[] = [];
  const steps = 240;
  let last = streamLines(data.lines, 0);
  for (let step = 1; step <= steps; step++) {
    const now = streamLines(data.lines, step / steps);
    for (const [index, done] of now.entries()) {
      const op = data.lines[index]?.op;
      if (op === " " || op === undefined || done < 1 || (last[index] as number) >= 1) continue;
      found.push({ at: step / steps, op, long: (data.lines[index]?.text ?? "").trim().length });
    }
    last = now;
  }
  return found;
}

/** What is there to show when a transcript has counts but no code: a few lines, spread evenly. */
function marks(shot: Shot<"edit">): { at: number; op: "+" | "-"; long: number }[] {
  const real = ends(shot);
  if (real.length > 0) return real;
  const { added, removed } = shot.data;
  const count = clamp(Math.round(2 * Math.sqrt(added + removed)), 3, 16);
  const gone = Math.round((count * removed) / Math.max(1, added + removed));
  return Array.from({ length: count }, (_, index) => ({ at: (index + 1) / count, op: index < gone ? "-" : "+", long: 12 + 40 * noise(index, count) }));
}

/** Recording: the take grows along with the code, with a notch for every line, and the needle of the head at its end. */
export const take = defineAnimation<"edit">({
  id: "mixdown/take",
  handles: "edit",
  draw(g, shot) {
    const { visits, data, p, scene, theme } = shot;
    const { picture, show, typed } = bench(g, shot, 116);
    const file = visits[0]?.file;
    if (!picture || !file) return;
    const { colors } = theme;
    const own = ownColor(scene, file.group);
    const k = clamp(typed);
    slot(g, scene, picture, show);
    g.save();
    g.globalAlpha *= show;
    const inner = { x: picture.x + 14, y: picture.y + 14, w: picture.w - 28, h: picture.h - 28 };
    rounded(g, inner, 7);
    g.lineWidth = 1.5;
    g.setLineDash([5, 7]);
    g.strokeStyle = fade(own, 0.45);
    g.stroke();
    g.setLineDash([]);
    const wide = Math.max(3, inner.w * k);
    plate(g, { ...inner, w: wide }, 7, own);
    const motif = motifOf(file.path);
    const loud = force(data);
    const from = scene.t - shot.age;
    const level = (at: number) => loudness(motif, at + from) * loud * (0.55 + 0.45 * easeInOut((at / SPAN) * 1.4));
    const x = (at: number) => inner.x + (at / SPAN) * inner.w;
    traceWave(g, x, 0, SPAN * k, inner.y + inner.h / 2, inner.h / 2 - 9, level);
    g.fillStyle = mix(own, colors.panel, 0.72);
    g.fill();
    for (const { at, op } of marks(shot)) {
      if (at > k) continue;
      const notch = { x: inner.x + inner.w * at - 1.5, y: op === "+" ? inner.y : inner.y + inner.h - 9, w: 3, h: 9 };
      plate(g, notch, 1, op === "+" ? colors.panel : mix(colors.bad, colors.panel, 0.25));
    }
    if (k > 0 && k < 1) {
      const now = { x: inner.x + wide, y: inner.y + inner.h / 2 };
      plate(g, { x: now.x - 2, y: picture.y + 4, w: 4, h: picture.h - 8 }, 2, colors.agent);
      disc(g, { x: now.x, y: picture.y + 6 }, 7 + 3 * level(SPAN * k), colors.agent);
    }
    // When it is done, the light runs over it once.
    const shine = part(p, 0.8, 0.95);
    if (shine > 0 && shine < 1) {
      rounded(g, inner, 7);
      g.clip();
      g.fillStyle = fade("#ffffff", 0.3 * pulse(shine));
      g.fillRect(inner.x + inner.w * shine * 1.2 - 90, inner.y, 90, inner.h);
    }
    g.restore();
  },
});

/** A piece of tape, cut at a slant at both ends, with its sound printed on it. */
function strip(g: Brush, box: Box, color: string, ink: string, motif: Motif, from: number, loud: number): void {
  const slant = box.h * 0.42;
  const outline = () => {
    g.beginPath();
    g.moveTo(box.x + slant, box.y);
    g.lineTo(box.x + box.w + slant, box.y);
    g.lineTo(box.x + box.w, box.y + box.h);
    g.lineTo(box.x, box.y + box.h);
    g.closePath();
  };
  if (box.w < 1) return;
  outline();
  g.fillStyle = color;
  g.fill();
  g.save();
  outline();
  g.clip();
  const each = 190;
  traceWave(g, (at) => box.x + (at - from) * each, from, from + (box.w + slant) / each, box.y + box.h / 2, box.h * 0.4, (at) => loudness(motif, at) * loud);
  g.fillStyle = ink;
  g.fill();
  g.restore();
}

/** With a blade and a strip of adhesive: the old stretch is cut out of the tape, and the new one goes in between. */
export const splice = defineAnimation<"edit">({
  id: "mixdown/splice",
  handles: "edit",
  draw(g, shot) {
    const { visits, data, p, scene, theme } = shot;
    const { picture, show } = bench(g, shot, 128);
    const file = visits[0]?.file;
    if (!picture || !file) return;
    const { colors } = theme;
    const { metal } = paint(scene);
    const own = ownColor(scene, file.group);
    const motif = motifOf(file.path);
    const scale = picture.w / 760;
    const h = Math.min(58, picture.h * 0.44);
    const y = picture.y + picture.h / 2 - h / 2;
    const middle = picture.x + picture.w / 2;
    const share = (lines: number) => clamp(0.16 + 0.11 * Math.log10(1 + lines) * 2, 0.16, 0.56) * picture.w;
    const [old, fresh] = [data.removed > 0 ? share(data.removed) : 0, share(data.added)];
    const cut = part(p, 0.12, 0.26);
    const lifted = easeInOut(part(p, 0.26, 0.46));
    const placed = easeOut(part(p, 0.42, 0.62));
    const taped = part(p, 0.62, 0.74);
    const run = 120 * easeInOut(part(p, 0.78, 1)) * scale;
    // The gap is as wide as the piece that is in it, or is about to be.
    const gap = cut < 1 ? old : old + (fresh - old) * easeInOut(part(p, 0.3, 0.5));
    slot(g, scene, picture, show);
    g.save();
    g.globalAlpha *= show;
    rounded(g, picture, 10);
    g.clip();
    for (const rail of [y - 9, y + h + 6]) plate(g, { x: picture.x, y: rail, w: picture.w, h: 3 }, 1, fade(metal, 0.7));
    const body = mix(own, colors.panel, 0.42);
    const ink = mix(own, "#ffffff", 0.25);
    const apart = 5 * easeOut(cut) * (1 - taped);
    strip(g, { x: picture.x - 400, y, w: middle - gap / 2 - picture.x + 400 - apart - run, h }, body, ink, motif, 0, 0.9);
    strip(g, { x: middle + gap / 2 + apart - run, y, w: picture.w, h }, body, ink, motif, 5, 0.9);
    if (old > 0 && lifted < 1) {
      g.save();
      g.globalAlpha *= 1 - lifted ** 2;
      g.translate(middle, y + h / 2 + (picture.h * 0.8) * lifted);
      g.rotate(0.16 * lifted);
      strip(g, { x: -old / 2 + apart * 0.5, y: -h / 2, w: old - apart, h }, mix(body, colors.bad, 0.35 + 0.5 * cut), mix(colors.bad, colors.panel, 0.45), motif, 2, 1.2);
      g.restore();
    }
    if (placed > 0) strip(g, { x: middle - fresh / 2 + 1 - run, y: y - (picture.h * 0.9) * (1 - placed), w: fresh - 2, h }, mix(colors.good, colors.panel, 0.25 * (1 - placed)), mix(colors.good, colors.panel, 0.66), motif, 8, force(data));
    for (const [index, side] of ([-1, 1] as const).entries()) {
      const at = middle + (side * (taped > 0 ? fresh : gap)) / 2 - run;
      const press = easeOut(part(taped, index * 0.4, index * 0.4 + 0.6));
      if (press > 0) {
        g.save();
        g.translate(at + h * 0.21, y + h / 2);
        g.rotate(-Math.atan2(h, h * 0.42) + Math.PI / 2);
        plate(g, { x: -13, y: -h * 0.66 * press, w: 26, h: h * 1.32 * press }, 2, fade(mix(colors.onPanel, colors.agent, 0.3), 0.62));
        g.restore();
      }
      // The blade comes down along the slant.
      const own1 = part(cut, index * 0.5, index * 0.5 + 0.5);
      if (own1 > 0 && own1 < 1 && (old > 0 || index === 0)) {
        const k = own1;
        const [top, bottom] = [{ x: at + h * 0.42 + 4, y: y - 10 }, { x: at - 4, y: y + h + 10 }];
        const tip = { x: top.x + (bottom.x - top.x) * k, y: top.y + (bottom.y - top.y) * k };
        line(g, [top, tip], 2, colors.onPanel);
        g.save();
        g.translate(tip.x, tip.y);
        g.rotate(Math.atan2(bottom.y - top.y, bottom.x - top.x) - Math.PI / 2);
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(-15, -18);
        g.lineTo(-15, -62);
        g.lineTo(9, -62);
        g.lineTo(9, -12);
        g.closePath();
        g.fillStyle = mix(metal, colors.onPanel, 0.55);
        g.fill();
        plate(g, { x: -7, y: -50, w: 8, h: 22 }, 4, colors.panel);
        g.restore();
      }
    }
    g.restore();
  },
});

/** Layer over layer: new lines add one voice after another behind the ones that are there, until it is a choir. */
export const overdub = defineAnimation<"edit">({
  id: "mixdown/overdub",
  handles: "edit",
  draw(g, shot) {
    const { visits, data, p, scene, theme } = shot;
    const { picture, show, typed } = bench(g, shot, 150);
    const file = visits[0]?.file;
    if (!picture || !file) return;
    const { colors } = theme;
    const own = ownColor(scene, file.group);
    // A single line is a small choir already, and no change is more than what fits.
    const voices = clamp(Math.round(2 + 1.3 * Math.sqrt(data.added)), 3, 9);
    slot(g, scene, picture, show);
    g.save();
    g.globalAlpha *= show;
    rounded(g, picture, 10);
    g.clip();
    const floor = picture.y + picture.h - 18;
    const high = picture.h * 0.5;
    const room = (picture.h - high - 34) / Math.max(1, voices - 1);
    const ridge = (index: number, loud: number, color: string, drop: number) => {
      const motif = motifOf(`${file.path}/${index}`);
      const base = floor - index * Math.min(16, room) + drop;
      g.beginPath();
      g.moveTo(picture.x + 20, base);
      for (let step = 0; step <= 150; step++) {
        const k = step / 150;
        const swell = Math.sin(k * Math.PI) ** 0.7;
        // Three neighbours are averaged, as a voice is softer than a string.
        const level = (loudness(motif, k * 2.4 + index) + loudness(motif, k * 2.4 + index + 0.03) + loudness(motif, k * 2.4 + index - 0.03)) / 3;
        g.lineTo(picture.x + 20 + k * (picture.w - 40), base - high * Math.sqrt(level) * swell * loud);
      }
      g.lineTo(picture.x + picture.w - 20, base);
      g.closePath();
      g.fillStyle = mix(colors.panel, color, 0.2);
      g.fill();
      g.lineWidth = 2.5;
      g.lineJoin = "round";
      g.strokeStyle = color;
      g.stroke();
    };
    for (let index = voices - 1; index >= 0; index--) {
      const k = easeOut(part(clamp(typed), index / (voices + 1), (index + 1.6) / (voices + 1)));
      if (k > 0) ridge(index, k * (1 + 0.06 * Math.sin(scene.t * 3 + index)), mix(own, index % 2 ? colors.onPanel : colors.agent, 0.1 + 0.05 * index), 0);
    }
    // What goes, sinks.
    const sunk = part(p, 0.06, 0.4);
    if (data.removed > 0 && sunk < 1) {
      g.globalAlpha *= 1 - sunk;
      ridge(0, 1, colors.bad, 70 * easeInOut(sunk));
    }
    g.restore();
  },
});

/** The points of a curve: one for every line, or for every word when there are only a few lines. They are as high as it is long. */
function curveOf(shot: Shot<"edit">): { at: number; op: "+" | "-"; long: number }[] {
  const all = marks(shot);
  const fresh = all.filter(({ op }) => op === "+");
  if (fresh.length > 5 || shot.data.lines.length === 0) return all;
  const added = shot.data.lines.filter(({ op }) => op === "+");
  let before = all.findLast(({ op }) => op === "-")?.at ?? 0;
  const words = added.flatMap(({ text }, index) => {
    const end = fresh[index]?.at ?? 1;
    const parts = text.match(/[\w█]+|[^\w\s█]+/g) ?? [text];
    const total = parts.join("").length;
    let done = 0;
    const from = before;
    before = end;
    return parts.map((word) => ({ at: from + ((end - from) * (done += word.length)) / total, op: "+" as const, long: 6 + word.length * 4 }));
  });
  return [...all.filter(({ op }) => op === "-"), ...words];
}

/** A curve that is drawn along the track, as for a fader that moves by itself. Its points come from the lines of the change. */
export const automation = defineAnimation<"edit">({
  id: "mixdown/automation",
  handles: "edit",
  draw(g, shot) {
    const { visits, data, p, scene, theme } = shot;
    const { picture, show, typed } = bench(g, shot, 128);
    const file = visits[0]?.file;
    if (!picture || !file) return;
    const { colors } = theme;
    const own = ownColor(scene, file.group);
    const k = clamp(typed);
    slot(g, scene, picture, show);
    g.save();
    g.globalAlpha *= show;
    const inner = { x: picture.x + 14, y: picture.y + 14, w: picture.w - 28, h: picture.h - 28 };
    plate(g, inner, 7, mix(colors.panel, own, 0.2));
    traceWave(g, (at) => inner.x + (at / SPAN) * inner.w, 0, SPAN, inner.y + inner.h / 2, inner.h / 2 - 8, (at) => loudness(motifOf(file.path), at) * force(data));
    g.fillStyle = fade(own, 0.32);
    g.fill();
    const all = curveOf(shot);
    const longest = Math.max(20, ...all.map(({ long }) => long));
    const place = ({ at, long }: { at: number; long: number }): Point => ({ x: inner.x + 8 + (inner.w - 16) * at, y: inner.y + inner.h - 14 - (inner.h - 28) * clamp(long / longest) });
    const points: Point[] = [{ x: inner.x + 8, y: inner.y + inner.h / 2 }, ...all.filter(({ op }) => op === "+").map(place)];
    const reached = inner.x + 8 + (inner.w - 16) * k;
    const shown = points.filter(({ x }) => x <= reached + 0.5);
    const next = points[shown.length];
    const last = shown.at(-1) as Point;
    const now = next ? { x: reached, y: last.y + ((next.y - last.y) * (reached - last.x)) / Math.max(1, next.x - last.x) } : last;
    const curve = next ? [...shown, now] : shown;
    g.beginPath();
    for (const [index, { x, y }] of curve.entries()) index === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
    g.lineTo(now.x, inner.y + inner.h);
    g.lineTo(inner.x + 8, inner.y + inner.h);
    g.closePath();
    g.fillStyle = fade(own, 0.28);
    g.fill();
    line(g, curve, 4, mix(own, colors.onPanel, 0.2));
    // Points of lines that go are pulled down and out.
    for (const item of all) {
      if (item.op !== "-") continue;
      const gone = easeInOut(part(p, 0.1, 0.45));
      const { x, y } = place(item);
      const size = 7 * (1 - gone);
      if (size > 0.3) plate(g, { x: x - size, y: y + 60 * gone - size, w: size * 2, h: size * 2 }, 2, fade(colors.bad, 1 - gone));
    }
    for (const { x, y } of shown.slice(1)) {
      const size = 7 * pop((reached - x) / 26);
      if (size <= 0) continue;
      plate(g, { x: x - size, y: y - size, w: size * 2, h: size * 2 }, 2, colors.panel);
      plate(g, { x: x - size + 2.5, y: y - size + 2.5, w: size * 2 - 5, h: size * 2 - 5 }, 1, colors.agent);
    }
    if (next && k > 0) disc(g, now, 7, colors.agent);
    g.restore();
  },
});

/** The turning point: the take that hit the limits goes, and a clean one takes its place. Everything else is turned down. */
export const cleanTake = defineAnimation<"edit">({
  id: "mixdown/clean-take",
  handles: "edit",
  spotlight: true,
  draw(g, shot) {
    const { visits, data, p, out, scene, theme, frame } = shot;
    const file = visits[0]?.file;
    if (!file) return;
    const { colors } = theme;
    solos(g, scene, [{ file, on: 1 }], easeOut(p / 0.12) * (1 - out));
    const wide = frame.width > frame.height;
    const { picture, show, typed } = bench(g, shot, 210, wide ? 44 : 38);
    if (!picture) return;
    const own = ownColor(scene, file.group);
    const motif = motifOf(file.path);
    slot(g, scene, picture, show);
    g.save();
    g.globalAlpha *= show;
    rounded(g, picture, 10);
    g.clip();
    const pad = wide ? 14 : 10;
    const each = (picture.h - pad * 3) / 2;
    const swapped = easeInOut(part(p, 0.74, 0.9));
    const clip = (y: number, h: number, k: number, color: string, over: number, alpha: number) => {
      const box = { x: picture.x + pad, y, w: picture.w - pad * 2, h };
      g.save();
      g.globalAlpha *= alpha;
      plate(g, { ...box, w: Math.max(3, box.w * k) }, 8, color);
      traceWave(g, (at) => box.x + (at / SPAN) * box.w, 0, SPAN * k, y + h / 2, h / 2 - 5, (at) => Math.min(1, loudness(motif, at) * over));
      g.fillStyle = mix(color, colors.panel, 0.7);
      g.fill();
      if (k > 0 && k < 1) plate(g, { x: box.x + box.w * k - 2, y: y - 5, w: 4, h: h + 10 }, 2, colors.agent);
      g.restore();
    };
    const top = picture.y + pad;
    const low = top + each + pad;
    clip(top - (each + pad * 2) * swapped, each, 1, mix(colors.bad, colors.panel, 0.35 * part(p, 0.2, 0.7)), 2.1, 1 - 0.5 * swapped);
    // The new take grows into the whole slot when it has won.
    clip(low + (top - low) * swapped, each + (each + pad) * swapped, Math.max(0.01, clamp(typed)), mix(own, colors.good, 0.75 * easeOut(part(p, 0.8, 0.95))), 0.95 * force(data), 1);
    if (clamp(typed) < 1) {
      rounded(g, { x: picture.x + pad, y: low, w: picture.w - pad * 2, h: each }, 8);
      g.setLineDash([5, 7]);
      g.lineWidth = 1.5;
      g.strokeStyle = fade(own, 0.5);
      g.stroke();
    }
    g.restore();
  },
});
