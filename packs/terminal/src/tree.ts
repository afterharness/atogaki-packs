import { clamp, easeOut, fade, mix, write, type AgentState, type Box, type Brush, type FileInfo, type FileState, type Scene } from "@atogaki/stage";
import { crop, fill, hash, panes, shades, sign } from "./ui.js";

/** Height of one row. */
export const ROW = 33;

const INDENT = 18;

interface Row {
  /** Set for files. */
  path?: string;
  label: string;
  depth: number;
  /** The files in it, or the file itself. */
  holds: string[];
}

interface Folder {
  folders: Map<string, Folder>;
  files: { name: string; path: string }[];
}

/**
 * Lists paths the way a file tree does: folders first, each followed by what
 * is in it. Folders that hold nothing but one folder share a row with it.
 */
export function rows(paths: string[]): Row[] {
  const root: Folder = { folders: new Map(), files: [] };
  for (const path of paths) {
    const parts = path.split("/").filter(Boolean);
    const name = parts.pop() ?? path;
    let folder = root;
    for (const part of parts) {
      if (!folder.folders.has(part)) folder.folders.set(part, { folders: new Map(), files: [] });
      folder = folder.folders.get(part) as Folder;
    }
    folder.files.push({ name, path });
  }
  const list: Row[] = [];
  const visit = (folder: Folder, depth: number): string[] => {
    const held: string[] = [];
    for (let [label, inner] of [...folder.folders].sort(([a], [b]) => (a < b ? -1 : 1))) {
      while (inner.files.length === 0 && inner.folders.size === 1) {
        const [name, only] = [...inner.folders][0] as [string, Folder];
        label = `${label}/${name}`;
        inner = only;
      }
      const row: Row = { label, depth, holds: [] };
      list.push(row);
      row.holds = visit(inner, depth + 1);
      held.push(...row.holds);
    }
    for (const { name, path } of folder.files.sort((a, b) => (a.name < b.name ? -1 : 1))) {
      list.push({ path, label: name, depth, holds: [path] });
      held.push(path);
    }
    return held;
  };
  visit(root, 0);
  return list;
}

/** Every row with its position, given how far each file has appeared. A folder appears with its first file. */
function stacked(paths: string[], born: (path: string) => number): (Row & { y: number; open: number })[] {
  let y = 0;
  return rows(paths).map((row) => {
    const open = row.holds.reduce((most, path) => Math.max(most, born(path)), 0);
    const placed = { ...row, y, open };
    y += ROW * open;
    return placed;
  });
}

/** The rows of all files, in the order they were given. */
export function arrange(files: FileInfo[], born: number[], width: number): Box[] {
  const at = new Map(files.map((file, index) => [file.path, born[index] ?? 1]));
  const list = new Map(stacked(files.map((file) => file.path), (path) => at.get(path) ?? 1).map((row) => [row.path, row]));
  return files.map((file) => ({ x: 0, y: list.get(file.path)?.y ?? 0, w: width, h: ROW }));
}

/** Lines a file has gained in edits that are over or running. */
const touched = (file: FileState) => file.created ? file.born > 0 : Math.abs(file.lines - file.before) > 0.5;

/** The file tree, in world units: the camera scrolls it. */
export function tree(g: Brush, scene: Scene): void {
  const { theme, camera, frame } = scene;
  const { colors } = theme;
  const tone = shades(theme);
  const pane = panes(frame).tree;
  const offset = camera.y - frame.height / 2;
  const size = pane.w > 300 ? 22 : 20;
  g.save();
  g.beginPath();
  g.rect(pane.x, pane.y + offset, pane.w, pane.h);
  g.clip();
  for (const row of stacked(scene.files.map((file) => file.path), (path) => scene.file(path)?.born ?? 1)) {
    const middle = row.y + ROW / 2;
    if (row.open <= 0.02 || middle < pane.y + offset - ROW || middle > pane.y + pane.h + offset + ROW) continue;
    const x = 22 + row.depth * INDENT;
    g.globalAlpha = row.open;
    for (let level = 0; level < row.depth; level++) fill(g, { x: 28 + level * INDENT, y: row.y, w: 1.5, h: ROW * row.open }, tone.bar);
    const file = row.path === undefined ? undefined : scene.file(row.path);
    if (!file) {
      const busy = row.holds.reduce((most, path) => Math.max(most, scene.file(path)?.heat ?? 0), 0);
      sign(g, "open", x + 7, middle, 16, colors.mutedOnPanel);
      const room = Math.floor((pane.w - x - 30) / (size * 0.6));
      write(g, scene, row.label.length > room ? `…${row.label.slice(1 - room)}` : row.label, x + 24, middle, { size, color: mix(colors.files[0] as string, colors.onPanel, 0.5 * busy), weight: 800 });
      continue;
    }
    const color = file.touch === "edit" ? colors.good : colors.look;
    if (file.heat > 0.02) fill(g, { x: 0, y: row.y, w: pane.w, h: ROW }, fade(color, 0.22 * file.heat));
    if (file.bad > 0.02) fill(g, { x: 0, y: row.y, w: pane.w, h: ROW }, fade(colors.bad, 0.16 * file.bad));
    const extension = /\.\w+$/.exec(file.name)?.[0] ?? file.name;
    // Not the last color, which is close to the one for problems.
    sign(g, "dot", x + 7, middle, 22, colors.files[hash(extension) % (colors.files.length - 1)] as string);
    const changed = touched(file);
    const gain = Math.round(file.fresh);
    const note = gain > 0 && file.heat > 0.4 ? `+${gain}` : changed ? (file.created ? "A" : "M") : "";
    const room = Math.floor((pane.w - x - 48 - note.length * size * 0.6) / (size * 0.6));
    const calm = mix(tone.faint, colors.mutedOnPanel, 0.75);
    const text = changed ? (file.created ? colors.good : (colors.files[5] as string)) : mix(calm, colors.onPanel, Math.max(file.seen * 0.75, file.heat));
    write(g, scene, crop(file.name, room), x + 24, middle, { size, color: mix(text, colors.bad, file.bad), scenery: true });
    if (note) write(g, scene, note, pane.w - 14, middle, { size, color: file.created || gain ? colors.good : (colors.files[5] as string), weight: 800, align: "right" });
  }
  g.restore();
}

/** The cursor of the tree, sliding from file to file with the agent. */
export function pointer(g: Brush, scene: Scene, { y, presence, color }: AgentState): void {
  const pane = panes(scene.frame).tree;
  const busy = scene.files.reduce((most, file) => Math.max(most, file.heat), 0);
  if (y < pane.y - ROW || y > pane.y + pane.h - ROW) return;
  g.globalAlpha = clamp(presence) * easeOut(busy);
  fill(g, { x: 0, y, w: 6, h: ROW }, color ?? scene.theme.colors.agent);
}
