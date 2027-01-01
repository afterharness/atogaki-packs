import { arc, clamp, codeBeside, defineAnimation, easeInOut, easeOut, fade, part, pulse, safeBottom, shortName, tag, tail, terminal, top, wrap, write, type Brush, type Shot } from "@atogaki/stage";
import { roadOf } from "./course.js";
import { levelOf } from "./level.js";
import { command } from "./moves.js";
import { burst, GEM, HERO, JUMP, PAGE, snap, sprite, STAR, WING } from "./sprites.js";

const MAGNET = ["kkk...kkk", "kwk...kwk", "kbk...kyk", "kbk...kyk", "kbbkkkyyk", ".kbbbyyk.", "..kkkkk.."];
const EGG = ["...kkk...", "..kwwwk..", ".kwwbbwk.", ".kwwbbwk.", "kwwwwwwwk", "kwggwwwwk", "kwggwwbbk", ".kwwwbbk.", "..kmmmk..", "...kkk..."];
const CART = [".kkkkkkkkkkk.", "kbbbbbbbbbkkk", "kbkkkkkkkbkbk", "kbkyyywwkbkbk", "kbkyyywwkbkbk", "kbkkkkkkkbkbk", "kbbbbbbbbbbbk", "kkkkkkkkkkkkk", "..kyyyyyyyk.."];

/** The file travels above the road, leaving room for code on the other side. */
function escort({ visits, agent, frame, scene }: Shot<"edit">) {
  const at = visits[0] ? top(visits[0].file.view) : agent;
  return { x: snap(clamp(at.x, 110, frame.width - 110)), y: snap(clamp(at.y, Math.max(scene.inset + 122, 210), safeBottom(frame, 0) - 280)) };
}

function code(g: Brush, shot: Shot<"edit">): void {
  const { data, out, p, scene, theme } = shot;
  const box = codeBeside(g, shot);
  if (box) {
    g.strokeStyle = fade(theme.colors.agent, (1 - out) * part(p, 0, 0.14));
    g.lineWidth = 6;
    g.strokeRect(box.x - 4, box.y - 4, box.w + 8, box.h + 8);
  } else {
    const at = escort(shot);
    tag(g, scene, `${tail(shortName(data.path), 28)}  +${data.added} −${data.removed}`, { x: at.x, y: at.y - 106 }, { alpha: part(p, 0, 0.14) * (1 - out), size: 24 });
  }
}

export const magnet = defineAnimation<"edit">({
  id: "arcade/magnet",
  handles: "edit",
  draw(g, shot) {
    const { p, out, data, theme, rng } = shot;
    const { x, y } = escort(shot);
    g.save();
    g.globalAlpha = 1 - out;
    for (let i = 0; i < 22; i++) {
      const adding = data.added > 0 && (data.removed === 0 || i % 2 === 0);
      const k = (p * 2 + i / 22) % 1;
      const distance = adding ? 1 - k : k;
      const dx = rng.between(-200, 200);
      const dy = rng.between(70, 195);
      g.fillStyle = fade(adding ? theme.colors.good : theme.colors.mutedOnPanel, pulse(k));
      g.fillRect(snap(x + dx * distance), snap(y - 48 + dy * distance), 14, 14);
    }
    g.translate(x, y - 54);
    g.rotate(Math.round(Math.sin(p * 12) * 3) * 0.15 + Math.PI);
    sprite(g, theme, MAGNET, 0, 28, 9);
    g.restore();
    code(g, shot);
  },
});

export const hatchling = defineAnimation<"edit">({
  id: "arcade/hatchling",
  handles: "edit",
  when: { created: true },
  draw(g, shot) {
    const { p, out, theme, rng } = shot;
    const { x, y } = escort(shot);
    const k = easeOut(part(p, 0.2, 0.74));
    const wing = WING[Math.floor(p * 14) % 2] ?? [];
    g.globalAlpha = 1 - out;
    sprite(g, theme, EGG, x + snap(Math.sin(p * 60) * 9), y, 9 * (1 - k));
    for (const side of [-1, 1]) sprite(g, theme, wing, x + side * 52 * k, y - 30, 7 * k, { flip: side < 0 });
    sprite(g, theme, PAGE, x, y - 12, 10 * k);
    burst(g, rng() * 10000, x, y - 48, part(p, 0.2, 0.7), [theme.colors.onPanel, theme.colors.good], 14, 152);
    g.globalAlpha = 1;
    code(g, shot);
  },
});

export const combo = defineAnimation<"edit">({
  id: "arcade/combo",
  handles: "edit",
  spotlight: true,
  needs: ["lines"],
  draw(g, shot) {
    const { p, out, agent, frame, theme, scene } = shot;
    const x = snap(clamp(agent.x, 198, frame.width - 198));
    const y = snap(clamp(agent.y - 230, scene.inset + 140, frame.width < frame.height ? roadOf(frame) - 285 : 615));
    const join = easeInOut(part(p, 0.7, 0.86));
    g.globalAlpha = 1 - out;
    for (let i = 0; i < 5; i++) {
      const k = part(p, 0.22 + i * 0.1, 0.39 + i * 0.1);
      g.save();
      g.translate(snap(x + (i - 2) * 78 * (1 - join)), snap(y - pulse(k) * 50));
      g.scale(Math.abs(Math.cos(k * Math.PI)), 1);
      g.fillStyle = theme.colors.panel;
      g.fillRect(-35, -35, 70, 70);
      sprite(g, theme, k < 0.5 ? PAGE : GEM, 0, 25, 6);
      g.restore();
    }
    sprite(g, theme, STAR, x, y + 52 - 180 * (1 - easeOut(part(p, 0, 0.22))), 11 * (1 - part(p, 0.22, 0.36) + join));
    g.globalAlpha = 1;
    code(g, shot);
  },
});

export const shieldBreak = defineAnimation<"run">({
  id: "arcade/shield-break",
  handles: "run",
  when: { ok: false },
  affect: ({ p }) => ({ shake: 14 * pulse(part(p, 0.46, 0.75)) }),
  draw(g, shot) {
    const { p, out, agent, theme: { colors: c } } = shot;
    const k = part(p, 0.46, 1);
    for (let i = 0; i < 32; i++) {
      const angle = i * Math.PI / 16 + k * (i % 3 - 1);
      const r = 108 * easeOut(part(p, 0.08, 0.34)) + (130 + (i % 5) * 50) * easeOut(k);
      const x = snap(agent.x + Math.cos(angle) * r);
      const y = snap(agent.y - 44 + Math.sin(angle) * r + 225 * k * k);
      g.fillStyle = fade(k ? c.bad : c.look, (1 - out) * part(p, 0.08, 0.22) * (1 - k));
      g.fillRect(x - 10, y - 10, 20, 20);
    }
    command(g, shot);
  },
});

export const afterimage = defineAnimation<"run">({
  id: "arcade/afterimage",
  handles: "run",
  when: { ok: true },
  draw(g, shot) {
    const { p, scene, theme, agent, out } = shot;
    const k = part(p, 0.42, 0.97);
    for (let i = 3; i >= 1; i--) {
      const dt = i * 0.14 * pulse(k);
      const at = scene.agentAt(agent.id, scene.t - dt);
      g.globalAlpha = (1 - out) * (1 - i * 0.17) * Math.min(1, pulse(k) * 3);
      sprite(g, theme, JUMP, snap(at.x - dt * 125), snap(at.y + 44), 6, { tint: i === 1 ? theme.colors.good : theme.colors.look });
    }
    g.globalAlpha = 1;
    command(g, shot);
  },
});

export const sonar = defineAnimation<"search">({
  id: "arcade/sonar",
  handles: "search",
  draw(g, { agent, data, theme, visits, scene, frame, p, out }) {
    const k = pulse(p);
    const x = snap(agent.x + ((agent.x < frame.width / 2 ? frame.width - 100 : 100) - agent.x) * k);
    const y = snap(agent.y - 100 - 160 * k);
    g.globalAlpha = 1 - out;
    for (let i = 0; i < 24; i++) {
      const a = Math.PI * i / 12;
      g.fillStyle = i % 3 === Math.floor(p * 24) % 3 ? theme.colors.onPanel : theme.colors.look;
      g.fillRect(x + snap(Math.cos(a) * 54), y + snap(Math.sin(a) * (data.hits === null ? 10 : 36)), 12, 12);
    }
    for (const { file, p: hit } of visits) if (hit > 0) sprite(g, theme, GEM, top(file.view).x, file.view.y - 10, 6);
    const n = Math.min(16, data.hits ?? 0);
    g.fillStyle = theme.colors.agent;
    for (let i = 0; i < n * part(p, 0.45, 0.8); i++) g.fillRect(frame.width / 2 + (i - n / 2) * 24, safeBottom(frame, 0) - 198, 16, 16);
    g.globalAlpha = 1;
    const lines = data.hits !== null && p > 0.55 ? [{ text: String(data.hits), color: theme.colors.look }] : [];
    terminal(g, scene, data.query, part(p, 0, 0.35), { from: "/", lines, alpha: 1 - out });
  },
});

export const yoYo = defineAnimation<"read">({
  id: "arcade/yo-yo",
  handles: "read",
  draw(g, { visits, theme, scene, out }) {
    for (const [i, { file, p }] of visits.entries()) {
      if (p <= 0 || p > 1.4) continue;
      const at = top(file.view);
      const drop = snap(150 * pulse(part(p, 0, 1.1)));
      g.globalAlpha = (1 - part(p, 1, 1.4)) * (1 - out);
      g.fillStyle = theme.colors.onPanel;
      g.fillRect(at.x - 3, at.y, 6, drop);
      sprite(g, theme, p < 0.45 ? GEM : PAGE, at.x, at.y + drop + 46, 7);
      tag(g, scene, tail(shortName(file.path), 26), { x: at.x, y: at.y - 28 - (i % 3) * 44 }, { size: 22 });
    }
  },
});

export const cartridge = defineAnimation<"prompt">({
  id: "arcade/cartridge",
  handles: "prompt",
  draw(g, { scene, theme, data, p, out, frame, age }) {
    const size = frame.width > frame.height ? 36 : frame.width < frame.height ? 34 : 28;
    const w = snap(frame.width * 0.8);
    const lines = wrap(data.text, Math.floor((w - 84) / (size * 0.61)));
    if (data.commit) lines.unshift(data.commit);
    const h = snap(lines.length * size * 1.45 + 80);
    const x = (frame.width - w) / 2;
    const y = snap(Math.max(scene.inset + 124, scene.t - age < 0.01 ? (frame.width < frame.height ? frame.safe.y + 520 : 460) - h / 2 : 208));
    g.globalAlpha = 1 - out;
    sprite(g, theme, CART, frame.width / 2, y + 36 - snap((1 - easeOut(part(p, 0, 0.25))) * 92), 15);
    g.fillStyle = theme.colors.agent;
    g.fillRect(x - 9, y - 9, w + 18, h + 18);
    g.fillStyle = theme.colors.panel;
    g.fillRect(x, y, w, h);
    const k = part(p, 0, 0.63);
    let typed = Math.ceil((0.1 + 0.9 * k) * lines.join("").length);
    for (const [i, line] of lines.entries()) {
      write(g, scene, line.slice(0, Math.max(typed, 0)), x + 38, y + 36 + size * (0.72 + i * 1.45), { size, color: theme.colors.onPanel, line: i });
      typed -= line.length;
    }
    for (let i = 0; i < 32; i++) {
      g.fillStyle = i < k * 32 ? theme.colors.good : theme.colors.mutedOnPanel;
      g.fillRect(x + 24 + i * (w - 48) / 32, y + h - 25, (w - 48) / 32 - 6, 12);
    }
  },
});

export const saveSlot = defineAnimation<"commit">({
  id: "arcade/save-slot",
  handles: "commit",
  draw(g, { scene, data, p, out, theme, frame }) {
    const x = frame.width / 2;
    const y = Math.max(scene.inset + 208, frame.width < frame.height ? frame.safe.y + 420 : 410);
    g.globalAlpha = (1 - out) * part(p, 0, 0.12);
    sprite(g, theme, CART, x, y + snap(68 * easeInOut(part(p, 0.2, 0.6))), 22);
    g.fillStyle = theme.colors.panel;
    g.fillRect(x - 175, y + 22, 350, 66);
    for (let i = 0; i < 12; i++) {
      g.fillStyle = i < part(p, 0.18, 0.6) * 12 ? theme.colors.good : theme.colors.mutedOnPanel;
      g.fillRect(x - 148 + i * 25, y + 42, 20, 24);
    }
    g.globalAlpha = 1;
    terminal(g, scene, data.subject, part(p, 0, 0.35), { from: "●", alpha: 1 - out });
  },
});

export const subway = defineAnimation<"web">({
  id: "arcade/subway",
  handles: "web",
  draw(g, { p, out, scene, theme, data, frame, agent }) {
    const y = levelOf(scene) ? safeBottom(frame, 0) - 122 : clamp(agent.y + 162, 192, safeBottom(frame, 0) - 136);
    const x = clamp(agent.x, 220, frame.width - 220);
    g.globalAlpha = (1 - out) * part(p, 0, 0.12);
    g.fillStyle = theme.colors.panel;
    g.fillRect(x - 192, y - 40, 384, 82);
    for (let i = -6; i <= 6; i++) {
      g.fillStyle = theme.colors.look;
      g.fillRect(x + 28 * i, y - 28, 8, 58);
    }
    const k = part(p, 0.18, 0.78);
    sprite(g, theme, PAGE, x + snap(310 * (k - 0.5)), y + 30, 9, { tint: p > 0.62 && (data.status ?? 0) >= 400 ? theme.colors.bad : theme.colors.onPanel });
    tag(g, scene, tail(data.host, 36), { x, y: y - 54 });
  },
});

export const select = defineAnimation<"spawn">({
  id: "arcade/select",
  handles: "spawn",
  draw(g, { data, frame, theme, scene, p, out }) {
    const wide = frame.width > frame.height;
    const cols = Math.min(data.agents.length, wide ? 4 : 2);
    const rows = Math.ceil(data.agents.length / cols);
    const gap = Math.min(400, Math.min(frame.safe.w, frame.width - 90) / cols);
    for (const [i, item] of data.agents.entries()) {
      const x = frame.width / 2 + (i % cols - (cols - 1) / 2) * gap;
      const below = wide && levelOf(scene) && scene.crew ? 462 : scene.inset;
      const y = Math.max(248, below + 124) + Math.floor(i / cols) * Math.min(164, (safeBottom(frame, 0) - below - 52) / rows);
      const k = part(p, 0.05 + i * 0.45 / data.agents.length, 0.35 + i * 0.45 / data.agents.length);
      const tint = scene.agents.find(a => a.id === item.id)?.color ?? theme.colors.agent;
      g.globalAlpha = (1 - out) * (0.4 + k * 0.6);
      g.fillStyle = theme.colors.panel;
      g.fillRect(x - 60, y - 114, 120, 112);
      sprite(g, theme, HERO, x, y - 12, 6, { tint: k === 1 ? undefined : tint });
      g.strokeStyle = tint;
      g.lineWidth = k > 0 && k < 1 ? 12 : 5;
      g.strokeRect(x - 60, y - 114, 120, 112);
      tag(g, scene, tail(item.name, 26), { x, y }, { anchor: "top", size: 22, alpha: k });
    }
  },
});

export const parade = defineAnimation<"end">({
  id: "arcade/parade",
  handles: "end",
  draw(g, { scene, frame, theme, p, data }) {
    const n = Math.min(data.files, 12);
    for (let i = 0; i < n; i++) {
      const k = easeOut(part(p, i * 0.018, 0.53 + i * 0.018));
      const x = snap(frame.width * (1.1 - k * (0.22 + i * 0.74 / n)));
      const y = snap((frame.width < frame.height ? frame.safe.y + 250 : 278) + 62 * Math.sin(i * 0.6 + (data.ok ? p : Math.min(p, 0.56)) * 5));
      const flip = data.ok ? part(p, 0.34 + i * 0.024, 0.6 + i * 0.024) : 0;
      g.save();
      g.translate(x, y);
      g.scale(Math.abs(Math.cos(flip * Math.PI)), 1);
      sprite(g, theme, flip < 0.5 ? PAGE : STAR, 0, 0, 7, { tint: data.ok ? undefined : theme.colors.mutedOnPanel });
      g.restore();
    }
    tag(g, scene, `${data.files} ${data.files === 1 ? "file" : "files"}  +${data.added} −${data.removed}`, { x: frame.width / 2, y: safeBottom(frame, 0) - 60 }, { size: 38, alpha: part(p, 0.3, 0.42), color: data.ok ? theme.colors.onPanel : theme.colors.bad });
  },
});
