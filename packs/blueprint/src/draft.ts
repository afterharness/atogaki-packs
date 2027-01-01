import { clamp, contrast, defineAnimation, easeInOut, easeOut, fade, glow, glyph, keepInside, middle, mix, part, safeBottom, shortName, tag, typeOnly, write, type Box, type Brush, type FileState, type Point, type Rng, type Shot, type Theme } from "@atogaki/stage";
import { cloud, dimension, pen } from "./marks.js";

/**
 * Animations for abstract mode, where the text is hidden. The sheet is not
 * read but drawn: circles, measures, and lettering in a script of its own.
 */

/** The theme's colors that stand out from a dark sheet. */
const inks = ({ colors }: Theme): string[] => [colors.agent, colors.look, ...colors.files].filter((color) => contrast(colors.panel, color) >= 4.5);

/** `.ts  +64 −2`, counted up to `k`. */
const measured = (file: FileState, { added, removed }: { added: number; removed: number }, k: number) =>
  `${typeOnly(shortName(file.path))}  +${Math.ceil(added * k).toLocaleString("en-US")}${removed ? ` −${Math.ceil(removed * k).toLocaleString("en-US")}` : ""}`;

/**
 * A figure of circles, spokes, and lettered rings, as far as it is drawn at
 * `k`. The rings turn against each other. `fold` runs to 1 as it closes up.
 */
function figure(g: Brush, theme: Theme, rng: Rng, center: Point, radius: number, k: number, t: number, fold: number): void {
  const { colors } = theme;
  const palette = inks(theme);
  const size = radius * (1 - 0.94 * fold);
  const strength = 1 - part(fold, 0.8, 1);
  const line = Math.max(1.6, radius / 130);
  g.save();
  g.translate(center.x, center.y);
  g.rotate(fold * 2.4);
  for (const [index, share] of [1, 0.96, 0.74, 0.7, 0.46, 0.2].entries()) {
    const at = share * size;
    g.beginPath();
    g.arc(0, 0, at, index * 1.1, index * 1.1 + Math.PI * 2);
    pen(g, at * Math.PI * 2, part(k, index * 0.07, 0.32 + index * 0.09), index % 2 ? line : line * 2, fade(index % 3 === 0 ? colors.agent : colors.onPanel, strength * (index % 2 ? 0.6 : 0.95)));
  }
  // Two squares and a triangle inside them, each in one stroke.
  for (const [corners, share, turn, from] of [[4, 0.7, 0.05, 0.2], [4, 0.7, 0.05 + Math.PI / 4, 0.3], [3, 0.46, -0.1, 0.4], [3, 0.46, -0.1 + Math.PI, 0.48]] as const) {
    g.beginPath();
    for (let corner = 0; corner <= corners; corner++) {
      const angle = turn + t * 0.16 * (corners === 3 ? -1.6 : 1) + (corner / corners) * Math.PI * 2;
      const at = { x: Math.cos(angle) * share * size, y: Math.sin(angle) * share * size };
      corner === 0 ? g.moveTo(at.x, at.y) : g.lineTo(at.x, at.y);
    }
    pen(g, 2 * corners * Math.sin(Math.PI / corners) * share * size, part(k, from, from + 0.34), line, fade(corners === 3 ? colors.look : colors.onPanel, 0.75 * strength));
  }
  g.beginPath();
  for (let tick = 0; tick < 120; tick++) {
    if (tick / 120 > part(k, 0.12, 0.6)) break;
    const [angle, long] = [(tick / 120) * Math.PI * 2, tick % 10 === 0 ? 0.075 : tick % 5 === 0 ? 0.045 : 0.022];
    g.moveTo(Math.cos(angle) * size, Math.sin(angle) * size);
    g.lineTo(Math.cos(angle) * size * (1 + long), Math.sin(angle) * size * (1 + long));
  }
  g.lineWidth = line;
  g.strokeStyle = fade(colors.onPanel, 0.8 * strength);
  g.stroke();
  for (const [share, count, high, way, from] of [[0.85, 44, 0.115, 1, 0], [0.585, 30, 0.115, -1.5, 0.22], [0.33, 16, 0.12, 2.2, 0.42]] as const) {
    let ink = 0;
    let word = 0;
    for (let index = 0; index < count; index++) {
      const key = Math.floor(rng() * 10000);
      if (word-- <= 0) {
        [word, ink] = [2 + (key % 6), ink + 1 + (key % 3)];
        continue;
      }
      const drawn = part(k, from + (index / count) * 0.42 - 0.12, from + (index / count) * 0.42 - 0.04);
      if (drawn <= 0) continue;
      const angle = (index / count) * Math.PI * 2 - Math.PI / 2 + t * 0.12 * way;
      g.save();
      g.translate(Math.cos(angle) * share * size, Math.sin(angle) * share * size);
      g.rotate(angle + Math.PI / 2);
      glyph(g, { x: 0, y: 0 }, high * size * (1.5 - 0.5 * easeOut(drawn)), key, fade(mix(palette[ink % palette.length] as string, "#ffffff", 1 - drawn), strength));
      g.restore();
    }
  }
  g.restore();
}

/**
 * The prompt as a figure that is drafted over the whole sheet, and then folds
 * up into the cursor. Later prompts are smaller, over the work.
 */
export const plot = defineAnimation<"prompt">({
  id: "blueprint/plot",
  handles: "prompt",
  abstract: true,
  draw(g, { p, out, age, scene, theme, frame, agent, rng }) {
    const { colors } = theme;
    const first = scene.t - age < 0.01;
    const radius = first ? Math.min(frame.height * 0.36, frame.width * 0.4) : 170;
    const home = first ? { x: frame.width / 2, y: frame.height * 0.43 } : { x: frame.width / 2, y: Math.max(scene.inset, 30) + radius * 1.1 };
    const fold = easeInOut(out);
    const center = { x: home.x + (agent.x - home.x) * fold, y: home.y + (agent.y - home.y) * fold };
    // Part of it is there from the first frame, which is the cover of the film.
    const k = first ? 0.34 + 0.66 * part(p, 0, 0.8) : part(p, 0, 0.7);
    if (first) {
      g.fillStyle = fade(colors.panel, 0.6 * (1 - out));
      g.fillRect(0, 0, frame.width, frame.height);
      // Lines through the middle of the figure, over the whole sheet.
      for (const [x, y, dx, dy] of [[0, center.y, 1, 0], [center.x, 0, 0, 1]] as const) {
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + dx * frame.width, y + dy * frame.height);
        pen(g, dx ? frame.width : frame.height, 0.4 + part(p, 0, 0.3), 1.5, fade(colors.agent, 0.5 * (1 - out)));
      }
    } else {
      g.beginPath();
      g.arc(center.x, center.y, radius * 1.1 * (1 - 0.94 * fold), 0, Math.PI * 2);
      g.fillStyle = fade(colors.panel, 0.86 * part(p, 0, 0.12) * (1 - part(fold, 0.7, 1)));
      g.fill();
    }
    glow(g, center, radius * (0.5 + 0.7 * part(p, 0.6, 1)), colors.agent, (0.2 + 0.4 * part(p, 0.6, 1)) * (1 - 0.4 * fold));
    figure(g, theme, rng, center, radius, k, scene.t, fold);
    glow(g, agent, 260, colors.agent, part(fold, 0.6, 0.9) * (1 - part(fold, 0.95, 1) * 0.5));
  },
});

/** Rows of lettering that fill a room, as far as they are written at `k`. Returns where the pen is. */
function letter(g: Brush, rng: Rng, { x, y, w, h }: Box, rows: number, size: number, k: number, colorOf: (row: number, at: number) => string): Point {
  const cell = size * 0.7;
  const step = Math.min(size * 1.55, (h - size * 0.6) / Math.max(1, rows));
  const most = Math.max(3, Math.floor((w - size) / cell));
  let tip = { x: x + size / 2, y: y + size };
  for (let row = 0; row < rows; row++) {
    const [indent, long] = [Math.floor(rng() * 3), Math.ceil(most * rng.between(0.35, 0.95))];
    const done = part(k * rows, row, row + 1) * long;
    let gap = 3 + Math.floor(rng() * 5);
    for (let index = 0; index < most; index++) {
      const key = Math.floor(rng() * 10000);
      const at = { x: x + size * 0.7 + (index + indent) * cell, y: y + size * 0.8 + (row + 0.2) * step };
      if (index >= long || index + indent >= most) continue;
      if (index < done) tip = at;
      if (gap-- <= 0) {
        gap = 2 + (key % 6);
        continue;
      }
      if (index < done) glyph(g, at, size * (1 + 0.5 * (1 - clamp(done - index))), key, colorOf(row, at.x));
    }
  }
  return tip;
}

/**
 * The room is measured out and lettered in, row by row, with lines that run
 * out over the sheet. The number on its measure is that of the changed lines.
 */
export const survey = defineAnimation<"edit">({
  id: "blueprint/survey",
  handles: "edit",
  abstract: true,
  draw(g, { visits, data, p, out, scene, theme, frame, rng }: Shot<"edit">) {
    const file = visits[0]?.file;
    if (!file) return;
    const { colors } = theme;
    const { view } = file;
    const alpha = 1 - out;
    const palette = inks(theme);
    // Lines along the sides of the room, over the whole sheet.
    const reach = easeOut(part(p, 0, 0.22));
    g.beginPath();
    for (const x of [view.x, view.x + view.w]) {
      g.moveTo(x, view.y - view.y * reach);
      g.lineTo(x, view.y + view.h + (frame.height - view.y - view.h) * reach);
    }
    for (const y of [view.y, view.y + view.h]) {
      g.moveTo(view.x - view.x * reach, y);
      g.lineTo(view.x + view.w + (frame.width - view.x - view.w) * reach, y);
    }
    g.setLineDash([16, 10]);
    g.lineWidth = 2;
    g.strokeStyle = fade(colors.good, 0.6 * alpha);
    g.stroke();
    g.setLineDash([]);

    const size = clamp(Math.min(view.w / 11, view.h / 5), 20, 44);
    const rows = clamp(Math.round(1.6 * Math.sqrt(data.added + data.removed)), 2, Math.max(2, Math.floor((view.h - size * 0.6) / (size * 1.35))));
    g.save();
    g.beginPath();
    g.rect(view.x, view.y, view.w, view.h);
    g.clip();
    g.fillStyle = fade(colors.panel, 0.86 * part(p, 0, 0.12) * alpha);
    g.fillRect(view.x, view.y, view.w, view.h);
    const struck = data.removed ? clamp(Math.round((rows * data.removed) / (data.added + data.removed)), 1, rows - 1) : 0;
    const tip = letter(g, rng, view, rows, size, part(p, 0.1, 0.78), (row) => fade(row < struck ? colors.bad : row % 3 ? colors.good : (palette[row % palette.length] as string), (row < struck ? 0.75 : 1) * alpha));
    g.restore();
    glow(g, tip, 100, colors.agent, part(p, 0.08, 0.14) * (1 - part(p, 0.78, 0.86)));
    g.lineWidth = 6;
    g.strokeStyle = fade(colors.good, alpha);
    g.strokeRect(view.x, view.y, view.w, view.h);
    glow(g, middle(view), Math.max(view.w, view.h) * 0.8, colors.good, 0.8 * part(p, 0.78, 0.84) * (1 - part(p + out, 0.84, 1.3)));

    // The measure goes below the room, or above it where a command could be in its way.
    const below = view.y + view.h + 260 < safeBottom(frame, 0);
    const y = below ? view.y + view.h + 44 : view.y - 44;
    dimension(g, { x: view.x, y }, { x: view.x + view.w, y }, easeOut(part(p, 0.05, 0.3)), fade(colors.agent, alpha));
    tag(g, scene, measured(file, data, easeInOut(part(p, 0.1, 0.78))), { x: middle(view).x, y }, { size: 44, anchor: "center", color: colors.good, alpha: part(p, 0.05, 0.18) * alpha });
  },
});

/**
 * The turning point: the room is marked as wrong in red, a compass swings
 * over it, and what the arc has passed is drawn anew.
 */
export const redraw = defineAnimation<"edit">({
  id: "blueprint/redraw",
  handles: "edit",
  spotlight: true,
  abstract: true,
  draw(g, { visits, data, p, out, scene, theme, frame, rng }: Shot<"edit">) {
    const file = visits[0]?.file;
    if (!file) return;
    const { colors } = theme;
    const alpha = 1 - out;
    const wide = frame.width > frame.height;
    // The room comes closer, as if the sheet were lifted from the table.
    const lift = easeInOut(part(p, 0.02, 0.2)) * (1 - easeInOut(out));
    const goal = { w: frame.width * (wide ? 0.5 : 0.78), h: frame.safe.h * (wide ? 0.56 : 0.48) };
    const target = { x: (frame.width - goal.w) / 2, y: Math.max(scene.inset, frame.height * 0.1) + 30, ...goal };
    const { view } = file;
    const box = { x: view.x + (target.x - view.x) * lift, y: view.y + (target.y - view.y) * lift, w: view.w + (target.w - view.w) * lift, h: view.h + (target.h - view.h) * lift };
    const swing = easeInOut(part(p, 0.32, 0.68));
    const edge = box.x + box.w * swing;
    g.fillStyle = fade(colors.panel, 0.62 * part(p, 0, 0.14) * alpha);
    g.fillRect(0, 0, frame.width, frame.height);
    glow(g, middle(box), box.w * 0.8, mix(colors.bad, colors.good, swing), 0.55 * alpha);
    g.save();
    g.beginPath();
    g.rect(box.x, box.y, box.w, box.h);
    g.clip();
    g.fillStyle = fade(colors.panel, 0.94 * alpha);
    g.fillRect(box.x, box.y, box.w, box.h);
    const size = clamp(box.w / 15, 14, 62);
    const rows = Math.max(2, Math.floor((box.h - size * 0.6) / (size * 1.5)));
    const palette = inks(theme);
    letter(g, rng, box, rows, size, 1, (row, at) => {
      const near = clamp(1 - Math.abs(at - edge) / (size * 2.5)) * part(p, 0.32, 0.36) * (1 - part(p, 0.68, 0.74));
      const color = at < edge ? (row % 2 ? colors.good : (palette[row % palette.length] as string)) : colors.bad;
      return fade(mix(color, "#ffffff", 0.85 * near), alpha * (at < edge ? 1 : 0.8));
    });
    g.restore();
    g.lineWidth = 6;
    g.strokeStyle = fade(mix(colors.bad, colors.good, part(swing, 0.4, 1)), alpha);
    g.strokeRect(box.x, box.y, box.w, box.h);

    const around = { x: box.x - 28, y: box.y - 28, w: box.w + 56, h: box.h + 56 };
    const length = cloud(g, around);
    pen(g, length, part(p, 0.12, 0.34) * (1 - part(p, 0.62, 0.72)), 7, fade(colors.bad, alpha * (1 - part(p, 0.62, 0.72))));

    if (swing > 0 && swing < 1) {
      // The arm of the compass, with its point above the room.
      const pivot = { x: box.x + box.w / 2, y: box.y - box.h * 0.35 };
      const far = { x: edge, y: box.y + box.h };
      g.beginPath();
      g.moveTo(pivot.x, pivot.y);
      g.lineTo(edge, box.y);
      g.lineTo(far.x, far.y);
      g.lineWidth = 6;
      g.strokeStyle = fade(colors.agent, alpha);
      g.stroke();
      g.beginPath();
      g.arc(pivot.x, pivot.y, 15, 0, Math.PI * 2);
      g.fillStyle = colors.agent;
      g.fill();
      for (let spot = 0; spot < 4; spot++) glow(g, { x: edge, y: box.y + (box.h * (spot + 0.5)) / 4 }, box.h * 0.22, colors.agent, 0.8);
    }

    // Done: ticks run out from all sides, and the number is lettered large.
    const done = part(p + out * 0.2, 0.68, 0.95);
    if (done > 0 && done < 1) {
      const center = middle(box);
      g.beginPath();
      for (let tick = 0; tick < 48; tick++) {
        const angle = (tick / 48) * Math.PI * 2;
        const from = 0.62 + 0.4 * easeOut(done);
        const to = from + 0.12 * (tick % 4 === 0 ? 1.8 : 1) * (1 - done);
        g.moveTo(center.x + Math.cos(angle) * box.w * from, center.y + Math.sin(angle) * box.w * 0.62 * from);
        g.lineTo(center.x + Math.cos(angle) * box.w * to, center.y + Math.sin(angle) * box.w * 0.62 * to);
      }
      g.lineWidth = 6;
      g.lineCap = "round";
      g.strokeStyle = fade(colors.good, (1 - done) * alpha);
      g.stroke();
    }
    const type = wide ? 64 : 52;
    const text = measured(file, data, 1);
    const plate = keepInside(scene, { x: (frame.width - text.length * type * 0.602 - 70) / 2, y: target.y + target.h + 62, w: text.length * type * 0.602 + 70, h: type * 1.6 });
    g.globalAlpha = part(p, 0.2, 0.32) * alpha;
    g.fillStyle = colors.panel;
    g.fillRect(plate.x, plate.y, plate.w, plate.h);
    g.lineWidth = 4;
    g.strokeStyle = colors.agent;
    g.strokeRect(plate.x, plate.y, plate.w, plate.h);
    write(g, scene, text, plate.x + plate.w / 2, plate.y + plate.h / 2 + 2, { size: type, weight: 800, color: colors.good, align: "center" });
  },
});
