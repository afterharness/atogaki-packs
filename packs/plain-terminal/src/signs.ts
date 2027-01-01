import type { Brush, Point } from "@atogaki/stage";

/**
 * The signs that stand in the margin and say what a line is about. They are
 * drawn and not typed: a font may lack them, and in abstract mode they are
 * what is left to read. All have the same height and the weight of the text.
 */
export type Sign = "prompt" | "run" | "search" | "edit" | "added" | "removed" | "web" | "commit" | "pass" | "fail" | "more";

/** Strokes from point to point. A sign is about one high, around its middle. */
const STROKES: Partial<Record<Sign, [number, number][][]>> = {
  prompt: [[[-0.26, -0.5], [0.26, 0], [-0.26, 0.5]]],
  search: [[[0.24, -0.58], [-0.24, 0.58]]],
  edit: [[[-0.36, -0.14], [0.36, -0.14]], [[0, -0.5], [0, 0.22]], [[-0.36, 0.5], [0.36, 0.5]]],
  added: [[[-0.4, 0], [0.4, 0]], [[0, -0.4], [0, 0.4]]],
  removed: [[[-0.4, 0], [0.4, 0]]],
  web: [[[-0.36, 0.36], [0.36, -0.36]], [[-0.2, -0.36], [0.36, -0.36], [0.36, 0.2]]],
  commit: [[[0, -0.62], [0, -0.26]], [[0, 0.26], [0, 0.62]]],
  pass: [[[-0.5, 0.06], [-0.14, 0.42], [0.52, -0.4]]],
  fail: [[[-0.44, -0.44], [0.44, 0.44]], [[0.44, -0.44], [-0.44, 0.44]]],
};

/** Thickness of all lines of a sign, as a share of the text size: that of the letters next to it. */
const WEIGHT = 0.092;

/**
 * Draws a sign around its middle.
 *
 * @param size that of the text it stands next to.
 * @param k how much of it has been drawn, for signs that are written stroke by stroke.
 */
export function sign(g: Brush, kind: Sign, { x, y }: Point, size: number, color: string, k = 1): void {
  if (k <= 0 || size <= 0) return;
  const high = size * 0.62;
  g.save();
  g.lineWidth = size * WEIGHT;
  g.lineCap = "butt";
  g.lineJoin = "miter";
  g.strokeStyle = color;
  g.fillStyle = color;
  if (kind === "more") {
    for (const at of [-0.42, 0, 0.42]) g.fillRect(x + at * high - size * 0.055, y - size * 0.055, size * 0.11, size * 0.11);
  } else if (kind === "run") {
    g.beginPath();
    g.moveTo(x + 0.36 * high, y - 0.27 * high);
    g.bezierCurveTo(x + 0.28 * high, y - 0.56 * high, x - 0.37 * high, y - 0.56 * high, x - 0.37 * high, y - 0.24 * high);
    g.bezierCurveTo(x - 0.37 * high, y + 0.08 * high, x + 0.39 * high, y - 0.08 * high, x + 0.39 * high, y + 0.24 * high);
    g.bezierCurveTo(x + 0.39 * high, y + 0.56 * high, x - 0.32 * high, y + 0.56 * high, x - 0.39 * high, y + 0.25 * high);
    g.moveTo(x, y - 0.72 * high);
    g.lineTo(x, y + 0.72 * high);
    g.stroke();
  } else {
    const strokes = STROKES[kind] ?? [];
    const lengths = strokes.map((stroke) => stroke.slice(1).reduce((sum, [px, py], at) => sum + Math.hypot(px - (stroke[at]?.[0] ?? 0), py - (stroke[at]?.[1] ?? 0)), 0));
    let left = k * lengths.reduce((sum, length) => sum + length, 0);
    g.beginPath();
    for (const stroke of strokes) {
      const [first, ...rest] = stroke;
      if (!first || left <= 0) break;
      g.moveTo(x + first[0] * high, y + first[1] * high);
      let [fromX, fromY] = first;
      for (const [toX, toY] of rest) {
        const length = Math.hypot(toX - fromX, toY - fromY);
        const share = Math.min(1, left / length);
        if (share <= 0) break;
        g.lineTo(x + (fromX + (toX - fromX) * share) * high, y + (fromY + (toY - fromY) * share) * high);
        left -= length;
        [fromX, fromY] = [toX, toY];
      }
    }
    g.stroke();
    if (kind === "commit") {
      g.beginPath();
      g.arc(x, y, high * 0.27, 0, Math.PI * 2);
      g.stroke();
    }
  }
  g.restore();
}

/**
 * The sign of a file: a small block, which is the cursor in small. It is an
 * outline while nobody knows the file, fills from below as it is read, and
 * stays solid afterwards.
 */
export function block(g: Brush, { x, y }: Point, size: number, color: string, filled: number): void {
  const [w, h] = [size * 0.3, size * 0.4];
  const line = Math.max(1.5, size * 0.06);
  g.strokeStyle = color;
  g.lineWidth = line;
  if (filled < 1) g.strokeRect(x - w / 2 + line / 2, y - h / 2 + line / 2, w - line, h - line);
  g.fillStyle = color;
  if (filled > 0) g.fillRect(x - w / 2, y + h / 2 - h * filled, w, h * filled);
}

/** A straight line between two points at the same height. */
export function rule(g: Brush, from: number, to: number, y: number, thick: number, color: string): void {
  if (to <= from) return;
  g.fillStyle = color;
  g.fillRect(from, Math.round(y - thick / 2), to - from, thick);
}
