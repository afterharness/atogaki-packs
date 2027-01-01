import { clamp, defineAnimation, easeInOut, easeOut, fade, glyph, measure, mix, part, pulse, rounded, safeArea, safeBottom, write, type Brush, type Point, type Scene } from "@atogaki/stage";
import { disc, line, paint, plate } from "./hardware.js";
import { ownColor, songOf } from "./kit.js";

/** Prompts: what the session is about is heard before any tape runs. */

/** Whether this is the prompt that the film begins with. It is there from the first frame, which is the cover of the film. */
const isOpening = ({ steps, t }: Scene): boolean => steps[0]?.step.action === "prompt" && t < steps[0].end + 0.4;

/** Dims the tracks, so that the words of a prompt are all there is to look at. */
function curtain(g: Brush, scene: Scene, alpha: number): void {
  const { width, height } = scene.frame;
  g.fillStyle = fade(scene.theme.colors.panel, 0.84 * alpha);
  g.fillRect(0, 0, width, songOf(scene)?.desk.deck ?? height);
}

interface Word {
  text: string;
  x: number;
  y: number;
  w: number;
  row: number;
}

/** Sets a text in the middle of the frame, as large as it fits, and returns every word with its place. */
function set(g: Brush, scene: Scene, text: string, pad: number, lead: number): { words: Word[]; size: number; rows: number } {
  const { width, height, safe } = scene.frame;
  const wide = width > height;
  const bottom = safeBottom(scene.frame, 0);
  const room = { w: Math.min(safe.w, width * (wide ? 0.76 : 0.86)), h: (bottom - scene.inset) * (wide ? 0.58 : 0.62) };
  const font = scene.theme.fonts.display;
  const style = (size: number) => ({ size, weight: 800 as const, font, color: scene.theme.colors.onPanel });
  let size = wide ? 88 : 72;
  let lines: string[][] = [];
  let widths: number[] = [];
  const parts = text.split(/\s+/).filter(Boolean);
  const wordWidth = (word: string) => measure(g, scene, word, style(size)) + pad * size;
  const wrap = (most: number): string[][] => {
    const rows: string[][] = [[]];
    let used = 0;
    for (const [index, word] of parts.entries()) {
      const w = widths[index] as number;
      if (used > 0 && used + w > most) {
        rows.push([]);
        used = 0;
      }
      (rows.at(-1) as string[]).push(word);
      used += w + size * 0.28;
    }
    return rows;
  };
  for (; size > 26; size -= 2) {
    widths = parts.map(wordWidth);
    lines = wrap(room.w);
    if (lines.length * size * lead <= room.h && Math.max(0, ...widths) <= room.w) break;
  }
  // As narrow as it gets with that many lines, so that no word is left alone on the last one.
  widths = parts.map(wordWidth);
  const longest = Math.max(0, ...widths);
  for (let most = room.w; most >= longest; most -= room.w * 0.03) {
    const rows = wrap(most);
    if (rows.length > lines.length) break;
    lines = rows;
  }
  const gap = size * 0.28;
  const middle = scene.inset + (bottom - scene.inset) * 0.43;
  const words = lines.flatMap((row, index) => {
    const long = row.reduce((sum, word) => sum + wordWidth(word) + gap, -gap);
    let x = (width - long) / 2;
    return row.map((word) => {
      const w = wordWidth(word);
      const at = { text: word, x, y: middle + (index - (lines.length - 1) / 2) * size * lead, w, row: index };
      x += w + gap;
      return at;
    });
  });
  return { words, size, rows: lines.length };
}

/** The prompt as the words of the song: a ball hops along, and every word it lands on is sung. */
export const lyrics = defineAnimation<"prompt">({
  id: "mixdown/lyrics",
  handles: "prompt",
  draw(g, { data, p, out, scene, theme }) {
    const { colors, fonts } = theme;
    const alpha = 1 - easeInOut(out);
    const shown = isOpening(scene) ? 1 : easeOut(p / 0.08);
    curtain(g, scene, alpha * shown);
    const { words, size } = set(g, scene, data.text, 0, 1.86);
    // The ball can only hop so often. In a long text it skips words, which light up all the same as it passes.
    const skip = Math.max(1, Math.ceil(words.length / 18));
    const hops = words.flatMap((word, index) => (index % skip === 0 || index === words.length - 1 ? [{ index, word }] : []));
    const k = part(p, 0.06, 0.74) * (hops.length - 1);
    const sung = hops.length < 2 ? (p > 0.3 ? 0 : -1) : (hops[Math.floor(k)]?.index ?? 0);
    const last = p > 0.74;
    g.save();
    g.globalAlpha *= alpha * shown;
    for (const [index, { text, x, y, w, row }] of words.entries()) {
      const lit = last ? 1 : index < sung ? 1 : index === sung ? easeOut((k % 1) * 3) : 0;
      const press = index === sung && !last ? 5 * pulse((k % 1) * 2.4) : 0;
      write(g, scene, text, x + w / 2, y + press, { size, weight: 800, font: fonts.display, align: "center", color: mix(mix(colors.panel, colors.mutedOnPanel, 0.72), colors.onPanel, lit), line: index });
      // How long the word is held, in the color of a track.
      const held = { x: x + 2, y: y + size * 0.56, w: w - 4, h: Math.max(4, size * 0.07) };
      plate(g, held, held.h / 2, fade(ownColor(scene, row), 0.25));
      const sounding = last || index < sung ? 1 : index === sung ? k % 1 : 0;
      if (sounding > 0) plate(g, { ...held, w: held.w * sounding }, held.h / 2, ownColor(scene, row));
    }
    const on = ({ word }: { word: Word }): Point => ({ x: word.x + word.w / 2, y: word.y - size * 0.72 });
    const [a, b] = [hops[Math.floor(k)] ?? (hops.at(-1) as (typeof hops)[number]), hops[Math.min(hops.length - 1, Math.floor(k) + 1)] as (typeof hops)[number]];
    const [from, to, step] = [on(a), on(b), k % 1];
    const lift = a.word.row === 0 ? Math.min(size, 26 + Math.abs(to.x - from.x) * 0.22) : size * 0.34;
    const ball = { x: from.x + (to.x - from.x) * step, y: from.y + (to.y - from.y) * easeInOut(step) - lift * 4 * step * (1 - step) };
    const gone = part(p, 0.8, 0.94);
    // It does not roll over the words on its way to the next line, but is gone for a moment.
    const away = a.word.row === b.word.row ? 0 : pulse(step);
    disc(g, { x: away > 0 && step > 0.5 ? to.x : away > 0 ? from.x : ball.x, y: away > 0 ? (step > 0.5 ? to.y : from.y) - lift * away : ball.y - 120 * gone * gone }, size * 0.14 * (1 - gone) * (1 - away), colors.agent);
    g.restore();
  },
});

/** The prompt cut into clips: a word each, in the colors of the tracks, which fill up as a playhead passes. */
export const cutting = defineAnimation<"prompt">({
  id: "mixdown/cutting",
  handles: "prompt",
  draw(g, { data, p, out, scene, theme, frame }) {
    const { colors, fonts } = theme;
    const alpha = 1 - easeInOut(out);
    const shown = isOpening(scene) ? 1 : easeOut(p / 0.08);
    curtain(g, scene, alpha * shown);
    const { words, size, rows } = set(g, scene, data.text, 0.62, 1.62);
    const order = words.map((word, index) => ({ ...word, index }));
    const total = words.reduce((sum, { w }) => sum + w, 0);
    const reached = part(p, 0.04, 0.72) * total;
    g.save();
    g.globalAlpha *= alpha * shown;
    const [left, right] = [Math.min(...words.map(({ x }) => x)) - 40, Math.max(...words.map(({ x, w }) => x + w)) + 40];
    for (let row = 0; row < rows; row++) {
      const y = (words.find((word) => word.row === row) as Word).y;
      line(g, [{ x: left, y: y + size * 0.81 }, { x: right, y: y + size * 0.81 }], 1.5, fade(scene.scenery.line, 0.35));
      if (row === 0) line(g, [{ x: left, y: y - size * 0.81 }, { x: right, y: y - size * 0.81 }], 1.5, fade(scene.scenery.line, 0.35));
    }
    let before = 0;
    let now: Point | null = null;
    const [leave, high] = [easeInOut(part(p, 0.86, 1)), size * 1.28];
    for (const { text, x, y, w, index, row } of order) {
      const k = clamp((reached - before) / w);
      before += w;
      const own = ownColor(scene, row * 3 + index);
      // Clips that are done move apart a little, as if they were dragged to their tracks.
      const box = { x: x - (frame.width / 2 - x - w / 2) * 0.05 * leave, y: y - high / 2, w, h: high };
      rounded(g, box, 9);
      g.fillStyle = mix(colors.panel, own, 0.16);
      g.fill();
      g.lineWidth = 2;
      g.strokeStyle = fade(own, 0.75);
      g.stroke();
      g.save();
      g.beginPath();
      g.rect(box.x, box.y, box.w * k, box.h);
      g.clip();
      plate(g, box, 9, own);
      g.restore();
      write(g, scene, text, box.x + w / 2, y + 1, { size, weight: 800, font: fonts.display, align: "center", color: own, line: index });
      if (k > 0) {
        g.save();
        g.beginPath();
        g.rect(box.x, box.y, box.w * k, box.h);
        g.clip();
        write(g, scene, text, box.x + w / 2, y + 1, { size, weight: 800, font: fonts.display, align: "center", color: colors.panel, line: index });
        g.restore();
      }
      if (k > 0 && k < 1) now = { x: box.x + w * k, y };
    }
    if (now) plate(g, { x: now.x - 2, y: now.y - size * 0.95, w: 4, h: size * 1.9 }, 2, colors.agent);
    g.restore();
  },
});

/** Keys of a piano from the left edge: which of twelve are black. */
const BLACK = [1, 3, 6, 8, 10];

/** The prompt as notes on a piano roll, with the signs of its hidden words in them. They sound as the line gets to them. */
export const pianoRoll = defineAnimation<"prompt">({
  id: "mixdown/piano-roll",
  handles: "prompt",
  abstract: true,
  draw(g, { p, out, scene, theme, frame, rng }) {
    const { colors } = theme;
    const { dark, metal } = paint(scene);
    const alpha = 1 - easeInOut(out);
    const shown = isOpening(scene) ? 1 : easeOut(p / 0.08);
    curtain(g, scene, alpha * shown);
    const wide = frame.width > frame.height;
    const area = wide ? { x: 190, y: scene.inset + 110, w: 1540, h: 700 } : { ...safeArea(frame, 90), y: scene.inset + 110, h: 700 };
    const high = Math.min(area.h, (safeBottom(frame, 0) - scene.inset) * 0.66);
    const keys = 16;
    const each = high / keys;
    const board = 92;
    const swept = part(p, 0.05, 0.9);
    const head = area.x + board + (area.w - board) * swept;
    g.save();
    g.globalAlpha *= alpha * shown;
    plate(g, { x: area.x - 10, y: area.y - 10, w: area.w + 20, h: high + 20 }, 12, colors.panel);
    const sounding = new Set<number>();
    const notes = Array.from({ length: wide ? 30 : 24 }, (_, index) => {
      const [low, long, key] = [rng(), rng(), Math.floor(rng() * 1000)];
      const columns = wide ? 30 : 24;
      // A tune that goes up and down in waves, with leaps here and there.
      const row = clamp(Math.round(keys * (0.5 + 0.3 * Math.sin(index * 0.55) + 0.34 * (low - 0.5))), 0, keys - 1);
      const x = area.x + board + 8 + ((area.w - board - 20) * index) / columns;
      const w = ((area.w - board - 20) / columns) * (long > 0.7 ? 1.9 : long > 0.35 ? 1 : 0.94) - 4;
      if (head >= x && head <= x + w) sounding.add(row);
      return { row, x, w: Math.min(w, area.x + area.w - x - 6), key, index };
    });
    for (let row = 0; row < keys; row++) {
      const y = area.y + row * each;
      const black = BLACK.includes((keys - 1 - row) % 12);
      g.fillStyle = fade(scene.scenery.line, black ? 0.05 : 0.13);
      g.fillRect(area.x + board, y + 1, area.w - board, each - 2);
      const pressed = sounding.has(row);
      plate(g, { x: area.x, y: y + 1, w: board * (black ? 0.62 : 0.94) - (pressed ? 3 : 0), h: each - 2 }, 3, pressed ? colors.agent : black ? mix(dark, metal, 0.25) : mix(colors.onPanel, metal, 0.35));
    }
    for (const { row, x, w, key, index } of notes) {
      const y = area.y + row * each;
      const played = clamp((head - x) / w);
      const now = played > 0 && played < 1;
      const own = ownColor(scene, Math.floor(index / 4));
      const box = { x, y: y + 2 - (now ? 2 : 0), w, h: each - 4 + (now ? 4 : 0) };
      plate(g, box, 5, mix(colors.panel, own, 0.34));
      g.save();
      g.beginPath();
      g.rect(x, box.y, w * played, box.h);
      g.clip();
      plate(g, box, 5, own);
      g.restore();
      const signs = Math.max(1, Math.floor(w / (each * 0.66)));
      for (let nth = 0; nth < signs; nth++) glyph(g, { x: x + ((nth + 0.5) / signs) * w, y: y + each / 2 }, each * 0.62, key + nth * 7, played > (nth + 0.5) / signs ? colors.panel : mix(own, colors.onPanel, 0.3));
    }
    plate(g, { x: head - 1.5, y: area.y - 10, w: 3, h: high + 20 }, 1.5, colors.agent);
    g.restore();
  },
});
