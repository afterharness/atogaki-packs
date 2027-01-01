import { besideFile, clamp, codeBeside, defineAnimation, diff, easeBack, easeInOut, easeOut, fade, glow, middle, panel, part, pulse, roomySide, safeArea, safeBottom, shortName, tag, terminal, wrap, write, type Box, type Brush, type Point, type Shot } from "@atogaki/stage";

/** Strokes the current path as far as a pen has got, from 0 to 1. */
export function pen(g: Brush, length: number, p: number, width: number, color: string): void {
  if (p <= 0) return;
  g.setLineDash([length * clamp(p), length * 2]);
  g.lineWidth = width;
  g.lineCap = "round";
  g.lineJoin = "round";
  g.strokeStyle = color;
  g.stroke();
  g.setLineDash([]);
}

const summary = (path: string, { added, removed }: { added: number; removed: number }) => `${shortName(path)}  +${added}${removed ? ` −${removed}` : ""}`;

function label(g: Brush, scene: Shot["scene"], text: string, view: Box, alpha: number): void {
  if (alpha > 0) tag(g, scene, text, { x: middle(view).x, y: view.y + view.h + 10 }, { size: 24, anchor: "top", alpha });
}

/** A line with an arrowhead at both ends, drawn from the middle outwards. */
export function dimension(g: Brush, a: Point, b: Point, k: number, color: string): void {
  if (k <= 0) return;
  const at = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const [dx, dy] = [(b.x - a.x) / 2, (b.y - a.y) / 2];
  const length = Math.hypot(dx, dy) || 1;
  const [ux, uy] = [dx / length, dy / length];
  g.beginPath();
  for (const way of [-1, 1]) {
    const end = { x: at.x + dx * k * way, y: at.y + dy * k * way };
    g.moveTo(at.x, at.y);
    g.lineTo(end.x, end.y);
    for (const side of [-1, 1]) {
      g.moveTo(end.x, end.y);
      g.lineTo(end.x - ux * way * 14 + uy * side * 8, end.y - uy * way * 14 + ux * side * 8);
    }
    g.moveTo(end.x + uy * 14, end.y - ux * 14);
    g.lineTo(end.x - uy * 14, end.y + ux * 14);
  }
  g.lineWidth = 3;
  g.strokeStyle = color;
  g.stroke();
}

/** Dimension lines take the measure of each file. */
export const measure = defineAnimation<"read">({
  id: "blueprint/measure",
  handles: "read",
  draw(g, { visits, scene, theme, out }) {
    for (const { file, p } of visits) {
      const alpha = (1 - part(p, 1.4, 2.2)) * (1 - out);
      const k = easeOut(part(p, 0.25, 0.8));
      if (alpha <= 0 || k <= 0) continue;
      const { x, y, w, h } = file.view;
      const color = fade(theme.colors.look, alpha);
      dimension(g, { x, y: y - 22 }, { x: x + w, y: y - 22 }, k, color);
      dimension(g, { x: x - 22, y }, { x: x - 22, y: y + h }, k, color);
      g.fillStyle = fade(theme.colors.look, 0.22 * alpha * (1 - part(p, 0.6, 1.2)));
      g.fillRect(x, y, w, h * k);
      label(g, scene, shortName(file.path), file.view, alpha * k);
    }
  },
});

/** A lens passes over each file and lights up what is under it. */
export const lens = defineAnimation<"read">({
  id: "blueprint/lens",
  handles: "read",
  draw(g, { visits, scene, theme, out }) {
    for (const { file, p } of visits) {
      const on = Math.min(part(p, 0.15, 0.4), 1 - part(p, 1, 1.4)) * (1 - out);
      if (on > 0) {
        const { x, y, w, h } = file.view;
        const size = clamp(Math.min(w, h) * 0.42, 50, 130) * easeBack(on);
        const at = { x: x + w * (0.25 + 0.5 * easeInOut(part(p, 0.3, 1))), y: y + h * (0.35 + 0.3 * easeInOut(part(p, 0.3, 1))) };
        g.save();
        g.beginPath();
        g.arc(at.x, at.y, size, 0, Math.PI * 2);
        g.fillStyle = fade(theme.colors.panel, 0.75);
        g.fill();
        g.clip();
        // Under the lens the lines are large enough to look like code.
        for (let row = 0; row < 9; row++) {
          const depth = ((row * 5 + file.index) % 4) * size * 0.13;
          g.fillStyle = fade(row % 3 ? theme.colors.onPanel : theme.colors.look, 0.9);
          g.fillRect(at.x - size * 0.75 + depth, at.y - size + row * size * 0.24 - ((p * size) % (size * 0.24)), size * (0.4 + ((row * 7 + file.index) % 5) * 0.16), size * 0.08);
        }
        g.restore();
        g.beginPath();
        g.arc(at.x, at.y, size, 0, Math.PI * 2);
        g.moveTo(at.x + size * 0.72, at.y + size * 0.72);
        g.lineTo(at.x + size * 1.35, at.y + size * 1.35);
        g.lineWidth = 7;
        g.lineCap = "round";
        g.strokeStyle = theme.colors.look;
        g.stroke();
      }
      label(g, scene, shortName(file.path), file.view, Math.min(part(p, 0.2, 0.45), 1 - part(p, 1.6, 2.4)) * (1 - out));
    }
  },
});

/** A compass arm sweeps once around, trailing light. */
export const sweep = defineAnimation<"search">({
  id: "blueprint/sweep",
  handles: "search",
  draw(g, { data, p, out, scene, theme, agent, frame }) {
    const far = frame.width;
    const angle = -Math.PI / 2 + easeInOut(p) * Math.PI * 2;
    for (let trail = 0; trail < 18; trail++) {
      const [from, to] = [angle - (trail + 1) * 0.055, angle - trail * 0.055];
      g.beginPath();
      g.moveTo(agent.x, agent.y);
      g.arc(agent.x, agent.y, far, from, to);
      g.fillStyle = fade(theme.colors.look, 0.28 * (1 - trail / 18) * (1 - out));
      g.fill();
    }
    for (const radius of [160, 320, 480, 640]) {
      g.beginPath();
      g.arc(agent.x, agent.y, radius, -Math.PI / 2, angle);
      g.lineWidth = 2.5;
      g.strokeStyle = fade(theme.colors.look, 0.6 * (1 - out));
      g.stroke();
    }
    const found = data.hits !== null && p > 0.6 ? [{ text: `${data.hits} ${data.hits === 1 ? "match" : "matches"}`, color: theme.colors.look }] : [];
    terminal(g, scene, data.query, part(p, 0, 0.35), { from: "/", mark: theme.colors.look, lines: found, alpha: 1 - out });
  },
});

/** A detail drawing: the room is circled, and its new lines are lettered beside it. */
export const detail = defineAnimation<"edit">({
  id: "blueprint/detail",
  handles: "edit",
  abstract: false,
  needs: ["lines"],
  draw(g, { visits, data, p, out, scene, theme, frame }) {
    const file = visits[0]?.file;
    if (!file) return;
    const at = middle(file.view);
    const radius = Math.min(150, Math.hypot(file.view.w, file.view.h) / 2 + 12);
    const color = fade(theme.colors.agent, 1 - out);
    g.beginPath();
    g.arc(at.x, at.y, radius, -1, Math.PI * 2 - 1);
    pen(g, radius * 6.3, part(p, 0, 0.22), 4, color);
    const way = roomySide(scene, file);
    const show = part(p, 0.04, 0.16);
    if (show <= 0) return;
    const title = summary(file.path, data);
    const isWide = frame.width > frame.height;
    const fit = panel(scene, data.lines, { title });
    const place = isWide && !scene.board ? { x: way > 0 ? at.x + radius + 80 : at.x - radius - 80 - fit.w, y: at.y - fit.h / 2 } : besideFile(scene, file, fit);
    const box = diff(g, scene, data.lines, place, part(p, 0.16, 0.84), { alpha: show * (1 - out), title });
    g.strokeStyle = fade(theme.colors.agent, show * (1 - out));
    g.lineWidth = 3;
    g.strokeRect(box.x, box.y, box.w, box.h);
    g.beginPath();
    if (isWide) {
      const right = at.x < box.x + box.w / 2;
      g.moveTo(at.x + (right ? radius : -radius), at.y);
      g.lineTo(right ? box.x : box.x + box.w, clamp(at.y, box.y, box.y + box.h));
    } else {
      g.moveTo(at.x, at.y + radius);
      g.lineTo(at.x, box.y);
    }
    pen(g, 900, part(p, 0.15, 0.4), 4, color);
  },
});

/** The pen shades the room in long parallel strokes. */
export const hatch = defineAnimation<"edit">({
  id: "blueprint/hatch",
  handles: "edit",
  draw(g, shot) {
    const { visits, data, p, out, scene, theme } = shot;
    const file = visits[0]?.file;
    if (!file) return;
    const { x, y, w, h } = file.view;
    g.save();
    g.beginPath();
    g.rect(x, y, w, h);
    g.clip();
    const gap = 22;
    const total = Math.ceil((w + h) / gap);
    for (let line = 0; line < total; line++) {
      const k = part(p, 0.08 + (line / total) * 0.6, 0.2 + (line / total) * 0.6);
      const from = { x: x + line * gap, y };
      g.beginPath();
      g.moveTo(from.x, from.y);
      g.lineTo(from.x - h, from.y + h);
      pen(g, h * 1.42, k, 3, fade(theme.colors.good, 0.75 * (1 - part(p + out, 0.85, 1.4))));
    }
    g.restore();
    g.lineWidth = 7;
    g.strokeStyle = fade(theme.colors.good, 1 - out);
    g.strokeRect(x, y, w, h);
    const k = part(p, 0.08, 0.8);
    glow(g, { x: x + w * k, y: y + h * (0.5 + 0.4 * Math.sin(p * 40)) }, 90, theme.colors.agent, 1 - part(p, 0.8, 0.95));
    if (!codeBeside(g, shot)) label(g, scene, summary(file.path, data), file.view, part(p, 0.05, 0.2) * (1 - out));
  },
});

/** The scalloped outline that marks a change or a problem on a drawing. */
export function cloud(g: Brush, { x, y, w, h }: Box): number {
  const [nx, ny] = [Math.max(2, Math.round(w / 48)), Math.max(2, Math.round(h / 48))];
  const [dx, dy] = [w / nx, h / ny];
  const turn = Math.PI;
  g.beginPath();
  g.moveTo(x, y);
  for (let at = 0; at < nx; at++) g.arc(x + dx * (at + 0.5), y, dx / 2, turn, 0);
  for (let at = 0; at < ny; at++) g.arc(x + w, y + dy * (at + 0.5), dy / 2, -turn / 2, turn / 2);
  for (let at = nx - 1; at >= 0; at--) g.arc(x + dx * (at + 0.5), y + h, dx / 2, 0, turn);
  for (let at = ny - 1; at >= 0; at--) g.arc(x, y + dy * (at + 0.5), dy / 2, turn / 2, -turn / 2);
  return (w + h) * 3.2;
}

/** The turning point: the change in a revision cloud, lettered large. */
export const revision = defineAnimation<"edit">({
  id: "blueprint/revision",
  handles: "edit",
  abstract: false,
  spotlight: true,
  needs: ["lines"],
  draw(g, { visits, data, p, out, scene, theme, frame }) {
    const file = visits[0]?.file;
    if (!file) return;
    const alpha = 1 - out;
    g.fillStyle = fade(theme.colors.panel, 0.4 * part(p, 0, 0.15) * alpha);
    g.fillRect(0, 0, frame.width, frame.height);
    glow(g, middle(file.view), Math.max(file.view.w, file.view.h) * 1.2, theme.colors.agent, alpha);
    const isUpright = frame.width < frame.height;
    const style = { wide: isUpright ? frame.safe.w - 52 : frame.width * 0.6, high: frame.safe.h * (isUpright ? 0.42 : 0.74), least: 26, most: 46, title: summary(file.path, data) };
    const { w, h } = panel(scene, data.lines, style);
    const show = easeOut(part(p, 0.08, 0.24));
    if (show <= 0) return;
    const shared = scene.board ? besideFile(scene, file, { w, h }) : undefined;
    // The cloud needs some room above.
    const place = shared ? { x: shared.x, y: shared.y + 46 } : isUpright ? { x: (frame.width - w) / 2, y: safeBottom(frame, 0) - 26 - h } : { x: roomySide(scene, file) > 0 ? frame.width - 120 - w : 120, y: (frame.height - h) / 2 };
    const box = diff(g, scene, data.lines, place, part(p, 0.22, 0.75), { ...style, alpha: show * alpha });
    const length = cloud(g, { x: box.x - 26, y: box.y - 26, w: box.w + 52, h: box.h + 52 });
    pen(g, length, part(p, 0.3, 0.75), 6, fade(theme.colors.agent, alpha));
  },
});

export function command(g: Brush, { data, p, out, scene, theme }: Pick<Shot<"run">, "data" | "p" | "out" | "scene" | "theme">): void {
  const color = data.ok ? theme.colors.good : theme.colors.bad;
  const said = data.output.length > 0 ? data.output : data.ok ? [] : [data.exit === null ? "failed" : `exit ${data.exit}`];
  terminal(g, scene, data.command, part(p, 0, 0.3), { alpha: 1 - out, ...(p > 0.42 ? { mark: color, lines: said.map((text) => ({ text, color })) } : {}) });
}

/** Current runs around every room, one wing after another. */
export const circuit = defineAnimation<"run">({
  id: "blueprint/circuit",
  handles: "run",
  when: { ok: true },
  draw(g, shot) {
    const { p, out, scene, theme, agent, data } = shot;
    const isCheck = ["test", "build", "lint"].includes(data.class);
    if (isCheck) {
      const files = scene.files.filter((file) => file.born > 0.5).sort((a, b) => a.view.x + a.view.y - b.view.x - b.view.y);
      for (const [index, file] of files.entries()) {
        const begin = 0.3 + (index / files.length) * 0.35;
        const k = part(p + out * 0.4, begin, begin + 0.4);
        if (k <= 0) continue;
        const { x, y, w, h } = file.view;
        g.beginPath();
        g.rect(x, y, w, h);
        pen(g, 2 * (w + h), k, 6, fade(theme.colors.good, 1 - out));
        g.fillStyle = fade(theme.colors.good, 0.45 * pulse(k));
        g.fillRect(x, y, w, h);
      }
    } else {
      const k = easeOut(p);
      g.beginPath();
      g.arc(agent.x, agent.y, 40 + 170 * k, 0, Math.PI * 2);
      g.setLineDash([18, 14]);
      g.lineWidth = 5 * (1 - k);
      g.strokeStyle = theme.colors.agent;
      g.stroke();
      g.setLineDash([]);
    }
    command(g, shot);
  },
});

/** Red clouds are drawn around whatever a failure is about, and crossed out. */
export const reject = defineAnimation<"run">({
  id: "blueprint/reject",
  handles: "run",
  when: { ok: false },
  draw(g, shot) {
    const { p, out, scene, theme, agent, frame } = shot;
    const files = scene.files.filter((file) => file.bad > 0.05);
    const boxes = files.length > 0 ? files.map((file) => file.view) : [{ x: agent.x - 90, y: agent.y - 70, w: 180, h: 140 }];
    const color = fade(theme.colors.bad, 1 - out);
    for (const box of boxes) {
      const grown = { x: box.x - 22, y: box.y - 22, w: box.w + 44, h: box.h + 44 };
      const length = cloud(g, grown);
      pen(g, length, part(p, 0.44, 0.8), 8, color);
      g.beginPath();
      g.moveTo(box.x, box.y);
      g.lineTo(box.x + box.w, box.y + box.h);
      pen(g, Math.hypot(box.w, box.h), part(p, 0.6, 0.72), 7, color);
      g.beginPath();
      g.moveTo(box.x + box.w, box.y);
      g.lineTo(box.x, box.y + box.h);
      pen(g, Math.hypot(box.w, box.h), part(p, 0.7, 0.82), 7, color);
    }
    g.fillStyle = fade(theme.colors.bad, 0.3 * part(p, 0.42, 0.45) * (1 - part(p, 0.48, 0.8)));
    g.fillRect(0, 0, frame.width, frame.height);
    command(g, shot);
  },
  affect: ({ p }) => ({ shake: 18 * part(p, 0.42, 0.44) * (1 - part(p, 0.5, 0.85)) }),
});

/** A dashed line leaves the sheet, with traffic in both directions. */
export const offSheet = defineAnimation<"web">({
  id: "blueprint/off-sheet",
  handles: "web",
  draw(g, { data, p, out, scene, theme, agent, frame }) {
    const way = agent.x > frame.width / 2 ? 1 : -1;
    const turn = { x: agent.x + way * 240, y: Math.max(120, agent.y - 260) };
    const end = { x: way > 0 ? frame.width + 40 : -40, y: turn.y };
    const alpha = part(p, 0, 0.15) * (1 - out);
    g.beginPath();
    g.moveTo(agent.x, agent.y);
    g.lineTo(turn.x, turn.y);
    g.lineTo(end.x, end.y);
    g.setLineDash([22, 14]);
    g.lineDashOffset = -scene.t * 160 * (p < 0.5 ? 1 : -1);
    g.lineWidth = 5;
    g.strokeStyle = fade(theme.colors.look, alpha);
    g.stroke();
    g.setLineDash([]);
    for (const [begin, back] of [[0.1, false], [0.55, true], [0.65, true]] as const) {
      const k = part(p, begin, begin + 0.3);
      if (k <= 0 || k >= 1) continue;
      const along = back ? 1 - k : k;
      const at = along < 0.5 ? { x: agent.x + (turn.x - agent.x) * along * 2, y: agent.y + (turn.y - agent.y) * along * 2 } : { x: turn.x + (end.x - turn.x) * (along - 0.5) * 2, y: turn.y };
      glow(g, at, 60, theme.colors.look);
      g.fillStyle = theme.colors.onPanel;
      g.fillRect(at.x - 9, at.y - 9, 18, 18);
    }
    tag(g, scene, data.host, { x: turn.x + way * 160, y: turn.y - 16 }, { size: 28, alpha });
  },
});

/** An approval stamp comes down on the sheet. */
export const stamp = defineAnimation<"commit">({
  id: "blueprint/stamp",
  handles: "commit",
  draw(g, { data, p, out, scene, theme, frame }) {
    const land = part(p, 0.1, 0.36);
    const size = 150 * (1 + 2.2 * (1 - land * land));
    g.save();
    g.translate(frame.width * 0.5, frame.height * 0.46);
    g.rotate(-0.2);
    g.globalAlpha = land * (1 - out);
    g.strokeStyle = theme.colors.agent;
    for (const [radius, width] of [[1, 12], [0.82, 4]] as const) {
      g.beginPath();
      g.arc(0, 0, size * radius, 0, Math.PI * 2);
      g.lineWidth = width;
      g.stroke();
    }
    g.beginPath();
    g.moveTo(-size * 0.4, 0);
    g.lineTo(-size * 0.1, size * 0.32);
    g.lineTo(size * 0.46, -size * 0.34);
    g.lineWidth = size * 0.14;
    g.lineCap = "round";
    g.lineJoin = "round";
    g.stroke();
    g.restore();
    terminal(g, scene, data.subject, part(p, 0, 0.35), { alpha: 1 - out, from: "●", mark: theme.colors.agent });
  },
  affect: ({ p }) => ({ shake: 12 * part(p, 0.35, 0.37) * (1 - part(p, 0.4, 0.65)) }),
});

/** Lines fan out from the first cursor to where the new ones start. */
export const fan = defineAnimation<"spawn">({
  id: "blueprint/fan",
  handles: "spawn",
  draw(g, { data, p, out, scene, theme, agent, frame }) {
    for (const [index, item] of data.agents.entries()) {
      const at = {
        x: clamp(agent.x + (index - (data.agents.length - 1) / 2) * 330, 190, frame.width - 190),
        y: clamp(agent.y + 220 + (index % 2) * 80, 100, safeBottom(frame, 0) - 160),
      };
      const begin = 0.05 + (index / data.agents.length) * 0.3;
      g.beginPath();
      g.moveTo(agent.x, agent.y);
      g.lineTo(agent.x, at.y - 90);
      g.lineTo(at.x, at.y - 90);
      g.lineTo(at.x, at.y);
      pen(g, 1500, part(p, begin, begin + 0.5) ** 2, 4, fade(theme.colors.look, 1 - out));
      if (item.name) tag(g, scene, item.name, at, { size: 24, anchor: "top", alpha: part(p, begin + 0.25, begin + 0.45) * (1 - out), color: theme.colors.look });
    }
  },
});

/** The finished sheet gets its border, its measurements, and its numbers. */
export const signOff = defineAnimation<"end">({
  id: "blueprint/sign-off",
  handles: "end",
  draw(g, { data, p, scene, theme, frame }) {
    const views = scene.files.map((file) => file.view);
    if (views.length > 0) {
      const x = Math.min(...views.map((view) => view.x)) - 34;
      const y = Math.min(...views.map((view) => view.y)) - 50;
      const w = Math.max(...views.map((view) => view.x + view.w)) + 34 - x;
      const h = Math.max(...views.map((view) => view.y + view.h)) + 34 - y;
      const color = data.ok ? theme.colors.agent : theme.colors.bad;
      g.beginPath();
      g.rect(x, y, w, h);
      pen(g, 2 * (w + h), easeInOut(part(p, 0.2, 0.62)), 6, color);
    }
    for (const [index, file] of scene.files.filter((file) => file.touch === "edit").entries()) {
      const k = pulse(part(p, 0.15 + (index % 12) * 0.03, 0.5 + (index % 12) * 0.03));
      g.fillStyle = fade(theme.colors.good, 0.35 * k);
      g.fillRect(file.view.x, file.view.y, file.view.w, file.view.h);
    }
    const text = `${data.files.toLocaleString("en-US")} ${data.files === 1 ? "file" : "files"}  +${data.added.toLocaleString("en-US")}${data.removed ? ` −${data.removed.toLocaleString("en-US")}` : ""}`;
    if (data.files > 0) tag(g, scene, text, { x: frame.width / 2, y: frame.height - 48 }, { size: 38, alpha: part(p, 0.3, 0.42), color: data.ok ? theme.colors.onPanel : theme.colors.bad });
  },
});

/** The prompt lettered on ruled lines inside a drafted frame. */
export const brief = defineAnimation<"prompt">({
  id: "blueprint/brief",
  handles: "prompt",
  abstract: false,
  draw(g, { data, p, out, age, scene, theme, frame }) {
    const { colors } = theme;
    const first = scene.t - age < 0.01;
    const size = (first ? (data.text.length < 90 ? 50 : data.text.length < 170 ? 42 : 34) : 28) * (frame.width < frame.height ? 0.9 : Math.min(1, frame.width / 1500));
    const wide = frame.width * (first ? 0.78 : 0.62);
    const lines = wrap(data.text, Math.floor((wide - size * 2.4) / (size * 0.602)));
    const row = size * 1.6;
    const head = data.commit ? row : 0;
    const high = lines.length * row + size * 1.4 + head;
    const x = (frame.width - wide) / 2;
    const y = first ? frame.safe.y + (frame.safe.h - high) / 2 : safeArea(frame, 46).y;
    const alpha = (first ? 1 : part(p, 0, 0.12)) * (1 - out);
    g.globalAlpha = alpha;
    if (first) {
      g.fillStyle = fade(colors.panel, 0.4);
      g.fillRect(0, 0, frame.width, frame.height);
    }
    g.fillStyle = fade(colors.panel, 0.94);
    g.fillRect(x, y, wide, high);
    g.beginPath();
    g.rect(x, y, wide, high);
    pen(g, 2 * (wide + high), 0.3 + part(p, 0, 0.4), 4, colors.onPanel);
    g.beginPath();
    for (const [cx, cy] of [[x, y], [x + wide, y], [x, y + high], [x + wide, y + high]] as const) {
      g.moveTo(cx - 26, cy);
      g.lineTo(cx + 26, cy);
      g.moveTo(cx, cy - 26);
      g.lineTo(cx, cy + 26);
    }
    g.lineWidth = 3;
    g.strokeStyle = colors.agent;
    g.stroke();
    if (data.commit) write(g, scene, data.commit, x + size * 1.2, y + size * 0.7 + row / 2, { size: size * 0.8, color: colors.agent, weight: 800 });
    const total = lines.reduce((sum, line) => sum + line.length, 0);
    let typed = Math.round(total * clamp(0.12 + part(p, 0, 0.72)));
    for (const [index, line] of lines.entries()) {
      const base = y + size * 0.7 + head + (index + 0.5) * row;
      g.fillStyle = fade(colors.mutedOnPanel, 0.35);
      g.fillRect(x + size * 1.2, base + size * 0.66, wide - size * 2.4, 2);
      write(g, scene, line.slice(0, Math.max(0, typed)), x + size * 1.2, base, { size, color: colors.onPanel });
      typed -= line.length;
    }
  },
});
