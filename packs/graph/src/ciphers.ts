import { clamp, contrast, defineAnimation, easeBack, easeInOut, easeOut, fade, glow, glyph, middle, mix, part, pulse, ring, tag, type Point, type Shot, type Theme } from "@atogaki/stage";
import { summary } from "./kit.js";
import { dot, packet, shape, sizeOf, strand, wave, wiresOf } from "./wires.js";

/**
 * Animations for abstract mode, where the text is hidden. The signs that stand
 * for it are nodes here: they find each other, and turn into what is built.
 */

const GOLDEN = 2.39996;

/** The theme's colors that stand out from a dark panel. */
const inks = ({ colors }: Theme): string[] => [colors.agent, colors.look, ...colors.files].filter((color) => contrast(colors.panel, color) >= 4.5);

/** A point of a ball of points that turns, with how near it is, from 0 to 1. */
function ball(index: number, count: number, turn: number): Point & { near: number } {
  const y = 1 - (2 * (index + 0.5)) / count;
  const wide = Math.sqrt(1 - y * y);
  const angle = index * GOLDEN + turn;
  const [x, z] = [Math.cos(angle) * wide, Math.sin(angle) * wide];
  // Leans a little to the front.
  return { x, y: y * 0.94 - z * 0.34, near: (z * 0.94 + y * 0.34 + 1) / 2 };
}

/** The prompt as a ball of signs, which are linked one by one. Then it collapses into the agent, and the network opens. */
export const genesis = defineAnimation<"prompt">({
  id: "graph/genesis",
  handles: "prompt",
  abstract: true,
  draw(g, { p, out, age, scene, theme, frame, agent, rng }) {
    const { colors } = theme;
    const first = scene.t - age < 0.01;
    const count = first ? 90 : 42;
    const fold = easeInOut(out);
    const size = (first ? Math.min(frame.height * 0.36, frame.width * 0.38) : 150) * (1 - fold);
    const home = { x: frame.width / 2, y: first ? frame.height * 0.45 : Math.max(30, scene.inset) + 180 };
    const center = { x: home.x + (agent.x - home.x) * fold, y: home.y + (agent.y - home.y) * fold };
    const palette = inks(theme);
    // Most of it is there from the first frame, which is the cover of the film.
    const k = first ? 0.45 + 0.55 * part(p, 0, 0.6) : part(p, 0, 0.5);
    if (first) {
      g.fillStyle = fade(colors.panel, 0.55 * (1 - out));
      g.fillRect(0, 0, frame.width, frame.height);
    } else {
      dot(g, center, size * 1.25 * part(p, 0, 0.14), fade(colors.panel, 0.88));
    }
    glow(g, center, size * 1.7 + 60, colors.agent, 0.35 + 0.3 * pulse(p));
    const points = Array.from({ length: count }, (_, index) => {
      const { x, y, near } = ball(index, count, scene.t * 0.55);
      const [key, away] = [Math.floor(rng() * 10000), rng()];
      const there = easeOut(part(k, (index / count) * 0.8, (index / count) * 0.8 + 0.2));
      const far = size * (1 + (1 - there) * (0.6 + away));
      return { x: center.x + x * far, y: center.y + y * far, near, key, there };
    });
    for (const [index, point] of points.entries()) {
      for (const skip of [8, 13]) {
        const other = points[index + skip];
        if (!other) continue;
        const reach = Math.min(point.there, other.there) * part(k, 0.25 + (index / count) * 0.5, 0.5 + (index / count) * 0.5);
        if (reach <= 0) continue;
        g.beginPath();
        g.moveTo(point.x, point.y);
        g.lineTo(point.x + (other.x - point.x) * reach, point.y + (other.y - point.y) * reach);
        g.lineWidth = 1.2 + 1.8 * point.near;
        g.strokeStyle = fade(colors.onPanel, (0.1 + 0.4 * point.near) * (1 - 0.5 * fold));
        g.stroke();
      }
    }
    for (const { x, y, near, key, there } of [...points].sort((a, b) => a.near - b.near)) {
      const large = (first ? 22 : 13) + (first ? 26 : 13) * near;
      glyph(g, { x, y }, large * there * (1 - 0.7 * fold), key, fade(palette[key % palette.length] as string, (0.25 + 0.75 * near) * there));
    }
  },
});

/** Signs stream out of the agent, circle the node, and settle around it as its new symbols. */
export const bloom = defineAnimation<"edit">({
  id: "graph/bloom",
  handles: "edit",
  abstract: true,
  draw(g, { visits, data, p, out, scene, theme, rng }: Shot<"edit">) {
    const file = visits[0]?.file;
    if (!file) return;
    const { colors } = theme;
    const at = middle(file.view);
    const size = sizeOf(file);
    const alpha = 1 - out;
    const palette = inks(theme);
    const count = clamp(Math.round(4 * Math.sqrt(data.added)), 10, 64);
    glow(g, at, size * 4.5, colors.good, (0.35 + 0.5 * part(p, 0.2, 0.8)) * alpha);
    for (const link of wiresOf(scene, file)) strand(g, link, 0, easeOut(part(p, 0, 0.3)), 5, fade(colors.good, 0.6 * alpha));
    for (let index = 0; index < count; index++) {
      const [key, own] = [Math.floor(rng() * 10000), rng()];
      const from = (index / count) * 0.55;
      const k = part(p, from, from + 0.3);
      if (k <= 0) continue;
      // Petals: the further out, the more signs there are.
      const goal = size + 26 + 26 * Math.sqrt(index * 1.1);
      const angle = index * GOLDEN + scene.t * 0.35 + (1 - easeOut(k)) * 4;
      const far = goal + 190 * (1 - easeOut(k)) * (0.5 + own);
      const spot = { x: at.x + Math.cos(angle) * far, y: at.y + Math.sin(angle) * far };
      g.beginPath();
      g.moveTo(at.x + Math.cos(angle) * size, at.y + Math.sin(angle) * size);
      g.lineTo(spot.x, spot.y);
      g.lineWidth = 1.8;
      g.strokeStyle = fade(colors.good, 0.28 * k * alpha);
      g.stroke();
      glyph(g, spot, 26 + 26 * (1 - easeOut(k)), key, fade(mix(index % 3 ? colors.good : (palette[key % palette.length] as string), "#ffffff", 0.7 * (1 - k)), k * alpha));
    }
    for (let index = 0; index < clamp(Math.round(2 * Math.sqrt(data.removed)), data.removed ? 2 : 0, 18); index++) {
      const [key, own] = [Math.floor(rng() * 10000), rng()];
      const gone = part(p, 0.02 + own * 0.2, 0.55 + own * 0.2);
      const angle = own * Math.PI * 2;
      if (gone > 0) glyph(g, { x: at.x + Math.cos(angle) * (size + 230 * easeOut(gone)), y: at.y + Math.sin(angle) * (size + 230 * easeOut(gone)) + 130 * gone * gone }, 32 * (1 - gone), key, fade(colors.bad, alpha * (1 - gone)));
    }
    ring(g, at, size + 9, 6, fade(colors.good, alpha));
    const k = easeInOut(part(p, 0.05, 0.8));
    tag(g, scene, summary(file.path, { added: data.added * k, removed: data.removed * k }), { x: at.x, y: at.y + size + 200 }, { size: 40, anchor: "top", color: colors.good, alpha: part(p, 0.05, 0.18) * alpha });
  },
});

/** The turning point: the node breaks apart in red, its pieces are turned over, and they close again in green. */
export const rebuild = defineAnimation<"edit">({
  id: "graph/rebuild",
  handles: "edit",
  spotlight: true,
  abstract: true,
  draw(g, { visits, data, p, out, scene, theme, frame, rng }: Shot<"edit">) {
    const file = visits[0]?.file;
    if (!file) return;
    const { colors } = theme;
    const at = middle(file.view);
    const alpha = 1 - out;
    const size = Math.max(sizeOf(file), 80);
    const burst = easeOut(part(p, 0.1, 0.3)) * (1 - easeInOut(part(p, 0.48, 0.72)));
    const healed = part(p, 0.42, 0.7);
    const color = mix(colors.bad, colors.good, healed);
    g.fillStyle = fade(colors.panel, 0.62 * part(p, 0, 0.12) * alpha);
    g.fillRect(0, 0, frame.width, frame.height);
    glow(g, at, size * 5, color, (0.6 + 0.3 * burst) * alpha);
    const shards = 14;
    for (let ringAt = 0; ringAt < 2; ringAt++) {
      for (let index = 0; index < shards; index++) {
        const [key, own] = [Math.floor(rng() * 10000), rng()];
        const angle = ((index + ringAt * 0.5) / shards) * Math.PI * 2;
        const inner = size * (ringAt ? 0.98 : 0.5);
        const far = inner + burst * (110 + 150 * own + ringAt * 70);
        const turn = angle + burst * (own - 0.5) * 1.6;
        const spot = { x: at.x + Math.cos(turn) * far, y: at.y + Math.sin(turn) * far };
        g.beginPath();
        shape(g, spot, size * (ringAt ? 0.26 : 0.24), 3 + (index % 3), burst * own * 7 + angle);
        g.fillStyle = fade(mix(color, colors.panel, 0.35), 0.9 * alpha * part(p, 0.03, 0.12));
        g.fill();
        g.lineWidth = 3;
        g.strokeStyle = fade(color, alpha * part(p, 0.03, 0.12));
        g.stroke();
        glyph(g, spot, size * 0.32, key, fade(mix(colors.onPanel, "#ffffff", healed), alpha * part(p, 0.05, 0.16)));
        if (burst > 0.05) {
          g.beginPath();
          g.moveTo(at.x + Math.cos(angle) * size * 0.3, at.y + Math.sin(angle) * size * 0.3);
          g.lineTo(spot.x, spot.y);
          g.lineWidth = 2;
          g.strokeStyle = fade(color, 0.45 * burst * alpha);
          g.stroke();
        }
      }
    }
    // Once it is whole, the news runs through the network.
    const { wires: paths, far } = wave(scene, [file]);
    for (const { wire, step } of paths) {
      const from = 0.72 + (step / far) * 0.2;
      const k = part(p, from, from + 0.12);
      strand(g, wire, 0, k, 6, fade(colors.good, 0.75 * alpha));
      packet(g, wire, k, 9, colors.good, alpha);
    }
    const done = part(p, 0.7, 1);
    for (const late of [0, 0.14]) ring(g, at, size + 340 * easeOut(done - late), 14 * (1 - done) * (done > late ? 1 : 0), fade(colors.good, alpha));
    ring(g, at, size * 1.28 * easeBack(part(p, 0.66, 0.8)), 8, fade(colors.good, alpha));
    tag(g, scene, summary(file.path, data), { x: at.x, y: at.y + size + 210 }, { size: 52, anchor: "top", color: colors.good, alpha: part(p, 0.2, 0.32) * alpha });
  },
  affect: ({ p }) => ({ shake: 16 * part(p, 0.1, 0.12) * (1 - part(p, 0.16, 0.34)), dark: 0.4 * part(p, 0, 0.12) * (1 - part(p, 0.6, 0.8)) }),
});
