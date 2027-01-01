import { clamp, defineAnimation, easeInOut, easeOut, fade, mix, part, pulse, safeBottom, tag, write, type Brush, type Point, type Shot } from "@atogaki/stage";
import { CHAR, fold, gridOf, shades } from "./grid.js";
import { groundOf, homeLine, onScreen, scriptOf } from "./kit.js";
import { rule, sign } from "./signs.js";
import { typed } from "./transcript.js";

/** When the large prompt has been read, and when it has settled in the transcript. */
const SETTLE = { from: 0.64, to: 0.79 };

/** A word, or a part of one, that stays together on its way from the large setting to the small one. */
interface Piece {
  text: string;
  /** How many letters come before it. */
  before: number;
  /** Its place in both settings, as line and column. */
  large: { line: number; col: number };
  small: { line: number; col: number };
}

/** The letters of a text that is broken into lines, without the spaces. */
const letters = (lines: string[]) => lines.flatMap((text, line) => [...text].flatMap((letter, col) => (letter === " " ? [] : [{ letter, line, col }])));

/** Cuts a text into pieces that are in one line in both of two settings. */
export function piecesOf(large: string[], small: string[]): Piece[] {
  const to = letters(small);
  const pieces: Piece[] = [];
  for (const [index, { letter, line, col }] of letters(large).entries()) {
    const end = to[index];
    const last = pieces.at(-1);
    if (!end) break;
    const long = last?.text.length ?? 0;
    if (last && last.large.line === line && last.large.col + long === col && last.small.line === end.line && last.small.col + long === end.col) last.text += letter;
    else pieces.push({ text: letter, before: index, large: { line, col }, small: { line: end.line, col: end.col } });
  }
  return pieces;
}

/** A prompt in both settings, and the way from one to the other. */
function setting({ data, scene, frame, step, agent }: Shot<"prompt">) {
  const grid = gridOf(frame);
  const wide = grid.right - grid.left;
  let size = Math.round(grid.size * 2.7);
  let lines = fold(data.text, Math.floor(wide / (size * CHAR)));
  while (size > grid.size && (lines.length * size * 1.32 > frame.safe.h * 0.56 || lines.some((line) => line.length * size * CHAR > wide))) {
    size -= 2;
    lines = fold(data.text, Math.floor(wide / (size * CHAR)));
  }
  const row = size * 1.32;
  const top = Math.max(grid.top, frame.height * 0.43 - (lines.length * row) / 2);
  const home = homeLine(scene, step);
  const small = home?.block?.head ?? fold(data.text, grid.cols);
  const first = home ? { x: home.left, y: home.y - (small.length - 1) * grid.row } : agent;
  /** The left end of a place, `k` of the way from the large setting to the small one. */
  const at = (place: Pick<Piece, "large" | "small">, k: number): Point & { size: number } => {
    const now = size * (grid.size / size) ** k;
    const from = { x: grid.left + place.large.col * size * CHAR, y: top + (place.large.line + 0.5) * row };
    const to = { x: first.x + place.small.col * grid.size * CHAR, y: first.y + place.small.line * grid.row };
    return { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k, size: now };
  };
  return { grid, home, at, pieces: piecesOf(lines, small) };
}

/**
 * Draws a prompt that is typed in large letters and then settles as the first
 * lines of the page. The transcript has printed it there already, so it is
 * covered until then.
 *
 * @param put draws one piece of it at a place, as far as it has been typed.
 */
function perform(g: Brush, shot: Shot<"prompt">, put: (piece: Piece, at: Point & { size: number }, shown: number, nth: number) => void): void {
  const { scene, p, out, theme, data, frame } = shot;
  const { grid, home, at, pieces } = setting(shot);
  if (home && p >= SETTLE.to) return;
  const gone = home ? 0 : Math.max(out, part(p, SETTLE.from, SETTLE.to));
  const ground = groundOf(scene);
  if (home) {
    const top = home.y - (home.block?.head.length ?? 1) * grid.row;
    g.fillStyle = ground;
    g.fillRect(0, top, frame.width, frame.height - top);
  } else {
    g.fillStyle = fade(ground, 0.9 * part(p, 0, 0.08) * (1 - gone));
    g.fillRect(0, 0, frame.width, frame.height);
  }
  const way = (share: number) => easeInOut(part(p, SETTLE.from + 0.03 * share, SETTLE.to - 0.03 * (1 - share)));
  const total = pieces.reduce((sum, { text }) => sum + text.length, 0);
  const shown = typed("prompt", p) * total;
  g.globalAlpha *= 1 - gone;
  for (const [nth, piece] of pieces.entries()) {
    const count = Math.round(clamp(shown - piece.before, 0, piece.text.length));
    if (count === 0) continue;
    // Words cross on their way, so they are fainter until they are in place.
    const k = way(nth / pieces.length);
    g.save();
    g.globalAlpha *= 1 - 0.7 * pulse(k);
    put(piece, at(piece, k), count, nth);
    g.restore();
  }
  const start = at({ large: { line: 0, col: 0 }, small: { line: 0, col: 0 } }, way(0));
  const grown = easeOut(part(p, 0, 0.05));
  sign(g, data.commit ? "commit" : "prompt", { x: start.x - Math.max(grid.left - grid.sign, start.size * 0.74), y: start.y }, start.size, theme.colors.agent, grown);
  // The cursor starts as a thin line and opens up to a block, then writes.
  const last = pieces.findLast(({ before }) => before < shown) ?? pieces[0];
  if (!last) return;
  const k = way(1);
  const place = at(last, k);
  const far = clamp(shown - last.before, 0, last.text.length);
  const resting = home && home.script ? onScreen(scene, home.script.agent("main", scene.t)) : undefined;
  const width = place.size * CHAR * (0.12 + 0.88 * grown);
  const x = place.x + far * place.size * CHAR;
  const rest = resting ? part(p, SETTLE.to - 0.05, SETTLE.to) : 0;
  const typing = shown < total || p > SETTLE.from;
  const lit = typing ? 1 : 0.3 + 0.7 * easeInOut(Math.abs(((shot.age * 1.8) % 2) - 1) * 2 - 0.5);
  g.fillStyle = fade(theme.colors.agent, lit);
  g.fillRect(x + ((resting?.x ?? x) - (place.size * CHAR) / 2 - x) * rest, place.y + ((resting?.y ?? place.y) - place.y) * rest - place.size * 0.61, width, place.size * 1.22);
}

/** The prompt is typed as large as it fits. When it has been read, its words move up and become the first lines of the transcript. */
export const headline = defineAnimation<"prompt">({
  id: "plain-terminal/headline",
  handles: "prompt",
  abstract: false,
  draw(g, shot) {
    const { scene } = shot;
    const { text: color } = shades(scene);
    perform(g, shot, ({ text }, { x, y, size }, shown) => write(g, scene, text.slice(0, shown), x, y, { size, weight: 800, color }));
  },
});

/** A hidden prompt is blacked out at first: a solid bar for every word. The cursor comes back and turns one after another into signs. */
export const redacted = defineAnimation<"prompt">({
  id: "plain-terminal/redacted",
  handles: "prompt",
  abstract: true,
  draw(g, shot) {
    const { scene, p } = shot;
    const { text: color, ground } = shades(scene);
    const { pieces } = setting(shot);
    perform(g, shot, ({ text }, { x, y, size }, shown, nth) => {
      const open = easeInOut(part(p, 0.3 + (0.26 * nth) / pieces.length, 0.38 + (0.26 * nth) / pieces.length));
      const wide = shown * size * CHAR - size * 0.08;
      if (open > 0) write(g, scene, text.slice(0, shown), x, y, { size, weight: 800, color, line: nth });
      if (open >= 1) return;
      g.fillStyle = ground;
      g.fillRect(x + wide * open, y - size * 0.6, wide * (1 - open) + size * 0.1, size * 1.2);
      g.fillStyle = color;
      g.fillRect(x + wide * open, y - size * 0.36, wide * (1 - open), size * 0.72);
    });
  },
});

/** The lines of a tree are drawn from the cursor to every job that it starts. */
export const branch = defineAnimation<"spawn">({
  id: "plain-terminal/branch",
  handles: "spawn",
  draw(g, { data, p, out, scene, theme, agent, frame, step }) {
    const script = scriptOf(scene);
    const block = script?.blockOf(step);
    const grid = gridOf(frame);
    const count = data.agents.length;
    const color = fade(theme.colors.agent, 1 - out);
    const thick = Math.round(grid.size * 0.09);
    const ends = data.agents.map(({ id, name }, nth) => {
      const job = script?.jobs.get(id);
      if (script && job) return { ...onScreen(scene, { x: grid.sign - grid.size * 0.42, y: script.jobY(job, scene.t) + job.team.row / 2 }), name: "" };
      if (script && block) return { ...onScreen(scene, { x: grid.sign - grid.size * 0.42, y: block.y + (nth + 0.5) * grid.row }), name: "" };
      const high = Math.min(64, (frame.height * 0.62) / count);
      return { x: clamp(agent.x + 90, 60, frame.width - 420), y: clamp(agent.y, 120, safeBottom(frame, 0) - 120 - high * count) + (nth + 1) * high, name };
    });
    const first = ends[0];
    if (!first) return;
    const trunk = script ? onScreen(scene, { x: grid.sign - grid.size * 0.94, y: 0 }).x : agent.x;
    const top = script ? first.y - grid.row * 0.85 : agent.y;
    for (const [nth, { x, y, name }] of ends.entries()) {
      const from = 0.04 + (0.42 * nth) / count;
      const down = easeInOut(part(p, from, from + 0.1));
      const before = nth === 0 ? top : (ends[nth - 1]?.y ?? top);
      if (down <= 0) continue;
      g.fillStyle = color;
      g.fillRect(Math.round(trunk - thick / 2), before, thick, (y - before) * down);
      rule(g, trunk - thick / 2, trunk + (x - trunk) * easeOut(part(p, from + 0.07, from + 0.16)), y, thick, color);
      if (name) tag(g, scene, name, { x: x + 20 + name.length * 24 * 0.3 + 14, y }, { size: 24, anchor: "center", alpha: part(p, from + 0.1, from + 0.2) * (1 - out) });
    }
  },
});

/** The bill is closed: one line above the numbers, and two below them. */
export const ledger = defineAnimation<"end">({
  id: "plain-terminal/ledger",
  handles: "end",
  draw(g, { data, p, scene, step, frame, theme }) {
    const script = scriptOf(scene);
    const block = script?.blockOf(step);
    const grid = gridOf(frame);
    const { text } = shades(scene);
    const color = data.ok ? text : mix(text, theme.colors.bad, 0.85);
    const [left, right] = [grid.left, grid.right];
    if (block) {
      const { y } = onScreen(scene, { x: 0, y: block.y });
      rule(g, left, left + (right - left) * easeInOut(part(p, 0, 0.26)), y - grid.row * 0.2, 3, color);
      for (const [nth, low] of [0.3, 0.45].entries()) rule(g, left, left + (right - left) * easeInOut(part(p, 0.32 + nth * 0.07, 0.56 + nth * 0.07)), y + block.h + grid.row * low, 3, color);
      return;
    }
    const sum = [data.files, data.added ? `+${data.added.toLocaleString("en-US")}` : "", data.removed ? `−${data.removed.toLocaleString("en-US")}` : ""].filter(Boolean).join("  ");
    const y = safeBottom(frame, 46);
    tag(g, scene, sum, { x: frame.width / 2, y: y - 24 }, { size: 36, anchor: "center", alpha: part(p, 0.2, 0.34), color: data.ok ? theme.colors.onPanel : theme.colors.bad });
  },
});
