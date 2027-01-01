import { clamp, codeBeside, defineAnimation, easeBack, easeInOut, easeOut, fade, middle, part, pulse, safeArea, safeBottom, shortName, streamed, tag, tail, terminal, wrap, write, type Box, type Brush, type Scene, type Shot } from "@atogaki/stage";
import { editing, reading } from "./buffer.js";
import { written } from "./screen.js";
import { ROW } from "./tree.js";
import { atHome, change, count, crop, dim, fill, float, panes, pop, shades, sign } from "./ui.js";
import { keyboard, keyboardSize } from "./keyboard.js";

/** A box in the middle of the frame, or in the middle of the editor at home. */
export function centered(scene: Scene, w: number, h: number): Box {
  const { width, height, safe } = scene.frame;
  const room = atHome(scene) && width > height ? panes(scene.frame, scene.crew).editor : safe;
  const wide = Math.min(w, room.w - (width < height ? 0 : 60));
  return { x: room.x + (room.w - wide) / 2, y: clamp(room.y + (room.h - h) / 2, safe.y + 70, safeBottom(scene.frame, 0) - h - 70), w: wide, h };
}

/** The prompt streams into an input box. */
export const ask = defineAnimation<"prompt">({
  id: "terminal/ask",
  handles: "prompt",
  draw(g, { data, p, out, scene, theme, frame }) {
    const { colors } = theme;
    const first = scene.steps[0]?.step.data === data;
    const size = frame.width > frame.height ? (first ? 42 : 34) : 32;
    const w = Math.min(safeArea(frame, 40).w, first ? 1440 : 1200);
    const lines = wrap(data.text, Math.floor((w - size * 3.6) / (size * 0.6)));
    const h = lines.length * size * 1.55 + size * 1.5 + (data.commit ? size * 1.3 : 0);
    const box = { x: (frame.width - w) / 2, y: frame.safe.y + (frame.safe.h - h) / 2, w, h };
    // The first prompt is there from the first frame, which is also the video's cover.
    const open = first ? 1 : p;
    dim(g, scene, (first ? 0.72 : 0.55) * part(open, 0, 0.12) * (1 - out));
    pop(g, box, open, out, () => {
      float(g, scene, box, colors.agent);
      let y = box.y + size * 1.5;
      if (data.commit) {
        write(g, scene, `git show ${data.commit}`, box.x + size, y, { size: size * 0.75, color: colors.mutedOnPanel });
        y += size * 1.4;
      }
      sign(g, "prompt", box.x + size * 1.25, y, size * 0.65, colors.agent);
      const total = lines.join("").length;
      let left = part(p, 0.03, 0.72) * total;
      for (const [index, line] of lines.entries()) {
        const k = clamp(left / line.length);
        const text = streamed(line, k);
        write(g, scene, text, box.x + size * 2.3, y + index * size * 1.55, { size, color: colors.onPanel });
        const writes = left >= 0 && (left < line.length || index === lines.length - 1);
        if (writes) fill(g, { x: box.x + size * 2.3 + text.length * size * 0.6 + 4, y: y + index * size * 1.55 - size * 0.6, w: size * 0.6, h: size * 1.2 }, colors.agent);
        left -= line.length;
        if (left < 0) break;
      }
    });
  },
});

/** The file opens in a small window next to where it is; at home, light follows the reader. */
export const skim = defineAnimation<"read">({
  id: "terminal/skim",
  handles: "read",
  draw(g, { visits, scene, theme, out }) {
    const visit = visits.findLast((item) => item.p >= 0);
    if (!visit) return;
    const { file, p } = visit;
    const box = atHome(scene) ? panes(scene.frame, scene.crew).editor : { x: clamp(file.view.x + file.view.w + 40, 40, scene.frame.width - 560), y: clamp(file.view.y - 80, 40, scene.frame.height - 400), w: 520, h: 330 };
    if (atHome(scene)) {
      g.lineWidth = 4;
      g.strokeStyle = fade(theme.colors.look, 0.8 * (1 - out) * (1 - part(p, 0.5, 1)));
      g.strokeRect(box.x + 2, box.y + 2, box.w - 4, box.h - 4);
      return;
    }
    g.globalAlpha = 1 - out;
    float(g, scene, box, theme.colors.look);
    reading(g, scene, { x: box.x + 6, y: box.y + 56, w: box.w - 12, h: box.h - 66 }, file.path, file.lines, clamp(p), true);
    write(g, scene, tail(shortName(file.path), 30), box.x + 22, box.y + 32, { size: 24, color: theme.colors.look });
  },
});

/** A list of names, with one selected. Returns nothing, as nothing is attached to it. */
function list(g: Brush, scene: Scene, box: Box, names: { text: string; alpha: number }[], selected: number, size: number): void {
  const row = size * 1.6;
  if (names.length > 0 && selected >= 0) fill(g, { x: box.x + 4, y: box.y + selected * row, w: box.w - 8, h: row }, shades(scene.theme).bar);
  for (const [index, { text, alpha }] of names.entries()) {
    const y = box.y + (index + 0.5) * row;
    if (Math.round(selected) === index) sign(g, "prompt", box.x + 28, y, size * 0.5, scene.theme.colors.agent);
    write(g, scene, tail(text, Math.floor((box.w - 80) / (size * 0.6))), box.x + 50, y, { size, alpha, color: Math.round(selected) === index ? scene.theme.colors.onPanel : scene.theme.colors.mutedOnPanel });
  }
}

/** A file picker: the selection moves down as one file after another opens. */
export const finder = defineAnimation<"read">({
  id: "terminal/finder",
  handles: "read",
  min: 0.75,
  draw(g, { data, visits, p, out, scene, theme }) {
    const size = 26;
    const w = 760;
    const h = data.paths.length * size * 1.6 + 36;
    const pane = atHome(scene) ? panes(scene.frame, scene.crew).editor : { x: 0, y: 0, w: scene.frame.width, h: scene.frame.height };
    const wide = Math.min(w, pane.w - 60);
    // Off to the side, so the files it opens can be seen.
    const box = { x: pane.x + pane.w - wide - 30, y: pane.y + pane.h - h - 26, w: wide, h };
    const now = Math.max(0, visits.findLastIndex((item) => item.p >= 0));
    const before = Math.max(0, now - 1);
    const selected = before + (now - before) * easeOut(part(visits[now]?.p ?? 0, 0, 0.35));
    pop(g, box, p * 1.6, out, () => {
      float(g, scene, box, theme.colors.look);
      list(g, scene, { ...box, y: box.y + 18 }, data.paths.map((text) => ({ text, alpha: 1 })), selected, size);
    });
  },
});

/** The query is typed, and matches come up above it. */
export const grep = defineAnimation<"search">({
  id: "terminal/grep",
  handles: "search",
  draw(g, { data, p, out, scene, theme }) {
    const { colors } = theme;
    const size = 28;
    const found = data.paths.slice(0, 8);
    const h = found.length * size * 1.6 + 92 + (found.length ? 22 : 0);
    const box = centered(scene, 1080, h);
    pop(g, box, p, out, () => {
      float(g, scene, box, colors.look);
      list(g, scene, { ...box, y: box.y + 16 }, found.map((text, index) => ({ text, alpha: part(p, 0.4 + index * 0.05, 0.5 + index * 0.05) })), p > 0.4 ? 0 : -1, size);
      const y = box.y + box.h - 46;
      if (found.length) fill(g, { x: box.x + 3, y: y - 46, w: box.w - 6, h: 2 }, shades(theme).line);
      write(g, scene, "/", box.x + 26, y, { size: 32, color: colors.look, weight: 800 });
      const hits = data.hits === null || p < 0.4 ? "" : count(data.hits * easeOut(part(p, 0.4, 0.7)));
      const query = crop(data.query, Math.floor((box.w - 120) / (32 * 0.6)) - hits.length);
      const text = query.slice(0, Math.round(part(p, 0.05, 0.35) * query.length));
      write(g, scene, text, box.x + 58, y, { size: 32, color: colors.onPanel });
      fill(g, { x: box.x + 60 + text.length * 32 * 0.6, y: y - 20, w: 18, h: 40 }, colors.agent);
      if (hits) write(g, scene, hits, box.x + box.w - 26, y, { size: 30, color: colors.agent, weight: 800, align: "right" });
    });
  },
});

/** Code typed on a keyboard. Over another world it gets a panel; at home the editor is there already. */
export const insert = defineAnimation<"edit">({
  id: "terminal/insert",
  handles: "edit",
  draw(g, shot) {
    const { p, out, scene, theme, data, visits } = shot;
    if (atHome(scene)) {
      const box = panes(scene.frame, scene.crew).editor;
      g.lineWidth = 4;
      g.strokeStyle = fade(theme.colors.good, 0.75 * Math.min(part(p, 0, 0.08), 1 - part(p, 0.84, 1)));
      g.strokeRect(box.x + 2, box.y + 2, box.w - 4, box.h - 4);
      keyboard(g, shot);
      return;
    }
    const file = visits[0]?.file;
    if (!codeBeside(g, shot) && file) tag(g, scene, `${shortName(file.path)}  ${change(data.added, data.removed)}`, { x: middle(file.view).x, y: file.view.y + file.view.h + 10 }, { size: 24, anchor: "top", alpha: part(p, 0.02, 0.1) * (1 - out) });
    keyboard(g, shot);
  },
});

/** The turning point: everything else goes dark around one large window. */
export const zen = defineAnimation<"edit">({
  id: "terminal/zen",
  handles: "edit",
  spotlight: true,
  needs: ["lines"],
  draw(g, shot) {
    const { data, p, out, scene, theme, frame } = shot;
    const w = Math.min(safeArea(frame, 40).w, 1560);
    const keys = keyboardSize(frame.width > frame.height);
    const h = clamp((data.lines.length + 2) * 72 + 80, 300, frame.safe.h - keys.h - 110);
    const top = frame.safe.y + (frame.safe.h - h - keys.h - 30) / 2;
    const box = { x: (frame.width - w) / 2, y: top, w, h };
    dim(g, scene, 0.8 * part(p, 0, 0.12) * (1 - out));
    pop(g, box, p, out, () => {
      float(g, scene, box, theme.colors.agent);
      write(g, scene, `${tail(data.path, 48)}  ${change(data.added, data.removed)}`, box.x + 28, box.y + 38, { size: 26, color: theme.colors.mutedOnPanel });
      editing(g, scene, { x: box.x + 5, y: box.y + 72, w: box.w - 10, h: box.h - 90 }, data, written(p), 46);
    });
    keyboard(g, shot, { x: (frame.width - keys.w) / 2, y: top + h + 30 });
  },
});

/** The command and its result, for worlds that have no shell of their own. */
export function command(g: Brush, { data, p, out, scene, theme }: Shot<"run">): void {
  if (atHome(scene)) return;
  const color = data.ok ? theme.colors.good : theme.colors.bad;
  terminal(g, scene, data.command, part(p, 0, 0.3), { alpha: 1 - out, ...(p > 0.42 ? { mark: color, lines: data.output.map((text) => ({ text, color })) } : {}) });
}

/** A frame around the shell that comes with the result. */
function outline(g: Brush, { scene, p, out }: Shot<"run">, color: string): void {
  if (!atHome(scene)) return;
  const box = panes(scene.frame, scene.crew).shell;
  g.lineWidth = 5;
  g.strokeStyle = fade(color, part(p, 0.42, 0.5) * (1 - out));
  g.strokeRect(box.x + 2, box.y + 2, box.w - 4, box.h - 4);
}

/** A check that passes ticks off one file after another. */
export const ticks = defineAnimation<"run">({
  id: "terminal/ticks",
  handles: "run",
  when: { ok: true },
  draw(g, shot) {
    const { scene, theme, p, out, data } = shot;
    command(g, shot);
    if (!["test", "build", "lint"].includes(data.class)) return;
    outline(g, shot, theme.colors.good);
    const pane = panes(scene.frame).tree;
    const files = scene.files.filter(({ born, view }) => born > 0.5 && (!atHome(scene) || (view.y >= pane.y - 4 && view.y < pane.y + pane.h - ROW))).sort((a, b) => a.view.y - b.view.y);
    for (const [index, file] of files.entries()) {
      const begin = 0.42 + (index / files.length) * 0.3;
      const k = easeBack(part(p, begin, begin + 0.12)) * (1 - out);
      if (k <= 0) continue;
      const { x, y, w, h } = file.view;
      if (atHome(scene)) {
        fill(g, { x, y, w, h }, fade(theme.colors.good, 0.18 * pulse(part(p, begin, begin + 0.3))));
        fill(g, { x: w - 44, y: y + 2, w: 44, h: h - 4 }, shades(theme).side);
        sign(g, "check", w - 22, y + h / 2, 20 * k, theme.colors.good);
      } else sign(g, "check", x + w / 2, y - 24, 34 * k, theme.colors.good);
    }
  },
});

/** A failure turns the edges of the screen red. */
export const alarm = defineAnimation<"run">({
  id: "terminal/alarm",
  handles: "run",
  when: { ok: false },
  draw(g, shot) {
    const { scene, theme, p, out, frame } = shot;
    const strength = part(p, 0.42, 0.48) * (1 - 0.55 * part(p, 0.55, 1)) * (1 - out);
    const red = g.createRadialGradient(frame.width / 2, frame.height / 2, Math.min(frame.width, frame.height) * 0.45, frame.width / 2, frame.height / 2, Math.max(frame.width, frame.height) * 0.62);
    red.addColorStop(0, fade(theme.colors.bad, 0));
    red.addColorStop(1, fade(theme.colors.bad, 0.42 * strength));
    g.fillStyle = red;
    g.fillRect(0, 0, frame.width, frame.height);
    command(g, shot);
    outline(g, shot, theme.colors.bad);
  },
  affect: ({ p, out, scene }) => ({ shake: atHome(scene) || out ? 0 : 10 * part(p, 0.42, 0.44) * (1 - part(p, 0.44, 0.7)) }),
});

/** A notification slides in from the right. */
export const notify = defineAnimation<"web">({
  id: "terminal/notify",
  handles: "web",
  draw(g, { data, p, out, scene, theme, frame }) {
    const { colors } = theme;
    const size = 30;
    const text = `${data.method} ${crop(data.host, 34)}`;
    const code = data.status === null ? "" : String(data.status);
    const w = (text.length + code.length + 6) * size * 0.6 + 40;
    const box = { x: frame.width - (w + Math.max(36, frame.safe.x)) * easeOut(part(p, 0, 0.2)) * (1 - easeInOut(out)), y: frame.safe.y + 84, w, h: 92 };
    const bad = data.status !== null && data.status >= 400;
    const color = p > 0.5 && code ? (bad ? colors.bad : colors.good) : colors.look;
    float(g, scene, box, color);
    sign(g, "out", box.x + 40, box.y + 46, 26, color);
    write(g, scene, text, box.x + 76, box.y + 46, { size, color: colors.onPanel });
    if (p > 0.5) write(g, scene, code, box.x + box.w - 28, box.y + 46, { size, color, weight: 800, align: "right" });
    fill(g, { x: box.x + 14, y: box.y + box.h - 9, w: (box.w - 28) * (1 - p), h: 3 }, fade(color, 0.8));
  },
});

/** The commit joins the graph of the ones before it. */
export const log = defineAnimation<"commit">({
  id: "terminal/log",
  handles: "commit",
  draw(g, { p, out, scene, theme, step }) {
    const { colors } = theme;
    const size = 28;
    const row = size * 1.9;
    const commits = scene.steps.flatMap((item) => (item.step.action === "commit" && item.start <= scene.t ? [item.step] : []));
    const at = commits.findIndex((item) => item.id === step.id);
    const lines = commits.slice(Math.max(0, at - 5), at + 1).reverse();
    const longest = Math.max(...lines.map((line) => line.data.subject.length));
    const box = centered(scene, (Math.min(longest, 66) + 6) * size * 0.6, lines.length * row + 36);
    const room = Math.floor((box.w - 100) / (size * 0.6));
    pop(g, box, p, out, () => {
      float(g, scene, box, colors.good);
      const push = easeOut(part(p, 0.1, 0.4));
      g.beginPath();
      g.rect(box.x + 3, box.y + 3, box.w - 6, box.h - 6);
      g.clip();
      const y = (index: number) => box.y + 18 + (index + 0.5 - (1 - push)) * row;
      if (lines.length > 1) fill(g, { x: box.x + 38, y: y(0), w: 4, h: y(lines.length - 1) - y(0) }, colors.files[1] as string);
      for (const [index, line] of lines.entries()) {
        sign(g, "dot", box.x + 40, y(index), index === 0 ? 46 : 32, index === 0 ? colors.good : (colors.files[1] as string));
        write(g, scene, crop(line.data.subject, room), box.x + 72, y(index), { size, color: index === 0 ? colors.onPanel : colors.mutedOnPanel, weight: index === 0 ? 800 : 500 });
      }
    });
  },
});

/** The screen splits into a pane for every agent. */
export const split = defineAnimation<"spawn">({
  id: "terminal/split",
  handles: "spawn",
  draw(g, { data, p, out, scene, theme, frame }) {
    const { colors } = theme;
    const total = data.agents.length;
    const across = frame.width > frame.height ? Math.min(total, 4) : Math.min(total, 2);
    const down = Math.ceil(total / across);
    const [w, h] = [Math.min(480, safeArea(frame, 40).w / across), 170];
    const left = (frame.width - w * across) / 2;
    const center = frame.safe.y + frame.safe.h / 2;
    dim(g, scene, 0.55 * part(p, 0, 0.15) * (1 - out));
    for (const [index, agent] of data.agents.entries()) {
      const target = { x: left + (index % across) * w + 10, y: center - (down * h) / 2 + Math.floor(index / across) * h + 10 };
      const k = easeOut(part(p, 0.1 + index * 0.06, 0.45 + index * 0.06));
      // All panes start out as one, in the middle.
      const box = { x: frame.width / 2 - w / 2 + 10 + (target.x - frame.width / 2 + w / 2 - 10) * k, y: center - h / 2 + 10 + (target.y - center + h / 2 - 10) * k, w: w - 20, h: h - 20 };
      g.save();
      g.globalAlpha = part(k, 0, 0.2) * (1 - out);
      const color = colors.files[index % colors.files.length] as string;
      float(g, scene, box, color);
      const size = 26;
      const lines = wrap(agent.name, Math.floor((box.w - 76) / (size * 0.6))).slice(0, 3);
      sign(g, "prompt", box.x + 30, box.y + 38, size * 0.6, color);
      for (const [row, line] of lines.entries()) write(g, scene, streamed(line, part(p, 0.3 + row * 0.12, 0.6 + row * 0.12)), box.x + 52, box.y + 38 + row * size * 1.4, { size, color: colors.onPanel });
      g.restore();
    }
  },
});

/** The ending: the files that changed most, each with its bar. */
export const stat = defineAnimation<"end">({
  id: "terminal/stat",
  handles: "end",
  draw(g, { data, p, out, scene, theme, frame }) {
    const { colors } = theme;
    const totals = new Map<string, { added: number; removed: number }>();
    for (const { step } of scene.steps) {
      for (const file of [...(step.action === "edit" ? [step.data] : []), ...(step.also ?? [])]) {
        const sum = totals.get(file.path) ?? { added: 0, removed: 0 };
        totals.set(file.path, { added: sum.added + file.added, removed: sum.removed + file.removed });
      }
    }
    const files = [...totals].map(([path, sum]) => ({ path, ...sum })).sort((a, b) => b.added + b.removed - a.added - a.removed).slice(0, 10);
    const wide = frame.width > frame.height;
    const size = wide ? 28 : 24;
    const row = size * 1.7;
    const w = Math.min(safeArea(frame, 40).w, 1300);
    const h = files.length * row + size * 3.6;
    const box = { x: (frame.width - w) / 2, y: frame.safe.y + (frame.safe.h - h) / 2, w, h };
    const most = Math.max(1, ...files.map((file) => file.added + file.removed));
    const names = wide ? 44 : frame.width < frame.height ? 24 : 26;
    const from = box.x + 32 + names * size * 0.6;
    const room = box.x + box.w - 32 - from - 5 * size * 0.6;
    const color = data.ok ? colors.good : colors.bad;
    dim(g, scene, 0.6 * part(p, 0.02, 0.15) * (1 - out));
    pop(g, box, part(p, 0.02, 0.8), out, () => {
      float(g, scene, box, color);
      for (const [index, file] of files.entries()) {
        const y = box.y + size * 0.6 + (index + 0.5) * row;
        const k = easeOut(part(p, 0.1 + index * 0.025, 0.4 + index * 0.025));
        write(g, scene, tail(file.path, names - 2), box.x + 32, y, { size, color: colors.onPanel, alpha: part(k, 0, 0.3) });
        write(g, scene, count((file.added + file.removed) * k), from + 4.2 * size * 0.6, y, { size, color: colors.mutedOnPanel, align: "right" });
        // Square root, so that one huge file does not flatten all others.
        const length = room * Math.sqrt((file.added + file.removed) / most) * k;
        const plus = length * (file.added / Math.max(1, file.added + file.removed));
        const x = from + 5 * size * 0.6;
        fill(g, { x, y: y - size * 0.3, w: plus, h: size * 0.6 }, colors.good);
        fill(g, { x: x + plus, y: y - size * 0.3, w: length - plus, h: size * 0.6 }, colors.bad);
      }
      const y = box.y + box.h - size * 1.4;
      fill(g, { x: box.x + 3, y: y - size * 1.1, w: box.w - 6, h: 2 }, shades(theme).line);
      const k = easeOut(part(p, 0.1, 0.55));
      sign(g, data.ok ? "check" : "cross", box.x + 44, y, size, color);
      write(g, scene, `${count(data.files)} ${data.files === 1 ? "file" : "files"}  ${change(data.added * k, data.removed * k)}`, box.x + 76, y, { size: size * 1.15, color: colors.onPanel, weight: 800 });
    });
  },
});
