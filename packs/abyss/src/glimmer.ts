import { clamp, defineAnimation, easeInOut, easeOut, fade, glyph, middle, mix, part, pulse, tag, type Brush, type FileState, type Point, type Scene, type Shot } from "@atogaki/stage";
import { band, healed, shed, spotlight } from "./growth.js";
import { glowing, mote, noise, pop, summary, tipsOf } from "./kit.js";
import { inks } from "./messages.js";
import { Reef } from "./reef.js";

/**
 * Edits in abstract mode, where there is no code to read. Animals of the deep
 * speak with light, and so does the reef: its signs are living light here, and
 * how many there are comes from the lines that were added and removed.
 */

/** The numbers of an edit, which count up, below the name of its file. In other worlds they come with its type. */
function count(g: Brush, { data, p, out, scene, theme }: Shot<"edit">, file: FileState, size = 30): void {
  const k = easeInOut(part(p, 0.05, 0.8));
  const { x, y, w, h } = file.view;
  const text = summary(file.path, { added: data.added * k, removed: data.removed * k });
  tag(g, scene, scene.course instanceof Reef ? text.slice(text.lastIndexOf("  ") + 2) : text, { x: x + w / 2, y: y + h + 64 * clamp(scene.camera.zoom, 0.8, 1.4) }, { size, anchor: "top", color: theme.colors.good, alpha: part(p, 0.05, 0.18) * (1 - out) });
}

/** A sign as a living light: a drop of color with the sign in it. */
function cell(g: Brush, at: Point, size: number, key: number, color: string, bright: number, alpha: number): void {
  if (alpha <= 0.01 || size <= 0) return;
  g.beginPath();
  g.arc(at.x, at.y, size, 0, Math.PI * 2);
  g.fillStyle = fade(mix(color, "#000000", 0.55 - 0.35 * bright), (0.5 + 0.35 * bright) * alpha);
  g.fill();
  g.lineWidth = Math.max(1.4, size * 0.1);
  g.strokeStyle = fade(color, (0.45 + 0.55 * bright) * alpha);
  g.stroke();
  glyph(g, at, size * 1.42, key, fade(mix(color, "#ffffff", 0.45 + 0.5 * bright), alpha));
}

/** A fan of living lights opens over the growth, ring by ring, with a cell for every few lines. Waves of brightness run outwards through it. */
export const fanlight = defineAnimation<"edit">({
  id: "abyss/fanlight",
  handles: "edit",
  abstract: true,
  draw(g, shot) {
    const { visits, data, p, out, scene, theme, rng, frame } = shot;
    const file = visits[0]?.file;
    if (!file) return;
    const { colors } = theme;
    const alpha = 1 - out;
    const palette = inks(theme);
    const own = colors.files[file.group % colors.files.length] as string;
    const root = { x: file.view.x + file.view.w / 2, y: file.view.y + file.view.h };
    const size = clamp(Math.min(frame.width, frame.height) * 0.017, 15, 19);
    const total = clamp(Math.round(4 * Math.sqrt(data.added + data.removed)), 8, 58);
    const lost = Math.round((total * data.removed) / Math.max(1, data.added + data.removed));
    let radius = file.view.h + size * 2.4;
    let [ringAt, placed] = [0, 0];
    while (placed < total) {
      const wide = 0.92;
      const fits = Math.max(3, Math.floor((radius * wide * 2) / (size * 2.5)));
      const here = Math.min(fits, total - placed);
      for (let index = 0; index < here; index++) {
        const key = Math.floor(rng() * 10000);
        const order = placed + index;
        const gone = order % Math.max(2, Math.round(total / Math.max(1, lost))) === 1 && lost > 0;
        const angle = ((index + 0.5) / here - 0.5) * 2 * wide * (here / fits);
        const from = 0.05 + (order / total) * 0.55;
        const k = part(p, from, from + 0.16);
        if (k <= 0) continue;
        // Each comes out of the growth along its ray.
        const far = file.view.h * 0.55 + (radius - file.view.h * 0.55) * easeOut(k);
        const bright = Math.max(1 - part(p, from + 0.1, from + 0.3), pulse(part((scene.t * 0.75 - ringAt * 0.13) % 1, 0, 0.5)) * 0.85);
        const fall = gone ? part(p, from + 0.2, from + 0.48) : 0;
        const at = { x: root.x + Math.sin(angle) * far + Math.sin(scene.t + order) * 2, y: root.y - Math.cos(angle) * far + 90 * fall ** 2 };
        cell(g, at, size * pop(k) * (1 - 0.5 * fall), key, gone ? colors.bad : index % 4 === 3 ? (palette[key % palette.length] as string) : ringAt % 2 ? colors.good : mix(own, colors.good, 0.25), bright, alpha * (1 - fall));
      }
      placed += here;
      ringAt++;
      radius += size * 2.5;
    }
    band(g, scene, file, -0.1 + 1.3 * part((scene.t * 0.75) % 1, 0, 0.6), 0.24, glowing(scene, colors.good, 0.4), 0.55 * alpha);
    count(g, shot, file);
  },
});

/** Signs come out of the open water like a swarm, wind down around the growth, and settle on its tips. What is removed drifts off and goes out. */
export const swarm = defineAnimation<"edit">({
  id: "abyss/swarm",
  handles: "edit",
  abstract: true,
  draw(g, shot) {
    const { visits, data, p, out, scene, theme, rng } = shot;
    const file = visits[0]?.file;
    if (!file) return;
    const { colors } = theme;
    const alpha = 1 - out;
    const palette = inks(theme);
    const tips = tipsOf(scene, file);
    const axis = middle(file.view);
    const many = clamp(Math.round(4.2 * Math.sqrt(data.added)), 8, 54);
    const wide = Math.max(file.view.w, 110) * 0.95;
    const signs = Array.from({ length: many }, (_, index) => ({ index, key: Math.floor(rng() * 10000), own: rng() }));
    for (const { index, key, own } of signs) {
      const from = (index / many) * 0.5;
      const k = part(p, from, from + 0.38);
      if (k <= 0) continue;
      const tip = tips[(index * 5) % tips.length] as Point;
      const color = index % 3 ? colors.good : (palette[key % palette.length] as string);
      if (k >= 1) {
        const lit = 1 - part(p, from + 0.38, from + 0.58);
        mote(g, tip, 2.6 + 4 * lit, glowing(scene, color, 0.4), alpha * (0.5 + 0.5 * lit));
        continue;
      }
      // Two strands wind around each other, closer and closer. What is behind the growth is smaller and weaker.
      const turn = (index % 2) * Math.PI + k * 9.5;
      const near = (Math.sin(turn) + 1) / 2;
      const land = easeInOut(part(k, 0.64, 1));
      const spin = { x: axis.x + Math.cos(turn) * wide * (1.25 - 0.75 * k), y: file.view.y - 175 * (1 - k * 1.35) + Math.sin(turn) * 20 + 8 * own };
      const at = { x: spin.x + (tip.x - spin.x) * land, y: spin.y + (tip.y - spin.y) * land };
      cell(g, at, (13 + 9 * near) * (1 - 0.6 * land), key, color, 0.25 + 0.6 * near, (0.4 + 0.6 * near) * Math.min(1, k * 7) * alpha);
    }
    for (let index = 0; index < clamp(Math.round(1.8 * Math.sqrt(data.removed)), data.removed ? 2 : 0, 14); index++) {
      const [key, own] = [Math.floor(rng() * 10000), rng()];
      const k = part(p, 0.03 + own * 0.2, 0.55 + own * 0.2);
      const tip = tips[(index * 3 + 1) % tips.length] as Point;
      if (k > 0) glyph(g, { x: tip.x + (own - 0.5) * 200 * easeOut(k), y: tip.y + 20 * Math.sin(k * 5) + 60 * k * k }, 25 * (1 - 0.6 * k), key, fade(colors.bad, (1 - k) * alpha));
    }
    count(g, shot, file);
  },
});

/** A ring of signs around a growth, seen from a little above. `front` draws the half that is nearer. */
function halo(g: Brush, scene: Scene, center: Point, wide: number, keys: number[], front: boolean, draw: (at: Point, near: number, index: number, key: number) => void): void {
  for (const [index, key] of keys.entries()) {
    const turn = (index / keys.length) * Math.PI * 2 + scene.t * 0.7;
    const near = (Math.sin(turn) + 1) / 2;
    if (near > 0.5 !== front) continue;
    draw({ x: center.x + Math.cos(turn) * wide, y: center.y + Math.sin(turn) * wide * 0.24 }, near, index, key);
  }
}

/** The turning point without code: in the light of the lamp, red signs around the sick growth turn green one by one, and its color comes back with them. */
export const revive = defineAnimation<"edit">({
  id: "abyss/revive",
  handles: "edit",
  abstract: true,
  spotlight: true,
  draw(g, shot) {
    const { visits, data, p, out, scene, theme, rng } = shot;
    const file = visits[0]?.file;
    if (!file) return;
    const { colors } = theme;
    const alpha = 1 - out;
    const keys = Array.from({ length: 22 }, () => Math.floor(rng() * 10000));
    const k = healed(p);
    const close = easeInOut(part(p, 0.78, 0.96));
    const wide = (Math.max(file.view.w, 120) * 0.95 + 44) * pop(part(p, 0.04, 0.24)) * (1 - 0.9 * close);
    const center = { x: middle(file.view).x, y: middle(file.view).y + 8 };
    const sign = (at: Point, near: number, index: number, key: number) => {
      const turned = part(k * 1.12 - index / keys.length, 0, 0.1);
      const size = (15 + 9 * near) * (1 + 0.35 * pulse(turned));
      cell(g, at, size, key, mix(colors.bad, colors.good, turned), Math.max(pulse(turned), 0.35 + 0.4 * near), alpha * (0.5 + 0.5 * near) * part(p, 0.04, 0.16) * (1 - close));
    };
    spotlight(g, shot, file, 0.62);
    // The far half is weaker and lies over the growth only where there is nothing of it.
    halo(g, scene, center, wide, keys, false, sign);
    band(g, scene, file, k * 1.3 - 0.12, 0.12, mix(colors.agent, "#ffffff", 0.55), 0.95 * alpha * pulse(part(p, 0.18, 0.9)) ** 0.4);
    halo(g, scene, center, wide, keys, true, sign);
    const tips = tipsOf(scene, file);
    for (const [index, tip] of tips.entries()) {
      const own = part(p, 0.74 + 0.1 * (index / tips.length), 0.94 + 0.06 * (index / tips.length));
      mote(g, tip, 6 * pulse(own), colors.good, alpha);
      if (own > 0) mote(g, { x: tip.x + Math.sin(own * 5 + index) * 12, y: tip.y - 120 * easeOut(own) * (0.5 + 0.5 * noise(index, 2)) }, 3 * (1 - own), mix(colors.good, "#ffffff", 0.3), alpha);
    }
    shed(g, scene, tips, data.removed, p, alpha);
    count(g, shot, file, 34);
  },
  affect: ({ p }) => ({ dark: 0.22 * part(p, 0, 0.16) * (1 - part(p, 0.84, 1)) }),
});
