import { clamp, codeBeside, defineAnimation, easeInOut, easeOut, fade, middle, part, pulse, ring, safeArea, safeBottom, shortName, streamed, streamLines, tag, tail, wrap, write, type Box, type Brush, type Shot } from "@atogaki/stage";
import { editing } from "./buffer.js";
import { centered, command } from "./floats.js";
import { keyboard, keyboardSize } from "./keyboard.js";
import { written } from "./screen.js";
import { atHome, change, count, crop, dim, fill, float, panes, pop, shades, sign } from "./ui.js";

/** Keep counters in the tree at home, away from both the buffer and the keyboard. */
function meter(g: Brush, shot: Shot<"edit">, tiles: boolean): void {
  const { scene, data, visits, p, out, theme: { colors: c }, frame } = shot;
  const view = visits[0]?.file.view;
  if (!view) return;
  const tree = panes(frame).tree;
  const w = atHome(scene) ? tree.w - 24 : 280;
  const h = tiles ? 164 : 100;
  const x = atHome(scene) ? 12 : clamp(middle(view).x - w / 2, 30, frame.width - w - 30);
  const y = atHome(scene) ? (view.y > frame.height / 2 ? tree.y + 34 : Math.min(tree.y + tree.h, safeBottom(frame, 0)) - h - 26) : clamp(view.y - h - 16, scene.inset + 20, safeBottom(frame, 40) - h);
  const k = written(p);
  const mid = x + w / 2;
  const box = { x, y, w, h };
  if (tiles && atHome(scene)) {
    const from = middle(view).y;
    const to = from < y ? y : y + h;
    for (const side of [-1, 1]) {
      const n = side > 0 ? data.added : data.removed;
      if (!n) continue;
      const rail = mid + side * w * 0.39;
      const color = side > 0 ? c.good : c.bad;
      const opacity = (1 - out) * part(p, 0, 0.14);
      fill(g, { x: rail - 2, y: from, w: 4, h: to - from }, fade(color, 0.32 * opacity));
      const total = Math.min(8, Math.ceil(Math.sqrt(n)));
      for (let i = 0; i < total; i++) {
        const t = clamp(k * 1.65 - 0.65 * i / total);
        const at = from + (to - from) * easeInOut(side > 0 ? 1 - t : t);
        fill(g, { x: rail - 16, y: at - 7, w: 32, h: 14 }, fade(color, pulse(t) * opacity));
      }
    }
  }
  pop(g, box, p, out, () => {
    float(g, scene, box, tiles ? c.look : c.agent);
    for (const side of [-1, 1]) {
      const n = side > 0 ? data.added : data.removed;
      const color = side > 0 ? c.good : c.bad;
      const label = (side > 0 ? "+" : "−") + count(k * n);
      write(g, scene, label, mid + side * w / 4, y + 30, { size: 24, align: "center", color });
      const size = Math.min(12, Math.ceil(Math.sqrt(n) * 2));
      for (let i = 0; i < size; i++) {
        const progress = clamp(k * size - i);
        const gap = (w / 2 - 30) / 12;
        if (tiles) {
          const col = i % 3;
          const dx = 12 + col * gap * 4;
          const travel = 1 - easeInOut(progress);
          const left = mid + side * dx * (1 - 2 * travel);
          const top = y + 58 + 23 * Math.floor(i / 3) - 14 * pulse(progress);
          g.fillStyle = fade(color, 0.18 + progress * 0.82);
          g.fillRect(left, top, side * gap * 3.4, 16);
        } else {
          const a = mid + side * (12 + i * gap);
          g.fillStyle = fade(color, 0.2 + 0.8 * progress);
          g.fillRect(a, y + 54 - 9 * pulse(progress), side * (gap - 2), 26);
        }
      }
    }
    fill(g, { x: mid - 1, y: y + 14, w: 2, h: h - 28 }, shades(scene.theme).line);
  });
  if (!atHome(scene) && !codeBeside(g, shot)) tag(g, scene, tail(shortName(data.path), 32), { x: mid, y: y + h + 6 }, { anchor: "top", alpha: 1 - out });
  keyboard(g, shot);
}

export const gutter = defineAnimation<"edit">({
  id: "terminal/gutter",
  handles: "edit",
  draw(g, shot) {
    const { scene, visits, theme: { colors: c }, p, out, frame } = shot;
    const file = visits[0]?.file;
    if (file && atHome(scene)) {
      const { editor } = panes(frame, scene.crew);
      const k = written(p);
      const y = clamp(middle(file.view).y, editor.y + 16, editor.y + editor.h - 16);
      const cursor = editor.y + 12 + k * (editor.h - 24);
      g.fillStyle = fade(c.agent, 1 - out);
      g.fillRect(editor.x - 6, y, 12, cursor - y);
      g.fillRect(editor.x - 6, cursor - 5, 40, 10);
    }
    meter(g, shot, false);
  },
});

export const patchbay = defineAnimation<"edit">({
  id: "terminal/patchbay",
  handles: "edit",
  draw(g, shot) { meter(g, shot, true); },
});

/** The enlarged row follows the same line weights as the editor. */
export const loupe = defineAnimation<"edit">({
  id: "terminal/loupe",
  handles: "edit",
  spotlight: true,
  needs: ["lines"],
  draw(g, shot) {
    const { data, p, out, frame, scene, theme: { colors: c } } = shot;
    const keys = keyboardSize(frame.width > frame.height);
    const w = Math.min(safeArea(frame, 44).w, 1480);
    const h = Math.min(frame.safe.h - keys.h - 130, 370 + data.lines.length * 46);
    const box = { x: (frame.width - w) / 2, y: frame.safe.y + (frame.safe.h - h - keys.h - 32) / 2, w, h };
    const k = written(p);
    const progress = streamLines(data.lines, k);
    const index = progress.findIndex(v => v < 1);
    const at = index === -1 ? data.lines.length - 1 : index;
    const line = data.lines[at];
    if (!line) return;
    const ink = line.op === "-" ? c.bad : line.op === "+" ? c.good : c.onPanel;
    dim(g, scene, 0.68 * part(p, 0, 0.12) * (1 - out));
    pop(g, box, p, out, () => {
      float(g, scene, box, c.look);
      write(g, scene, `${tail(data.path, 42)}  ${change(data.added, data.removed)}`, box.x + 32, box.y + 38, { size: 25, color: c.onPanel });
      editing(g, scene, { x: box.x + 6, y: box.y + 76, w: w - 12, h: h - 214 }, data, k, 32);
      const strip = { x: box.x - 16, y: box.y + h - 118 + 8 * pulse(progress[at] ?? 0), w: w + 32, h: 100 };
      float(g, scene, strip, ink);
      const text = line.op === "+" ? streamed(line.text, progress[at] ?? 1) : line.text;
      write(g, scene, line.op, strip.x + 26, strip.y + 50, { size: 42, color: ink });
      write(g, scene, tail(text, Math.floor((w - 100) / 26)), strip.x + 84, strip.y + 50, { size: 42, color: ink, line: at });
    });
    keyboard(g, shot, { x: (frame.width - keys.w) / 2, y: box.y + box.h + 32 });
  },
});

export const tabRun = defineAnimation<"read">({
  id: "terminal/tab-run",
  handles: "read",
  draw(g, { visits, scene, theme: { colors: c }, frame, out }) {
    const visit = visits.findLast(v => v.p >= 0);
    if (!visit) return;
    const { file, p } = visit;
    const { tabs } = panes(frame);
    const x = atHome(scene) ? tabs.x : clamp(middle(file.view).x, 50, frame.width - 390);
    const y = atHome(scene) ? tabs.y + tabs.h : scene.inset + 104;
    const base = middle(file.view);
    const k = easeOut(part(p, 0, 0.76));
    g.globalAlpha = 1 - out;
    g.beginPath();
    g.moveTo(base.x, base.y);
    g.lineTo(x, base.y);
    g.lineTo(x, y);
    g.lineTo(x + 326, y);
    g.setLineDash([k * (Math.abs(base.x - x) + Math.abs(base.y - y) + 326), 4000]);
    g.lineWidth = 7;
    g.strokeStyle = c.look;
    g.stroke();
    g.setLineDash([]);
    const w = 326 * easeOut(part(p, 0.14, 0.54));
    g.fillStyle = c.look;
    g.fillRect(x, y - 52, w, 52);
    if (w > 54) write(g, scene, tail(shortName(file.path), Math.floor((w - 26) / 15)), x + 14, y - 26, { size: 24, weight: 800, color: c.panel });
  },
});

function shellBox(shot: Shot<"run">): Box {
  return atHome(shot.scene) ? panes(shot.frame, shot.scene.crew).shell : { x: safeArea(shot.frame, 76).x, y: safeBottom(shot.frame, 44) - 198, w: safeArea(shot.frame, 76).w, h: 198 };
}

export const traceback = defineAnimation<"run">({
  id: "terminal/traceback",
  handles: "run",
  when: { ok: false },
  draw(g, shot) {
    const { scene, p, out, theme: { colors: c }, data, frame } = shot;
    const box = shellBox(shot);
    const k = easeOut(part(p, 0.45, 0.85));
    const bad = data.output.length > 0 && scene.files.find(f => f.bad > 0.05 && f.view.y > 56 && f.view.y + f.view.h < frame.height - 46);
    g.save();
    g.globalAlpha = (1 - out) * part(p, 0.45, 0.53);
    g.strokeStyle = c.bad;
    g.lineWidth = 7;
    for (const side of [-1, 1]) {
      const x = box.x + (side === 1 ? 6 : box.w - 6);
      g.beginPath();
      g.moveTo(x + side * 44, box.y + 6);
      g.lineTo(x, box.y + 6);
      g.lineTo(x, box.y + box.h - 6);
      g.lineTo(x + side * 44, box.y + box.h - 6);
      g.stroke();
    }
    if (bad) {
      const at = middle(bad.view);
      g.beginPath();
      g.moveTo(box.x, box.y + box.h / 2);
      g.lineTo(box.x, at.y);
      g.lineTo(bad.view.x + bad.view.w - 16, at.y);
      g.setLineDash([k * (Math.abs(at.y - box.y - box.h / 2) + Math.abs(at.x - box.x)), 4000]);
      g.stroke();
      g.setLineDash([]);
      g.strokeRect(bad.view.x + 8, bad.view.y, bad.view.w - 16, bad.view.h);
    }
    g.restore();
    command(g, shot);
  },
});

export const spool = defineAnimation<"run">({
  id: "terminal/spool",
  handles: "run",
  when: { ok: true },
  draw(g, shot) {
    const { p, data, out, theme: { colors: c } } = shot;
    const box = shellBox(shot);
    const at = { x: box.x + box.w - 72, y: box.y - 76 };
    const k = part(p, 0.45, 0.74);
    const color = k ? c.good : c.look;
    g.globalAlpha = part(p, 0, 0.12) * (1 - out);
    ring(g, at, 26, 52, c.panel);
    for (let i = 0; i < 14; i++) {
      const angle = Math.PI * i / 7 + Math.min(0.64, p) * 14;
      sign(g, "dot", at.x + Math.cos(angle) * 42, at.y + Math.sin(angle) * 42, 20, fade(color, 0.2 + i / 18));
    }
    for (const [i] of data.output.entries()) {
      const t = part(p, 0.45 + i * 0.04, 0.69 + i * 0.04);
      if (t > 0 && t < 1) fill(g, { x: at.x - 280 * (1 - t), y: at.y, w: 22, h: 7 }, color);
    }
    if (k) sign(g, "check", at.x, at.y, 46 * easeOut(k), color);
    g.globalAlpha = 1;
    command(g, shot);
  },
});

export const palette = defineAnimation<"prompt">({
  id: "terminal/palette",
  handles: "prompt",
  draw(g, { data, frame, scene, p, out, theme: { colors: c }, age }) {
    const size = frame.width > frame.height ? 36 : 28;
    const w = Math.min(safeArea(frame, 50).w, 1360);
    const lines = wrap(data.text, Math.floor((w - 136) / (size * 0.61)));
    if (data.commit) lines.unshift(data.commit);
    const h = 86 + lines.length * size * 1.5;
    const first = scene.t - age < 0.01;
    const box = { x: (frame.width - w) / 2, y: Math.max(scene.inset + 40, (first ? frame.safe.y + 164 : safeBottom(frame, 0) - h - 365) - 56 * (1 - easeOut(part(p, 0, 0.22)))), w, h };
    const k = part(p, 0.03, 0.72);
    dim(g, scene, 0.55 * (1 - out));
    g.globalAlpha = 1 - out;
    float(g, scene, box, c.look);
    sign(g, "prompt", box.x + 44, box.y + 42 + size * 0.75, size * 0.8, c.agent);
    let left = Math.ceil((0.1 + 0.9 * k) * lines.join("").length);
    for (const [i, line] of lines.entries()) {
      const y = box.y + 42 + size * (0.75 + 1.5 * i);
      const shown = line.slice(0, Math.max(0, left));
      write(g, scene, shown, box.x + 86, y, { size, color: c.onPanel, line: i });
      if (left >= 0 && left <= line.length) fill(g, { x: box.x + 90 + shown.length * size * 0.602, y: y - size / 2, w: 14, h: size }, c.agent);
      left -= line.length;
    }
    fill(g, { x: box.x + 20, y: box.y + h - 14, w: (w - 40) * k, h: 5 }, c.look);
  },
});

export const index = defineAnimation<"search">({
  id: "terminal/index",
  handles: "search",
  draw(g, { scene, frame, p, data, theme: { colors: c }, out }) {
    const room = centered(scene, 1060, 134);
    const box = { ...room, y: atHome(scene) ? panes(frame, scene.crew).status.y - 152 : room.y };
    pop(g, box, p, out, () => {
      float(g, scene, box, c.look);
      const text = crop(data.query, Math.floor((box.w - 230) / 19));
      write(g, scene, "/" + streamed(text, part(p, 0.05, 0.35)), box.x + 24, box.y + 44, { size: 30, color: c.onPanel });
      const k = part(p, 0.4, 0.8);
      fill(g, { x: box.x + 24, y: box.y + 108, w: box.w - 48, h: 3 }, shades(scene.theme).line);
      if (data.hits === null) {
        fill(g, { x: box.x + 24 + (box.w - 58) * k, y: box.y + 79, w: 10, h: 32 }, fade(c.look, pulse(k)));
      } else if (k) {
        const n = Math.min(48, data.hits);
        for (let i = 0; i < n * k; i++) fill(g, { x: box.x + 24 + (box.w - 48) * i / n, y: box.y + 78, w: 8, h: 32 }, c.look);
        write(g, scene, count(data.hits), box.x + box.w - 28, box.y + 44, { size: 30, align: "right", color: c.agent });
      }
    });
  },
});

export const journal = defineAnimation<"commit">({
  id: "terminal/journal",
  handles: "commit",
  draw(g, { scene, step, data, p, out, theme: { colors: c } }) {
    const earlier = scene.steps.slice(0, scene.steps.findIndex(s => s.step.id === step.id));
    const since = earlier.findLastIndex(s => s.step.action === "commit") + 1;
    const paths = new Set(earlier.slice(since).flatMap(({ step }) => [...(step.action === "edit" ? [step.data.path] : []), ...(step.also ?? []).map(f => f.path)]));
    const box = centered(scene, 1230, 162);
    const k = easeOut(part(p, 0, 0.42));
    pop(g, box, p, out, () => {
      float(g, scene, box, p > 0.4 ? c.good : c.look);
      const n = Math.min(10, paths.size);
      for (let i = 0; i < n; i++) {
        const x = box.x + 24 + (1 - k) * i * 54;
        const y = box.y + 22 + 116 * i / n - (1 - k) * 154;
        fill(g, { x, y, w: 22 + 28 * (1 - k), h: 100 / n }, c.files[i % c.files.length] ?? c.look);
      }
      const lines = wrap(data.subject, Math.floor((box.w - 112) / 17));
      for (const [i, line] of lines.entries()) write(g, scene, line, box.x + 74, box.y + 81 + (i - (lines.length - 1) / 2) * 42, { size: 28, color: c.onPanel, alpha: k, line: i });
    });
  },
});

export const duplex = defineAnimation<"web">({
  id: "terminal/duplex",
  handles: "web",
  draw(g, { data, theme: { colors: c }, p, out, scene }) {
    const box = centered(scene, 940, 138);
    pop(g, box, p, out, () => {
      const result = p >= 0.5 && data.status !== null;
      const color = result && (data.status ?? 0) >= 400 ? c.bad : c.look;
      float(g, scene, box, color);
      write(g, scene, crop(`${data.method} ${data.host}`, 42), box.x + 24, box.y + 38, { size: 28, color: c.onPanel });
      if (result) write(g, scene, String(data.status), box.x + box.w - 26, box.y + 38, { size: 28, align: "right", color });
      for (const back of [false, true]) {
        const k = back ? 1 - part(p, 0.5, 0.92) : part(p, 0.02, 0.46);
        const y = box.y + (back ? 110 : 80);
        const x = box.x + 36 + (box.w - 72) * k;
        fill(g, { x: box.x + 36, y, w: box.w - 72, h: 3 }, shades(scene.theme).line);
        g.save();
        g.translate(x, y);
        g.scale(back ? -1 : 1, 1);
        sign(g, "prompt", 0, 0, 24, back ? color : c.agent);
        g.restore();
      }
    });
  },
});

export const multiplex = defineAnimation<"spawn">({
  id: "terminal/multiplex",
  handles: "spawn",
  draw(g, { scene, data, p, out, theme: { colors: c } }) {
    const box = centered(scene, 846, data.agents.length * 76 + 46);
    pop(g, box, p, out, () => {
      float(g, scene, box, c.look);
      for (const [i, item] of data.agents.entries()) {
        const k = easeInOut(part(p, 0.1 + i / data.agents.length * 0.4, 0.5 + i / data.agents.length * 0.4));
        const y = box.y + box.h / 2 + (i - (data.agents.length - 1) / 2) * 76 * k;
        const color = c.files[i % c.files.length] ?? c.look;
        fill(g, { x: box.x + 30, y: y - 20, w: 14, h: 40 }, color);
        fill(g, { x: box.x + 60, y: y + 22, w: (box.w - 92) * k, h: 3 }, color);
        write(g, scene, streamed(item.name, k), box.x + 64, y, { size: 28, color: c.onPanel, alpha: k, line: i });
      }
    });
  },
});

/** The timeline records the actions shown in the film, including failed checks. */
export const history = defineAnimation<"end">({
  id: "terminal/history",
  handles: "end",
  draw(g, { p, scene, data, theme: { colors: c } }) {
    const box = centered(scene, 1350, 392);
    const steps = scene.steps.filter(s => s.step.action !== "end");
    const k = easeOut(part(p, 0.04, 0.75));
    const width = box.w - 120;
    const end = Math.max(0.1, ...steps.map(s => s.end));
    const y = box.y + 175;
    const color = data.ok ? c.good : c.bad;
    dim(g, scene, 0.58 * k);
    pop(g, box, p, 0, () => {
      float(g, scene, box, color);
      fill(g, { x: box.x + 44, y, w: width, h: 3 }, shades(scene.theme).line);
      for (const { start, end: until, step } of steps) {
        const startAt = start / end;
        if (startAt >= k) continue;
        const x = box.x + 44 + startAt * width;
        const w = Math.max(4, (Math.min(k, until / end) - startAt) * width - 5);
        const h = step.action === "edit" ? clamp(24 + 12 * Math.sqrt(step.data.added + step.data.removed), 28, 112) : 20;
        const ink = step.action === "run" ? (step.data.ok ? c.good : c.bad) : step.action === "edit" ? c.agent : c.look;
        const down = step.action === "run" && !step.data.ok;
        fill(g, { x, y: down ? y + 6 : y - h, w, h }, ink);
        if (step.action === "run") sign(g, down ? "cross" : "check", x + w / 2, y + (down ? 52 : -48), 24, ink);
      }
      fill(g, { x: box.x + 44 + width * k, y: box.y + 34, w: 4, h: 222 }, c.onPanel);
      sign(g, data.ok ? "check" : "cross", box.x + 66, box.y + 314, 38, color);
      write(g, scene, `${count(data.files)} ${data.files === 1 ? "file" : "files"}  ${change(data.added, data.removed)}`, box.x + 116, box.y + 314, { size: 32, color: c.onPanel });
    });
  },
});
