import { clamp, defineAnimation, easeInOut, easeOut, fade, mix, part, pulse, safeBottom, tag, type Brush, type FileState, type Point, type Scene } from "@atogaki/stage";
import { band } from "./growth.js";
import { bubble, burst, changed, flower, mote, noise, pop, spread, tipsOf, totals, traceFish } from "./kit.js";
import { Reef } from "./reef.js";
import { leaving, offCode, typed } from "./room.js";
import { hullOf, vessel } from "./vessel.js";
import { surfaceAt } from "./water.js";

/** What leaves, and what comes home: commits, subagents, and the end. */

/** The capsule that a commit goes up in: thick glass between two caps, of which the upper one is open by `open`. */
function capsule(g: Brush, scene: Scene, at: Point, size: number, open: number, tilt: number, alpha: number): void {
  const { agent, look, panel } = scene.theme.colors;
  const [wide, high] = [size * 0.62, size];
  g.save();
  g.globalAlpha *= alpha;
  g.translate(at.x, at.y);
  g.rotate(tilt);
  g.beginPath();
  g.roundRect(-wide, -high, wide * 2, high * 2, wide * 0.6);
  g.fillStyle = fade(mix(panel, look, 0.3), 0.72);
  g.fill();
  g.lineWidth = size * 0.07;
  g.strokeStyle = mix(look, "#ffffff", 0.45);
  g.stroke();
  for (const way of [1, -1]) {
    g.save();
    if (way < 0) {
      // The lid swings on its left edge.
      g.translate(-wide * 1.12, -high * 0.82);
      g.rotate(-1.9 * open);
      g.translate(wide * 1.12, high * 0.82);
    }
    g.beginPath();
    g.roundRect(-wide * 1.16, way * high * 0.92 - size * 0.24, wide * 2.32, size * 0.48, size * 0.2);
    g.fillStyle = agent;
    g.fill();
    g.beginPath();
    g.roundRect(-wide * 1.16, way * high * 0.92 + size * 0.04, wide * 2.32, size * 0.2, size * 0.12);
    g.fillStyle = mix(agent, panel, 0.38);
    g.fill();
    g.restore();
  }
  g.beginPath();
  g.moveTo(-wide * 0.62, -high * 0.5);
  g.lineTo(-wide * 0.62, high * 0.1);
  g.lineWidth = size * 0.09;
  g.lineCap = "round";
  g.strokeStyle = fade("#ffffff", 0.7);
  g.stroke();
  g.restore();
}

/** What was changed gives off light, which is gathered in a capsule. It is sealed, let go, and rises to the surface. */
export const vial = defineAnimation<"commit">({
  id: "abyss/vial",
  handles: "commit",
  draw(g, shot) {
    const { data, p, out, scene, theme, frame } = shot;
    offCode(g, scene, () => {
      const { colors } = theme;
      const alpha = 1 - out;
      const isWide = frame.width > frame.height;
      const size = isWide ? 50 : 46;
      // It rises where the reef leaves the most open water.
      const open = scene.course instanceof Reef ? frame.width / 2 + (scene.course.channel - scene.camera.x) * scene.camera.zoom : frame.width / 2;
      const home = { x: clamp(open, frame.width * 0.25, frame.width * 0.75), y: Math.max(frame.height * 0.46, scene.inset + 190) };
      const go = part(p, 0.58, 1.02);
      const sway = Math.sin(scene.t * 3.1);
      const at = { x: home.x + sway * 16 * go, y: home.y + 9 * pulse(part(p, 0.46, 0.6)) - (home.y + 200) * go ** 2.1 };
      const tilt = 0.06 * sway + 0.1 * go * Math.cos(scene.t * 3.1);
      const files = changed(scene);
      const light = mix(scene.scenery.horizon, "#ffffff", 0.65);
      burst(g, { x: at.x, y: at.y + size * 1.7 }, 16, 120, part(p, 0.56, 1), light, alpha, 21, 10);
      capsule(g, scene, at, size * pop(part(p, 0.02, 0.2)), 1 - easeInOut(part(p, 0.4, 0.52)), tilt, alpha);
      const each = clamp(Math.round(54 / Math.max(1, files.length)), 2, 9);
      for (const [nth, file] of files.entries()) {
        const own = colors.files[file.group % colors.files.length] as string;
        for (const [index, tip] of spread(tipsOf(scene, file), each).entries()) {
          const key = nth * 17 + index;
          const from = 0.03 + 0.14 * noise(key, 1);
          const k = easeInOut(part(p, from, from + 0.28));
          if (k <= 0) continue;
          // In through the open lid, and then around in the glass.
          const spin = scene.t * 2.4 + key * 1.3;
          const inside = { x: at.x + Math.cos(spin) * size * 0.4, y: at.y + (noise(key, 2) - 0.5) * size * 1.25 + Math.sin(spin) * 4 };
          const over = { x: at.x + (noise(key, 3) - 0.5) * 20, y: at.y - size * 2.3 };
          const [a, b] = [(1 - k) ** 2, 2 * k * (1 - k)];
          const spot = { x: tip.x * a + over.x * b + inside.x * k * k, y: tip.y * a + over.y * b + inside.y * k * k };
          mote(g, spot, 2.3 + 1.2 * noise(key, 4), mix(own, "#ffffff", 0.3), alpha * Math.min(1, k * 8));
        }
      }
    });
    typed(g, shot, data.subject, part(p, 0, 0.35), { alpha: 1 - out, from: "●", mark: theme.colors.agent });
  },
});

/** Where the names of new subagents go in a world that has no places for them. */
function rows(scene: Scene, agent: Point, count: number): Point[] {
  const { width, height } = scene.frame;
  const columns = width > height ? Math.min(4, count) : Math.min(2, count);
  const top = clamp(agent.y + 150, scene.inset + 100, safeBottom(scene.frame, 0) - 120 - Math.ceil(count / columns) * 110);
  return Array.from({ length: count }, (_, index) => ({ x: width / 2 + ((index % columns) - (columns - 1) / 2) * (width > height ? 420 : 480), y: top + Math.floor(index / columns) * 110 }));
}

/** The bay opens, and drones leave on their lines, each with its name. */
export const launch = defineAnimation<"spawn">({
  id: "abyss/launch",
  handles: "spawn",
  draw(g, { data, p, out, scene, theme, agent, frame }) {
    const { colors } = theme;
    const alpha = 1 - out;
    const reef = scene.course instanceof Reef ? scene.course : undefined;
    const { camera } = scene;
    const fallback = rows(scene, agent, data.agents.length);
    const r = hullOf(scene, agent);
    const bay = { x: agent.x, y: agent.y + r * 0.9 };
    // Light falls out of the open bay.
    const open = easeOut(part(p, 0.02, 0.2)) * (1 - part(p, 0.84, 1)) * alpha;
    g.beginPath();
    g.moveTo(bay.x - r * 0.4, bay.y);
    g.lineTo(bay.x + r * 0.4, bay.y);
    g.lineTo(bay.x + r * 1.5, bay.y + r * 3.4);
    g.lineTo(bay.x - r * 1.5, bay.y + r * 3.4);
    g.closePath();
    const fall = g.createLinearGradient(0, bay.y, 0, bay.y + r * 3.4);
    fall.addColorStop(0, fade(mix(colors.agent, "#ffffff", 0.5), 0.6 * open));
    fall.addColorStop(1, fade(mix(colors.agent, "#ffffff", 0.5), 0));
    g.fillStyle = fall;
    g.fill();
    for (const [index, item] of data.agents.entries()) {
      const drone = scene.agents.find(({ id }) => id === item.id);
      const color = drone?.color ?? colors.look;
      const post = reef?.posts.get(item.id);
      const at = post ? { x: (post.x - camera.x) * camera.zoom + frame.width / 2, y: (post.y - camera.y) * camera.zoom + frame.height / 2 } : (fallback[index] as Point);
      const here: Point = drone && reef ? drone : at;
      const from = leaving(index, data.agents.length);
      const k = easeInOut(part(p, from, from + 0.2));
      if (k > 0) {
        const slack = 46 + 20 * Math.sin(scene.t * 1.4 + index);
        g.beginPath();
        g.moveTo(bay.x, bay.y);
        g.bezierCurveTo(bay.x + (here.x - bay.x) * 0.1, bay.y + 60 + slack, here.x - (here.x - bay.x) * 0.2, here.y - 30 + slack, here.x, here.y);
        g.lineWidth = 2.4;
        g.lineCap = "round";
        g.strokeStyle = fade(color, 0.75 * k * alpha);
        g.stroke();
      }
      // The stage shows drones only from the middle of the step on.
      if (drone && reef && drone.presence < 1 && k > 0) vessel(g, { ...drone, presence: k }, scene, (1 - drone.presence) * k);
      if (item.name) tag(g, scene, item.name, { x: at.x, y: at.y + 30 }, { size: 24, anchor: "top", alpha: part(p, from + 0.1, from + 0.24) * alpha });
    }
    burst(g, bay, 12, 160, part(p, 0.06, 0.9), mix(scene.scenery.horizon, "#ffffff", 0.6), alpha, 31, 8);
  },
});

/** What was changed shows itself once more: light climbs through it, and its polyps open and stay open. If all went wrong they stay shut. */
function display(g: Brush, scene: Scene, files: FileState[], p: number, from: number, isFine: boolean): void {
  const { colors } = scene.theme;
  for (const [nth, file] of files.entries()) {
    const start = from + (nth / Math.max(1, files.length)) * 0.26;
    const k = part(p, start, start + 0.16);
    if (k <= 0) continue;
    const own = colors.files[file.group % colors.files.length] as string;
    const color = isFine ? mix(colors.good, "#ffffff", 0.45) : colors.bad;
    band(g, scene, file, -0.2 + 1.5 * easeInOut(k), 0.24, color, 0.85);
    for (const [index, tip] of spread(tipsOf(scene, file), 9).entries()) {
      const open = pop(part(p, start + 0.08 + index * 0.008, start + 0.2 + index * 0.008));
      if (isFine) flower(g, tip, clamp(file.view.h * 0.08, 7, 12) * open, scene.t * 0.25 + index, mix(own, "#ffffff", 0.6), mix(own, colors.agent, 0.5), 0.95);
      else mote(g, tip, 2.8 * open, colors.bad, 0.9);
    }
  }
}

/** The submarine breaks through the surface into the sun. Drops fly, and the reef below it stands in full light. */
export const surfacing = defineAnimation<"end">({
  id: "abyss/surfacing",
  handles: "end",
  draw(g, shot) {
    const { data, p, scene, theme, agent, frame, seconds } = shot;
    const { colors } = theme;
    const light = mix(scene.scenery.horizon, "#ffffff", 0.8);
    display(g, scene, changed(scene), p, 0.26, data.ok);
    const up = scene.course instanceof Reef ? scene.t - scene.course.surfaced : p * seconds - 1;
    if (data.ok && up > 0) {
      const level = (surfaceAt(scene) - scene.camera.y) * scene.camera.zoom + frame.height / 2;
      const r = hullOf(scene, agent);
      // Two swells run off along the surface.
      for (const way of [-1, 1]) {
        for (const late of [0, 0.3]) {
          const k = part(up, late, late + 1.5);
          if (k <= 0 || k >= 1) continue;
          const x = agent.x + way * (r * 1.1 + frame.width * 0.34 * easeOut(k));
          const [wide, high] = [34 + 60 * k, 19 * (1 - k)];
          g.beginPath();
          g.moveTo(x - wide, level + 6);
          g.quadraticCurveTo(x - way * wide * 0.1, level - high * 1.9, x + wide, level + 6);
          g.fillStyle = fade(light, 0.9 * (1 - k));
          g.fill();
        }
      }
      g.beginPath();
      for (let drop = 0; drop < 30; drop++) {
        const own = up - 0.14 * noise(drop, 1);
        if (own <= 0) continue;
        const [vx, vy] = [(noise(drop, 2) - 0.5) * 420, -130 - 170 * noise(drop, 3)];
        const at = { x: agent.x + Math.sign(vx) * r * 0.7 + vx * own, y: level - 6 + vy * own + 420 * own * own };
        const size = 2.2 + 3.6 * noise(drop, 4);
        if (at.y > level + 6) continue;
        g.moveTo(at.x + size, at.y);
        g.ellipse(at.x, at.y, size * 0.8, size, 0, 0, Math.PI * 2);
      }
      g.fillStyle = mix(scene.scenery.sky, "#ffffff", 0.35);
      g.fill();
      // Foam where the hull cuts the water.
      for (let puff = 0; puff < 9; puff++) {
        const x = agent.x + (puff / 8 - 0.5) * r * 2.9;
        bubble(g, { x, y: level + 5 + Math.sin(scene.t * 2 + puff) * 2 }, (5 + 6 * noise(puff, 5)) * easeOut(up / 0.3) * (1 - 0.35 * part(up, 0.5, 1.5)), light, 1);
      }
      burst(g, { x: agent.x, y: level + 130 }, 18, 150, part(up, 0, 1.3), light, 0.9, 41, 10);
    }
    totals(g, shot);
  },
});

/** Life comes back: shoals in the colors of the reef stream in from both sides and circle over what was made. After a failure they turn away. */
export const homecoming = defineAnimation<"end">({
  id: "abyss/homecoming",
  handles: "end",
  draw(g, shot) {
    const { data, p, age, scene, theme, frame } = shot;
    const { colors } = theme;
    const files = changed(scene);
    display(g, scene, files, p, 0.3, data.ok);
    const all = scene.files.map(({ view }) => view);
    const center = all.length > 0 ? all.reduce((sum, { x, w, y }) => ({ x: sum.x + (x + w / 2) / all.length, y: sum.y + y / all.length }), { x: 0, y: 0 }) : { x: frame.width / 2, y: frame.height / 2 };
    const isWide = frame.width > frame.height;
    const groups = Math.min(3, Math.max(1, new Set(files.map(({ group }) => group)).size));
    for (let shoal = 0; shoal < groups; shoal++) {
      const way = shoal % 2 ? -1 : 1;
      const own = colors.files[(files[Math.floor((shoal * files.length) / groups)]?.group ?? shoal) % colors.files.length] as string;
      const loop = { x: center.x + (shoal - (groups - 1) / 2) * frame.width * 0.2, y: center.y - 76 + shoal * 26, w: frame.width * (isWide ? 0.25 : 0.3), h: frame.height * (0.1 + 0.03 * shoal) };
      const path = (k: number): Point => {
        // A line from outside that runs into a ring.
        const turn = Math.PI * (way > 0 ? 1 : 0) + way * k * 1.5;
        const ring = { x: loop.x + Math.cos(turn) * loop.w, y: loop.y + Math.sin(turn) * loop.h };
        const join = easeInOut(part(k, -0.2, 1));
        const outside = { x: frame.width / 2 - way * frame.width * (0.62 - 0.3 * k), y: loop.y + (1 - join) * 120 };
        const here = { x: outside.x + (ring.x - outside.x) * join, y: outside.y + (ring.y - outside.y) * join };
        return data.ok ? here : { x: here.x, y: here.y - 60 * k * k };
      };
      g.beginPath();
      for (let index = 0; index < 20; index++) {
        const key = shoal * 50 + index;
        const k = age * (data.ok ? 1.15 : 0.9) - 0.1 - 0.72 * noise(key, 1);
        const off = { x: (noise(key, 2) - 0.5) * 60, y: (noise(key, 3) - 0.5) * 84 };
        const [a, b] = [path(k), path(k + 0.02)];
        const at = { x: a.x + off.x + Math.sin(scene.t * 1.9 + key) * 6, y: a.y + off.y + Math.cos(scene.t * 1.6 + key) * 5 };
        traceFish(g, at, 11 + 7 * noise(key, 4), Math.atan2(b.y - a.y, b.x - a.x), Math.sin(scene.t * 15 + key));
      }
      g.fillStyle = fade(data.ok ? mix(own, "#ffffff", 0.3) : mix(own, scene.scenery.sky, 0.6), data.ok ? 0.96 : 0.7 * (1 - part(p, 0.6, 1)));
      g.fill();
    }
    totals(g, shot);
  },
});
