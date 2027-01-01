import { clamp, defineAnimation, easeInOut, easeOut, fade, middle, mix, part, pulse, scrolled, streamed, streamLines, type Box, type Brush, type FileState, type Point, type Scene, type Shot } from "@atogaki/stage";
import { Case, TIED } from "./case.js";
import { between, codeSheet, label, magnified, onScreen, pencil, pinAt, pop, summary, type Draft } from "./kit.js";
import { PIN } from "./layout.js";
import { cord, grease, loop, noise, onPaper, outline, pin, slack, tape, tonesOf } from "./material.js";

/** Edits: the code is always typed on a sheet beside the file, and each animation shows in its own way how it gets onto the file's sheet. */

/** Names the file with the size of its change, for when there is no code whose sheet would do that. */
function finish(g: Brush, { scene, data, p, out }: Shot<"edit">, file: FileState, draft: Draft | null): void {
  if (draft) return;
  const k = easeInOut(part(p, 0.05, 0.8));
  const text = summary(file.path, { added: data.added * k, removed: data.removed * k });
  label(g, scene, text, { x: middle(file.view).x, y: file.view.y + file.view.h + 16 }, { size: 30, alpha: part(p, 0.03, 0.14) * (1 - out) });
}

/** Where on a sheet the rows of text are, on screen. */
const body = ({ view }: FileState): Box => ({ x: view.x + view.w * 0.08, y: view.y + view.h * 0.15, w: view.w * 0.84, h: view.h * 0.62 });

/** Where the next letter of a draft is typed, as `diff` lays it out. */
function carriage({ panel: box, fit, typed }: Draft): Point {
  const { rows, size, visible, head } = fit;
  const progress = streamLines(rows, typed);
  const row = Math.max(0, progress.findLastIndex((done, index) => done > 0 && rows[index]?.op !== " "));
  const line = rows[row];
  const shown = line ? streamed(line.text, line.op === "+" ? (progress[row] as number) : 1).length : 0;
  return { x: box.x + size * 1.7 + (shown + 0.5) * size * 0.6, y: box.y + size * 0.45 + head + (row - scrolled(rows, visible, typed) + 0.5) * size * 1.45 };
}

/** The code is typed: the sheet hangs from the roller of a typewriter, and its rail follows line after line. */
export const strikes = defineAnimation<"edit">({
  id: "casefile/strikes",
  handles: "edit",
  abstract: false,
  needs: ["lines"],
  draw(g, shot) {
    const { visits, p, out, scene } = shot;
    const file = visits[0]?.file;
    if (!file) return;
    const tones = tonesOf(scene);
    const steel = mix(mix(tones.ink, "#000000", 0.3), tones.paper, 0.1);
    const show = part(p, 0.1, 0.2) * (1 - out);
    const roller = ({ sheet: { x, y, w } }: Draft) => {
      for (const [off, high, color, more] of [[-24, 34, steel, 30], [-20, 7, mix(steel, tones.paper, 0.26), 22]] as const) {
        g.beginPath();
        g.roundRect(x - more, y + off, w + more * 2, high, high / 2);
        g.fillStyle = color;
        g.fill();
      }
      for (const side of [x - 52, x + w + 28]) {
        g.beginPath();
        g.roundRect(side, y - 30, 24, 46, 6);
        g.fillStyle = mix(steel, "#000000", 0.25);
        g.fill();
        g.beginPath();
        for (let groove = 0; groove < 5; groove++) {
          g.moveTo(side + 2, y - 24 + groove * 9);
          g.lineTo(side + 22, y - 24 + groove * 9);
        }
        g.lineWidth = 2;
        g.strokeStyle = mix(steel, tones.paper, 0.2);
        g.stroke();
      }
    };
    const draft = codeSheet(g, shot, { above: roller });
    if (!draft || show <= 0) return;
    const { sheet: box, fit } = draft;
    const at = carriage(draft);
    const y = at.y + fit.size * 0.72;
    // The rail is thin, and below the line that is typed, so that it covers no code.
    g.save();
    g.globalAlpha *= show * (1 - part(p, 0.84, 0.92));
    g.fillStyle = fade(tones.dark, 0.2);
    g.fillRect(box.x - 16, y + 4, box.w + 32, 3);
    g.fillStyle = steel;
    g.fillRect(box.x - 18, y, box.w + 36, 3.5);
    for (const side of [-1, 1]) {
      const x = side < 0 ? box.x - 18 : box.x + box.w + 18;
      g.beginPath();
      g.arc(x, y + 2, 7, 0, Math.PI * 2);
      g.fillStyle = steel;
      g.fill();
      g.beginPath();
      g.moveTo(at.x + side * fit.size * 0.72, y + 2);
      g.lineTo(at.x + side * fit.size * 0.72, y - 5);
      g.lineTo(at.x + side * fit.size * 0.42, y - 11);
      g.lineWidth = 3.5;
      g.lineJoin = "round";
      g.strokeStyle = steel;
      g.stroke();
    }
    g.restore();
  },
});

/** An old line that comes off its sheet, turns, and falls. `box` is where it was, and `k` how far it has gone. */
function peeled(g: Brush, scene: Scene, box: Box, k: number, key: number, alpha: number): void {
  if (k <= 0 || k >= 1) return;
  const tones = tonesOf(scene);
  g.save();
  g.globalAlpha *= alpha * (1 - part(k, 0.6, 1));
  g.translate(box.x + k * 18, box.y + k * k * 150);
  g.rotate(k * 0.5);
  outline(g, box.w, box.h, key, 1.2);
  g.fillStyle = mix(tones.paper, tones.ink, 0.1);
  g.fill();
  g.beginPath();
  g.moveTo(8, box.h / 2);
  g.lineTo(box.w * 0.7, box.h / 2);
  g.lineWidth = 4;
  g.strokeStyle = onPaper(scene.theme, scene.theme.colors.bad);
  g.stroke();
  g.restore();
}

/** A strip with new lines on its way from `from` to its place on a sheet, where it is taped down at `k` of 1. */
function snippet(g: Brush, scene: Scene, from: Point, box: Box, k: number, key: number, alpha: number): void {
  if (k <= 0) return;
  const tones = tonesOf(scene);
  const { w, h } = box;
  const at = between(from, box, k);
  const high = pulse(k);
  g.save();
  g.globalAlpha *= alpha * clamp(k * 6);
  g.translate(at.x + w / 2, at.y + h / 2 - 34 * high);
  g.rotate((noise(key, 22) - 0.5) * (0.05 + 0.5 * high));
  g.scale(1 + 0.16 * high, 1 + 0.16 * high);
  g.translate(-w / 2, -h / 2);
  for (const [far, strength] of [[3 + 16 * high, 0.2], [6 + 30 * high, 0.1]] as const) {
    g.save();
    g.translate(far * 0.4, far);
    outline(g, w, h, key + 520, 1.1);
    g.fillStyle = fade(tones.dark, strength);
    g.fill();
    g.restore();
  }
  outline(g, w, h, key + 520, 1.1);
  g.fillStyle = mix(tones.paper, "#ffffff", 0.35);
  g.fill();
  g.beginPath();
  for (const [share, long] of [[0.32, 0.5 + 0.34 * noise(key, 23)], [0.7, 0.3 + 0.4 * noise(key, 24)]] as const) {
    const x = 9 + w * 0.06 * (key % 3);
    g.moveTo(x, h * share);
    g.lineTo(x + w * 0.72 * long, h * share);
  }
  g.lineWidth = Math.max(2.5, h * 0.13);
  g.strokeStyle = onPaper(scene.theme, scene.theme.colors.good);
  g.stroke();
  if (k >= 1) tape(g, { x: key % 2 ? w - 2 : 2, y: h / 2 }, 30, h * 0.7, key % 2 ? 0.3 : -0.3, mix(tones.paper, scene.scenery.ground, 0.4), 0.78);
  g.restore();
}

/** What was written is cut into strips, which are pasted over the old lines of the file with a bit of tape. */
export const paste = defineAnimation<"edit">({
  id: "casefile/paste",
  handles: "edit",
  draw(g, shot) {
    const { visits, data, p, out, scene, theme, frame } = shot;
    const file = visits[0]?.file;
    if (!file) return;
    const area = body(file);
    const wide = frame.width > frame.height;
    const count = clamp(Math.round(1 + Math.sqrt(data.added) * 0.6), 1, 5);
    const high = area.h / 5 - 3;
    // The strips come out from under the sheet with the code, or from beside the file if there is none.
    const pasted = (code: Box | null) => {
      for (let index = 0; index < count; index++) {
        const start = 0.16 + (index / count) * 0.5;
        const box = { x: area.x + (noise(index, 21) - 0.5) * 7, y: area.y + index * (high + 3), w: area.w, h: high };
        const from = !code ? { x: area.x + area.w * 1.5, y: area.y - area.h * 0.6 }
          : wide ? { x: code.x > area.x ? code.x + 10 : code.x + code.w - area.w - 10, y: code.y + code.h * (0.24 + (0.5 * index) / count) }
          : { x: area.x, y: code.y + 20 };
        if (index < Math.ceil(Math.sqrt(data.removed))) peeled(g, scene, box, part(p, start - 0.08, start + 0.16), index + 500, 1 - out);
        snippet(g, scene, from, box, easeInOut(part(p, start, start + 0.2)), index, 1 - out);
      }
    };
    const draft = codeSheet(g, shot, {
      below: ({ sheet }) => pasted(sheet),
      above: ({ sheet: { x, y, w } }) => {
        for (const side of [0, 1]) tape(g, { x: x + 8 + side * (w - 16), y: y + 7 }, 86, 26, side ? 0.7 : -0.7, mix(theme.colors.panel, scene.scenery.ground, 0.38), 0.72);
      },
    });
    if (!draft) pasted(null);
    finish(g, shot, file, draft);
  },
});

/** The strokes of a correction on a sheet: first what goes, then where something comes in, how far it reaches, and that it is right. */
function corrections(area: Box, { added, removed }: { added: number; removed: number }, size: number, { good, bad }: { good: string; bad: string }): { points: Point[]; color: string }[] {
  const at = (x: number, y: number): Point => ({ x: area.x + area.w * x, y: area.y + area.h * y });
  // Nobody draws a line that is quite straight.
  const stroke = (from: Point, to: Point, key: number): Point[] => Array.from({ length: 13 }, (_, step) => {
    const k = step / 12;
    return { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k + Math.sin(k * 7 + key) * 1.6 * size };
  });
  const bend = (...points: Point[]): Point[] => points.flatMap((point, index) => (index === 0 ? [point] : [1, 2, 3, 4].map((step) => between(points[index - 1] as Point, point, step / 4))));
  return [
    ...(removed > 0 ? [{ points: stroke(at(-0.02, 0.09), at(0.78, 0.075), 1), color: bad }] : []),
    ...(removed > 6 ? [{ points: stroke(at(0, 0.24), at(0.66, 0.25), 2), color: bad }] : []),
    { points: bend(at(0.0, 0.52), at(0.06, 0.38), at(0.12, 0.52)), color: good },
    { points: bend(at(0.98, 0.34), at(1.05, 0.36), at(1.05, 0.62), at(1.1, 0.65), at(1.05, 0.68), at(1.05, 0.95), at(0.98, 0.97)), color: good },
    ...(added > 0 ? [{ points: bend(at(1.17, 0.64), at(1.23, 0.74), at(1.42, 0.44)), color: good }] : []),
  ];
}

/** The sheet is corrected by hand: a pencil strikes lines out, marks where something goes in, and ticks it off. */
export const proof = defineAnimation<"edit">({
  id: "casefile/proof",
  handles: "edit",
  draw(g, shot) {
    const { visits, data, p, out, scene, theme } = shot;
    const file = visits[0]?.file;
    if (!file) return;
    const alpha = 1 - out;
    const size = clamp(file.view.w / 200, 0.7, 1.5);
    const marks = corrections(body(file), data, size, theme.colors);
    // The code may lie over the file in a square frame, so the marks go below it.
    const correct = (code: Box | null) => {
      const along = part(p, 0.12, 0.8) * marks.length;
      for (const [index, { points, color }] of marks.entries()) grease(g, points, 4.6 * size, color, easeInOut(part(along - index, 0, 0.78)), alpha);
      const nth = Math.min(marks.length - 1, Math.floor(along));
      const [mark, next] = [marks[nth] as (typeof marks)[number], marks[nth + 1]];
      const on = (points: Point[], k: number): Point => {
        const at = clamp(k) * (points.length - 1);
        return between(points[Math.floor(at)] as Point, points[Math.min(points.length - 1, Math.floor(at) + 1)] as Point, at % 1);
      };
      const own = along - nth;
      const tip = own < 0.78 || !next ? on(mark.points, easeInOut(part(own, 0, 0.78))) : between(mark.points.at(-1) as Point, next.points[0] as Point, easeInOut(part(own, 0.78, 1)));
      const away = easeInOut(part(p, 0.84, 1));
      // It is held from the side that the code is not on.
      const turn = code && code.x > file.view.x ? Math.PI + 0.85 : -0.85;
      pencil(g, scene, { x: tip.x + Math.cos(turn) * 60 * away, y: tip.y - 30 * away }, mark.color, { turn, size: size * 0.95, alpha: part(p, 0.05, 0.13) * (1 - part(p, 0.92, 1)) * alpha });
    };
    const draft = codeSheet(g, shot, {
      below: ({ sheet }) => correct(sheet),
      above: ({ sheet: { x, y, w } }) => clip(g, scene, { x: x + w - 64, y }),
    });
    if (!draft) correct(null);
    finish(g, shot, file, draft);
  },
});

/** A paper clip on the upper edge of a sheet. */
function clip(g: Brush, scene: Scene, at: Point): void {
  const { ink, paper, dark } = tonesOf(scene);
  const wire = (x: number, y: number) => {
    g.beginPath();
    g.moveTo(at.x + 9 + x, at.y + 12 + y);
    g.lineTo(at.x + 9 + x, at.y - 12 + y);
    g.arc(at.x + x, at.y - 12 + y, 9, 0, Math.PI, true);
    g.lineTo(at.x - 9 + x, at.y + 30 + y);
    g.arc(at.x - 3 + x, at.y + 30 + y, 6, Math.PI, 0, true);
    g.lineTo(at.x + 3 + x, at.y - 8 + y);
  };
  g.lineWidth = 3;
  g.lineCap = "round";
  wire(2, 4);
  g.strokeStyle = fade(dark, 0.3);
  g.stroke();
  wire(0, 0);
  g.strokeStyle = mix(ink, paper, 0.45);
  g.stroke();
}

/** A mark for lining things up: a cross with a circle around its middle. */
function register(g: Brush, at: Point, color: string, long = 9): void {
  g.beginPath();
  g.moveTo(at.x - long, at.y);
  g.lineTo(at.x + long, at.y);
  g.moveTo(at.x, at.y - long);
  g.lineTo(at.x, at.y + long);
  g.moveTo(at.x + long * 0.55, at.y);
  g.arc(at.x, at.y, long * 0.55, 0, Math.PI * 2);
  g.lineWidth = 1.8;
  g.strokeStyle = color;
  g.stroke();
}

/** A transparent slip with the new lines is laid over the sheet, and moved until its marks are in line with those below. */
export const overlay = defineAnimation<"edit">({
  id: "casefile/overlay",
  handles: "edit",
  draw(g, shot) {
    const { visits, data, p, out, scene, theme, frame } = shot;
    const file = visits[0]?.file;
    if (!file) return;
    const tones = tonesOf(scene);
    const { agent, look, good } = theme.colors;
    const alpha = 1 - out;
    const { x, y, w, h } = file.view;
    const room = w * 0.07;
    const corners = [[0.06, 0.06], [0.94, 0.06], [0.06, 0.94], [0.94, 0.94]].map(([a, b]): Point => ({ x: x + w * (a as number), y: y + h * (b as number) }));
    const laid = (code: Box | null) => {
      // It comes from the side of the code, and is then shifted into place by hand.
      const side = code && frame.width > frame.height && code.x > x ? 1 : -1;
      const come = easeInOut(part(p, 0.08, 0.34));
      const near = easeInOut(part(p, 0.4, 0.58));
      for (const at of corners) register(g, at, fade(look, 0.8 * part(p, 0.05, 0.2) * alpha));
      if (come <= 0) return;
      g.save();
      g.globalAlpha *= clamp(come * 4) * alpha;
      g.translate(x + w / 2 + side * ((1 - come) * w * 0.9 + (1 - near) * w * 0.09), y + h / 2 - (1 - come) * h * 0.35 - (1 - near) * h * 0.05);
      g.rotate(side * ((1 - come) * 0.3 + (1 - near) * 0.06));
      g.translate(-w / 2, -h / 2);
      const lift = 1 - 0.8 * near;
      g.fillStyle = fade(tones.dark, 0.13);
      g.fillRect(-room + 5 * lift, -room + 16 * lift, w + room * 2, h + room * 2);
      // Tracing paper: it veils what is below, and lets it through.
      g.fillStyle = fade(mix(tones.paper, "#ffffff", 0.5), 0.34);
      g.fillRect(-room, -room, w + room * 2, h + room * 2);
      g.lineWidth = 1.4;
      g.strokeStyle = fade("#ffffff", 0.75);
      g.strokeRect(-room, -room, w + room * 2, h + room * 2);
      const rows = clamp(Math.round(2 + Math.sqrt(data.added) * 0.9), 3, 9);
      g.beginPath();
      for (let row = 0; row < rows; row++) {
        const k = easeOut(part(p, 0.12 + row * 0.05, 0.3 + row * 0.05));
        if (k <= 0) continue;
        const at = { x: w * (0.1 + 0.07 * Math.floor(noise(row, 33) * 3)), y: h * (0.2 + (0.56 * (row + 0.5)) / rows) };
        g.moveTo(at.x, at.y);
        g.lineTo(at.x + w * (0.3 + 0.38 * noise(row, 34)) * k, at.y);
      }
      g.lineWidth = Math.max(3.5, w * 0.022);
      g.strokeStyle = fade(onPaper(theme, good), 0.92);
      g.stroke();
      for (const at of corners) register(g, { x: at.x - x, y: at.y - y }, agent);
      g.restore();
      // Once everything is in line, a short pulse runs out from the marks.
      const set = part(p, 0.58, 0.76);
      if (set <= 0 || set >= 1) return;
      for (const at of corners) {
        g.beginPath();
        g.arc(at.x, at.y, 9 + 15 * easeOut(set), 0, Math.PI * 2);
        g.lineWidth = 2.6 * (1 - set);
        g.strokeStyle = fade(agent, alpha);
        g.stroke();
      }
    };
    const draft = codeSheet(g, shot, {
      below: ({ sheet }) => laid(sheet),
      above: ({ sheet }) => tape(g, { x: sheet.x + sheet.w / 2, y: sheet.y + 2 }, 130, 30, 0.02, mix(theme.colors.panel, scene.scenery.ground, 0.38), 0.72),
    });
    if (!draft) laid(null);
    finish(g, shot, file, draft);
  },
});

/** Where the string of the turning point starts: at the other end of the one that snapped last, or wherever the case was before. */
function culprit({ scene, age }: Shot<"edit">, file: FileState): Point {
  const began = scene.t - age;
  const { course } = scene;
  if (!(course instanceof Case)) return { x: 0, y: file.view.y };
  const broken = course.breaks.findLast((item) => item.at < began)?.thread;
  const last = course.threads.findLast((thread) => thread.end < began && thread.ends.includes(file.path));
  const path = (broken ?? last)?.ends.find((end) => end !== file.path) ?? "";
  const other = scene.file(path);
  const { x, y, w } = onScreen(scene, course.layout.note);
  return other ? pinAt(other, scene) : { x: x + w / 2, y: y + PIN * scene.camera.zoom };
}

/**
 * The turning point. Everything is dark but the sheet and its code. The string
 * that led nowhere is drawn from the culprit over the file to the fix, and is
 * pulled until it is tight. Then the light comes back.
 */
export const tight = defineAnimation<"edit">({
  id: "casefile/tight",
  handles: "edit",
  abstract: false,
  spotlight: true,
  needs: ["lines"],
  draw(g, shot) {
    const { visits, p, out, scene, theme, frame } = shot;
    const file = visits[0]?.file;
    if (!file) return;
    const { colors } = theme;
    const tones = tonesOf(scene);
    const alpha = 1 - out;
    const wide = frame.width > frame.height;
    const from = culprit(shot, file);
    const mid = pinAt(file, scene);
    const night = part(p, 0, 0.12) * (1 - easeInOut(part(p, TIED, TIED + 0.22))) * alpha;
    g.fillStyle = fade(tones.dark, 0.6 * night);
    g.fillRect(0, 0, frame.width, frame.height);
    // The sheet itself stays as bright as it is, right where it hangs.
    g.save();
    g.globalAlpha *= clamp(night * 3);
    magnified(g, scene, [file], mid, 1);
    g.restore();
    if (file.bad > 0.01) grease(g, loop(file.view, file.index, 20 * scene.camera.zoom), 7, colors.bad, easeOut(file.bad), clamp(night * 3));
    const pull = easeInOut(part(p, 0.2, TIED));
    const since = Math.max(0, p - TIED) * shot.seconds;
    const hum = p > TIED ? Math.exp(-3.6 * since) * Math.sin(since * 46) * 9 : 0;
    // It gets a little brighter when it is tight.
    const color = mix(colors.agent, "#ffffff", 0.18 * part(p, TIED - 0.06, TIED) * (1 - part(p, TIED + 0.1, TIED + 0.4)));
    const strung = (a: Point, b: Point, k: number, strength: number) => {
      if (k > 0) cord(g, a, between(a, b, k), slack(a, b) * 1.7 * (1 - pull) * k + hum * k, 5, color, tones.dark, alpha * strength);
    };
    const reached = easeInOut(part(p, 0.03, 0.14));
    const draft = codeSheet(g, shot, {
      to: 0.78,
      style: { least: 24, most: 36, ...(wide ? { wide: frame.width * 0.42 } : {}) },
      // The first part goes behind the code, and the world has it as well once it is tied.
      below: () => strung(from, mid, reached, 1 - part(p, TIED + 0.05, TIED + 0.2)),
    });
    if (!draft) return;
    // The second one is tied to the edge that faces the file, so that it crosses none of the code.
    const { x, y, w } = draft.sheet;
    const to = wide ? { x: x > mid.x ? x + 9 : x + w - 9, y: y + 11 } : { x: clamp(mid.x + file.view.w * 0.95, x + w * 0.55, x + w - 30), y: y + 9 };
    strung(mid, to, easeInOut(part(p, 0.12, 0.24)), 1);
    if (reached >= 1) pin(g, mid, 13, colors.agent, tones.dark);
    pin(g, to, 13 * pop(part(p, 0.22, 0.3)) * alpha, colors.agent, tones.dark);
    const ease = part(p, TIED, TIED + 0.3);
    if (ease > 0 && ease < 1) {
      g.save();
      g.globalCompositeOperation = "lighter";
      const at = middle(file.view);
      const far = file.view.h * (0.8 + 1.4 * easeOut(ease));
      const light = g.createRadialGradient(at.x, at.y, 0, at.x, at.y, far);
      light.addColorStop(0, fade(scene.scenery.horizon, 0.3 * (1 - ease) * alpha));
      light.addColorStop(1, fade(scene.scenery.horizon, 0));
      g.fillStyle = light;
      g.fillRect(at.x - far, at.y - far, far * 2, far * 2);
      g.restore();
    }
  },
  affect: ({ p }) => ({ dark: 0.3 * part(p, 0, 0.12) * (1 - easeInOut(part(p, TIED, TIED + 0.22))), shake: 3 * part(p, TIED - 0.01, TIED) * (1 - part(p, TIED, TIED + 0.1)) }),
});
