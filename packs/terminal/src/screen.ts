import { clamp, contrast, easeInOut, part, shortName, tail, write, type Box, type Brush, type Scene, type World } from "@atogaki/stage";
import { blank, editing, reading, type Edited } from "./buffer.js";
import { monitor, shell } from "./shell.js";
import { arrange, pointer, tree } from "./tree.js";
import { change, crop, fill, panes, shades, sign } from "./ui.js";

/** A file that was opened in the editor, and what for. */
interface View {
  path: string;
  start: number;
  end: number;
  agent: string;
  edit?: Edited & { removed: number };
}

/** How far the writing has got at `p` of an edit. The rest of the time is for reading it. */
export const written = (p: number) => part(p, 0.1, 0.84);

/** Every file opened until now, oldest first. */
function views(scene: Scene): View[] {
  return scene.steps.flatMap(({ step, start, end }): View[] => {
    if (step.action === "edit") return [{ path: step.data.path, start, end, agent: step.agent, edit: step.data }];
    if (step.action !== "read") return [];
    const each = (end - start) / step.data.paths.length;
    return step.data.paths.map((path, index) => ({ path, start: start + index * each, end: start + (index + 1) * each, agent: step.agent }));
  }).filter((view) => view.start <= scene.t).sort((a, b) => a.start - b.start);
}

/** Lines the file of a view had before the edit, or 0 if the edit created it. */
function before(scene: Scene, { path, start }: View): number {
  const file = scene.file(path);
  if (!file) return 0;
  const lines = scene.steps.filter((item) => item.start < start).reduce((sum, { step }) => sum + (step.action === "edit" && step.data.path === path ? step.data.added - step.data.removed : 0), file.before);
  return Math.max(0, Math.round(lines));
}

/** The open windows: what agents are working on, side by side if there are two, or else the last file. */
function shown(scene: Scene, all: View[]): View[] {
  const last = all.at(-1);
  if (!last) return [];
  const busy = all.filter((view) => scene.t < view.end);
  const other = busy.findLast((view) => view.agent !== last.agent && view.path !== last.path);
  const splits = scene.frame.width > scene.frame.height && other !== undefined && busy.includes(last);
  return splits ? [other, last].sort((a, b) => (a.agent < b.agent ? -1 : 1)) : [last];
}

function tabs(g: Brush, scene: Scene, box: Box, all: View[], active: View | undefined): void {
  const { colors } = scene.theme;
  const tone = shades(scene.theme);
  fill(g, box, tone.side);
  const recent = [...new Set(all.map((view) => view.path).reverse())].slice(0, box.w > 1000 ? 5 : 3);
  const order = [...new Set(all.map((view) => view.path))].filter((path) => recent.includes(path));
  let x = box.x;
  for (const path of order) {
    const name = tail(shortName(path), 22);
    const w = name.length * 22 * 0.6 + 70;
    if (x + w > box.x + box.w && path !== active?.path) continue;
    const on = path === active?.path;
    fill(g, { x, y: box.y, w, h: box.h }, on ? tone.base : tone.side);
    if (on) fill(g, { x, y: box.y, w, h: 4 }, colors.agent);
    write(g, scene, name, x + 24, box.y + box.h / 2 + 2, { size: 22, color: on ? colors.onPanel : colors.mutedOnPanel });
    if (all.some((view) => view.path === path && view.edit)) sign(g, "dot", x + w - 24, box.y + box.h / 2 + 2, 22, on ? colors.good : tone.faint);
    fill(g, { x: x + w - 1, y: box.y + 12, w: 1.5, h: box.h - 24 }, tone.line);
    x += w;
  }
}

/** Mode and file, with the change so far and the files that a failing check is about. */
function status(g: Brush, scene: Scene, box: Box, active: View | undefined): void {
  const { colors } = scene.theme;
  const tone = shades(scene.theme);
  fill(g, box, tone.bar);
  const now = scene.steps.filter(({ start, end }) => start <= scene.t && scene.t < end).map(({ step }) => step.action);
  const [mode, color] = now.includes("edit") ? ["INSERT", colors.good]
    : now.includes("run") || now.includes("commit") ? ["TERMINAL", colors.agent]
    : now.includes("read") ? ["VISUAL", colors.look]
    : now.includes("search") ? ["COMMAND", colors.look]
    : ["NORMAL", colors.files[0] as string];
  const y = box.y + box.h / 2 + 1;
  const w = mode.length * 22 * 0.6 + 36;
  fill(g, { ...box, w }, color);
  write(g, scene, mode, box.x + 18, y, { size: 22, weight: 800, color: contrast(color, tone.side) > contrast(color, "#ffffff") ? tone.side : "#ffffff" });
  let right = box.x + box.w - 20;
  const bad = scene.files.filter((file) => file.bad > 0.5).length;
  if (bad > 0) {
    write(g, scene, String(bad), right, y, { size: 22, color: colors.bad, weight: 800, align: "right" });
    sign(g, "cross", right - 32, y, 18, colors.bad);
    right -= 66;
  }
  if (active?.edit) {
    const k = easeInOut(part(scene.t, active.start, active.end));
    const text = change(active.edit.added * k, active.edit.removed * k);
    write(g, scene, text, right, y, { size: 22, color: colors.good, align: "right" });
    right -= text.length * 22 * 0.6 + 20;
  }
  if (active) write(g, scene, tail(active.path, Math.max(4, Math.floor((right - box.x - w - 30) / (22 * 0.6)))), box.x + w + 18, y, { size: 22, color: colors.onPanel });
}

/** The bar at the bottom: a window for every agent, and all changes so far. */
function windows(g: Brush, scene: Scene, box: Box): void {
  const { colors } = scene.theme;
  const tone = shades(scene.theme);
  fill(g, box, tone.side);
  const y = box.y + box.h / 2;
  const sums = scene.steps.reduce((sum, { step, start, end }) => {
    const k = easeInOut(part(scene.t, start, end));
    for (const file of [...(step.action === "edit" ? [step.data] : []), ...(step.also ?? [])]) {
      sum.added += file.added * k;
      sum.removed += file.removed * k;
    }
    return sum;
  }, { added: 0, removed: 0 });
  const text = change(sums.added, sums.removed);
  if (sums.added + sums.removed >= 1) write(g, scene, text, box.w - 20, y, { size: 22, color: colors.good, weight: 800, align: "right" });
  const busy = new Set(scene.steps.filter(({ start, end }) => start <= scene.t && scene.t < end).map(({ step }) => step.agent));
  let x = 0;
  for (const [index, agent] of scene.agents.entries()) {
    if (agent.presence <= 0 && agent.id !== "main") continue;
    const name = `${index}:${crop(agent.name || "main", box.w > 1200 ? 20 : 12)}`;
    const w = (name.length * 22 * 0.6 + 36) * (agent.id === "main" ? 1 : clamp(agent.presence));
    if (x + w > box.w - text.length * 14 - 40) break;
    const on = busy.has(agent.id) || busy.size === 0 && agent.id === "main";
    fill(g, { x, y: box.y, w, h: box.h }, on ? colors.good : tone.bar);
    if (agent.presence > 0.9 || agent.id === "main") write(g, scene, name, x + 18, y, { size: 22, weight: on ? 800 : 500, color: on ? tone.side : colors.mutedOnPanel });
    x += w + 3;
  }
}

/**
 * The world of this pack: one terminal window. Files are rows of a tree, and
 * everything the agent reads, writes, and runs stays on screen until
 * something else takes its place, as it would in a real one.
 *
 * The panes are drawn here and not by animations, because they have to be
 * there between steps too. Animations add what floats on top.
 */
export const screen: World = {
  layout: (files, { frame }) => arrange(files, files.map(() => 1), panes(frame).tree.w),
  arrange: (files, born, places) => arrange(files, born, places[0]?.w ?? 0),
  box: (place) => place,
  zoom: { near: 1, far: 1 },
  scroll: { top: 66, bottom: 60 },
  backdrop(g, scene) {
    const { frame, theme } = scene;
    fill(g, { x: 0, y: 0, w: frame.width, h: frame.height }, shades(theme).side);
  },
  files(g, scene) {
    tree(g, scene);
    const { frame, theme, camera, t } = scene;
    const tone = shades(theme);
    const at = panes(frame, scene.crew);
    g.save();
    g.translate(camera.x - frame.width / 2, camera.y - frame.height / 2);
    fill(g, { ...at.tabs, x: 0, w: at.tree.w }, tone.side);
    for (const [index, color] of [theme.colors.bad, theme.colors.files[5] as string, theme.colors.good].entries()) sign(g, "dot", 30 + index * 28, at.tabs.y + at.tabs.h / 2, 30, color);
    const all = views(scene);
    const open = shown(scene, all);
    const active = all.at(-1);
    fill(g, at.editor, tone.base);
    if (open.length === 0) blank(g, scene, at.editor, at.editor.y, 48, 28);
    for (const [index, view] of open.entries()) {
      const w = at.editor.w / open.length;
      const area = { ...at.editor, x: at.editor.x + index * w, w: w - (index < open.length - 1 ? 3 : 0) };
      const p = (t - view.start) / (view.end - view.start);
      if (view.edit) editing(g, scene, area, view.edit, written(p), 34, before(scene, view));
      else reading(g, scene, area, view.path, scene.file(view.path)?.lines ?? 30, clamp(p), p < 1);
      if (index > 0) fill(g, { x: area.x - 3, y: area.y, w: 3, h: area.h }, tone.line);
    }
    tabs(g, scene, at.tabs, all, active);
    status(g, scene, at.status, active);
    fill(g, at.shell, tone.base);
    if (at.below.h > 0) fill(g, at.below, tone.base);
    shell(g, scene, at.shell);
    if (scene.crew) {
      g.save();
      g.beginPath();
      g.rect(at.shell.x, at.shell.y, frame.width - at.shell.x, at.windows.y - at.shell.y);
      g.clip();
      monitor(g, scene, scene.crew, at.crew);
      fill(g, frame.width > frame.height ? { x: at.crew.x - 2, y: at.crew.y, w: 2, h: at.crew.h } : { x: at.crew.x, y: at.crew.y - 2, w: at.crew.w, h: 2 }, tone.line);
      g.restore();
    }
    windows(g, scene, at.windows);
    fill(g, { x: at.tree.w, y: at.tabs.y, w: 2, h: at.windows.y - at.tabs.y }, tone.line);
    g.restore();
  },
  agent(g, agent, scene) {
    pointer(g, scene, agent);
  },
  // The list is one of the panes, so there is nothing left to draw over them.
  crew: { room: () => 0, draw() {} },
};
