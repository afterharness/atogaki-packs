import { clamp, codeBeside, defineAnimation, easeInOut, easeOut, fade, middle, part, pulse, ring, safeBottom, shortName, tag, tail, terminal, wrap, write, type Box, type Brush, type Point, type Shot } from "@atogaki/stage";
import { command, dimension, pen } from "./marks.js";

function stroke(g: Brush, a: Point, b: Point, color: string, width = 4): void {
  g.beginPath();
  g.moveTo(a.x, a.y);
  g.lineTo(b.x, b.y);
  g.lineWidth = width;
  g.strokeStyle = color;
  g.stroke();
}

function drawing(g: Brush, shot: Shot<"edit">, draw: (room: Box) => void): void {
  const { scene, data, p, visits, out } = shot;
  const room = visits[0]?.file.view;
  if (!room) return;
  g.save();
  g.globalAlpha = part(p, 0, 0.08) * (1 - out);
  draw(room);
  g.restore();
  if (!codeBeside(g, shot)) tag(g, scene, `${tail(shortName(data.path), 30)}  +${data.added} −${data.removed}`, middle(room), { size: 24, anchor: "center", alpha: part(p, 0.14, 0.3) * (1 - out) });
}

/** Clip the curl to the room so that the next room's contents stay put. */
export const vellum = defineAnimation<"edit">({
  id: "blueprint/vellum",
  handles: "edit",
  draw(g, shot) {
    const { p, data, theme: { colors: c } } = shot;
    drawing(g, shot, ({ x, y, w, h }) => {
      g.beginPath();
      g.rect(x, y, w, h);
      g.clip();
      g.translate(x, y);
      const k = easeInOut(part(p, 0, 0.88));
      const edge = (w + h) * k;
      const shade = g.createLinearGradient(edge / 2 - 40, edge / 2 - 40, edge / 2 + 40, edge / 2 + 40);
      shade.addColorStop(0, fade(c.look, 0.15));
      shade.addColorStop(0.28, fade(c.panel, 0.72));
      shade.addColorStop(0.3, c.onPanel);
      shade.addColorStop(0.5, fade(c.look, 0.72));
      shade.addColorStop(0.54, fade(c.panel, 0.91));
      shade.addColorStop(1, fade(c.panel, 0.68));
      g.fillStyle = shade;
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < Math.min(18, data.removed); i++) {
        const dy = 8 + i * 16;
        const left = Math.max(12, edge - dy + 16);
        g.fillStyle = fade(c.mutedOnPanel, 0.7);
        g.fillRect(left, dy, Math.max(0, w * (0.95 - (i % 4) * 0.13) - left), 5);
      }
      stroke(g, { x: edge, y: 0 }, { x: 0, y: edge }, c.agent, 5);
    });
  },
});

export const foundation = defineAnimation<"edit">({
  id: "blueprint/foundation",
  handles: "edit",
  when: { created: true },
  draw(g, shot) {
    const { p, theme: { colors: c } } = shot;
    drawing(g, shot, ({ x, y, w, h }) => {
      const k = easeOut(part(p, 0.04, 0.62));
      const fill = part(p, 0.22, 0.85);
      g.fillStyle = fade(c.look, 0.22 * (1 - fill));
      for (const side of [-1, 1]) {
        g.fillRect(x + (side > 0 ? 0 : w), y, side * w * fill / 2, h);
        for (const dir of [-1, 1]) {
          const at = { x: x + (side > 0 ? 0 : w), y: y + (dir > 0 ? 0 : h) };
          stroke(g, at, { ...at, x: at.x + side * w * k / 2 }, c.good, 7);
          stroke(g, at, { ...at, y: at.y + dir * h * k / 2 }, c.good, 7);
          ring(g, at, 12, 3, c.agent);
        }
      }
      dimension(g, { x, y: y - 30 }, { x: x + w, y: y - 30 }, k, c.look);
    });
  },
});

export const inlay = defineAnimation<"edit">({
  id: "blueprint/inlay",
  handles: "edit",
  needs: ["lines"],
  spotlight: true,
  affect: ({ p, out }) => ({ dark: 0.4 * part(p, 0, 0.16) * (1 - out) }),
  draw(g, shot) {
    const { p, theme: { colors: c } } = shot;
    drawing(g, shot, ({ x, y, w, h }) => {
      const lift = pulse(part(p, 0.04, 0.79));
      const dx = 52 * lift;
      const dy = -Math.min(118, Math.max(0, y - 24)) * lift;
      g.fillStyle = fade(c.panel, 0.85 * lift);
      g.fillRect(x, y, w, h);
      g.setLineDash([12, 9]);
      g.strokeStyle = c.look;
      g.lineWidth = 3;
      g.strokeRect(x, y, w, h);
      g.setLineDash([]);
      g.translate(x + dx, y + dy);
      g.fillStyle = fade(c.look, 0.35 * lift);
      g.fillRect(0, 0, w, h);
      g.strokeStyle = p < 0.44 ? c.agent : c.good;
      g.lineWidth = 7;
      g.strokeRect(0, 0, w, h);
      for (const px of [14, w - 14]) for (const py of [14, h - 14]) {
        stroke(g, { x: px - dx, y: py - dy }, { x: px, y: py }, c.onPanel, 2);
        ring(g, { x: px, y: py }, 9, 4, c.agent);
      }
      g.fillStyle = fade(c.good, 0.9 * lift);
      for (let i = 0; i < 14; i++) g.fillRect(30, 28 + i * (h - 56) / 14, Math.max(0, w - 60) * (0.88 - (i % 4) * 0.12), 4);
    });
  },
});

export const shear = defineAnimation<"run">({
  id: "blueprint/shear",
  handles: "run",
  when: { ok: false },
  draw(g, shot) {
    const { scene, agent, p, out, frame, theme: { colors: c } } = shot;
    const file = scene.files.find(f => f.bad > 0.05);
    const at = file ? middle(file.view) : agent;
    const slip = easeOut(part(p, 0.42, 0.63));
    g.save();
    g.globalAlpha = part(p, 0.12, 0.34) * (1 - out);
    g.translate(clamp(at.x, 160, frame.width - 160), clamp(at.y, 186, safeBottom(frame, 0) - 388));
    for (const side of [-1, 1]) {
      const offset = side * slip * 52;
      const color = slip ? c.bad : c.look;
      g.beginPath();
      g.arc(side * slip * 16, offset, 108, -Math.PI / 2, Math.PI / 2, side < 0);
      pen(g, 346, part(p, 0.1, 0.42), 9, color);
      stroke(g, { x: side * slip * 16, y: offset }, { x: side * 154, y: offset }, color, 6);
      for (let i = 0; i < 3; i++) {
        const k = part(p, 0.44 + i * 0.14, 0.54 + i * 0.14);
        const y = offset + i * 24 - 24;
        stroke(g, { x: side * 34, y }, { x: side * (34 + 53 * k), y: y + 14 * k }, c.bad, 7);
      }
    }
    g.restore();
    command(g, shot);
  },
});

export const plumb = defineAnimation<"run">({
  id: "blueprint/plumb",
  handles: "run",
  when: { ok: true },
  draw(g, shot) {
    const { frame, p, out, theme: { colors: c }, scene } = shot;
    const x = frame.width / 2;
    const y = Math.max(122, scene.inset + 40);
    const k = part(p, 0, 0.44);
    const color = k === 1 ? c.good : c.look;
    g.save();
    g.globalAlpha = part(p, 0, 0.12) * (1 - out);
    g.translate(x, y);
    stroke(g, { x: 0, y: 0 }, { x: 0, y: 404 }, fade(c.onPanel, 0.6), 2);
    for (let i = -14; i <= 14; i++) {
      const hit = part(p, 0.44 + Math.abs(i) * 0.02, 0.54 + Math.abs(i) * 0.02);
      stroke(g, { x: i * 29, y: 382 }, { x: i * 29, y: 396 + 27 * hit }, hit ? c.good : c.look, 5);
    }
    g.rotate(Math.cos(k * 2.6 * Math.PI) * (1 - k) * 0.82);
    stroke(g, { x: 0, y: 0 }, { x: 0, y: 262 }, color);
    ring(g, { x: 0, y: 0 }, 14, 6, c.agent);
    g.beginPath();
    g.moveTo(0, 245);
    g.lineTo(49, 297);
    g.lineTo(0, 376);
    g.lineTo(-49, 297);
    g.closePath();
    g.fillStyle = c.panel;
    g.fill();
    pen(g, 340, 1, 8, color);
    g.restore();
    command(g, shot);
  },
});

export const register = defineAnimation<"search">({
  id: "blueprint/register",
  handles: "search",
  draw(g, { scene, data, visits, p, frame, out, theme: { colors: c } }) {
    const k = easeOut(part(p, 0, 0.44));
    const x = frame.width / 2 * k;
    const y = frame.height * 0.44 * k;
    g.globalAlpha = 1 - out;
    g.fillStyle = fade(c.panel, 0.82);
    g.fillRect(0, y - 50, frame.width, 50);
    g.fillRect(x - 50, 0, 50, frame.height);
    stroke(g, { x, y: 0 }, { x, y: frame.height }, c.agent);
    stroke(g, { x: 0, y }, { x: frame.width, y }, c.agent);
    g.fillStyle = c.look;
    for (let i = -48; i < 49; i++) {
      const tick = i % 5 ? 14 : 32;
      g.fillRect(x + 20 * i, y, 3, -tick);
      g.fillRect(x, y + 20 * i, -tick, 3);
    }
    for (const visit of visits) if (visit.p > 0) ring(g, middle(visit.file.view), 24, 7, c.agent);
    if (data.hits !== null && p > 0.44) {
      tag(g, scene, String(data.hits), { x: x + 64, y: y + 74 });
      for (let i = 0; i < Math.min(20, data.hits) * part(p, 0.44, 0.8); i++) g.fillRect(x + (i + 1) * 20, y + 6, 9, 24);
    }
    g.globalAlpha = 1;
    terminal(g, scene, data.query, part(p, 0, 0.35), { from: "/", alpha: 1 - out });
  },
});

export const rubbing = defineAnimation<"read">({
  id: "blueprint/rubbing",
  handles: "read",
  draw(g, { visits, theme: { colors: c }, out, scene }) {
    for (const { file, p } of visits) {
      if (p <= 0 || p >= 1.35) continue;
      const { x, y, w, h } = file.view;
      const edge = easeOut(part(p, 0.1, 1)) * w;
      g.save();
      g.globalAlpha = (1 - out) * (1 - part(p, 0.74, 1.35));
      g.beginPath();
      g.rect(x, y, edge, h);
      g.clip();
      g.fillStyle = fade(c.onPanel, 0.72);
      g.fillRect(x, y, w, h);
      g.fillStyle = c.panel;
      for (let i = 0; i < 24; i++) g.fillRect(x + 10, y + 12 + i * h / 24, w * (0.82 - (i * 7 % 11) * 0.05), 3);
      g.fillStyle = c.agent;
      g.fillRect(x + edge - 12, y, 12, h);
      g.restore();
      tag(g, scene, tail(shortName(file.path), 32), { x: x + w / 2, y: y + h + 5 }, { anchor: "top", size: 24, alpha: (1 - out) * (1 - part(p, 1, 1.35)) });
    }
  },
});

export const unroll = defineAnimation<"prompt">({
  id: "blueprint/unroll",
  handles: "prompt",
  draw(g, { scene, p, age, frame, data, theme: { colors: c }, out }) {
    const first = scene.t - age < 0.01;
    const size = first ? (frame.width > frame.height ? 40 : frame.width < frame.height ? 36 : 28) : 28;
    const w = frame.width * 0.8;
    const lines = wrap(data.text, Math.floor((w - 90) / (size * 0.61)));
    if (data.commit) lines.unshift(data.commit);
    const h = lines.length * size * 1.5 + 70;
    const y = Math.max(scene.inset + 55, first ? frame.safe.y + (frame.safe.h - h) / 2 : 75);
    const half = w * (0.28 + 0.22 * easeOut(part(p, 0, 0.34)));
    const x = frame.width / 2;
    g.globalAlpha = 1 - out;
    g.fillStyle = c.panel;
    g.fillRect(x - half, y, half * 2, h);
    g.save();
    g.beginPath();
    g.rect(x - half, y, half * 2, h);
    g.clip();
    let typed = Math.ceil(lines.join("").length * (0.1 + 0.9 * part(p, 0, 0.63)));
    for (const [i, line] of lines.entries()) {
      const base = y + 32 + size * (0.75 + i * 1.5);
      write(g, scene, line.slice(0, Math.max(0, typed)), x - w / 2 + 42, base, { size, color: c.onPanel, line: i });
      typed -= line.length;
      stroke(g, { x: x - w / 2, y: base + size * 0.7 }, { x: x + w / 2, y: base + size * 0.7 }, fade(c.look, 0.5), 2);
    }
    g.restore();
    for (const side of [-1, 1]) {
      const edge = x + side * half;
      const light = g.createLinearGradient(edge - 22, y, edge + 22, y);
      light.addColorStop(0, c.panel);
      light.addColorStop(0.55, c.onPanel);
      light.addColorStop(1, c.look);
      g.fillStyle = light;
      g.fillRect(edge - 22, y - 24, 44, h + 48);
      ring(g, { x: edge, y: y - 24 }, 19, 5, c.agent);
    }
  },
});

export const bind = defineAnimation<"commit">({
  id: "blueprint/bind",
  handles: "commit",
  draw(g, { frame, theme: { colors: c }, data, scene, p, out }) {
    const sheets = Math.min(6, scene.steps.filter(s => s.start <= scene.t && s.step.action === "commit").length);
    const x = frame.width / 2 - 225;
    const y = frame.height * 0.34;
    g.globalAlpha = (1 - out) * part(p, 0, 0.1);
    for (let i = sheets - 1; i >= 0; i--) {
      g.fillStyle = c.panel;
      g.fillRect(x + i * 12, y - i * 12, 450, 264);
      g.strokeStyle = c.look;
      g.lineWidth = 4;
      g.strokeRect(x + i * 12, y - i * 12, 450, 264);
    }
    g.fillStyle = c.look;
    for (let i = 0; i < 8; i++) g.fillRect(x + 96, y + 36 + i * 26, (i % 3 ? 300 : 230) * easeOut(part(p, 0, 0.4)), 4);
    for (let i = 0; i < 2; i++) {
      const k = part(p, 0.18 + i * 0.1, 0.36 + i * 0.1);
      const at = { x: x + 44, y: y + 68 + 128 * i };
      ring(g, at, 18 + 52 * (1 - k), 12 * k, c.agent);
      ring(g, at, 8, 10 * k, c.onPanel);
    }
    const fold = 108 * easeInOut(part(p, 0, 0.5));
    g.beginPath();
    g.moveTo(x + 450, y);
    g.lineTo(x + 450, y + fold);
    g.lineTo(x + 450 - fold, y);
    g.fillStyle = c.onPanel;
    g.fill();
    g.globalAlpha = 1;
    terminal(g, scene, data.subject, part(p, 0, 0.35), { from: "●", alpha: 1 - out });
  },
});

export const foldout = defineAnimation<"web">({
  id: "blueprint/foldout",
  handles: "web",
  draw(g, { p, out, scene, data, frame, agent, theme: { colors: c } }) {
    const side = agent.x < frame.width / 2 ? 1 : -1;
    const k = easeOut(part(p, 0, 0.44)) * (1 - easeInOut(part(p, 0.55, 0.94)));
    const y = clamp(agent.y, scene.inset + 160, safeBottom(frame, 0) - 150);
    const w = 66 * k * side;
    const edge = p > 0.6 && (data.status ?? 0) >= 400 ? c.bad : c.look;
    g.globalAlpha = 1 - out;
    for (let i = 0; i < 7; i++) {
      const x = agent.x + i * w;
      const dy = (i % 2 ? -1 : 1) * 36 * (1 - k);
      g.beginPath();
      g.moveTo(x, y - 54 - dy);
      g.lineTo(x + w, y - 54 + dy);
      g.lineTo(x + w, y + 54 + dy);
      g.lineTo(x, y + 54 - dy);
      g.closePath();
      g.fillStyle = i % 2 ? c.panel : fade(c.look, 0.52);
      g.fill();
      pen(g, 600, 1, 3, edge);
    }
    tag(g, scene, tail(data.host, 39), { x: agent.x + w * 4, y: y - 104 });
  },
});

export const dividers = defineAnimation<"spawn">({
  id: "blueprint/dividers",
  handles: "spawn",
  draw(g, { p, out, scene, theme: { colors: c }, frame, data }) {
    const n = data.agents.length;
    const gap = Math.min(360, (frame.width - 194) / n);
    const left = frame.width / 2 - gap * (n - 1) / 2;
    const y = Math.max(frame.height * 0.46, scene.inset + 220);
    g.globalAlpha = 1 - out;
    dimension(g, { x: left - 74, y }, { x: frame.width - left + 74, y }, easeOut(part(p, 0, 0.26)), c.look);
    const step = part(p, 0.05, 0.72) * n;
    const x = left + Math.max(0, step - 1) * gap;
    const stride = Math.min(gap, x - 40);
    const pivot = { x: x - stride / 2, y: y - 162 };
    for (const foot of [x - stride, x]) stroke(g, pivot, { x: foot, y: y - 40 * pulse(step % 1) }, c.onPanel, 8);
    ring(g, pivot, 19, 7, c.agent);
    for (const [i, item] of data.agents.entries()) {
      const k = clamp(step - i);
      const at = { x: left + gap * i, y };
      const color = scene.agents.find(a => a.id === item.id)?.color ?? c.agent;
      ring(g, at, 22 * k, 7, color);
      const base = y + 42 + (i % Math.ceil(330 / gap)) * 58;
      if (k) tag(g, scene, tail(item.name, 22), { x: at.x, y: base }, { size: 22, alpha: k, anchor: "top" });
    }
  },
});

/** Lift the rooms in depth order so nearer walls hide the ones behind them. */
export const maquette = defineAnimation<"end">({
  id: "blueprint/maquette",
  handles: "end",
  draw(g, { scene, frame, data, p, theme: { colors: c } }) {
    const color = data.ok ? c.look : c.bad;
    const rooms = scene.files.filter(f => f.born > 0.5 && !f.idle).sort((a, b) => a.view.y - b.view.y);
    for (const [i, file] of rooms.entries()) {
      const { x, y, w, h } = file.view;
      const k = easeInOut(part(p, 0.08 + i / rooms.length * 0.24, 0.68));
      const rise = k * Math.min(Math.max(0, y - 18), clamp(Math.sqrt(file.lines) * 6, 26, 118)) * (data.ok ? 1 : 0.36);
      const dx = rise * 0.42;
      g.globalAlpha = k;
      g.fillStyle = fade(c.panel, 0.42);
      g.fillRect(x - dx * 0.6, y + rise * 0.16, w, h);
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + dx, y - rise);
      g.lineTo(x + w + dx, y + h - rise);
      g.lineTo(x + w, y + h);
      g.lineTo(x, y + h);
      g.closePath();
      g.fillStyle = c.panel;
      g.fill();
      pen(g, 4 * (w + h + rise), 1, 3, color);
      stroke(g, { x, y: y + h }, { x: x + dx, y: y + h - rise }, color, 3);
      for (let col = 24; col < w - 14; col += 30) {
        stroke(g, { x: x + col, y: y + h }, { x: x + dx + col, y: y + h - rise }, fade(color, 0.34), 2);
      }
      g.save();
      g.translate(x + dx, y - rise);
      g.fillStyle = c.panel;
      g.fillRect(0, 0, w, h);
      g.fillStyle = fade(color, file.touch === "edit" ? 0.36 : 0.12);
      g.fillRect(0, 0, w, h);
      g.strokeStyle = c.onPanel;
      g.lineWidth = 3;
      g.strokeRect(0, 0, w, h);
      if (w > 68 && h > 68) {
        g.lineWidth = 2;
        g.setLineDash([10, 6]);
        g.strokeStyle = fade(color, 0.8);
        g.strokeRect(13, 13, w - 26, h - 26);
        g.fillStyle = fade(c.onPanel, 0.62);
        const rows = Math.min(file.lines, Math.floor((h - 44) / 14));
        for (let row = 0; row < rows; row++) {
          const width = (w - 52) * (0.28 + ((row * 7 + file.index) % 13) * 0.06);
          g.fillRect(26, 26 + row * 14, width, 4);
        }
      }
      g.restore();
    }
    g.globalAlpha = 1;
    tag(g, scene, `${data.files} ${data.files === 1 ? "file" : "files"}  +${data.added} −${data.removed}`, { x: frame.width / 2, y: frame.height - 48 }, { size: 38, alpha: part(p, 0.3, 0.42), color: data.ok ? c.onPanel : c.bad });
  },
});
