import { clamp, defineAnimation, easeInOut, easeOut, fade, glyph, middle, mix, part, pulse, safeBottom, type Brush, type FileState, type Point, type Scene, type Shot } from "@atogaki/stage";
import { picture } from "./cards.js";
import { between, label, pop, summary } from "./kit.js";
import { noise, onPaper, pin, sheet, tape, tonesOf } from "./material.js";

/**
 * Animations for abstract mode, where there is nothing to read. Evidence does
 * not need words either: a picture that was torn is put together, a grille
 * picks out the signs that matter, and a stain of ink gives a sign away.
 */

/** Names the type of the file and counts the lines as they come and go. */
function counted(g: Brush, { scene, data, p, out }: Shot<"edit">, file: FileState, at: Point): void {
  const k = easeInOut(part(p, 0.05, 0.8));
  label(g, scene, summary(file.path, { added: data.added * k, removed: data.removed * k }), at, { size: 30, alpha: part(p, 0.03, 0.14) * (1 - out) });
}

/** Keeps something of a size in view, and clear of what is at the top of the frame. */
const inView = ({ frame, inset }: Scene, at: Point, w: number, h: number): Point => ({
  x: clamp(at.x, w / 2 + 40, frame.width - w / 2 - 40),
  y: clamp(at.y, Math.max(40, inset) + h / 2, safeBottom(frame, 0) - h / 2 - 120),
});

/** A photograph that was torn up is put together again, piece by piece, and taped. The more was changed, the more pieces there are. */
export const halves = defineAnimation<"edit">({
  id: "casefile/halves",
  handles: "edit",
  abstract: true,
  draw(g, shot) {
    const { visits, data, p, out, scene, rng } = shot;
    const file = visits[0]?.file;
    if (!file) return;
    const tones = tonesOf(scene);
    const count = clamp(Math.round(1 + Math.log2(2 + data.added + data.removed) * 0.6), 2, 5);
    const [w, h] = [420, 310];
    const center = inView(scene, middle(file.view), w, h);
    const back = easeInOut(part(p, 0.82, 1));
    const size = 1 - 0.55 * back;
    // The tears run from edge to edge, and both sides of one have the same teeth.
    const tear = (index: number): Point[] => Array.from({ length: 12 }, (_, step) => {
      const y = (step / 11) * h;
      const lean = (noise(index, 41) - 0.5) * 70 * (step / 11 - 0.5);
      return { x: (w * index) / count + lean + (index > 0 && index < count ? (noise(index * 20 + step, 42) - 0.5) * 24 : 0), y };
    });
    g.save();
    g.globalAlpha *= 1 - Math.max(out, part(back, 0.6, 1));
    const goal = middle(file.view);
    const at = between(center, goal, back);
    g.translate(at.x, at.y);
    g.scale(size, size);
    g.translate(-w / 2, -h / 2);
    for (let index = 0; index < count; index++) {
      const [turn, far] = [rng() * 2 - 1, rng()];
      const start = 0.05 + (index / count) * 0.34;
      const k = easeInOut(part(p, start, start + 0.3));
      const side = index < count / 2 ? -1 : 1;
      const off = 1 - k;
      const [left, right] = [index === 0 ? [{ x: 0, y: 0 }, { x: 0, y: h }] : tear(index), index === count - 1 ? [{ x: w, y: 0 }, { x: w, y: h }] : tear(index + 1)];
      const trace = () => {
        g.beginPath();
        for (const [nth, point] of left.entries()) nth === 0 ? g.moveTo(point.x, point.y) : g.lineTo(point.x, point.y);
        for (const point of [...right].reverse()) g.lineTo(point.x, point.y);
        g.closePath();
      };
      const mid = { x: (w * (index + 0.5)) / count, y: h / 2 };
      g.save();
      g.globalAlpha *= part(p, 0, 0.1);
      g.translate(mid.x + side * off * (150 + 90 * far), mid.y + off * (far - 0.4) * 170);
      g.rotate(turn * 0.75 * off);
      g.translate(-mid.x, -mid.y);
      for (const [deep, strength] of [[5 + 12 * off, 0.24], [11 + 24 * off, 0.13]] as const) {
        g.save();
        g.translate(deep * 0.45, deep);
        trace();
        g.fillStyle = fade(tones.dark, strength);
        g.fill();
        g.restore();
      }
      trace();
      g.fillStyle = mix(tones.paper, "#ffffff", 0.3);
      g.fill();
      g.save();
      trace();
      g.clip();
      g.beginPath();
      g.rect(20, 20, w - 40, h - 76);
      g.clip();
      g.translate(20, 20);
      picture(g, file.index + Math.round(noise(data.added, 43) * 4), w - 40, h - 76, mix(tones.ink, tones.paper, 0.12), mix(tones.ink, tones.paper, 0.48), mix(tones.ink, tones.paper, 0.78));
      g.restore();
      // The white core of the paper shows where it is torn.
      for (const edge of [index > 0 ? left : [], index < count - 1 ? right : []]) {
        g.beginPath();
        for (const [nth, point] of edge.entries()) nth === 0 ? g.moveTo(point.x, point.y) : g.lineTo(point.x, point.y);
        g.lineWidth = 4 - 2.6 * k;
        g.strokeStyle = mix(tones.paper, "#ffffff", 0.7);
        g.stroke();
      }
      g.restore();
    }
    for (let index = 1; index < count; index++) {
      const start = 0.42 + (index / count) * 0.26;
      const k = easeOut(part(p, start, start + 0.08));
      const spot = { x: (w * index) / count, y: h * (index % 2 ? 0.3 : 0.62) };
      if (k > 0) tape(g, spot, 108 * k, 34, (noise(index, 44) - 0.5) * 0.5, mix(tones.paper, scene.scenery.ground, 0.34), 0.72);
    }
    g.restore();
    counted(g, shot, file, { x: center.x, y: center.y + h / 2 + 22 });
  },
});

/** A card with windows is laid over a sheet full of signs, and turned. What shows through it is what matters, and is copied out. */
export const grille = defineAnimation<"edit">({
  id: "casefile/grille",
  handles: "edit",
  abstract: true,
  draw(g, shot) {
    const { visits, data, p, out, scene, theme, rng } = shot;
    const file = visits[0]?.file;
    if (!file) return;
    const tones = tonesOf(scene);
    const { colors } = theme;
    const cells = 7;
    const cell = 46;
    const wide = cells * cell + 36;
    const center = inView(scene, middle(file.view), wide + 60, wide + 40);
    const keys = Array.from({ length: cells * cells }, () => Math.floor(rng() * 10000));
    // Windows of one quarter, which is turned three times, so that no place is ever shown twice.
    const windows = [[0, 1], [1, 3], [2, 0], [2, 2], [1, 5], [0, 4]] as const;
    const turns = 3;
    const along = part(p, 0.16, 0.8) * turns;
    const nth = Math.min(turns - 1, Math.floor(along));
    const moved = nth + (nth < turns - 1 ? easeInOut(part(along - nth, 0.72, 1)) : 0);
    const turned = ([x, y]: readonly [number, number], times: number): [number, number] => {
      let spot: [number, number] = [x - (cells - 1) / 2, y - (cells - 1) / 2];
      for (let time = 0; time < times; time++) spot = [-spot[1], spot[0]];
      return [spot[0] + (cells - 1) / 2, spot[1] + (cells - 1) / 2];
    };
    const found = new Map<number, number>();
    for (let turn = 0; turn <= nth; turn++) {
      for (const [index, spot] of windows.entries()) {
        const [x, y] = turned(spot, turn);
        found.set(y * cells + x, turn < nth ? 1 : part(along - nth, 0.08 + index * 0.08, 0.3 + index * 0.08));
      }
    }
    const show = easeOut(part(p, 0, 0.12)) * (1 - easeInOut(part(p, 0.9, 1))) * (1 - out);
    if (show <= 0) return;
    g.save();
    g.globalAlpha *= show;
    sheet(g, scene, { x: center.x - wide / 2, y: center.y - wide / 2, w: wide, h: wide }, { key: 610, lift: 18, color: tones.leaf });
    const size = cell * 0.68;
    const good = onPaper(theme, colors.good);
    for (const [index, key] of keys.entries()) {
      const at = { x: center.x + (index % cells - (cells - 1) / 2) * cell, y: center.y + (Math.floor(index / cells) - (cells - 1) / 2) * cell };
      const k = found.get(index) ?? 0;
      glyph(g, at, size * (1 + 0.16 * pulse(k)), key, mix(mix(tones.paper, tones.ink, 0.5), index % 5 === 0 && data.removed > 0 ? onPaper(theme, colors.bad) : good, k));
    }
    // The card itself: dark, with holes, so that the sheet can be seen through them.
    const come = easeInOut(part(p, 0.05, 0.18));
    const go = easeInOut(part(p, 0.8, 0.9));
    const half = (cells * cell) / 2 + 8;
    g.globalAlpha *= come * (1 - go);
    g.translate(center.x + (1 - come) * 240 + go * 260, center.y - (1 - come) * 90 - go * 60);
    g.rotate((moved * Math.PI) / 2 + (1 - come) * 0.5 + go * 0.3);
    const holes = () => {
      g.beginPath();
      g.rect(-half, -half, half * 2, half * 2);
      for (const [x, y] of windows) {
        const [left, top] = [(x - (cells - 1) / 2) * cell - cell * 0.44, (y - (cells - 1) / 2) * cell - cell * 0.44];
        // The other way around, which makes it a hole.
        g.moveTo(left, top);
        g.lineTo(left, top + cell * 0.88);
        g.lineTo(left + cell * 0.88, top + cell * 0.88);
        g.lineTo(left + cell * 0.88, top);
        g.closePath();
      }
    };
    g.save();
    g.translate(5, 9);
    holes();
    g.fillStyle = fade(tones.dark, 0.3);
    g.fill();
    g.restore();
    holes();
    g.fillStyle = mix(scene.theme.colors.files[file.group % colors.files.length] as string, tones.ink, 0.42);
    g.fill();
    g.lineWidth = 2;
    g.strokeStyle = fade(tones.paper, 0.35);
    g.stroke();
    pin(g, { x: 0, y: 0 }, 9 * pop(come), colors.agent, tones.dark);
    g.restore();
    counted(g, shot, file, { x: center.x, y: center.y + wide / 2 + 20 });
  },
});

/** Signs in invisible ink: a flame-warm light moves over an empty sheet, and line after line comes out of the paper. */
export const developed = defineAnimation<"edit">({
  id: "casefile/developed",
  handles: "edit",
  abstract: true,
  draw(g, shot) {
    const { visits, data, p, out, scene, theme, rng } = shot;
    const file = visits[0]?.file;
    if (!file) return;
    const tones = tonesOf(scene);
    const { colors } = theme;
    const rows = clamp(Math.round(2 + Math.sqrt(data.added) * 0.7), 3, 7);
    const [w, h] = [430, rows * 46 + 56];
    const center = inView(scene, middle(file.view), w, h);
    const box = { x: center.x - w / 2, y: center.y - h / 2, w, h };
    const show = easeOut(part(p, 0, 0.12)) * (1 - easeInOut(part(p, 0.92, 1))) * (1 - out);
    const words = Array.from({ length: rows }, () => ({ key: Math.floor(rng() * 10000), long: 0.5 + 0.5 * rng(), gone: rng() }));
    if (show <= 0) return;
    g.save();
    g.globalAlpha *= show;
    sheet(g, scene, box, { key: 640, lift: 18, color: tones.leaf });
    const warm = part(p, 0.12, 0.82) * rows;
    for (const [row, { key, long, gone }] of words.entries()) {
      const count = Math.round(((w - 60) / 27) * long);
      const y = box.y + 28 + (row + 0.5) * 46;
      // Removed lines turn up first, and burn away.
      const isOld = data.removed > 0 && row < Math.min(2, rows - 2) && gone < 0.8;
      for (let sign = 0; sign < count; sign++) {
        const k = part(warm - row, (sign / count) * 0.8, (sign / count) * 0.8 + 0.35);
        if (k <= 0) continue;
        const burnt = isOld ? part(warm - row, 1, 1.9) : 0;
        const color = mix(onPaper(theme, isOld ? colors.bad : colors.good), mix(colors.files[0] as string, tones.ink, 0.35), 1 - k);
        glyph(g, { x: box.x + 42 + sign * 27, y }, 28, key + sign * 13, fade(color, k * (1 - burnt)));
      }
    }
    const row = Math.min(rows - 1, Math.floor(warm));
    const at = { x: box.x + 42 + (w - 84) * easeInOut(part(warm - row, 0, 0.95)) * (words[row]?.long ?? 1), y: box.y + 40 + (row + 0.5) * 46 };
    const far = 120;
    const light = g.createRadialGradient(at.x, at.y, 0, at.x, at.y, far);
    const strength = 0.5 * part(p, 0.1, 0.2) * (1 - part(p, 0.8, 0.9));
    light.addColorStop(0, fade(mix(colors.files[0] as string, "#ffffff", 0.3), strength));
    light.addColorStop(1, fade(colors.files[0] as string, 0));
    g.fillStyle = light;
    g.beginPath();
    g.rect(box.x, box.y, box.w, box.h);
    g.clip();
    g.fillRect(at.x - far, at.y - far, far * 2, far * 2);
    g.restore();
    counted(g, shot, file, { x: center.x, y: center.y + h / 2 + 20 });
  },
});
