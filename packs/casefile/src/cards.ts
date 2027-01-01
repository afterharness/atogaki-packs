import { clamp, fade, measure, mix, shortName, typeOnly, write, type Box, type Brush, type FileState, type Scene } from "@atogaki/stage";
import { PIN, type Spot } from "./layout.js";
import { noise, onPaper, outline, type Tones } from "./material.js";

/** The sheets that files are. Everything here draws with the pin at 0, 0, so that a sheet turns and grows around it. */

/** Lines of a file that one more sheet below the first one stands for, and the most of them. */
const SHEET = 170;
const SHEETS = 4;

/** Space between two typed rows. */
const ROW = 9.5;

/** The color of a folder, on its tape and its pins. */
export const folderColor = ({ theme }: Scene, group: number): string => theme.colors.files[group % theme.colors.files.length] as string;

/**
 * Breaks a file's name into at most two lines that fit, after a sign or
 * before a capital letter. Only what is too long even then is cut.
 */
export function nameLines(name: string, most: number): string[] {
  if (name.length <= most) return [name];
  let cut = 0;
  for (let at = 1; at <= Math.min(most, name.length - 1); at++) if (/[-_./]/.test(name[at - 1] as string) || /[a-z][A-Z]/.test(name.slice(at - 1, at + 1)) || (name[at] === "." && at > 1)) cut = at;
  if (cut < name.length * 0.25) cut = most;
  const rest = name.slice(cut);
  return [name.slice(0, cut), rest.length <= most ? rest : `…${rest.slice(1 - most)}`];
}

/** The name on a sheet, with its middle at `y`. Returns how many lines it takes. */
function title(g: Brush, scene: Scene, file: FileState, w: number, y: number, tones: Tones, alpha: number): number {
  const name = typeOnly(shortName(file.path));
  const font = scene.theme.fonts.display;
  const room = w - 18;
  const style = { size: 17, color: tones.ink, font, scenery: true, align: "center", alpha } as const;
  const wide = measure(g, scene, name, style);
  if (wide <= room) {
    write(g, scene, name, 0, y, style);
    return 1;
  }
  if (wide * 0.82 <= room) {
    write(g, scene, name, 0, y, { ...style, size: 14 });
    return 1;
  }
  const lines = nameLines(name, Math.floor((room / (wide * (12.5 / 17))) * name.length));
  const size = Math.min(14.5, (12.5 * room) / Math.max(...lines.map((line) => measure(g, scene, line, { ...style, size: 12.5 }))));
  for (const [index, line] of lines.entries()) write(g, scene, line, 0, y - 10 + index * 15, { ...style, size, line: index });
  return lines.length;
}

/** Strokes for typed rows, indented the way code is. The latest ones are still dark. */
function typed(g: Brush, scene: Scene, file: FileState, w: number, top: number, bottom: number, tones: Tones): void {
  const rows = Math.max(2, Math.floor((bottom - top) / ROW));
  const fresh = file.fresh > 0.4 ? clamp(Math.ceil((file.fresh / Math.max(1, file.lines)) * rows), 1, rows) : 0;
  const strong = clamp(file.fresh / 2);
  for (const isNew of [false, true]) {
    g.beginPath();
    let indent = 0;
    for (let row = 0; row < rows; row++) {
      const [turn, long] = [noise(file.index, row * 2), noise(file.index, row * 2 + 1)];
      indent = row === 0 ? 0 : clamp(indent + (turn < 0.3 ? -1 : turn > 0.62 ? 1 : 0), 0, 3);
      if (isNew !== row >= rows - fresh || (long < 0.1 && !isNew)) continue;
      const from = -w / 2 + 13 + indent * 9;
      const y = top + row * ROW;
      const wide = Math.max(12, (w / 2 - 14 - from) * (0.28 + 0.72 * long));
      g.moveTo(from, y);
      if (wide > 42) {
        g.lineTo(from + wide * 0.34, y);
        g.moveTo(from + wide * 0.34 + 6, y);
      }
      g.lineTo(from + wide, y);
    }
    g.lineWidth = isNew ? 3.4 + strong : 2.8;
    g.lineCap = "butt";
    g.strokeStyle = isNew ? mix(tones.ink, onPaper(scene.theme, scene.theme.colors.good), strong) : fade(tones.ink, 0.42);
    g.stroke();
  }
}

/** Handwriting on ruled paper. */
function written(g: Brush, scene: Scene, file: FileState, w: number, top: number, bottom: number, tones: Tones): void {
  const gap = 13;
  const rows = Math.max(1, Math.floor((bottom - top) / gap));
  g.beginPath();
  for (let row = 0; row < rows; row++) {
    g.moveTo(-w / 2 + 2, top + row * gap + 4);
    g.lineTo(w / 2 - 2, top + row * gap + 4);
  }
  g.lineWidth = 0.9;
  g.strokeStyle = fade(mix(scene.theme.colors.look, tones.paper, 0.35), 0.5);
  g.stroke();
  const fresh = file.fresh > 0.4 ? clamp(Math.ceil((file.fresh / Math.max(1, file.lines)) * rows), 1, rows) : 0;
  for (const isNew of [false, true]) {
    g.beginPath();
    for (let row = 0; row < rows; row++) {
      if (isNew !== row >= rows - fresh) continue;
      const end = w / 2 - 14 - noise(file.index, row) * w * 0.34;
      const y = top + row * gap;
      let x = -w / 2 + 14;
      g.moveTo(x, y);
      for (let letter = 0; x < end; letter++) {
        const step = 4 + 3.4 * noise(file.index + row, letter);
        const high = (noise(file.index + row, letter + 60) - 0.35) * 8.5;
        if (noise(file.index + row, letter + 120) < 0.13) g.moveTo((x += 6), y);
        g.quadraticCurveTo(x + step * 0.5, y - high, (x += step), y + (letter % 2 ? 1 : -1));
      }
    }
    g.lineWidth = isNew ? 2.1 : 1.5;
    g.lineCap = "round";
    g.strokeStyle = isNew ? mix(tones.ink, onPaper(scene.theme, scene.theme.colors.good), clamp(file.fresh / 2)) : fade(tones.ink, 0.6);
    g.stroke();
  }
}

/** Entries of an index card: a word, a dot, and what belongs to it. */
function entries(g: Brush, scene: Scene, file: FileState, w: number, top: number, bottom: number, tones: Tones): void {
  const gap = 12.5;
  const rows = Math.max(1, Math.floor((bottom - top) / gap));
  const fresh = file.fresh > 0.4 ? clamp(Math.ceil((file.fresh / Math.max(1, file.lines)) * rows), 1, rows) : 0;
  g.beginPath();
  for (let row = 0; row < rows; row++) {
    g.moveTo(-w / 2 + 2, top + row * gap + 5);
    g.lineTo(w / 2 - 2, top + row * gap + 5);
  }
  g.lineWidth = 0.8;
  g.strokeStyle = fade(tones.ink, 0.16);
  g.stroke();
  for (const isNew of [false, true]) {
    g.beginPath();
    for (let row = 0; row < rows; row++) {
      if (isNew !== row >= rows - fresh) continue;
      const y = top + row * gap;
      g.moveTo(-w / 2 + 13, y);
      g.lineTo(-w / 2 + 26 + 26 * noise(file.index, row), y);
      g.moveTo(-8, y);
      g.lineTo(6 + (w / 2 - 24) * noise(file.index, row + 30), y);
    }
    g.lineWidth = isNew ? 3.6 : 2.8;
    g.lineCap = "butt";
    g.strokeStyle = isNew ? mix(tones.ink, onPaper(scene.theme, scene.theme.colors.good), clamp(file.fresh / 2)) : fade(tones.ink, 0.46);
    g.stroke();
  }
}

/**
 * What a photograph shows, in three flat tones: stairs, a window, a road, a
 * key, or a bridge. Simple enough to be told apart when they are small.
 */
export function picture(g: Brush, which: number, w: number, h: number, dark: string, mid: string, light: string): void {
  const shape = (color: string, ...points: [number, number][]) => {
    g.beginPath();
    for (const [index, [x, y]] of points.entries()) index === 0 ? g.moveTo(x * w, y * h) : g.lineTo(x * w, y * h);
    g.closePath();
    g.fillStyle = color;
    g.fill();
  };
  const disc = (color: string, x: number, y: number, r: number) => {
    g.beginPath();
    g.arc(x * w, y * h, r * h, 0, Math.PI * 2);
    g.fillStyle = color;
    g.fill();
  };
  const all: [number, number][] = [[0, 0], [1, 0], [1, 1], [0, 1]];
  const motif = which % 5;
  if (motif === 0) {
    shape(mid, ...all);
    for (let step = 0; step < 5; step++) {
      const [x, y] = [0.12 + step * 0.17, 0.86 - step * 0.16];
      shape(light, [x, y], [1, y], [1, y + 0.05], [x, y + 0.05]);
      shape(dark, [x, y + 0.05], [1, y + 0.05], [1, y + 0.16], [x, y + 0.16]);
    }
  } else if (motif === 1) {
    shape(dark, ...all);
    for (const [x, y] of [[0.3, 0.14], [0.52, 0.14], [0.3, 0.42], [0.52, 0.42]] as const) shape(light, [x, y], [x + 0.18, y], [x + 0.18, y + 0.24], [x, y + 0.24]);
    shape(mid, [0.22, 0.7], [0.78, 0.7], [1, 1], [0.06, 1]);
  } else if (motif === 2) {
    shape(light, ...all);
    shape(dark, [0, 0.46], [1, 0.46], [1, 1], [0, 1]);
    shape(mid, [0.48, 0.46], [0.52, 0.46], [0.9, 1], [0.1, 1]);
    for (const [x, high] of [[0.14, 0.4], [0.3, 0.24], [0.39, 0.14]] as const) shape(dark, [x, 0.48 - high], [x + 0.016, 0.48 - high], [x + 0.016, 0.5], [x, 0.5]);
    disc(mid, 0.76, 0.24, 0.09);
  } else if (motif === 3) {
    shape(mid, ...all);
    disc(dark, 0.3, 0.5, 0.25);
    disc(mid, 0.3, 0.5, 0.13);
    shape(dark, [0.42, 0.45], [0.88, 0.45], [0.88, 0.55], [0.42, 0.55]);
    for (const x of [0.66, 0.79]) shape(dark, [x, 0.5], [x + 0.07, 0.5], [x + 0.07, 0.74], [x, 0.74]);
  } else {
    shape(light, ...all);
    shape(mid, [0, 0.66], [1, 0.66], [1, 1], [0, 1]);
    shape(dark, [0, 0.52], [1, 0.52], [1, 0.58], [0, 0.58]);
    for (const x of [0.24, 0.7]) shape(dark, [x, 0.16], [x + 0.05, 0.16], [x + 0.05, 0.8], [x, 0.8]);
    g.beginPath();
    g.moveTo(0, h * 0.5);
    g.quadraticCurveTo(w * 0.14, h * 0.44, w * 0.26, h * 0.17);
    g.quadraticCurveTo(w * 0.49, h * 0.74, w * 0.72, h * 0.17);
    g.quadraticCurveTo(w * 0.84, h * 0.44, w, h * 0.5);
    g.lineWidth = h * 0.022;
    g.strokeStyle = dark;
    g.stroke();
  }
}

/** The front of a sheet: its name, and in shapes what is on it. */
export function face(g: Brush, scene: Scene, file: FileState, { kind }: Spot, tones: Tones): void {
  const { w, h } = file.box;
  const own = folderColor(scene, file.group);
  outline(g, w, h, file.index, 1.2, kind === "note" ? 7 : 0);
  g.fillStyle = kind === "photo" ? mix(tones.paper, "#ffffff", 0.3) : kind === "card" ? mix(tones.paper, own, 0.1) : tones.paper;
  g.fill();
  g.lineWidth = 0.8;
  g.strokeStyle = fade(tones.ink, 0.25);
  g.stroke();
  const line = (y: number, color: string, width: number) => {
    g.beginPath();
    g.moveTo(8, y);
    g.lineTo(w - 8, y);
    g.lineWidth = width;
    g.strokeStyle = color;
    g.stroke();
  };
  // All names are at the foot, where no string that runs from pin to pin covers them.
  g.save();
  g.translate(w / 2, 0);
  const lines = title(g, scene, file, w, h - 17, tones, 1);
  g.restore();
  const foot = h - (lines > 1 ? 40 : 31);
  if (kind === "photo") {
    const [inner, high] = [w - 18, foot - 12];
    g.save();
    g.translate(9, 10);
    g.beginPath();
    g.rect(0, 0, inner, high);
    g.clip();
    picture(g, Math.floor(noise(file.index, 77) * 5), inner, high, mix(tones.ink, tones.paper, 0.12), mix(tones.ink, tones.paper, 0.48), mix(tones.ink, tones.paper, 0.78));
    g.restore();
    return;
  }
  line(foot, kind === "card" ? mix(own, tones.ink, 0.25) : fade(tones.ink, 0.35), kind === "card" ? 2 : 1);
  g.save();
  g.translate(w / 2, 0);
  if (kind === "page") typed(g, scene, file, w, 27, foot - 7, tones);
  else if (kind === "note") written(g, scene, file, w, 29, foot - 7, tones);
  else entries(g, scene, file, w, 29, foot - 7, tones);
  g.restore();
}

/** The back of a sheet that nobody has turned over yet. */
export function back(g: Brush, scene: Scene, file: FileState, { kind }: Spot, tones: Tones): void {
  const { w, h } = file.box;
  outline(g, w, h, file.index, 1.2, kind === "note" ? 7 : 0);
  g.fillStyle = tones.back;
  g.fill();
  g.lineWidth = 0.8;
  g.strokeStyle = fade(tones.ink, 0.3);
  g.stroke();
  if (kind !== "photo") return;
  // The glue on the back of a print, as four corners.
  g.beginPath();
  for (const [x, y, dx, dy] of [[14, 16, 1, 1], [w - 14, 16, -1, 1], [14, h - 14, 1, -1], [w - 14, h - 14, -1, -1]] as const) {
    g.moveTo(x + dx * 16, y);
    g.lineTo(x, y);
    g.lineTo(x, y + dy * 16);
  }
  g.lineWidth = 1.4;
  g.strokeStyle = fade(tones.ink, 0.16);
  g.stroke();
}

/** More sheets below the first one: the longer a file, the thicker its stack. */
export function stack(g: Brush, file: FileState, { kind }: Spot, tones: Tones): void {
  const more = clamp(file.lines / SHEET, 0, SHEETS);
  const { w, h } = file.box;
  for (let sheet = Math.ceil(more); sheet > 0; sheet--) {
    const out = clamp(more - sheet + 1);
    g.save();
    g.translate(sheet * 2.6 * out, sheet * 3 * out);
    g.rotate((noise(file.index, sheet + 40) - 0.5) * 0.05 * out);
    outline(g, w, h, file.index + sheet * 7, 1.2, kind === "note" ? 7 : 0);
    g.fillStyle = mix(tones.paper, tones.ink, 0.1 + 0.05 * sheet);
    g.fill();
    g.lineWidth = 0.8;
    g.strokeStyle = fade(tones.ink, 0.35);
    g.stroke();
    g.restore();
  }
}

/** How far a sheet is turned around its pin. In trouble it hangs askew, as if somebody had torn at it. */
export const lean = ({ tilt }: Spot, { index, heat, bad }: FileState): number => tilt * (1 - 0.5 * heat) + (noise(index, 9) > 0.5 ? 0.1 : -0.1) * bad;

/** Moves the brush from a pin to the corner of the sheet that hangs on it. */
export const fromPin = (g: Brush, w: number): void => g.translate(-w / 2, -PIN);

/** The strips of type on the pinned prompt. Too small to be read there, so they are only strokes. */
export function strips(g: Brush, tones: Tones, { w, h }: Box): void {
  for (let row = 0; row < 4; row++) {
    const wide = (w - 36) * (row === 3 ? 0.55 : 0.84 + 0.16 * noise(5, row));
    const y = 27 + row * ((h - 38) / 4);
    g.fillStyle = mix(tones.paper, "#ffffff", 0.45);
    g.fillRect(18, y, wide, 17);
    g.beginPath();
    for (let x = 24, word = 0; x < wide + 8; word++) {
      const long = Math.min(wide + 10 - x, 12 + 26 * noise(row + 20, word));
      g.moveTo(x, y + 9);
      g.lineTo(x + long, y + 9);
      x += long + 7;
    }
    g.lineWidth = 4.4;
    g.lineCap = "butt";
    g.strokeStyle = fade(tones.ink, 0.66);
    g.stroke();
  }
}
