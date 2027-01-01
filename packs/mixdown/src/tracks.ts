import { clamp, easeOut, fade, mix, part, rounded, shortName, tail, write, type Brush, type FileState, type Point, type Scene } from "@atogaki/stage";
import { RULER } from "./desk.js";
import { disc, knob, ladder, line, paint, plate } from "./hardware.js";
import { ownColor } from "./kit.js";
import type { Clip, Mark, Song } from "./song.js";
import { traceWave } from "./wave.js";

/** Everything that runs with the tape: the grid, the tracks with their clips, the marks on the ruler, and the playhead. */

/** Seconds of tape between two lines of the grid, and lines from one strong one to the next. */
const BEAT = 0.5;
const BAR = 4;

/** Lines of the grid in view, with their places. When the whole song is in view, only some of them are left. */
function beats(song: Song, t: number): { place: number; strong: boolean }[] {
  const [from, to] = song.visible(t);
  const each = BEAT * 2 ** Math.max(0, Math.ceil(Math.log2(44 / (song.scale(t) * BEAT))));
  const found: { place: number; strong: boolean }[] = [];
  for (let index = Math.max(0, Math.ceil(from / each)); index * each < to; index++) found.push({ place: index * each, strong: index % BAR === 0 });
  return found;
}

/** The empty tape with its grid. While the tape is held up, the lines near the playhead give way a little. */
export function grid(g: Brush, scene: Scene, song: Song): void {
  const { scenery, t } = scene;
  const { names } = song.desk;
  const { top, bottom } = song.area(t);
  const now = song.headX(t);
  const halted = song.halted(t);
  // What is recorded lies on slightly lighter ground than the tape that is still empty.
  g.fillStyle = fade(scenery.horizon, 0.5);
  g.fillRect(names, top - 8, Math.max(0, now - names), bottom - top + 8);
  for (const strong of [false, true]) {
    g.beginPath();
    for (const beat of beats(song, t)) {
      if (beat.strong !== strong) continue;
      const x = song.x(beat.place, t);
      const bend = 26 * halted * Math.exp(-(((x - now) / 230) ** 2)) * (x < now ? 1 : -1);
      g.moveTo(x, top - 8);
      g.quadraticCurveTo(x + bend, (top + bottom) / 2, x, bottom);
    }
    g.lineWidth = strong ? 1.5 : 1;
    g.strokeStyle = fade(scenery.line, strong ? 0.34 : 0.15);
    g.stroke();
  }
}

/** The bare tracks: a band for each, and a thin line between them. Empty ones go on above and below as lines. */
export function bands(g: Brush, scene: Scene, song: Song): void {
  const { scenery, t, frame } = scene;
  const { names } = song.desk;
  const { top, bottom } = song.area(t);
  let [high, low] = [top, top];
  for (const [index, file] of scene.files.entries()) {
    const { y, h } = song.lane(file.path, t);
    [high, low] = [index === 0 ? y : Math.min(high, y), Math.max(low, y + h)];
    if (h < 1) continue;
    const lit = 0.03 + 0.045 * file.seen + 0.09 * file.heat;
    g.fillStyle = fade(mix(ownColor(scene, file.group), scene.theme.colors.bad, file.bad), lit);
    g.fillRect(names, y + 1, frame.width - names, Math.max(0, h - 2));
    g.fillStyle = fade(scenery.line, 0.2);
    g.fillRect(names, Math.round(y + h) - 1, frame.width - names, 1);
  }
  g.fillStyle = fade(scenery.line, 0.1);
  for (let y = low + 46; y < bottom; y += 46) g.fillRect(names, Math.round(y), frame.width - names, 1);
  for (let y = high - 72; y > top; y -= 46) g.fillRect(names, Math.round(y), frame.width - names, 1);
}

/** One clip. Takes are solid, and what an agent only listened to is a slim, light one. A take that a check complained about hits the limits of its track. */
function clip(g: Brush, scene: Scene, song: Song, file: FileState, item: Clip): void {
  const { t, theme, frame } = scene;
  const { colors } = theme;
  const head = song.head(t);
  const live = song.finale(t) > 0 ? item.to : Math.min(item.to, song.tape(t));
  if (t < item.start || live <= item.from) return;
  const x = (place: number) => song.x(place, t);
  const [left, right] = [x(item.from), x(live)];
  if (right < song.desk.names || left > frame.width) return;
  const lane = song.lane(file.path, t);
  const slim = item.kind === "listen";
  const h = Math.max(2, slim ? Math.min(lane.h * 0.5, 34) : lane.h - Math.min(6, lane.h * 0.18));
  const middle = lane.y + lane.h / 2;
  const box = { x: left + 0.5, y: middle - h / 2, w: Math.max(2, right - left - 2), h };
  const own = ownColor(scene, file.group);
  const isFaulty = item.faulty !== undefined && t > item.faulty;
  const wrong = isFaulty ? (item.cleared === undefined || t < item.cleared ? easeOut((t - (item.faulty as number)) / 0.3) : 1 - easeOut((t - item.cleared) / 0.5)) : 0;
  // A faulty take that has been replaced stays on the tape, but muted.
  const muted = item.replaced && isFaulty ? 1 - wrong : 0;
  const played = song.finale(t) >= 1 && head >= item.from && head <= item.to ? 1 : 0;
  const body = mix(mix(own, colors.bad, wrong), scene.scenery.sky, 0.62 * muted);
  rounded(g, box, Math.min(6, h / 3));
  g.fillStyle = slim ? fade(body, 0.2 + 0.25 * played) : mix(body, "#ffffff", 0.18 * played);
  g.fill();
  if (slim && h > 6) {
    g.lineWidth = 1.5;
    g.strokeStyle = fade(body, 0.6);
    g.stroke();
  }
  if (h < 7) return;
  // The louder a take is where it should not be, the flatter its tops.
  const over = 1 + 2.4 * Math.max(wrong, 0.6 * muted);
  const level = (place: number) => Math.min(0.94, song.loud(item, place) * 0.95 * over);
  const [from, to] = [Math.max(item.from, song.visible(t)[0]), Math.min(live, song.visible(t)[1])];
  const ink = slim ? fade(mix(own, "#ffffff", 0.15), 0.85) : mix(body, scene.theme.colors.panel, 0.66);
  const half = h / 2 - 1;
  traceWave(g, x, from, to, middle, half, level);
  g.fillStyle = ink;
  g.fill();
  // The newest lines are still bright, until shortly after the take.
  const fresh = !slim && song.on(file.path).findLast((other) => other.start <= t && other.kind !== "listen") === item ? clamp(file.fresh / Math.max(1, item.added)) * (1 - part(t, item.end, item.end + 0.7)) : 0;
  const late = Math.max(from, live - Math.min(0.9, 0.12 + item.added / 60));
  if (fresh > 0.03 && late < to) {
    const shine = g.createLinearGradient(x(late), 0, x(to), 0);
    shine.addColorStop(0, fade(body, 0));
    shine.addColorStop(1, fade(mix(body, "#ffffff", 0.8), 0.95 * fresh));
    traceWave(g, x, late, to, middle, half, level);
    g.fillStyle = shine;
    g.fill();
  }
}

/** Everything that has been recorded so far. */
export function clips(g: Brush, scene: Scene, song: Song): void {
  const { names } = song.desk;
  g.save();
  g.beginPath();
  g.rect(names, 0, scene.frame.width - names, song.desk.deck);
  g.clip();
  for (const mark of song.marks) through(g, scene, song, mark);
  for (const item of song.clips) {
    const file = scene.file(item.path);
    if (file) clip(g, scene, song, file, item);
  }
  g.restore();
}

/** The color of a mark on the ruler. */
function markColor({ theme: { colors } }: Scene, kind: Mark["kind"]): string {
  return { pass: colors.good, done: colors.mutedOnPanel, fail: colors.bad, commit: colors.agent, web: colors.look, spawn: colors.agent, search: colors.look, prompt: colors.onPanel }[kind];
}

/** The line that a mark draws through all tracks. A search leaves dots, with a notch on every track where it found something. */
function through(g: Brush, scene: Scene, song: Song, mark: Mark): void {
  const { t } = scene;
  if (t < mark.at) return;
  const x = song.x(mark.place, t);
  const { top, bottom } = song.area(t);
  const color = markColor(scene, mark.kind);
  const k = easeOut((t - mark.at) / 0.3);
  const quiet = mark.kind === "search" || mark.kind === "web" || mark.kind === "done" || mark.kind === "prompt" || mark.kind === "spawn";
  if (quiet) g.setLineDash([2, 7]);
  line(g, [{ x, y: top - 8 }, { x, y: top - 8 + (bottom - top + 8) * k }], quiet ? 1.5 : 2, fade(color, quiet ? 0.4 : 0.6));
  g.setLineDash([]);
  for (const path of mark.paths) {
    const { y, h } = song.lane(path, t);
    plate(g, { x: x - 2.5, y: y + 2, w: 5, h: Math.max(2, (h - 4) * k) }, 2.5, color);
  }
}

/** The sign of a mark: a flag on the ruler with a shape for what it was. */
export function flag(g: Brush, scene: Scene, { x, y }: Point, kind: Mark["kind"], size = 1): void {
  if (size <= 0) return;
  const { panel } = scene.theme.colors;
  const color = markColor(scene, kind);
  const r = 11 * size;
  if (kind === "search" || kind === "done" || kind === "prompt") return disc(g, { x, y }, r * 0.36, color);
  if (kind === "commit") {
    line(g, [{ x, y: y - r }, { x: x + r, y }, { x, y: y + r }, { x: x - r, y }, { x, y: y - r }, { x: x + r, y }], 2, color);
    g.fillStyle = color;
    g.fill();
    return;
  }
  plate(g, { x: x - r, y: y - r, w: r * 2, h: r * 2 }, 5 * size, color);
  const ink = { ...(kind === "fail" || kind === "pass" ? { width: 3 * size } : { width: 2.4 * size }) };
  const draw = (...points: [number, number][]) => line(g, points.map(([dx, dy]) => ({ x: x + dx * r, y: y + dy * r })), ink.width, panel);
  if (kind === "pass") draw([-0.48, 0.04], [-0.12, 0.42], [0.5, -0.4]);
  if (kind === "fail") {
    draw([-0.42, -0.42], [0.42, 0.42]);
    draw([0.42, -0.42], [-0.42, 0.42]);
  }
  if (kind === "web") {
    draw([-0.5, 0], [0.05, 0]);
    disc(g, { x: x + r * 0.28, y }, r * 0.26, panel);
  }
  if (kind === "spawn") for (const side of [-0.5, 0, 0.5]) draw([-0.5, 0], [0.5, side]);
}

/** The ruler above the tracks: a tick for every line of the grid, and the marks. */
export function ruler(g: Brush, scene: Scene, song: Song): void {
  const { t, scenery, frame } = scene;
  const { names } = song.desk;
  const { top } = song.area(t);
  const y = top - 66 + RULER;
  g.save();
  g.beginPath();
  g.rect(names, y - 24, frame.width - names, 48);
  g.clip();
  for (const { place, strong } of beats(song, t)) {
    const x = song.x(place, t);
    line(g, [{ x, y: y + 18 }, { x, y: y + (strong ? 6 : 12) }], strong ? 2 : 1.5, fade(scenery.line, strong ? 0.8 : 0.45));
  }
  const shown = song.marks.filter((mark) => t >= mark.at);
  for (const mark of shown) flag(g, scene, { x: song.x(mark.place, t), y: y - 3 }, mark.kind, easeOut((t - mark.at) / 0.25));
  g.restore();
}

/** The line of the playhead, through all tracks. */
export function playhead(g: Brush, scene: Scene, song: Song): void {
  const { t, theme } = scene;
  const x = song.headX(t);
  const { top, bottom } = song.area(t);
  const color = mix(theme.colors.agent, theme.colors.bad, song.halted(t));
  g.fillStyle = fade(color, 0.1);
  g.fillRect(x - 7, top - 8, 14, bottom - top + 8);
  plate(g, { x: x - 1.5, y: top - 14, w: 3, h: bottom - top + 14 }, 1.5, color);
  g.beginPath();
  g.moveTo(x - 9, top - 26);
  g.lineTo(x + 9, top - 26);
  g.lineTo(x, top - 11);
  g.closePath();
  g.fillStyle = color;
  g.fill();
}

/**
 * The column at the left: for every track a knob with a lamp, its name, and a
 * meter. A track that nobody has opened is dark, and one in use is lit. Names
 * get smaller with their tracks, and very narrow tracks go without.
 */
export function names(g: Brush, scene: Scene, song: Song): void {
  const { t, theme, scenery } = scene;
  const { colors } = theme;
  const { column, metal } = paint(scene);
  const { names: wide, deck } = song.desk;
  const { top, bottom } = song.area(t);
  g.fillStyle = column;
  g.fillRect(0, 0, wide, deck);
  g.fillStyle = fade(scenery.line, 0.3);
  g.fillRect(wide - 1, 0, 1, deck);
  for (const folder of song.folders) {
    const label = song.label(folder, t);
    const own = ownColor(scene, folder.group);
    const tracks = folder.tracks.map((file) => scene.file(file.path) as FileState);
    const used = Math.max(...tracks.map((file) => Math.max(file.seen * 0.55, file.heat)));
    const last = song.lane((tracks.at(-1) as FileState).path, t);
    const first = song.lane((tracks[0] as FileState).path, t);
    if (last.y + last.h - first.y > 2) plate(g, { x: 0, y: first.y + 1.5, w: 7, h: last.y + last.h - first.y - 3 }, 2, mix(own, column, 0.5 - 0.5 * used));
    const size = Math.min(18, label.h * 0.72);
    if (label.h > 8 && folder.dir) write(g, scene, tail(folder.dir, Math.floor((wide - 30) / (size * 0.6))), 18, label.y + label.h * 0.56, { size, weight: 800, color: mix(own, column, 0.35 - 0.35 * used), alpha: part(label.h, 8, 13), scenery: true });
  }
  for (const file of scene.files) {
    const { y, h } = song.lane(file.path, t);
    if (h < 2) continue;
    const middle = y + h / 2;
    const own = mix(ownColor(scene, file.group), colors.bad, file.bad);
    if (file.heat > 0.01) plate(g, { x: 7, y: y + 1, w: wide - 8, h: h - 2 }, 0, fade(mix(file.touch === "edit" ? colors.agent : colors.look, colors.bad, file.bad), 0.13 * file.heat));
    g.fillStyle = fade(scenery.line, 0.16);
    g.fillRect(7, Math.round(y + h) - 1, wide - 8, 1);
    const radius = clamp(h * 0.3, 3, 11);
    const lamp = file.bad > 0.05 ? colors.bad : file.touch === "edit" ? colors.agent : colors.look;
    if (h > 11) knob(g, scene, { x: 30, y: middle }, radius, file.lines, mix(own, column, 0.55 - 0.55 * Math.max(file.seen, file.created ? file.born : 0)), lamp, Math.max(file.heat, file.bad * (0.75 + 0.25 * Math.sin(t * 5))));
    if (h > 15) {
      const name = shortName(file.path);
      const room = wide - 50 - 22;
      // As large as the track allows, as long as all of the name fits.
      const size = clamp(Math.min(h * 0.44 + 3, room / (name.length * 0.602)), Math.min(h * 0.62, 20), 26 + 10 * part(h, 110, 180));
      const known = Math.max(file.seen, file.created ? 1 : 0);
      write(g, scene, tail(name, Math.floor(room / (size * 0.602) + 0.01)), 50, middle + 1, { size, weight: file.heat > 0.3 ? 800 : 500, color: mix(mix(metal, colors.mutedOnPanel, 0.45), mix(colors.onPanel, colors.bad, file.bad * 0.6), known), scenery: size < 20, alpha: part(h, 15, 20) });
    }
    ladder(g, { x: wide - 15, y: y + 2, w: 8, h: h - 4 }, song.level(file.path, t) * 1.15, own, fade(metal, 0.28));
  }
  g.fillStyle = column;
  g.fillRect(0, bottom, wide, deck - bottom);
  g.fillRect(0, 0, wide, top - 1);
  g.fillStyle = fade(scenery.line, 0.3);
  g.fillRect(0, Math.round(top - 8), wide, 1);
}

