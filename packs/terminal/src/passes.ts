import { arc, clamp, defineAnimation, easeInOut, easeOut, fade, glow, middle, part, pulse, rounded, write, type Box, type Brush, type Scene } from "@atogaki/stage";
import { centered, command } from "./floats.js";
import { ROW } from "./tree.js";
import { atHome, count, crop, fill, float, panes, pop, shades, sign } from "./ui.js";

/** Whether a file's row can be seen. In other worlds, every file can. */
function inSight(scene: Scene, { y, h }: Box): boolean {
  if (!atHome(scene)) return true;
  const { tree } = panes(scene.frame);
  return y >= tree.y - 4 && y + h <= tree.y + tree.h + 4;
}

/** The corners of a box, as a viewfinder marks what it has found. */
function corners(g: Brush, { x, y, w, h }: Box, arm: number, color: string): void {
  g.beginPath();
  for (const [cx, cy, dx, dy] of [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]] as const) {
    g.moveTo(cx + dx * arm, cy);
    g.lineTo(cx, cy);
    g.lineTo(cx, cy + dy * arm);
  }
  g.lineWidth = 4;
  g.strokeStyle = color;
  g.stroke();
}

/** A beam sweeps over all files, and the ones that match lock on as it passes. */
export const radar = defineAnimation<"search">({
  id: "terminal/radar",
  handles: "search",
  draw(g, { data, visits, p, out, scene, theme, frame }) {
    const { colors } = theme;
    const home = atHome(scene);
    const area = home ? panes(frame).tree : { x: 0, y: 0, w: frame.width, h: frame.height };
    const sweep = easeInOut(part(p, 0.38, 0.82));
    g.save();
    g.globalAlpha = 1 - out;
    if (sweep > 0 && sweep < 1) {
      const beam = area.y + sweep * area.h;
      const trail = Math.min(260, beam - area.y);
      const light = g.createLinearGradient(0, beam - trail, 0, beam);
      light.addColorStop(0, fade(colors.look, 0));
      light.addColorStop(1, fade(colors.look, 0.34));
      g.fillStyle = light;
      g.fillRect(area.x, beam - trail, area.w, trail);
      fill(g, { x: area.x, y: beam - 3, w: area.w, h: 4 }, colors.look);
    }
    for (const { file } of visits) {
      if (file.born < 0.5 || !inSight(scene, file.view)) continue;
      const passed = part(sweep, (file.view.y - area.y) / area.h, (file.view.y - area.y) / area.h + 0.12);
      if (passed <= 0) continue;
      const wide = 26 * (1 - easeOut(passed));
      const { x, y, w, h } = file.view;
      corners(g, home ? { x: x + 10 - wide, y: y + 2 - wide, w: w - 20 + 2 * wide, h: h - 4 + 2 * wide } : { x: x - 10 - wide, y: y - 10 - wide, w: w + 20 + 2 * wide, h: h + 20 + 2 * wide }, home ? 9 : 20, fade(colors.agent, passed));
    }
    g.restore();
    const size = 34;
    const hits = data.hits === null || p < 0.4 ? "" : count(data.hits * easeOut(part(p, 0.4, 0.8)));
    const room = centered(scene, 1080, 92);
    const query = crop(data.query, Math.floor((room.w - 150) / (size * 0.6)) - hits.length);
    const box = { ...room, y: home ? panes(frame, scene.crew).editor.y + 34 : frame.safe.y + 60 };
    pop(g, box, p, out, () => {
      float(g, scene, box, colors.look);
      const text = query.slice(0, Math.round(part(p, 0.05, 0.35) * query.length));
      write(g, scene, "/", box.x + 28, box.y + 46, { size, color: colors.look, weight: 800 });
      write(g, scene, text, box.x + 62, box.y + 46, { size, color: colors.onPanel });
      if (p < 0.4) fill(g, { x: box.x + 65 + text.length * size * 0.6, y: box.y + 26, w: 19, h: 40 }, colors.agent);
      if (hits) write(g, scene, hits, box.x + box.w - 28, box.y + 46, { size, color: colors.agent, weight: 800, align: "right" });
      fill(g, { x: box.x + 14, y: box.y + box.h - 10, w: (box.w - 28) * sweep, h: 3 }, colors.look);
    });
  },
});

/** A row of cells runs while the command does, then turns green from one end to the other. */
export const progress = defineAnimation<"run">({
  id: "terminal/progress",
  handles: "run",
  when: { ok: true },
  draw(g, shot) {
    const { p, out, scene, theme, frame } = shot;
    const { colors } = theme;
    command(g, shot);
    const pane = atHome(scene) ? panes(frame, scene.crew).shell : { x: 0, y: frame.height - 26, w: frame.width, h: 26 };
    const cells = Math.floor(pane.w / 34);
    const show = part(p, 0.2, 0.28) * (1 - out);
    const head = part(p, 0.24, 0.45) * cells;
    for (let index = 0; index < cells; index++) {
      const good = part(p, 0.44 + (index / cells) * 0.26, 0.5 + (index / cells) * 0.26);
      const run = index < head ? 0.35 + 0.65 * clamp(1 - (head - index) / 9) : 0;
      const cell = { x: pane.x + 6 + index * 34, y: pane.y + 4 - 5 * pulse(good), w: 28, h: 12 };
      g.globalAlpha = show;
      fill(g, cell, shades(theme).bar);
      if (run > 0) fill(g, cell, fade(colors.agent, run * (1 - good)));
      if (good > 0) fill(g, cell, fade(colors.good, good));
    }
    g.globalAlpha = 1;
    if (p > 0.44) glow(g, { x: pane.x + part(p, 0.44, 0.7) * pane.w, y: pane.y + 10 }, 130, colors.good, 0.7 * (1 - part(p, 0.62, 0.74)));
  },
});

/** What has changed since the last commit flies out of its files and into the new one. */
export const push = defineAnimation<"commit">({
  id: "terminal/push",
  handles: "commit",
  draw(g, { data, p, out, scene, theme, step }) {
    const { colors } = theme;
    const size = 32;
    const at = scene.steps.findIndex((item) => item.step.id === step.id);
    const since = scene.steps.slice(0, at).findLastIndex((item) => item.step.action === "commit") + 1;
    const paths = new Set(scene.steps.slice(since, at).flatMap(({ step: { action, data: done, also } }) => [...(action === "edit" ? [(done as { path: string }).path] : []), ...(also ?? []).map((file) => file.path)]));
    const files = scene.files.filter((file) => paths.has(file.path) && file.born > 0.5 && inSight(scene, file.view)).slice(0, 24);
    const box = centered(scene, (Math.min(data.subject.length, 60) + 1) * size * 0.6 + 100, 104);
    const goal = { x: box.x + 44, y: box.y + box.h / 2 };
    const stamp = part(p, 0.4, 0.62);
    pop(g, box, p, out, () => {
      if (stamp > 0 && stamp < 1) {
        const grow = 60 * easeOut(stamp);
        rounded(g, { x: box.x - grow, y: box.y - grow, w: box.w + 2 * grow, h: box.h + 2 * grow }, 12 + grow);
        g.lineWidth = 6 * (1 - stamp);
        g.strokeStyle = fade(colors.good, 1 - stamp);
        g.stroke();
      }
      float(g, scene, box, stamp > 0 ? colors.good : shades(theme).line);
      const text = crop(data.subject, Math.floor((box.w - 100) / (size * 0.6)));
      write(g, scene, text, box.x + 80, goal.y, { size, color: stamp > 0 ? colors.onPanel : colors.mutedOnPanel, weight: 800 });
      sign(g, "dot", goal.x, goal.y, 34 + 34 * pulse(stamp), stamp > 0 ? colors.good : colors.agent);
    });
    for (const [index, file] of files.entries()) {
      const begin = 0.04 + (index / files.length) * 0.14;
      const k = easeInOut(part(p, begin, begin + 0.24));
      if (k <= 0 || k >= 1) continue;
      const from = atHome(scene) ? { x: file.view.x + file.view.w - 20, y: file.view.y + ROW / 2 } : middle(file.view);
      for (let trail = 4; trail >= 0; trail--) {
        const point = arc(from, goal, clamp(k - trail * 0.035), 0.16);
        g.globalAlpha = 1 - trail * 0.2;
        sign(g, "dot", point.x, point.y, 26 - trail * 3, colors.good);
      }
      g.globalAlpha = 1;
    }
  },
});
