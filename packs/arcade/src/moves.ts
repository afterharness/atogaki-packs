import { arc, besideFile, clamp, codeBeside, defineAnimation, diff, easeBack, easeInOut, easeOut, fade, middle, panel, part, roomySide, safeArea, safeBottom, shortName, tag, terminal, top, wrap, write, type Brush, type Scene, type Shot } from "@atogaki/stage";
import { roadOf } from "./course.js";
import { levelOf } from "./level.js";
import { BIRD, BIRD_DOWN, BOSS, burst, CHEST, COIN, HEART, snap, sprite, STAR } from "./sprites.js";

/** Text in the game's own lettering, with a hard shadow. */
function sign(g: Brush, scene: Scene, text: string, x: number, y: number, size: number, color: string, align: "left" | "center" = "center"): void {
  const font = scene.theme.fonts.display;
  write(g, scene, text, x + size / 10, y + size / 10, { size, color: scene.theme.colors.panel, align, font, weight: 500 });
  write(g, scene, text, x, y, { size, color, align, font, weight: 500 });
}

/** A number for the sparks of this step, the same in every frame. */
const seedOf = (rng: Shot["rng"]) => Math.floor(rng() * 10000);

/**
 * How far to raise the name of a file, so that the names of blocks close to
 * each other do not cover one another. In other worlds files have more room.
 */
const stagger = (scene: Scene, index: number, count: number) => (levelOf(scene) && count > 1 ? (index % 4) * 46 : 0);

/** The hero lands and a coin jumps out of the file. */
export const coin = defineAnimation<"read">({
  id: "arcade/coin",
  handles: "read",
  draw(g, { visits, scene, theme, out, rng }) {
    for (const [index, { file, p }] of visits.entries()) {
      const k = part(p, 0.45, 1.25);
      const at = top(file.view);
      if (k > 0 && k < 1) {
        const spin = Math.abs(Math.cos(k * 14));
        const y = at.y - 60 - Math.sin(k * Math.PI) * 150;
        g.save();
        g.translate(at.x, 0);
        g.scale(Math.max(0.15, spin), 1);
        sprite(g, theme, COIN, 0, snap(y), 6);
        g.restore();
      }
      burst(g, seedOf(rng), at.x, at.y - 60, part(p, 0.95, 1.5), [theme.colors.agent, theme.colors.onPanel], 8, 90);
      const alpha = Math.min(part(p, 0.3, 0.45), 1 - part(p, 1.9, 2.6)) * (1 - out);
      if (alpha <= 0) continue;
      if (levelOf(scene)) tag(g, scene, shortName(file.path), { x: at.x, y: at.y - 20 - stagger(scene, index, visits.length) }, { size: 22, alpha });
      else tag(g, scene, shortName(file.path), { x: at.x, y: file.view.y + file.view.h + 8 }, { size: 22, anchor: "top", alpha });
    }
  },
});

/** A chest opens over the file and its name floats up. */
export const chest = defineAnimation<"read">({
  id: "arcade/chest",
  handles: "read",
  min: 0.45,
  draw(g, { visits, scene, theme, out, rng }) {
    for (const [index, { file, p }] of visits.entries()) {
      const show = Math.min(easeBack(part(p, 0.2, 0.5)), 1 - part(p, 1.2, 1.5));
      if (show <= 0) continue;
      const at = top(file.view);
      const side = at.x > scene.frame.width / 2 ? -1 : 1;
      // In the level the block itself has the chest on top; elsewhere there is room beside the file.
      const x = levelOf(scene) ? at.x : at.x + side * file.view.w * 1.15;
      sprite(g, theme, CHEST, x, snap(at.y - 10), 7 * show);
      const k = part(p, 0.5, 1.2);
      burst(g, seedOf(rng), x, at.y - 60, k, [theme.colors.look, theme.colors.agent], 10, 110);
      if (k > 0) tag(g, scene, shortName(file.path), { x, y: at.y - 70 - 40 * easeOut(k) - stagger(scene, index, visits.length) }, { size: 24, alpha: 1 - out, color: theme.colors.look });
    }
  },
});

/** A scout flies across the whole level with the query. */
export const scout = defineAnimation<"search">({
  id: "arcade/scout",
  handles: "search",
  draw(g, { data, p, out, scene, theme, frame }) {
    const x = snap(-80 + (frame.width + 160) * easeInOut(p));
    const y = snap(frame.safe.y + frame.safe.h * 0.2 + Math.sin(p * 9) * 36);
    const beam = fade(theme.colors.look, 0.22 * (1 - out));
    g.fillStyle = beam;
    for (let step = 0; step < (levelOf(scene) ? 11 : 14); step++) {
      const half = 26 + step * 13;
      g.fillRect(x - half, y + step * 54, half * 2, 54);
    }
    sprite(g, theme, Math.floor(scene.t * 10) % 2 ? BIRD : BIRD_DOWN, x, y, 9);
    const found = data.hits !== null && p > 0.6 ? [{ text: `${data.hits} ${data.hits === 1 ? "match" : "matches"}`, color: theme.colors.look }] : [];
    terminal(g, scene, data.query, part(p, 0, 0.35), { from: "/", mark: theme.colors.look, lines: found, alpha: 1 - out });
  },
});

/** A thick pixel border around a panel. */
function frameOf(g: Brush, color: string, box: { x: number; y: number; w: number; h: number }, alpha: number): void {
  g.fillStyle = fade(color, alpha);
  g.fillRect(box.x, box.y - 6, box.w, 6);
  g.fillRect(box.x, box.y + box.h, box.w, 6);
  g.fillRect(box.x - 6, box.y, 6, box.h);
  g.fillRect(box.x + box.w, box.y, 6, box.h);
}

/** Bricks fall out of the sky and the tower grows under the hero. */
export const bricks = defineAnimation<"edit">({
  id: "arcade/bricks",
  handles: "edit",
  draw(g, shot) {
    const { visits, data, p, out, scene, theme, rng } = shot;
    const file = visits[0]?.file;
    if (!file) return;
    const { view } = file;
    // In the level, the bricks are what the hero runs on, and the level draws them.
    if (levelOf(scene)) {
      const box = codeBeside(g, shot);
      if (box) frameOf(g, theme.colors.onPanel, box, Math.min(1, p / 0.12) * (1 - out));
      return;
    }
    const count = clamp(Math.round(Math.sqrt(data.added + data.removed)), 3, 14);
    for (let index = 0; index < count; index++) {
      const [dx, begin] = [rng.pick([0.02, 0.51]) * view.w, 0.05 + (index / count) * 0.6];
      const k = part(p, begin, begin + 0.25);
      if (k <= 0 || k >= 1) continue;
      const y = snap(view.y - (1 - k * k) * 420, 8);
      g.fillStyle = theme.colors.panel;
      g.fillRect(view.x + dx - 3, y - 3, view.w * 0.47 + 6, 30);
      g.fillStyle = theme.colors.good;
      g.fillRect(view.x + dx, y, view.w * 0.47, 24);
      g.fillStyle = fade("#ffffff", 0.45);
      g.fillRect(view.x + dx, y, view.w * 0.47, 6);
    }
    burst(g, seedOf(rng), middle(view).x, view.y, part(p, 0.7, 1), [theme.colors.good, theme.colors.onPanel], 14, 150);
    const at = { x: middle(view).x, y: view.y + view.h + 8 };
    if (!codeBeside(g, shot)) tag(g, scene, `${shortName(file.path)}  +${data.added}${data.removed ? ` −${data.removed}` : ""}`, at, { size: 22, anchor: "top", alpha: part(p, 0.05, 0.2) * (1 - out) });
  },
  affect: ({ p, out, scene }) => ({ shake: out || levelOf(scene) ? 0 : 5 * part(p, 0.2, 0.3) }),
});

/** The new code scrolls in on a screen next to the tower. */
export const screen = defineAnimation<"edit">({
  id: "arcade/screen",
  handles: "edit",
  abstract: false,
  needs: ["lines"],
  draw(g, { visits, data, p, out, scene, theme, frame }) {
    const file = visits[0]?.file;
    const show = part(p, 0.02, 0.14);
    if (!file || show <= 0) return;
    const title = `${shortName(file.path)}  +${data.added}${data.removed ? ` −${data.removed}` : ""}`;
    const fit = panel(scene, data.lines, { title });
    const place = besideFile(scene, file, fit, 60);
    g.save();
    // Opens like an old tube: a line first, then the picture.
    const y = clamp(place.y, safeArea(frame, 48).y, safeBottom(frame, 48) - fit.h);
    g.translate(0, y + fit.h / 2);
    g.scale(1, show * (1 - out));
    g.translate(0, -(y + fit.h / 2));
    const box = diff(g, scene, data.lines, { x: place.x, y }, part(p, 0.14, 0.84), { title });
    g.lineWidth = 6;
    g.strokeStyle = theme.colors.agent;
    g.strokeRect(box.x - 6, box.y - 6, box.w + 12, box.h + 12);
    g.fillStyle = "rgba(0,0,0,.16)";
    for (let line = box.y; line < box.y + box.h; line += 6) g.fillRect(box.x, line, box.w, 2);
    g.restore();
  },
});

/** The turning point: a star lands on the file, with the change under it. */
export const powerUp = defineAnimation<"edit">({
  id: "arcade/power-up",
  handles: "edit",
  abstract: false,
  spotlight: true,
  needs: ["lines"],
  draw(g, { visits, data, p, out, scene, theme, frame, rng, agent }) {
    const file = visits[0]?.file;
    if (!file) return;
    const alpha = 1 - out;
    const center = { x: agent.x, y: agent.y - 60 };
    for (let ray = 0; ray < 12; ray++) {
      const angle = (ray / 12) * Math.PI * 2 + scene.t * 0.8;
      g.beginPath();
      g.moveTo(center.x, center.y);
      g.lineTo(center.x + Math.cos(angle) * 1500, center.y + Math.sin(angle) * 1500);
      g.lineTo(center.x + Math.cos(angle + 0.26) * 1500, center.y + Math.sin(angle + 0.26) * 1500);
      g.fillStyle = fade(theme.colors.agent, 0.2 * alpha * part(p, 0, 0.2));
      g.fill();
    }
    const fall = part(p, 0, 0.22);
    sprite(g, theme, STAR, agent.x, agent.y - 120 - (1 - fall * fall) * 500, 9 + Math.sin(scene.t * 12));
    burst(g, seedOf(rng), center.x, center.y - 60, part(p, 0.2, 0.7), [theme.colors.agent, theme.colors.good, theme.colors.onPanel], 26, 330);
    const show = easeBack(part(p, 0.18, 0.34));
    if (show <= 0) return;
    const upright = frame.width < frame.height;
    const style = { wide: upright ? frame.safe.w : frame.width * 0.6, high: frame.safe.h * (upright ? 0.44 : 0.6), least: 24, most: 44, title: `${shortName(file.path)}  +${data.added}${data.removed ? ` −${data.removed}` : ""}` };
    const { w, h } = panel(scene, data.lines, style);
    const place = scene.board ? besideFile(scene, file, { w, h }) : upright ? { x: (frame.width - w) / 2, y: Math.min(frame.safe.y + frame.safe.h * 0.56, safeBottom(frame, 0) - 60 - h) } : { x: roomySide(scene, file) > 0 ? frame.width - 70 - w : 70, y: Math.min(frame.height * 0.56, frame.height - 60 - h) };
    const box = diff(g, scene, data.lines, { x: place.x, y: place.y + 50 * (1 - show) }, part(p, 0.28, 0.8), { ...style, alpha });
    g.globalAlpha = alpha;
    g.lineWidth = 6;
    g.strokeStyle = theme.colors.agent;
    g.strokeRect(box.x - 6, box.y - 6, box.w + 12, box.h + 12);
  },
});

/** The command, with its verdict once it is known. */
export function command(g: Brush, { data, p, out, scene, theme }: Pick<Shot<"run">, "data" | "p" | "out" | "scene" | "theme">): void {
  const color = data.ok ? theme.colors.good : theme.colors.bad;
  const said = data.output.length > 0 ? data.output : data.ok ? [] : [data.exit === null ? "failed" : `exit ${data.exit}`];
  terminal(g, scene, data.command, part(p, 0, 0.3), { alpha: 1 - out, ...(p > 0.42 ? { mark: color, lines: said.map((text) => ({ text, color })) } : {}) });
}

/** The boss drops in and a heart breaks. The level has a boss and hearts of its own, which stay. */
export const boss = defineAnimation<"run">({
  id: "arcade/boss",
  handles: "run",
  when: { ok: false },
  draw(g, shot) {
    const { p, out, scene, theme, frame, rng, agent } = shot;
    const files = scene.files.filter((file) => file.bad > 0.05);
    const at = files[0] ? top(files[0].view) : agent;
    const fall = part(p, 0.25, 0.46);
    const x = clamp(at.x, 220, frame.width - 220);
    const y = clamp(at.y - 60, 300, safeBottom(frame, 0) - 260);
    const gone = part(p + out, 0.95, 1.25);
    const inLevel = levelOf(scene) !== undefined;
    if (!inLevel && fall > 0 && gone < 1) sprite(g, theme, BOSS, x + Math.sin(scene.t * 40) * 5 * (1 - gone), snap(y - (1 - fall * fall) * 900), 12 * (1 - gone), { flip: Math.floor(scene.t * 5) % 2 === 0 });
    if (!inLevel) burst(g, seedOf(rng), x, y, part(p, 0.46, 0.95), [theme.colors.bad, theme.colors.agent], 22, 420);
    g.fillStyle = fade(theme.colors.bad, 0.35 * part(p, 0.44, 0.47) * (1 - part(p, 0.5, 0.75)));
    g.fillRect(0, 0, frame.width, frame.height);
    for (let heart = 0; heart < 3 && !inLevel; heart++) {
      const breaks = heart === 2 && p > 0.46;
      g.globalAlpha = (breaks ? 1 - part(p, 0.6, 0.9) : 1) * part(p, 0, 0.1) * (1 - out);
      sprite(g, theme, HEART, 90 + heart * 74, 100 + (breaks ? 60 * part(p, 0.5, 0.9) ** 2 : 0), 8);
    }
    g.globalAlpha = 1;
    command(g, shot);
  },
  affect: ({ p }) => ({ shake: 26 * part(p, 0.45, 0.47) * (1 - part(p, 0.52, 0.95)) }),
});

/** Every bug bursts, and stars go up from the files. */
export const clear = defineAnimation<"run">({
  id: "arcade/clear",
  handles: "run",
  when: { ok: true },
  draw(g, shot) {
    const { p, out, scene, theme, rng, data, agent } = shot;
    if (levelOf(scene)) {
      // The gate that opens, or the boss that goes down, is part of the level.
    } else if (["test", "build", "lint"].includes(data.class)) {
      const files = scene.files.filter((file) => file.born > 0.5).sort((a, b) => a.view.x - b.view.x);
      for (const [index, file] of files.entries()) {
        const begin = 0.4 + (index / files.length) * 0.3;
        const k = part(p + out * 0.4, begin, begin + 0.5);
        const { x, y } = top(file.view);
        if (k > 0 && k < 1) sprite(g, theme, STAR, x, snap(y - 20 - 90 * easeOut(k)), clamp(file.view.w / 16, 2.5, 6) * Math.min(1, 2.5 * (1 - k)));
        if (index % 3 === 0) burst(g, seedOf(rng), x, y - 30, k, [theme.colors.good, theme.colors.agent], 7, 110);
      }
    } else {
      burst(g, seedOf(rng), agent.x, agent.y - 30, part(p, 0.2, 0.9), [theme.colors.agent, theme.colors.onPanel], 12, 130);
    }
    command(g, shot);
  },
  affect: ({ p, data, scene }) => ({ shake: levelOf(scene) && ["test", "build", "lint"].includes(data.class) ? 18 * part(p, 0.42, 0.44) * (1 - part(p, 0.5, 0.9)) : 0 }),
});

/** A pipe rises next to the hero; the request goes in and the answer pops out. */
export const pipe = defineAnimation<"web">({
  id: "arcade/pipe",
  handles: "web",
  draw(g, { data, p, out, scene, theme, agent, frame }) {
    if (levelOf(scene)) {
      // The hero goes through pipes of the level itself.
      tag(g, scene, data.host, { x: agent.x, y: roadOf(frame) - 330 * scene.camera.zoom }, { size: 28, alpha: part(p, 0.1, 0.25) * (1 - out), color: theme.colors.look });
      return;
    }
    const up = Math.min(easeOut(part(p, 0, 0.2)), 1 - out);
    const side = agent.x > frame.width / 2 ? -1 : 1;
    const x = snap(agent.x + side * 260);
    const y = snap(agent.y + 60 + (1 - up) * 300);
    const deep = 230 * up;
    g.fillStyle = theme.colors.panel;
    g.fillRect(x - 74, y - 6, 148, 60);
    g.fillRect(x - 60, y + 40, 120, deep);
    g.fillStyle = theme.colors.good;
    g.fillRect(x - 68, y, 136, 44);
    g.fillRect(x - 54, y + 50, 108, deep);
    g.fillStyle = fade("#ffffff", 0.4);
    g.fillRect(x - 54, y + 6, 14, 32);
    g.fillRect(x - 42, y + 50, 12, deep);
    const go = part(p, 0.18, 0.45);
    const back = part(p, 0.6, 0.9);
    const from = { x: agent.x, y: agent.y - 40 };
    if (go > 0 && go < 1) sprite(g, theme, ["bbb", "bwb", "bbb"], arc(from, { x, y }, go, 0.6).x, arc(from, { x, y }, go, 0.6).y, 10);
    if (back > 0 && back < 1) sprite(g, theme, COIN, arc({ x, y }, from, back, 0.6).x, arc({ x, y }, from, back, 0.6).y, 7);
    tag(g, scene, data.host, { x, y: y - 20 }, { size: 26, alpha: part(p, 0.1, 0.25) * (1 - out) });
  },
});

/** A flag goes up: the progress is saved. */
export const flag = defineAnimation<"commit">({
  id: "arcade/flag",
  handles: "commit",
  draw(g, { data, p, out, scene, theme, agent, rng }) {
    const words = () => terminal(g, scene, data.subject, part(p, 0, 0.35), { alpha: 1 - out, from: "●", mark: theme.colors.agent });
    if (levelOf(scene)) return void words();
    const x = snap(agent.x + 90);
    const foot = agent.y + 60;
    const tall = 330 * easeOut(part(p, 0, 0.2));
    const k = easeOut(part(p, 0.2, 0.6));
    g.globalAlpha = 1 - out;
    g.fillStyle = theme.colors.onPanel;
    g.fillRect(x - 5, foot - tall, 10, tall);
    g.fillStyle = theme.colors.agent;
    g.fillRect(x - 13, foot - tall - 22, 26, 24);
    const y = foot - 90 - (tall - 110) * k;
    for (let column = 0; column < 12; column++) {
      const wave = Math.round(Math.sin(scene.t * 10 - column * 0.6)) * 6;
      g.fillStyle = column % 4 < 2 ? theme.colors.good : theme.colors.onPanel;
      g.fillRect(x + 5 + column * 12, snap(y) + wave, 12.5, 78);
    }
    g.globalAlpha = 1;
    burst(g, seedOf(rng), x, foot - tall, part(p + out * 0.3, 0.6, 1.2), [theme.colors.agent, theme.colors.good, theme.colors.look], 20, 260);
    words();
  },
});

/** More heroes join, each with its job over its head. */
export const party = defineAnimation<"spawn">({
  id: "arcade/party",
  handles: "spawn",
  draw(g, { data, p, out, scene, theme, agent, rng, frame }) {
    for (const [index, item] of data.agents.entries()) {
      const begin = 0.05 + (index / data.agents.length) * 0.4;
      const k = part(p, begin, begin + 0.35);
      const own = levelOf(scene) && scene.agents.find((other) => other.id === item.id);
      const x = own ? own.x : clamp(agent.x + (index - (data.agents.length - 1) / 2) * 300, 180, frame.width - 180);
      const at = arc(agent, { x, y: agent.y + (own ? -40 : 40) }, k, 0.6);
      burst(g, seedOf(rng), x, agent.y, part(p, begin + 0.3, begin + 0.7), [theme.colors.look, theme.colors.onPanel], 10, 120);
      if (k > 0) sprite(g, theme, STAR, at.x, at.y, 6 * (1 - part(p, begin + 0.3, begin + 0.5)));
      if (item.name && k > 0) tag(g, scene, item.name, { x, y: agent.y - (own ? 150 + (index % 5) * 52 : 90 + (index % 2) * 56) }, { size: 24, alpha: k * (1 - out), color: theme.colors.look });
    }
  },
});

/** The level from end to end, with fireworks if it was won. */
export const finish = defineAnimation<"end">({
  id: "arcade/finish",
  handles: "end",
  draw(g, { data, p, age, scene, theme, rng, frame }) {
    if (data.ok) {
      for (let index = 0; index < 7; index++) {
        const [x, y, begin] = [rng.between(0.12, 0.88) * frame.width, frame.safe.y + rng.between(0.12, 0.42) * frame.safe.h, 0.3 + index * 0.27];
        burst(g, seedOf(rng), x, y, part(age, begin, begin + 0.9), [theme.colors.agent, theme.colors.good, theme.colors.look, theme.colors.bad], 24, 230);
      }
    }
    const text = `${data.files.toLocaleString("en-US")} ${data.files === 1 ? "file" : "files"}  +${data.added.toLocaleString("en-US")}${data.removed ? ` −${data.removed.toLocaleString("en-US")}` : ""}`;
    if (data.files > 0) tag(g, scene, text, { x: frame.width / 2, y: safeBottom(frame, 0) - 60 }, { size: 38, alpha: part(p, 0.3, 0.42), color: data.ok ? theme.colors.onPanel : theme.colors.bad });
  },
});

/** The prompt in a dialogue box, as if the player were being given a quest. */
export const quest = defineAnimation<"prompt">({
  id: "arcade/quest",
  handles: "prompt",
  abstract: false,
  draw(g, { data, p, out, age, scene, theme, frame }) {
    const { colors } = theme;
    const first = scene.t - age < 0.01;
    const upright = frame.width < frame.height;
    const size = Math.max(22, (first ? (data.text.length < 90 ? 46 : data.text.length < 170 ? 38 : 32) : upright ? 32 : 26) * Math.min(1, frame.width / (upright ? 1080 : 1500)));
    const wide = frame.width * (first ? 0.8 : 0.66);
    // Prompts use the code font: they can hold anything, and the game's own has capitals only.
    const lines = wrap(data.text, Math.floor((wide - size * 3) / (size * 0.602)));
    const row = size * 1.5;
    const head = data.commit ? row * 1.1 : 0;
    const high = lines.length * row + size * 1.8 + head;
    const show = first ? 1 : easeOut(part(p, 0, 0.12));
    const x = (frame.width - wide) / 2;
    const y = snap(first ? frame.safe.y + frame.safe.h * (levelOf(scene) ? 0.4 : 0.5) - high / 2 + out * frame.height * 0.7 : frame.safe.y + 50 - (1 - show) * (frame.safe.y + high + 80) - out * (frame.safe.y + high + 90));
    g.fillStyle = fade(colors.panel, first ? 0.4 * (1 - out) : 0);
    g.fillRect(0, 0, frame.width, frame.height);
    g.fillStyle = colors.onPanel;
    g.fillRect(x - 12, y, wide + 24, high);
    g.fillRect(x, y - 12, wide, high + 24);
    g.fillStyle = colors.panel;
    g.fillRect(x, y, wide, high);
    if (data.commit) sign(g, scene, data.commit, x + size * 1.3, y + size * 1.2, size * 0.9, colors.agent, "left");
    const total = lines.reduce((sum, line) => sum + line.length, 0);
    let typed = Math.round(total * clamp(0.12 + part(p, 0, 0.72)));
    for (const [index, line] of lines.entries()) {
      write(g, scene, line.slice(0, Math.max(0, typed)), x + size * 1.3, y + size * 0.9 + head + (index + 0.5) * row, { size, color: colors.onPanel });
      typed -= line.length;
    }
    if (typed >= 0 && Math.floor(scene.t * 4) % 2 === 0) {
      g.fillStyle = colors.agent;
      for (let step = 0; step < 4; step++) g.fillRect(x + wide - 60 + step * 5, y + high - 40 + step * 5, 40 - step * 10, 6);
    }
  },
});
