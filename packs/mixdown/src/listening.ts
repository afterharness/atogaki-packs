import { clamp, defineAnimation, easeInOut, easeOut, fade, mix, part, pulse, rounded, shortName, type Box, type Brush, type FileState, type Point, type Scene, type Shot } from "@atogaki/stage";
import { disc, line, paint, plate, reel } from "./hardware.js";
import { ahead, headOf, label, left, ownColor, pop, readout, shared, sideOf, solos, songOf, tapeOf, trackOf } from "./kit.js";
import { hash, loudness, motifOf, noise, traceWave } from "./wave.js";

/** Reads and searches: an agent listens to a track, or to all of them for one sound. */

/** How much of a second a file sounds for when it is played on its own. Ten times the lines are twice as long. */
const lasting = (lines: number): number => 0.9 + 0.9 * Math.log10(1 + lines);

/** One track alone: the others are turned down, and what is on it unrolls from the playhead and plays. */
export const solo = defineAnimation<"read">({
  id: "mixdown/solo",
  handles: "read",
  draw(g, shot) {
    const { visits, agent, scene, theme, p, out } = shot;
    const { colors } = theme;
    const alpha = easeOut(p / 0.12) * left(out);
    const states = visits.map(({ file, p: own }) => ({ file, own, on: easeOut(own / 0.3) * (1 - 0.75 * easeInOut(part(own, 1.05, 1.5))) }));
    // Others who are at work at the same time stay in sight.
    const among = shared(shot);
    if (!among) solos(g, scene, states, alpha);
    const head = headOf(scene, agent);
    const { width } = scene.frame;
    for (const { file, own, on } of states) {
      if (own <= 0) continue;
      const track = trackOf(scene, file);
      const space = ahead(shot);
      const from = among && space.x < head.x ? space.x : head.x + 34;
      const room = among && space.x < head.x ? head.x - 50 - from : width - 36 - from;
      const long = Math.min(room, lasting(file.lines) * 250);
      const h = Math.min(track.h * 0.9, 84);
      const box = { x: from, y: track.y + track.h / 2 - h / 2, w: long * easeOut(own / 0.35), h };
      if (box.w < 4) continue;
      const color = mix(ownColor(scene, file.group), colors.look, 0.3);
      const strength = alpha * (0.3 + 0.7 * on);
      g.save();
      g.globalAlpha *= strength;
      rounded(g, box, 8);
      g.fillStyle = mix(colors.panel, color, 0.16);
      g.fill();
      g.lineWidth = 2;
      g.strokeStyle = fade(color, 0.9);
      g.stroke();
      g.clip();
      const motif = motifOf(file.path);
      const span = lasting(file.lines);
      const x = (at: number) => from + (at / span) * long;
      const played = clamp(part(own, 0.15, 1));
      for (const [start, end, ink] of [[played * span, span, fade(color, 0.45)], [0, played * span, colors.look]] as const) {
        traceWave(g, x, start, end, box.y + h / 2, h / 2 - 5, (at) => loudness(motif, at));
        g.fillStyle = ink;
        g.fill();
      }
      if (played < 1) plate(g, { x: x(played * span) - 1.5, y: box.y, w: 3, h }, 1.5, colors.agent);
      g.restore();
      // A square frame has no room behind the clip, but there the name at the left is close enough.
      const beside = { x: from + long + 20 + shortName(file.path).length * 7.4, y: track.y + track.h / 2 };
      if (beside.x < width - 180) label(g, scene, shortName(file.path), beside, strength * part(own, 0.05, 0.25), { color: colors.look, anchor: "center" });
    }
  },
});

/** A file on the screen of an oscilloscope: one sound against another draws a figure, and every file has its own. */
export const scope = defineAnimation<"read">({
  id: "mixdown/scope",
  handles: "read",
  draw(g, shot) {
    const { visits, agent, scene, theme, p, out, seconds } = shot;
    const { colors } = theme;
    const { dark, metal } = paint(scene);
    const at = Math.max(0, visits.findLastIndex((visit) => visit.p > 0));
    const visit = visits[at];
    if (!visit) return;
    const alpha = easeOut(p / 0.1) * left(out);
    const head = headOf(scene, agent);
    const tape = tapeOf(scene);
    const space = ahead(shot);
    const wide = scene.frame.width > scene.frame.height;
    const r = Math.min(wide ? 190 : 165, tape.h * 0.3);
    const side = sideOf(shot, head);
    // The screen glides after the handle instead of jumping from track to track.
    const song = songOf(scene);
    const follow = song ? Array.from({ length: 10 }, (_, back) => song.agent(agent.id, scene.t - back * 0.035).y).reduce((sum, y) => sum + y / 10, 0) : head.y;
    const center = { x: wide && song && side > 0 ? space.x + r + 60 : clamp(head.x + side * (r + 90), tape.x + r + 24, tape.x + tape.w - r - 24), y: clamp(follow, tape.y + r + 20, tape.y + tape.h - r - 60) };
    line(g, [{ x: head.x + 24 * side, y: head.y }, { x: center.x - (r + 34) * side, y: head.y }, { x: center.x - (r + 34) * side, y: center.y }, { x: center.x - r * side, y: center.y }], 2.5, fade(colors.look, 0.6 * alpha));
    g.save();
    g.globalAlpha *= alpha;
    plate(g, { x: center.x - r - 16, y: center.y - r - 16, w: r * 2 + 32, h: r * 2 + 32 }, 26, mix(dark, metal, 0.42));
    disc(g, center, r, colors.panel);
    for (const [dx, dy] of [[1, 0], [0, 1]] as const) line(g, [{ x: center.x - r * dx, y: center.y - r * dy }, { x: center.x + r * dx, y: center.y + r * dy }], 1, fade(scene.scenery.line, 0.4));
    for (let tick = -4; tick <= 4; tick++) {
      line(g, [{ x: center.x + (tick * r) / 5, y: center.y - 4 }, { x: center.x + (tick * r) / 5, y: center.y + 4 }], 1.5, fade(scene.scenery.line, 0.5));
      line(g, [{ x: center.x - 4, y: center.y + (tick * r) / 5 }, { x: center.x + 4, y: center.y + (tick * r) / 5 }], 1.5, fade(scene.scenery.line, 0.5));
    }
    // Neighbours turn into each other, as the figure of a file depends on a few numbers only.
    const figure = (file: FileState, k: number): Point => {
      const key = hash(file.path);
      const [a, b] = [1 + (key % 4), 2 + ((key >>> 4) % 4)];
      const ratio = a === b ? b + 1 : b;
      const turn = noise(key, 3) * 6 + scene.t * 0.7;
      const reach = 0.5 + 0.34 * clamp(Math.log10(1 + file.lines) / 3);
      const fold = 0.82 + 0.18 * Math.sin(k * (a + ratio) + turn);
      return { x: Math.sin(k * a + turn) * reach * fold, y: Math.cos(k * ratio) * reach * fold };
    };
    const last = visits[at - 1]?.file;
    const morph = last ? easeInOut(part(visit.p, 0, Math.min(0.5, (0.16 * visits.length) / seconds))) : 1;
    const drawn = last ? 1 : easeOut(part(visit.p, 0, 0.35));
    const own = mix(ownColor(scene, visit.file.group), colors.look, 0.45);
    g.beginPath();
    for (let step = 0; step <= 240 * drawn; step++) {
      const k = (step / 240) * Math.PI * 2;
      const [to, from] = [figure(visit.file, k), last ? figure(last, k) : { x: 0, y: 0 }];
      const point = { x: center.x + (from.x + (to.x - from.x) * morph) * r, y: center.y + (from.y + (to.y - from.y) * morph) * r };
      step === 0 ? g.moveTo(point.x, point.y) : g.lineTo(point.x, point.y);
    }
    g.lineJoin = "round";
    g.lineWidth = 9;
    g.strokeStyle = fade(own, 0.2);
    g.stroke();
    g.lineWidth = 3;
    g.strokeStyle = mix(own, "#ffffff", 0.25);
    g.stroke();
    g.restore();
    label(g, scene, shortName(visit.file.path), { x: center.x, y: center.y + r + 26 }, alpha, { anchor: "top", size: 26, color: colors.look });
  },
});

/** The file as a reel from the shelf: as large as it is long. Its tape is threaded into the playhead and runs past it. */
export const reels = defineAnimation<"read">({
  id: "mixdown/reels",
  handles: "read",
  draw(g, shot) {
    const { visits, agent, scene, theme, out, p } = shot;
    const { colors } = theme;
    const head = headOf(scene, agent);
    const tape = tapeOf(scene);
    const wide = scene.frame.width > scene.frame.height;
    const count = visits.length;
    const space = ahead(shot);
    const side = sideOf(shot, head);
    for (const [index, { file, p: own }] of visits.entries()) {
      const come = pop(own / 0.35);
      const gone = index < count - 1 ? easeInOut(part(own, 1, 1.35)) : out;
      const alpha = (1 - gone) * (own > 0 ? 1 : 0) * left(out);
      if (alpha <= 0) continue;
      const r = Math.min(46 + 58 * clamp(Math.log10(1 + file.lines) / 3), tape.h * 0.27);
      const track = trackOf(scene, file);
      const x = wide && side > 0 && songOf(scene) ? space.x + 190 + (index % 2) * 120 : clamp(head.x + side * (r + 130), tape.x + r + 16, tape.x + tape.w - r - 16);
      const center = { x, y: clamp(track.y + track.h / 2 - 20, tape.y + r + 12, tape.y + tape.h - r - 60) };
      const color = ownColor(scene, file.group);
      g.save();
      g.globalAlpha *= alpha;
      // The tape leaves the reel at the bottom, and goes over a guide to the head.
      const low = { x: center.x, y: center.y + r * 0.86 };
      const end = { x: head.x + 24 * side, y: head.y };
      const pulled = easeOut(part(own, 0.1, 0.4));
      g.beginPath();
      g.moveTo(low.x, low.y);
      g.bezierCurveTo(low.x - 90 * side, low.y, end.x + 110 * side, end.y, low.x + (end.x - low.x) * pulled, low.y + (end.y - low.y) * pulled);
      g.lineWidth = 7;
      g.strokeStyle = mix(color, colors.panel, 0.25);
      g.stroke();
      g.lineWidth = 2;
      g.setLineDash([10, 16]);
      g.lineDashOffset = -scene.t * 160 * side;
      g.strokeStyle = fade(mix(color, "#ffffff", 0.5), 0.7 * pulled);
      g.stroke();
      g.setLineDash([]);
      reel(g, scene, { ...center, r: Math.max(0.1, r * come) }, 1 - 0.55 * clamp(own), -own * 5 * side);
      g.beginPath();
      g.arc(center.x, center.y, r * come, 0, Math.PI * 2);
      g.lineWidth = 4;
      g.strokeStyle = color;
      g.stroke();
      g.restore();
      label(g, scene, shortName(file.path), { x: center.x, y: center.y + r + 14 }, alpha * part(own, 0.1, 0.3) * easeOut(p / 0.1), { anchor: "top", color: colors.look });
    }
  },
});

/** What is looked for, and how often it was found, in the window of the deck. The sign is a wave. */
function query(g: Brush, { data, p, out, scene, theme }: Pick<Shot<"search">, "data" | "p" | "out" | "scene" | "theme">): void {
  const { look, bad } = theme.colors;
  const known = p > 0.6 && data.hits !== null;
  readout(g, scene, {
    text: data.query, typed: part(p, 0, 0.3), alpha: 1 - 2.5 * out,
    ...(known ? { aside: { text: (data.hits as number).toLocaleString("en-US"), color: data.hits === 0 ? bad : look } } : {}),
    sign: ({ x, y }, size) => {
      const points = Array.from({ length: 21 }, (_, index) => ({ x: x + (index / 20 - 0.45) * size, y: y + Math.sin((index / 20) * Math.PI * 4) * size * 0.3 * Math.sin((index / 20) * Math.PI) * (data.hits === 0 && p > 0.6 ? 0.1 : 1) }));
      line(g, points, 3, look);
    },
  });
}

/**
 * A filter goes down through all tracks along with the handle. Its wave gets
 * faster towards the right, and the tracks with what it looks for swing along.
 */
export const sweep = defineAnimation<"search">({
  id: "mixdown/sweep",
  handles: "search",
  draw(g, shot) {
    const { data, p, out, scene, theme, agent, visits } = shot;
    const { look } = theme.colors;
    const tape = tapeOf(scene);
    const song = songOf(scene);
    const swept = part(p, 0.12, 0.88);
    const y = song ? song.agent(agent.id, scene.t).y : tape.y + tape.h * swept;
    const alpha = part(p, 0.04, 0.14) * (1 - part(p, 0.86, 1)) * left(out);
    const wave = (x: number, high: number) => {
      const k = (x - tape.x) / tape.w;
      return Math.sin(k * 22 + k * k * k * 130 - scene.t * 16) * high * (0.35 + 0.65 * Math.sin(k * Math.PI));
    };
    if (alpha > 0) {
      const band = g.createLinearGradient(0, y - 90, 0, y + 90);
      band.addColorStop(0, fade(look, 0));
      band.addColorStop(0.5, fade(look, 0.2 * alpha));
      band.addColorStop(1, fade(look, 0));
      g.fillStyle = band;
      g.fillRect(tape.x, Math.max(tape.y - 8, y - 90), tape.w, 180);
      g.beginPath();
      for (let x = tape.x; x <= tape.x + tape.w; x += 3) x === tape.x ? g.moveTo(x, y + wave(x, 24)) : g.lineTo(x, y + wave(x, 24));
      g.lineWidth = 3;
      g.strokeStyle = fade(look, 0.95 * alpha);
      g.stroke();
    }
    for (const { file, p: own } of visits) {
      const track = trackOf(scene, file);
      const k = pulse(part(own, 0, 2.2)) * left(out);
      if (k <= 0) continue;
      const at = track.y + track.h / 2;
      const high = Math.min(track.h * 0.42, 34) * k;
      g.beginPath();
      for (let x = track.x; x <= track.x + track.w; x += 4) x === track.x ? g.moveTo(x, at) : g.lineTo(x, at + wave(x, high));
      g.lineWidth = 2.5;
      g.strokeStyle = fade(look, 0.8 * k);
      g.stroke();
    }
    for (const { file, p: own } of visits) {
      const track = trackOf(scene, file);
      const head = headOf(scene, agent);
      label(g, scene, shortName(file.path), { x: Math.min(head.x + 170, scene.frame.width - 170), y: track.y + track.h / 2 }, easeOut(own / 0.3) * left(out), { anchor: "center", color: look });
    }
    query(g, { data, p, out, scene, theme });
  },
});

/** All tracks as the bars of a spectrum. A bell moves along them, and what answers to it stays up. */
export const spectrum = defineAnimation<"search">({
  id: "mixdown/spectrum",
  handles: "search",
  draw(g, shot) {
    const { data, p, out, scene, theme, visits } = shot;
    const { colors } = theme;
    const tape = tapeOf(scene);
    const space = ahead(shot);
    const alpha = easeOut(p / 0.1) * left(out);
    const wide = scene.frame.width > scene.frame.height;
    const box: Box = { x: space.x, y: tape.y + tape.h * (wide ? 0.24 : 0.3), w: space.w, h: Math.min(wide ? 380 : 320, tape.h * 0.5) };
    g.save();
    g.globalAlpha *= alpha;
    plate(g, box, 14, fade(colors.panel, 0.95));
    const inner = { x: box.x + 26, y: box.y + 54, w: box.w - 52, h: box.h - 78 };
    const files = [...scene.files].sort((a, b) => a.group - b.group || a.index - b.index);
    const each = inner.w / Math.max(6, files.length);
    const first = inner.x + (inner.w - each * files.length) / 2;
    const bell = part(p, 0.08, 0.9) * 1.3 - 0.15;
    const width = 0.11;
    for (let row = 1; row <= 3; row++) line(g, [{ x: inner.x, y: inner.y + (inner.h * row) / 4 }, { x: inner.x + inner.w, y: inner.y + (inner.h * row) / 4 }], 1, fade(scene.scenery.line, 0.25));
    const tops: { file: FileState; at: Point; k: number }[] = [];
    for (const [index, file] of files.entries()) {
      const k = (index + 0.5) / files.length;
      const key = hash(file.path);
      const hit = visits.find((visit) => visit.file.path === file.path);
      const own = 0.1 + 0.16 * noise(key, 5) + 0.07 * Math.sin(scene.t * (5 + 4 * noise(key, 8)) + key);
      const lifted = 0.34 * Math.exp(-(((k - bell) / width) ** 2));
      const found = hit ? pop(hit.p / 0.5) * 0.92 : 0;
      const high = clamp(Math.max(own + lifted, found), 0.03, 1) * inner.h;
      const color = hit && hit.p > 0 ? colors.look : mix(ownColor(scene, file.group), colors.panel, 0.45);
      // Lamps on top of each other, as on a machine, and not solid bars.
      const step = inner.h / 22;
      g.beginPath();
      for (let lamp = 0; lamp < Math.round(high / step); lamp++) g.rect(first + index * each + each * 0.12, inner.y + inner.h - (lamp + 1) * step + 1.5, each * 0.76, step - 3);
      g.fillStyle = color;
      g.fill();
      if (hit && hit.p > 0) tops.push({ file, at: { x: first + (index + 0.5) * each, y: inner.y + inner.h - high }, k: easeOut(hit.p / 0.4) });
    }
    g.beginPath();
    for (let step = 0; step <= 80; step++) {
      const k = step / 80;
      const point = { x: inner.x + inner.w * k, y: inner.y + inner.h * (1 - 0.06 - 0.78 * Math.exp(-(((k - bell) / width) ** 2))) };
      step === 0 ? g.moveTo(point.x, point.y) : g.lineTo(point.x, point.y);
    }
    g.lineWidth = 3;
    g.strokeStyle = mix(colors.look, "#ffffff", 0.2);
    g.stroke();
    g.restore();
    // Names step down from left to right, so that those of neighbours do not cover each other.
    for (const [nth, { file, at, k }] of tops.entries()) label(g, scene, shortName(file.path), { x: at.x, y: box.y - 14 - (nth % 3) * 48 }, k * alpha, { color: colors.look });
    for (const [nth, { at, k }] of tops.entries()) line(g, [{ x: at.x, y: box.y - 14 - (nth % 3) * 48 }, { x: at.x, y: at.y - 6 }], 2, fade(colors.look, 0.6 * k * alpha));
    query(g, { data, p, out, scene, theme });
  },
});

