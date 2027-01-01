import { clamp, contrast, defineAnimation, easeInOut, easeOut, fade, glyph, mix, part, pulse, rounded, type Box, type Shot, type Theme } from "@atogaki/stage";
import { disc, line, paint, plate } from "./hardware.js";
import { bench, ownColor, pop, solos } from "./kit.js";

/**
 * Edits for abstract mode, where the text is hidden: the change is written
 * down the ways that music is. How much is on them comes from the real counts.
 */

/** The theme's colors that stand out from a dark panel. */
const inks = ({ colors }: Theme): string[] => [colors.agent, colors.look, ...colors.files].filter((color) => contrast(colors.panel, color) >= 4.5);

/** How many marks stand for a number of lines. */
const amount = (lines: number, least: number, most: number): number => (lines === 0 ? 0 : clamp(Math.round(3.6 * Math.sqrt(lines)), least, most));

/** A machine with a row of keys for every sound. Added lines are keys that light up, removed ones go dark, and a light runs over them and plays what is there. */
export const sequencer = defineAnimation<"edit">({
  id: "mixdown/sequencer",
  handles: "edit",
  abstract: true,
  draw(g, shot) {
    const { visits, data, p, age, scene, theme, rng } = shot;
    const { picture, show } = bench(g, shot, 300);
    const file = visits[0]?.file;
    if (!picture || !file) return;
    const { colors } = theme;
    const { metal } = paint(scene);
    const [columns, rows] = [16, 6];
    const order = rng.shuffle(Array.from({ length: columns * rows }, (_, index) => index));
    // Keys on a beat are more likely to be used, which is what makes it look like a rhythm.
    const beat = (cell: number) => (((cell % columns) % 4 === 0 ? 0 : 1) + (Math.floor(cell / columns) % 2) * 0.5);
    const cells = [...order].sort((a, b) => beat(a) - beat(b) + (order.indexOf(a) - order.indexOf(b)) * 0.02);
    const [added, removed] = [amount(data.added, 4, 60), amount(data.removed, 2, 20)];
    const state = new Map<number, { op: "+" | "-"; nth: number }>();
    for (const [nth, cell] of cells.slice(0, added).entries()) state.set(cell, { op: "+", nth });
    for (const [nth, cell] of cells.slice(added, added + removed).entries()) state.set(cell, { op: "-", nth });
    plate(g, picture, 14, fade(colors.panel, 0.95 * show));
    g.save();
    g.globalAlpha *= show;
    const pad = 22;
    const lamps = 18;
    const [w, h] = [(picture.w - pad * 2) / columns, (picture.h - pad * 2 - lamps) / rows];
    const at = (age * 9) % columns;
    const own = ownColor(scene, file.group);
    for (let column = 0; column < columns; column++) {
      const near = clamp(1 - Math.abs(column + 0.5 - at));
      disc(g, { x: picture.x + pad + (column + 0.5) * w, y: picture.y + pad - 2 }, 4 + 2 * near, mix(mix(colors.panel, metal, column % 4 === 0 ? 0.8 : 0.4), colors.agent, near));
    }
    for (let cell = 0; cell < columns * rows; cell++) {
      const key = Math.floor(rng() * 10000);
      const [column, row] = [cell % columns, Math.floor(cell / columns)];
      const box: Box = { x: picture.x + pad + column * w + 3, y: picture.y + pad + lamps + row * h + 3, w: w - 6, h: h - 6 };
      const use = state.get(cell);
      const from = use ? (use.op === "+" ? 0.12 + (0.62 * use.nth) / Math.max(1, added) : 0.06 + (0.3 * use.nth) / Math.max(1, removed)) : 1;
      const k = use ? part(p, from, from + 0.07) : 0;
      const near = clamp(1 - Math.abs(column + 0.5 - at)) * 0.8;
      const lit = use?.op === "+" ? k : use ? 1 - k : 0;
      const color = use?.op === "-" ? colors.bad : mix(row % 2 ? own : colors.good, own, row / rows);
      plate(g, box, 6, mix(mix(colors.panel, metal, Math.floor(column / 4) % 2 ? 0.2 : 0.3), colors.agent, 0.16 * near));
      if (lit <= 0) continue;
      const grow = use?.op === "+" ? pop(k) : 1;
      const inset = { x: box.x + (box.w * (1 - grow)) / 2, y: box.y + (box.h * (1 - grow)) / 2, w: box.w * grow, h: box.h * grow };
      plate(g, inset, 6, fade(mix(color, "#ffffff", near * 0.6 + 0.5 * pulse(k)), use?.op === "-" ? lit : 1));
      glyph(g, { x: box.x + box.w / 2, y: box.y + box.h / 2 }, Math.min(box.w, box.h) * 0.74 * lit, key, fade(colors.panel, 0.85 * lit));
    }
    g.restore();
  },
});

/** Written down by hand: signs are the heads of notes, and they come in from left to right. What is removed is crossed out. */
export const score = defineAnimation<"edit">({
  id: "mixdown/score",
  handles: "edit",
  abstract: true,
  draw(g, shot) {
    const { visits, data, p, scene, theme, rng } = shot;
    const { picture, show } = bench(g, shot, 300);
    const file = visits[0]?.file;
    if (!picture || !file) return;
    const { colors } = theme;
    const ink = inks(theme);
    plate(g, picture, 14, fade(colors.panel, 0.95 * show));
    g.save();
    g.globalAlpha *= show;
    const staves = picture.h > 270 ? 3 : 2;
    const tall = (picture.h - 30) / staves;
    const gap = Math.min(13, tall / 8);
    const [left, right] = [picture.x + 30, picture.x + picture.w - 30];
    const drawn = easeOut(part(p, 0, 0.14));
    for (let staff = 0; staff < staves; staff++) {
      const y = picture.y + 15 + (staff + 0.5) * tall;
      for (let row = -2; row <= 2; row++) line(g, [{ x: left, y: y + row * gap }, { x: left + (right - left) * drawn, y: y + row * gap }], 1.5, fade(colors.mutedOnPanel, 0.4));
      for (let bar = 0; bar <= 4; bar++) {
        const x = left + ((right - left) * bar) / 4;
        if (drawn >= bar / 4) line(g, [{ x, y: y - 2 * gap }, { x, y: y + 2 * gap }], bar % 4 === 0 ? 3 : 1.5, fade(colors.mutedOnPanel, 0.5));
      }
    }
    const count = clamp(amount(data.added, 5, 42) + amount(data.removed, 2, 12), 6, 48);
    const crossed = Math.round((count * amount(data.removed, 2, 12)) / Math.max(1, amount(data.added, 5, 42) + amount(data.removed, 2, 12)));
    const each = Math.ceil(count / staves);
    let height = 0;
    const notes = Array.from({ length: count }, (_, index) => {
      const [step, key] = [rng(), Math.floor(rng() * 10000)];
      height = clamp(height + Math.round((step - 0.5) * 5), -4, 4);
      const staff = Math.floor(index / each);
      const y = picture.y + 15 + (staff + 0.5) * tall - (height * gap) / 2;
      return { x: left + 34 + ((right - left - 68) * (index % each)) / Math.max(1, each - 1), y, key, staff, index };
    });
    const reached = part(p, 0.1, 0.78) * count;
    for (const [index, note] of notes.entries()) {
      const k = clamp(reached - index);
      if (k <= 0) continue;
      const old = index % Math.max(1, Math.round(count / Math.max(1, crossed))) === 1 && crossed > 0;
      const color = old ? colors.bad : (ink[(note.key + note.staff) % ink.length] as string);
      const up = note.y > picture.y + 15 + (note.staff + 0.5) * tall ? -1 : 1;
      const stem = { x: note.x + 10 * -up, y: note.y + up * gap * 3.1 * k };
      line(g, [{ x: note.x + 10 * -up, y: note.y }, stem], 2.5, fade(color, 0.9));
      // Notes in pairs share a beam.
      const next = notes[index + 1];
      if (index % 2 === 0 && next && next.staff === note.staff && reached - index > 1) {
        const k2 = clamp(reached - index - 1);
        const upNext = next.y > picture.y + 15 + (next.staff + 0.5) * tall ? -1 : 1;
        if (up === upNext) line(g, [stem, { x: stem.x + (next.x + 10 * -up - stem.x) * k2, y: stem.y + (next.y + up * gap * 3.1 - stem.y) * k2 }], 6, fade(color, 0.9));
      }
      glyph(g, note, 34 * pop(k), note.key, color);
      if (old) {
        const gone = part(p, 0.3 + index * 0.01, 0.5 + index * 0.01);
        if (gone > 0) line(g, [{ x: note.x - 20, y: note.y + 12 }, { x: note.x - 20 + 40 * gone, y: note.y + 12 - 24 * gone }], 3.5, colors.bad);
      }
    }
    const pen = notes[Math.min(count - 1, Math.floor(reached))];
    if (pen && reached < count) plate(g, { x: pen.x + 22, y: picture.y + 15 + pen.staff * tall + 8, w: 3, h: tall - 16 }, 1.5, colors.agent);
    g.restore();
  },
});

/** The turning point: everything is off the beat and red, until it is pulled onto the grid, one after the other, and sounds together. */
export const quantize = defineAnimation<"edit">({
  id: "mixdown/quantize",
  handles: "edit",
  spotlight: true,
  abstract: true,
  draw(g, shot) {
    const { visits, data, p, out, scene, theme, rng } = shot;
    const file = visits[0]?.file;
    if (!file) return;
    solos(g, scene, [{ file, on: 1 }], easeOut(p / 0.12) * (1 - out));
    const { picture, show } = bench(g, shot, 340);
    if (!picture) return;
    const { colors } = theme;
    plate(g, picture, 14, fade(colors.panel, 0.96 * show));
    g.save();
    g.globalAlpha *= show;
    rounded(g, picture, 14);
    g.clip();
    const [columns, rows, pad] = [12, 7, 24];
    const [w, h] = [(picture.w - pad * 2) / columns, (picture.h - pad * 2) / rows];
    for (let column = 0; column <= columns; column++) {
      const x = picture.x + pad + column * w;
      const near = part(p, 0.3, 0.72) * (columns + 2) - 1 - column;
      const wave = Math.exp(-((near / 1.1) ** 2));
      line(g, [{ x, y: picture.y + pad }, { x, y: picture.y + picture.h - pad }], column % 4 === 0 ? 2 : 1.2, mix(mix(colors.panel, scene.scenery.line, column % 4 === 0 ? 0.6 : 0.35), colors.good, wave));
    }
    const count = clamp(10 + amount(data.added + data.removed, 2, 14), 12, 24);
    const pulled = part(p, 0.3, 0.72) * (columns + 2) - 1;
    const taken = new Set<number>();
    for (let index = 0; index < count; index++) {
      const [shift, tilt, pitch, long, key] = [rng() - 0.5, rng() - 0.5, rng(), rng(), Math.floor(rng() * 10000)];
      const column = Math.floor((index * columns) / count);
      const isLong = long > 0.6 && column < columns - 1;
      let row = clamp(Math.round(rows * (0.5 + 0.34 * Math.sin(index * 0.8)) + (pitch - 0.5) * 3 - 0.5), 0, rows - 1);
      // On the grid, no two of them may be in the same place.
      for (let tries = 0; tries < rows && (taken.has(row * columns + column) || (isLong && taken.has(row * columns + column + 1))); tries++) row = (row + 1) % rows;
      taken.add(row * columns + column);
      if (isLong) taken.add(row * columns + column + 1);
      const k = easeInOut(part(pulled, column - 0.6, column + 0.8));
      const loose = 1 - k;
      const size = { w: w * (isLong ? 2 : 1) - 6, h: h - 8 };
      const wobble = Math.sin(scene.t * 9 + index) * 2 * loose;
      const home = { x: picture.x + pad + column * w + 3, y: picture.y + pad + row * h + 4 };
      const come = pop(part(p, 0.02 + (index / count) * 0.12, 0.14 + (index / count) * 0.12));
      if (come <= 0) continue;
      const color = mix(colors.bad, index % 3 ? colors.good : mix(colors.good, ownColor(scene, file.group), 0.55), k);
      g.save();
      g.translate(home.x + size.w / 2 + shift * w * 1.5 * loose, home.y + size.h / 2 + tilt * h * 1.1 * loose + wobble);
      g.rotate((shift * 0.5 + tilt * 0.35) * loose);
      plate(g, { x: (-size.w / 2) * come, y: (-size.h / 2) * come, w: size.w * come, h: size.h * come }, 7, mix(color, "#ffffff", 0.45 * pulse(part(pulled, column - 0.2, column + 1.4))));
      const signs = isLong ? 3 : 1;
      for (let nth = 0; nth < signs; nth++) glyph(g, { x: ((nth + 0.5) / signs - 0.5) * size.w * 0.86, y: 0 }, Math.min(30, size.h * 0.72) * come, key + nth * 5, fade(colors.panel, 0.85));
      g.restore();
    }
    // Once all of it is on the grid, it is played.
    const played = part(p, 0.76, 0.98);
    if (played > 0 && played < 1) plate(g, { x: picture.x + pad + (picture.w - pad * 2) * played - 2, y: picture.y + 8, w: 4, h: picture.h - 16 }, 2, colors.agent);
    g.restore();
  },
});
