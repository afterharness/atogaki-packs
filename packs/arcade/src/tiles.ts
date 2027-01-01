import { clamp, contrast, defineAnimation, easeBack, easeInOut, easeOut, fade, glyph, mix, part, pulse, rounded, typeOnly, shortName, write, type Brush, type Point, type Shot, type Theme } from "@atogaki/stage";
import { levelOf } from "./level.js";
import { burst, snap, sprite, STAR } from "./sprites.js";

/**
 * Animations for abstract mode, where the text is hidden. The writing becomes
 * something to play with: tiles with signs on them, that fall, clear, and smash.
 */

/** Colors for tiles, on which a dark sign has to show. */
const paints = ({ colors }: Theme): string[] => [colors.look, colors.good, colors.agent, ...colors.files].filter((color) => contrast(colors.panel, color) >= 4);

/** A tile with a sign, with its middle at `at`. */
function tile(g: Brush, theme: Theme, at: Point, size: number, key: number, color: string): void {
  const edge = Math.max(2, Math.round(size * 0.08));
  const [x, y] = [at.x - size / 2, at.y - size / 2];
  g.fillStyle = theme.colors.panel;
  g.fillRect(x, y, size, size);
  g.fillStyle = mix(color, theme.colors.panel, 0.35);
  g.fillRect(x + edge, y + edge, size - edge * 2, size - edge * 2);
  g.fillStyle = color;
  g.fillRect(x + edge, y + edge, size - edge * 3, size - edge * 3);
  g.fillStyle = fade("#ffffff", 0.45);
  g.fillRect(x + edge, y + edge, size - edge * 3, edge);
  glyph(g, at, size * 0.78, key, theme.colors.panel);
}

/**
 * The prompt as a puzzle: tiles drop into rows, and a full row flashes and
 * clears. The pieces rain down on the hero. A later prompt is a single row.
 */
export const puzzle = defineAnimation<"prompt">({
  id: "arcade/puzzle",
  handles: "prompt",
  abstract: true,
  draw(g, { p, out, age, scene, theme, frame, rng, agent }) {
    const { colors } = theme;
    const first = scene.t - age < 0.01;
    const wide = frame.width > frame.height;
    const size = first ? (wide ? 84 : 78) : 58;
    const [columns, rows] = [first ? (wide ? 16 : 11) : wide ? 18 : 14, first ? 4 : 1];
    const [left, floor] = [(frame.width - columns * size) / 2, first ? frame.safe.y + frame.safe.h * 0.17 + rows * size : Math.max(60, scene.inset) + size];
    const palette = paints(theme);
    if (first) {
      g.fillStyle = fade(colors.panel, 0.45 * (1 - out));
      g.fillRect(0, 0, frame.width, frame.height);
    }
    const spark = Math.floor(rng() * 10000);
    // Words, so that the colors come in stretches and not as confetti.
    let color = 0;
    let left0 = 0;
    for (let row = 0; row < rows; row++) {
      const clears = 0.7 + row * 0.055;
      const flash = part(p, clears - 0.06, clears);
      const gone = part(p + out * 0.2, clears, clears + 0.24);
      for (let column = 0; column < columns; column++) {
        if (left0-- <= 0) [left0, color] = [Math.floor(rng.between(1, 6)), color + 1 + Math.floor(rng() * 3)];
        const [lag, key] = [rng(), Math.floor(rng() * 10000)];
        // Half of them are down in the first frame, which is the cover of the film.
        const begin = (first ? -0.36 : 0) + (row * 0.2 + ((column * 7) % columns) * (0.2 / columns) + lag * 0.05) * (first ? 1 : 1.6);
        const fall = part(p, begin, begin + 0.14);
        if (fall <= 0) continue;
        const goal = { x: left + (column + 0.5) * size, y: floor - (row + 0.5) * size };
        const paint = palette[color % palette.length] as string;
        if (gone <= 0) {
          const drop = (1 - fall * fall) * (goal.y + size);
          const turning = fall < 1 ? Math.floor(scene.t * 14) : 0;
          tile(g, theme, { x: goal.x, y: snap(goal.y - drop, fall < 1 ? 12 : 1) }, size, key + turning * 3, flash > 0 && Math.floor(flash * 5) % 2 === 0 ? "#ffffff" : paint);
          continue;
        }
        const away = part(gone, lag * 0.25, 0.75 + lag * 0.25);
        if (away >= 1) continue;
        const pull = easeInOut(away);
        const at = { x: goal.x + (agent.x - goal.x) * pull, y: goal.y + (agent.y - goal.y) * pull - Math.sin(away * Math.PI) * 130 * (0.4 + lag) };
        const piece = size * (0.62 - 0.42 * away);
        g.fillStyle = colors.panel;
        g.fillRect(snap(at.x - piece / 2) - 4, snap(at.y - piece / 2) - 4, piece + 8, piece + 8);
        g.fillStyle = paint;
        g.fillRect(snap(at.x - piece / 2), snap(at.y - piece / 2), piece, piece);
      }
    }
    burst(g, spark, agent.x, agent.y - 30, part(p + out * 0.35, 0.9, 1.35), [colors.agent, colors.onPanel, colors.good], 30, 300);
  },
  affect: ({ p, scene, age }) => ({ shake: scene.t - age < 0.01 ? 9 * pulse(part(p, 0.7, 0.92)) : 0 }),
});

/**
 * The turning point: the star comes down, and the broken tile is hit until it
 * smashes. A sound one drops into its place.
 */
export const smash = defineAnimation<"edit">({
  id: "arcade/smash",
  handles: "edit",
  spotlight: true,
  abstract: true,
  draw(g, { visits, data, p, out, scene, theme, frame, rng, agent }: Shot<"edit">) {
    const file = visits[0]?.file;
    if (!file) return;
    const { colors } = theme;
    const alpha = 1 - out;
    const seed = Math.floor(rng() * 10000);
    const wide = frame.width > frame.height;
    const size = wide ? 290 : 230;
    const at = { x: frame.width * (wide ? 0.62 : 0.5), y: frame.safe.y + frame.safe.h * (levelOf(scene) ? 0.36 : 0.45) + (wide ? 0 : 30) };
    const heart = { x: agent.x, y: agent.y - 60 };
    g.fillStyle = fade(colors.panel, 0.35 * part(p, 0, 0.12) * alpha);
    g.fillRect(0, 0, frame.width, frame.height);
    for (let ray = 0; ray < 14; ray++) {
      const angle = (ray / 14) * Math.PI * 2 + scene.t * 0.8;
      const from = p < 0.52 ? heart : at;
      g.beginPath();
      g.moveTo(from.x, from.y);
      for (const turn of [0, 0.22]) g.lineTo(from.x + Math.cos(angle + turn) * 2200, from.y + Math.sin(angle + turn) * 2200);
      g.fillStyle = fade(p < 0.52 ? colors.agent : colors.good, 0.22 * alpha * part(p, 0, 0.15));
      g.fill();
    }

    const HITS = [0.24, 0.37, 0.5];
    const broken = p >= (HITS[2] as number);
    const last = HITS.findLast((hit) => p >= hit);
    const jolt = last === undefined ? 0 : 1 - part(p, last, last + 0.09);
    g.globalAlpha = alpha;
    if (!broken) {
      const show = easeBack(part(p, 0.03, 0.15));
      const shake = snap(Math.sin(scene.t * 90) * 16 * jolt, 4);
      if (show > 0) tile(g, theme, { x: at.x + shake, y: at.y }, size * show, seed, jolt > 0.6 ? "#ffffff" : colors.bad);
      // One more crack for every hit, in steps like everything else here.
      const cracks = HITS.filter((hit) => p >= hit).length;
      g.fillStyle = colors.panel;
      for (let crack = 0; crack < cracks; crack++) {
        let [x, y] = [at.x + (crack ? 0.32 : -0.22) * size, at.y - size * 0.44];
        for (let step = 0; step < 11; step++) {
          g.fillRect(snap(x) + shake, snap(y), 14, size * 0.085);
          y += size * 0.08;
          x += ((seed >> (step + crack)) & 1 ? 1 : -1) * 13;
        }
      }
    }
    // The star flies from the hero to the tile and bounces off it, once for every hit.
    const around = [0.12, ...HITS];
    const leg = around.findLastIndex((time) => p >= time);
    if (p < 0.6) {
      const until = around[leg + 1];
      const k = leg < 0 ? 0 : until === undefined ? 1 : part(p, around[leg] as number, until);
      const back = leg <= 0 ? 1 - k : Math.abs(1 - 2 * k) < 1 ? 1 - Math.abs(1 - 2 * k) : 0;
      const start = { x: agent.x, y: agent.y - 130 };
      const edge = { x: at.x - size * 0.6, y: at.y };
      const far = leg <= 0 ? back : back * 0.45;
      const star = { x: edge.x + (start.x - edge.x) * far, y: edge.y + (start.y - edge.y) * far - Math.sin(far * Math.PI) * 60 };
      sprite(g, theme, STAR, snap(star.x), snap(star.y + 50), 8 + Math.round(Math.sin(scene.t * 14)));
    }
    for (const [index, hit] of HITS.entries()) burst(g, seed + index, at.x - (index < 2 ? size * 0.5 : 0), at.y, part(p, hit, hit + (index < 2 ? 0.16 : 0.36)), [colors.bad, colors.onPanel, colors.agent], index < 2 ? 12 : 46, index < 2 ? 170 : 560);

    const land = part(p, 0.55, 0.66);
    if (land > 0) {
      const y = at.y - (1 - land * land) * (at.y + size);
      tile(g, theme, { x: at.x, y: snap(y, land < 1 ? 12 : 1) }, size, seed + 11, p < 0.7 && land >= 1 ? "#ffffff" : colors.good);
      burst(g, seed + 9, at.x, at.y + size / 2, part(p, 0.66, 0.92), [colors.good, colors.agent, colors.onPanel], 30, 420);
      // A light runs over the new tile.
      const shine = part(p, 0.74, 0.92);
      if (shine > 0 && shine < 1) {
        g.save();
        g.beginPath();
        g.rect(at.x - size / 2 + 8, at.y - size / 2 + 8, size - 16, size - 16);
        g.clip();
        g.fillStyle = fade("#ffffff", 0.5);
        for (let step = 0; step < 24; step++) g.fillRect(snap(at.x - size + shine * size * 2.2 - step * 13), at.y - size / 2 + (step * size) / 24, 46, size / 24 + 1);
        g.restore();
      }
    }

    const shown = easeOut(part(p, 0.66, 0.78));
    if (shown > 0) {
      const text = `${typeOnly(shortName(file.path))}  +${data.added}${data.removed ? ` −${data.removed}` : ""}`;
      const type = wide ? 46 : 38;
      const w = text.length * type * 0.602 + 56;
      const box = { x: at.x - w / 2, y: at.y + size / 2 + 34, w, h: type * 1.8 };
      g.globalAlpha = alpha * clamp(shown);
      g.fillStyle = colors.agent;
      rounded(g, { x: box.x - 6, y: box.y - 6, w: box.w + 12, h: box.h + 12 }, 0);
      g.fill();
      g.fillStyle = colors.panel;
      g.fillRect(box.x, box.y, box.w, box.h);
      write(g, scene, text, at.x, box.y + box.h / 2 + 2, { size: type, weight: 800, color: colors.good, align: "center" });
    }
  },
  affect: ({ p, out }) => ({ shake: out ? 0 : [0.24, 0.37, 0.5, 0.66].reduce((most, hit, index) => Math.max(most, p >= hit ? (index === 2 ? 26 : 13) * (1 - part(p, hit, hit + 0.12)) : 0), 0) }),
});
