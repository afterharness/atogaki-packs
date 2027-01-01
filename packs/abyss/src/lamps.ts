import { clamp, defineAnimation, easeInOut, easeOut, fade, middle, mix, part, pulse, shortName, terminal, type Brush, type FileState, type Point, type Shot } from "@atogaki/stage";
import { glowing, label, mote, noise, pop, regrow, spread, tipsOf, traceFish } from "./kit.js";
import { lampAt } from "./vessel.js";

/** Reading and searching: light and sound that go out into the water, and what they find. */

/** Light that the waves far above have folded: slivers of it crawl over what is being read, and get weaker towards the sides. */
export const caustics = defineAnimation<"read">({
  id: "abyss/caustics",
  handles: "read",
  draw(g, { visits, scene, theme, out }) {
    const color = mix(mix(theme.colors.look, theme.colors.agent, 0.35), "#ffffff", 0.55);
    for (const { file, p } of visits) {
      const show = Math.min(easeOut(part(p, 0.1, 0.45)), 1 - part(p, 1.15, 1.9)) * (1 - out);
      if (show <= 0) continue;
      const at = middle(file.view);
      const cell = clamp(Math.max(file.view.w, file.view.h) * 0.2, 20, 38);
      // Slivers of one strength are one fill: the further from the middle, the weaker.
      const levels: [number, number, number, number][][] = [[], [], []];
      for (let row = -4; row <= 4; row++) {
        for (let column = -3; column <= 3; column++) {
          const key = column * 13 + row * 7 + 50;
          const x = (column + (row % 2 ? 0.5 : 0)) * cell * 1.45 + Math.sin(scene.t * 1.1 + key * 1.7) * cell * 0.34;
          const y = row * cell * 0.66 + Math.cos(scene.t * 0.9 + key * 2.3) * cell * 0.16;
          const level = Math.floor((Math.hypot(x * 0.86, y) / (cell * 2.9)) * 3);
          const breath = 0.62 + 0.38 * Math.sin(scene.t * 2.2 + key * 1.3);
          levels[level]?.push([x, y, cell * (0.5 + 0.28 * breath), cell * 0.17 * breath]);
        }
      }
      for (const [level, slivers] of levels.entries()) {
        g.beginPath();
        for (const [x, y, half, thick] of slivers) {
          g.moveTo(at.x + x - half, at.y + y);
          g.quadraticCurveTo(at.x + x, at.y + y + half * 0.5, at.x + x + half, at.y + y);
          g.quadraticCurveTo(at.x + x, at.y + y + half * 0.5 + thick * 2.6, at.x + x - half, at.y + y);
        }
        g.fillStyle = fade(color, (0.62 - 0.19 * level) * show);
        g.fill();
      }
      label(g, scene, shortName(file.path), file, Math.min(part(p, 0.15, 0.4), 1 - part(p, 1.3, 1.9)) * (1 - out));
    }
  },
});

/** A shoal comes by. It parts around what is being read and closes again behind it, as a shoal does around anything that matters. */
export const shoal = defineAnimation<"read">({
  id: "abyss/shoal",
  handles: "read",
  draw(g, { visits, scene, theme, out, agent, frame }) {
    const light = glowing(scene, theme.colors.look, 0.55);
    for (const [nth, { file, p }] of visits.entries()) {
      if (p <= -0.1 || p >= 2.1) continue;
      const at = middle(file.view);
      const way = agent.x <= at.x ? 1 : -1;
      const size = clamp(file.view.h * 0.1, 11, 17);
      const room = Math.max(file.view.w, file.view.h) * 0.52 + 16;
      const long = Math.min(frame.width * 0.3, 430);
      for (const layer of [0, 1]) {
        g.beginPath();
        for (let index = layer; index < 26; index += 2) {
          const key = nth * 40 + index;
          const lane = (((index + 0.5) / 26) * 2 - 1) * (0.6 + 0.4 * noise(key, 1));
          const point = (k: number): Point => {
            const x = (k * 2 - 1) * long;
            // Close to the growth every lane gives way, those in the middle the most.
            const near = Math.exp(-((x / (room * 1.05)) ** 2));
            const y = lane * 78 + Math.sign(lane) * near * (room - Math.abs(lane) * 30) * 0.96;
            // Nobody swims through the rock, or over the name on it.
            return { x: at.x + way * x, y: at.y + Math.min(y, file.view.h * 0.5 - 12 - 16 * noise(key, 4)) + Math.sin(k * 8 + key) * 4 };
          };
          const k = part(p, -0.1 + 0.42 * noise(key, 2), 1.2 + 0.42 * noise(key, 2));
          if (k <= 0 || k >= 1) continue;
          const [here, next] = [point(k), point(k + 0.01)];
          const own = Math.min(1, k * 6, (1 - k) * 6);
          traceFish(g, here, size * (0.75 + 0.5 * noise(key, 3)) * own, Math.atan2(next.y - here.y, next.x - here.x), Math.sin(scene.t * 17 + key));
        }
        g.fillStyle = fade(layer ? light : mix(light, scene.scenery.sky, 0.38), 0.95 * (1 - out));
        g.fill();
      }
      label(g, scene, shortName(file.path), file, Math.min(part(p, 0.15, 0.4), 1 - part(p, 1.3, 1.9)) * (1 - out));
    }
  },
});

/** Polyps open all over what is being read, from the root to the tips, and close when the light moves on. */
export const polyps = defineAnimation<"read">({
  id: "abyss/polyps",
  handles: "read",
  draw(g, { visits, scene, theme, out }) {
    const { look, onPanel } = theme.colors;
    for (const { file, p } of visits) {
      if (p <= 0.05 || p >= 2) continue;
      const tips = spread(tipsOf(scene, file), 17);
      const size = clamp(file.view.h * 0.09, 9, 15);
      for (const [index, tip] of tips.entries()) {
        const from = 0.12 + (index / tips.length) * 0.5;
        const open = pop(part(p, from, from + 0.3)) * (1 - easeInOut(part(p, 1.2, 1.7)));
        if (open <= 0.02) continue;
        const own = theme.colors.files[file.group % theme.colors.files.length] as string;
        const petals = 6;
        g.beginPath();
        for (let petal = 0; petal < petals; petal++) {
          const angle = (petal / petals) * Math.PI * 2 + scene.t * 0.3 + index;
          const end = { x: tip.x + Math.cos(angle) * size * 0.72 * open, y: tip.y + Math.sin(angle) * size * 0.72 * open };
          g.moveTo(tip.x + Math.cos(angle) * size * 0.34 * open, tip.y + Math.sin(angle) * size * 0.34 * open);
          g.lineTo(end.x, end.y);
        }
        g.lineWidth = size * 0.5 * open;
        g.lineCap = "round";
        g.strokeStyle = fade(mix(mix(own, look, 0.35), "#ffffff", 0.55), 0.95 * (1 - out));
        g.stroke();
        g.beginPath();
        g.arc(tip.x, tip.y, size * 0.3 * open, 0, Math.PI * 2);
        g.fillStyle = fade(mix(own, onPanel, 0.1), 1 - out);
        g.fill();
      }
      label(g, scene, shortName(file.path), file, Math.min(part(p, 0.15, 0.4), 1 - part(p, 1.3, 1.9)) * (1 - out));
    }
  },
});

/** What was looked for, with the number of matches when there is one. */
function asked(g: Brush, { data, p, out, scene, theme }: Shot<"search">): void {
  const found = data.hits !== null && p > 0.6 ? [{ text: `${data.hits} ${data.hits === 1 ? "match" : "matches"}`, color: theme.colors.look }] : [];
  terminal(g, scene, data.query, part(p, 0, 0.35), { from: "/", mark: theme.colors.look, lines: found, alpha: 1 - out });
}

/** Lights a growth up as a whole, as an echo shows only its outline. */
function echo(g: Brush, shot: Shot<"search">, file: FileState, strength: number): void {
  if (strength <= 0.01) return;
  const color = glowing(shot.scene, shot.theme.colors.look, 0.5);
  g.save();
  g.globalAlpha *= clamp(strength);
  regrow(g, shot.scene, file, () => ({ plain: true, color: (tone) => (tone === "shade" ? mix(color, shot.scene.scenery.sky, 0.25) : color) }));
  g.restore();
}

/**
 * A ping goes out from the submarine. Everything it passes answers for a
 * moment, and a match keeps shining. Without one it dies out in the dark.
 */
export const sonar = defineAnimation<"search">({
  id: "abyss/sonar",
  handles: "search",
  draw(g, shot) {
    const { visits, p, out, scene, theme, agent, frame, data } = shot;
    const color = glowing(scene, theme.colors.look, 0.5);
    const alpha = 1 - out;
    const from = lampAt(scene, agent);
    const files = scene.files.filter((file) => file.born > 0.5);
    const center = files.reduce((sum, file) => ({ x: sum.x + middle(file.view).x / files.length, y: sum.y + middle(file.view).y / files.length }), { x: 0, y: 0 });
    const aim = files.length > 0 ? Math.atan2(center.y - from.y, center.x - from.x) : 0;
    const far = Math.hypot(frame.width, frame.height) * (data.hits === 0 ? 0.5 : 0.86);
    const reached = (late: number) => far * easeOut(part(p, 0.06 + late, 0.74 + late));
    for (const [nth, late] of [0, 0.07, 0.14].entries()) {
      const radius = reached(late);
      const left = (1 - radius / far) ** 0.7;
      if (radius < 30 || left <= 0) continue;
      g.beginPath();
      // A wave in front of the submarine, and not a ring around it, that gets wider and comes apart.
      const half = 0.62 + 0.3 * (radius / far);
      g.arc(from.x, from.y, radius, aim - half, aim + half);
      g.setLineDash(data.hits === 0 ? [26 * left + 2, 30 * (1 - left) + 3] : []);
      g.lineWidth = (5.4 - 1.4 * nth) * (0.5 + 0.5 * left);
      g.lineCap = "round";
      g.strokeStyle = fade(color, 0.85 * left * alpha);
      g.stroke();
      g.setLineDash([]);
    }
    const hits = new Set(visits.map(({ file }) => file.path));
    for (const file of files) {
      const at = middle(file.view);
      const gone = (reached(0) - Math.hypot(at.x - from.x, at.y - from.y)) / 190;
      if (gone <= 0) continue;
      const answer = Math.min(1, gone * 4) * Math.exp(-gone * 1.5);
      if (!hits.has(file.path)) echo(g, shot, file, 0.5 * answer * alpha);
    }
    for (const { file, p: own } of visits) {
      echo(g, shot, file, (0.35 + 0.6 * pulse(part(own, 0, 1.2))) * part(own, 0, 0.3) * alpha);
      label(g, scene, shortName(file.path), file, part(own, 0, 0.35) * alpha);
    }
    asked(g, shot);
  },
});

/** A point on a smooth way through others. */
function through(points: Point[], k: number): Point {
  const at = clamp(k) * (points.length - 1);
  const index = Math.min(points.length - 2, Math.floor(at));
  const [a, b, c, d] = [points[Math.max(0, index - 1)], points[index], points[index + 1], points[Math.min(points.length - 1, index + 2)]] as [Point, Point, Point, Point];
  const s = at - index;
  const curve = (w: number, x: number, y: number, z: number) => 0.5 * (2 * x + (y - w) * s + (2 * w - 5 * x + 4 * y - z) * s * s + (3 * x - w - 3 * y + z) * s ** 3);
  return { x: curve(a.x, b.x, c.x, d.x), y: curve(a.y, b.y, c.y, d.y) };
}

/** A current full of plankton runs through the reef from side to side. It flashes where there is a match, and stays dark without one. */
export const drift = defineAnimation<"search">({
  id: "abyss/drift",
  handles: "search",
  draw(g, shot) {
    const { visits, p, out, scene, theme, frame, data } = shot;
    const { look, agent: warm } = theme.colors;
    const color = glowing(scene, look, 0.5);
    const alpha = 1 - out;
    const top = Math.max(60, scene.inset);
    const hits = visits.map(({ file }) => middle(file.view)).sort((a, b) => a.x - b.x);
    const files = scene.files.filter((file) => file.born > 0.5).map((file) => middle(file.view)).sort((a, b) => a.x - b.x);
    // Without places to go to it still passes the reef from one side to the other.
    const stops = hits.length > 0 ? hits : spread(files, 3);
    const way = [{ x: -60, y: top + (frame.height - top) * 0.3 }, ...stops, { x: frame.width + 60, y: top + (frame.height - top) * 0.2 }];
    const count = 84;
    for (let index = 0; index < count; index++) {
      const from = 0.02 + 0.34 * noise(index, 1);
      const k = part(p, from, from + 0.62);
      if (k <= 0 || k >= 1) continue;
      const at = through(way, easeInOut(k) * 0.4 + k * 0.6);
      const off = (noise(index, 2) - 0.5) * (44 + 50 * Math.sin(k * Math.PI));
      const spot = { x: at.x + Math.sin(scene.t * 2 + index) * 9, y: at.y + off + Math.sin(k * 9 + index) * 8 };
      const near = hits.reduce((most, hit) => Math.max(most, Math.exp(-((Math.hypot(hit.x - spot.x, hit.y - spot.y) / 90) ** 2))), 0);
      const fading = data.hits === 0 ? 1 - part(k, 0.25, 0.6) : 1;
      mote(g, spot, 1.7 + 1.5 * noise(index, 3) + 1.6 * near, index % 6 ? color : mix(warm, "#ffffff", 0.3), Math.min(1, k * 7, (1 - k) * 7) * (0.55 + 0.45 * near) * fading * alpha);
    }
    for (const { file, p: own } of visits) {
      echo(g, shot, file, 0.62 * part(own, 0, 0.3) * (1 - 0.5 * part(own, 0.5, 1.3)) * alpha);
      label(g, scene, shortName(file.path), file, part(own, 0, 0.35) * alpha);
    }
    asked(g, shot);
  },
});
