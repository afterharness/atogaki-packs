import { clamp, defineAnimation, easeInOut, easeOut, fade, glow, middle, mix, part, pulse, ring, safeBottom, tag, terminal, type Brush, type FileState, type Point, type Scene } from "@atogaki/stage";
import { command, isCheck, noise, pop, totals } from "./kit.js";
import { closest, dot, on, packet, shape, sizeOf, strand, wave, wires } from "./wires.js";

/** Commands, the web, commits, subagents, and the end: what goes through the network as a whole. */

/** A check mark that is drawn as far as `k`. */
function tick(g: Brush, at: Point, size: number, k: number, color: string): void {
  if (k <= 0) return;
  g.beginPath();
  g.moveTo(at.x - size * 0.5, at.y);
  g.lineTo(at.x - size * 0.12, at.y + size * 0.4);
  g.lineTo(at.x + size * 0.55, at.y - size * 0.42);
  g.setLineDash([size * 1.8 * k, size * 4]);
  g.lineWidth = Math.max(2.4, size * 0.2);
  g.lineCap = "round";
  g.lineJoin = "round";
  g.strokeStyle = color;
  g.stroke();
  g.setLineDash([]);
}

/** A pass spreads: green runs along every link, and each node it reaches is checked off. */
export const propagate = defineAnimation<"run">({
  id: "graph/propagate",
  handles: "run",
  when: { ok: true },
  draw(g, shot) {
    const { p, out, scene, theme, agent, data } = shot;
    const color = isCheck(data.class) ? theme.colors.good : theme.colors.agent;
    const alpha = 1 - out;
    // A command that checks nothing only stirs what is around the agent.
    const reach = isCheck(data.class) ? Infinity : 2;
    const { wires: paths, steps, far } = wave(scene, [closest(scene, agent)]);
    const each = 0.5 / Math.min(far, reach);
    for (const { wire, step } of paths) {
      if (step >= reach) continue;
      const k = part(p, 0.3 + step * each, 0.3 + (step + 1) * each);
      strand(g, wire, 0, k, 6, fade(color, (0.8 - 0.45 * part(p, 0.4 + step * each, 0.8 + step * each)) * alpha));
      packet(g, wire, k, 8, color, alpha);
    }
    for (const file of scene.files) {
      const step = steps.get(file.path);
      if (step === undefined || step > reach) continue;
      const k = part(p, 0.28 + step * each, 0.44 + step * each);
      const at = middle(file.view);
      const size = sizeOf(file);
      ring(g, at, size * (1 + 0.6 * easeOut(k)), 3.5 * (1 - k) * (k > 0 ? 1 : 0), fade(color, alpha));
      if (isCheck(data.class)) {
        dot(g, at, size * 0.8 * pop(k), fade(theme.colors.panel, 0.8 * alpha));
        tick(g, at, size * 0.8, k, fade(color, alpha));
      }
    }
    command(g, shot);
  },
});

/** The network as one organism: it beats twice, and the beat goes through all links at once. */
export const heartbeat = defineAnimation<"run">({
  id: "graph/heartbeat",
  handles: "run",
  when: { ok: true },
  draw(g, shot) {
    const { p, out, scene, theme, frame, data } = shot;
    const color = isCheck(data.class) ? theme.colors.good : theme.colors.look;
    const alpha = 1 - out;
    const beat = Math.max(pulse(part(p, 0.32, 0.5)), 0.8 * pulse(part(p, 0.52, 0.76)));
    const hum = part(p, 0, 0.3) * (1 - part(p, 0.8, 1));
    for (const [index, wire] of wires(scene).entries()) {
      if (wire.reach < 1) continue;
      strand(g, wire, 0, 1, 2 + 4.5 * beat, fade(color, (0.25 * hum + 0.5 * beat) * alpha));
      const k = part(p, 0.36 + noise(index, 1) * 0.1, 0.7 + noise(index, 1) * 0.1);
      packet(g, wire, index % 2 ? k : 1 - k, 6, color, alpha);
    }
    for (const file of scene.files) {
      if (file.born < 0.5) continue;
      const at = middle(file.view);
      const size = sizeOf(file);
      g.beginPath();
      shape(g, at, size * (1.1 + 0.3 * beat), 0);
      g.lineWidth = 1.5 + 2 * beat;
      g.strokeStyle = fade(color, (0.3 * hum + 0.7 * beat) * alpha);
      g.stroke();
      glow(g, at, size * 2.2, color, beat * 0.4 * alpha);
    }
    // The trace of it runs right through the picture, above the command.
    const y = frame.height * 0.5;
    const head = part(p, 0.22, 0.82) * frame.width;
    g.beginPath();
    for (let x = Math.max(0, head - frame.width * 0.45); x <= head; x += 6) {
      const at = x / frame.width;
      const jump = [0.32, 0.62].reduce((sum, spot) => sum + (Math.abs(at - spot) < 0.05 ? Math.sin(((at - spot) / 0.05) * Math.PI * 2) * (1 - Math.abs(at - spot) / 0.05) : 0), 0);
      const point = { x, y: y - jump * frame.height * 0.11 };
      x === 0 || x === Math.max(0, head - frame.width * 0.45) ? g.moveTo(point.x, point.y) : g.lineTo(point.x, point.y);
    }
    g.lineWidth = 2.5;
    g.lineJoin = "round";
    g.strokeStyle = fade(color, 0.7 * alpha * (1 - part(p, 0.82, 0.95)));
    g.stroke();
    command(g, shot);
  },
});

/** The files that a failure is about, or the one the agent is at if it is about none. */
const suspects = (scene: Scene, agent: Point): FileState[] => {
  const bad = scene.files.filter((file) => file.bad > 0.05);
  const here = closest(scene, agent);
  return bad.length > 0 ? bad : here ? [here] : [];
};

/** A failure takes the network down: red runs out from where it started, and node after node goes dark. */
export const cascade = defineAnimation<"run">({
  id: "graph/cascade",
  handles: "run",
  when: { ok: false },
  draw(g, shot) {
    const { p, out, scene, theme, agent, frame } = shot;
    const { bad, panel } = theme.colors;
    const alpha = 1 - out;
    const sources = suspects(scene, agent);
    const origins = sources.length > 0 ? sources.map((file) => ({ at: middle(file.view), size: sizeOf(file) })) : [{ at: agent, size: 50 }];
    const { wires: paths, steps } = wave(scene, sources);
    for (const { wire, step } of paths) {
      const k = part(p, 0.44 + step * 0.1, 0.56 + step * 0.1);
      strand(g, wire, 0, k, 7 - Math.min(4, step), fade(bad, (0.9 - 0.12 * step) * alpha));
      packet(g, wire, k, 8, bad, alpha);
    }
    for (const file of scene.files) {
      const step = steps.get(file.path);
      if (!step) continue;
      const k = part(p, 0.46 + step * 0.1, 0.6 + step * 0.1);
      const at = middle(file.view);
      dot(g, at, sizeOf(file) * 1.02 * easeOut(k), fade(mix(panel, bad, 0.22), 0.78 * alpha));
      ring(g, at, sizeOf(file) * (1 + 0.3 * pulse(k)), 2.6 * (k > 0 ? 1 : 0), fade(bad, (0.9 - 0.13 * step) * alpha));
    }
    for (const { at, size } of origins) {
      for (const late of [0, 0.08, 0.16]) {
        const k = part(p, 0.42 + late, 0.8 + late);
        ring(g, at, size + 100 * easeOut(k), 6 * (1 - k) * (k > 0 ? 1 : 0), fade(bad, alpha));
      }
      glow(g, at, size * 3, bad, 0.7 * part(p, 0.42, 0.46) * alpha);
      const arm = size * 0.5 * pop(part(p, 0.44, 0.56));
      g.beginPath();
      g.moveTo(at.x - arm, at.y - arm);
      g.lineTo(at.x + arm, at.y + arm);
      g.moveTo(at.x + arm, at.y - arm);
      g.lineTo(at.x - arm, at.y + arm);
      g.lineWidth = 5;
      g.lineCap = "round";
      g.strokeStyle = fade("#ffffff", alpha);
      if (arm > 0) g.stroke();
    }
    g.fillStyle = fade(bad, 0.16 * part(p, 0.42, 0.45) * (1 - part(p, 0.48, 0.8)));
    g.fillRect(0, 0, frame.width, frame.height);
    command(g, shot);
  },
  affect: ({ p }) => ({ shake: 10 * part(p, 0.42, 0.44) * (1 - part(p, 0.5, 0.85)), dark: 0.4 * part(p, 0.44, 0.6) }),
});

/** A jagged line along a wire, another one at every flicker. */
function bolt(g: Brush, points: Point[], wild: number, key: number, width: number, color: string): void {
  g.beginPath();
  for (const [index, point] of points.entries()) {
    const off = index === 0 || index === points.length - 1 ? 0 : wild;
    const at = { x: point.x + (noise(key + index, 31) - 0.5) * off, y: point.y + (noise(key + index, 57) - 0.5) * off };
    index === 0 ? g.moveTo(at.x, at.y) : g.lineTo(at.x, at.y);
  }
  g.lineWidth = width;
  g.lineJoin = "miter";
  g.strokeStyle = color;
  g.stroke();
}

/** A failure as a short circuit: the links of the broken files arc, tear in the middle, and hang loose. */
export const shortCircuit = defineAnimation<"run">({
  id: "graph/short-circuit",
  handles: "run",
  when: { ok: false },
  draw(g, shot) {
    const { p, out, scene, theme, agent, frame } = shot;
    const { bad, panel } = theme.colors;
    const alpha = 1 - out;
    const sources = suspects(scene, agent);
    const beat = Math.floor(scene.t * 18);
    const hit = part(p, 0.42, 0.45);
    const torn = easeOut(part(p, 0.58, 0.78));
    const { wires: paths } = wave(scene, sources);
    for (const [index, { wire, step }] of paths.entries()) {
      if (step > 0 || hit <= 0) continue;
      const half = 0.5 - 0.22 * torn;
      for (const [from, to] of [[0, half], [1, 1 - half]] as const) {
        const points = Array.from({ length: 9 }, (_, at) => {
          const point = on(wire, from + ((to - from) * at) / 8);
          return { x: point.x, y: point.y + 32 * torn * (at / 8) ** 2 };
        });
        // The line itself goes, so that the gap can be seen.
        if (torn > 0) strand(g, wire, Math.min(half, 1 - half), Math.max(half, 1 - half), 6, fade(panel, 0.9 * alpha));
        const live = 1 - part(p, 0.8, 1) * 0.6;
        bolt(g, points, 17 * live, beat * 7 + index * 13, 5, fade(bad, 0.3 * alpha));
        bolt(g, points, 17 * live, beat * 7 + index * 13, 2, fade(mix(bad, "#ffffff", 0.45), alpha));
        const tip = points.at(-1) as Point;
        glow(g, tip, 32, bad, (0.5 + 0.5 * noise(beat, index)) * alpha);
        for (let piece = 0; piece < 3; piece++) {
          const k = part(p, 0.56 + piece * 0.015, 0.86 + piece * 0.015);
          const angle = noise(index * 9 + piece, from ? 3 : 4) * Math.PI * 2;
          if (k > 0) dot(g, { x: tip.x + Math.cos(angle) * 52 * easeOut(k), y: tip.y + Math.sin(angle) * 40 * easeOut(k) + 80 * k * k }, 3.2 * (1 - k), fade(mix(bad, "#ffffff", 0.5), alpha));
        }
      }
    }
    for (const at of sources.length > 0 ? sources.map((file) => ({ ...middle(file.view), size: sizeOf(file) })) : [{ x: agent.x, y: agent.y, size: 50 }]) {
      const flicker = hit * (0.55 + 0.45 * noise(beat, 2));
      glow(g, at, at.size * 3, bad, 0.7 * flicker * alpha);
      // Teeth all around, that jump.
      const teeth = Array.from({ length: 25 }, (_, index) => {
        const angle = ((index % 24) / 24) * Math.PI * 2;
        const far = at.size + 7 + (index % 2) * (6 + 11 * noise(beat + (index % 24), 8));
        return { x: at.x + Math.cos(angle) * far, y: at.y + Math.sin(angle) * far };
      });
      if (hit > 0) bolt(g, teeth, 0, 0, 3, fade(bad, alpha));
    }
    g.fillStyle = fade("#ffffff", 0.1 * pulse(part(p, 0.41, 0.48)));
    g.fillRect(0, 0, frame.width, frame.height);
    command(g, shot);
  },
  affect: ({ p, age }) => ({ shake: 8 * part(p, 0.42, 0.44) * (1 - part(p, 0.5, 0.85)), dark: part(p, 0.42, 0.45) * (0.25 + 0.3 * (Math.floor(age * 18) % 2)) * (1 - part(p, 0.85, 1)) }),
});

/** A place at the side of the frame with room for something from outside, clear of the overview of a team. */
const outside = (scene: Scene, agent: Point, share: number): Point & { way: number } => {
  const { width, height } = scene.frame;
  const way = agent.x > width / 2 ? -1 : 1;
  return { x: width / 2 + way * width * share, y: Math.max(scene.inset + 130, height * 0.24), way };
};

/** A node from another network comes into view, a link is thrown to it, and an answer comes back. */
export const remote = defineAnimation<"web">({
  id: "graph/remote",
  handles: "web",
  draw(g, { data, p, out, scene, theme, agent }) {
    const { look, panel, onPanel } = theme.colors;
    const alpha = 1 - out;
    const { x, y, way: side } = outside(scene, agent, 0.32);
    const come = pop(part(p, 0.02, 0.24));
    const at = { x: x + side * 260 * (1 - come), y };
    const size = 40 * come;
    const bow = { x: (agent.x + at.x) / 2, y: Math.min(agent.y, at.y) - 120 };
    const point = (k: number): Point => ({ x: agent.x * (1 - k) ** 2 + bow.x * 2 * k * (1 - k) + at.x * k * k, y: agent.y * (1 - k) ** 2 + bow.y * 2 * k * (1 - k) + at.y * k * k });
    const reach = easeInOut(part(p, 0.12, 0.36));
    for (let dash = 0; dash < 40; dash++) {
      const [from, to] = [(dash / 40 + scene.t * 0.12) % 1, Math.min(1, ((dash / 40 + scene.t * 0.12) % 1) + 0.014)];
      if (to > reach) continue;
      const [a, b] = [point(from), point(to)];
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(b.x, b.y);
      g.lineWidth = 3;
      g.lineCap = "round";
      g.strokeStyle = fade(look, 0.85 * alpha);
      g.stroke();
    }
    for (const [from, back] of [[0.32, false], [0.58, true], [0.65, true], [0.72, true]] as const) {
      const k = part(p, from, from + 0.24);
      if (k <= 0 || k >= 1) continue;
      const spot = point(back ? 1 - k : k);
      glow(g, spot, 34, look, alpha);
      g.beginPath();
      shape(g, spot, 7, 4, scene.t * 4);
      g.fillStyle = fade(onPanel, alpha);
      g.fill();
    }
    glow(g, at, size * 3, look, (0.5 + 0.5 * pulse(part(p, 0.5, 0.7))) * alpha);
    g.beginPath();
    shape(g, at, size, 6, scene.t * 0.3);
    g.fillStyle = fade(panel, 0.95 * alpha);
    g.fill();
    g.lineWidth = 3;
    g.strokeStyle = fade(look, alpha);
    g.stroke();
    // Lines like those of a globe.
    for (const wide of [0.2, 0.62]) {
      g.beginPath();
      g.ellipse(at.x, at.y, size * wide, size * 0.62, 0, 0, Math.PI * 2);
      g.lineWidth = 1.8;
      g.stroke();
    }
    tag(g, scene, data.host, { x: at.x, y: at.y + 56 }, { size: 24, anchor: "top", alpha: part(p, 0.12, 0.28) * alpha });
  },
});

/** Two networks shake hands: another one drifts in, and two strands wind around each other between them. */
export const handshake = defineAnimation<"web">({
  id: "graph/handshake",
  handles: "web",
  draw(g, { data, p, out, scene, theme, agent }) {
    const { look, agent: own, panel, mutedOnPanel } = theme.colors;
    const alpha = 1 - out;
    const { x, y, way: side } = outside(scene, agent, 0.3);
    const come = easeOut(part(p, 0, 0.25));
    const at = { x: x + side * 340 * (1 - come), y };
    const stars = Array.from({ length: 11 }, (_, index) => {
      const angle = index * 2.4 + scene.t * 0.35;
      const far = index === 0 ? 0 : 28 + 14 * Math.sqrt(index);
      return { x: at.x + Math.cos(angle) * far, y: at.y + Math.sin(angle) * far * 0.8 };
    });
    for (const [index, star] of stars.entries()) {
      const other = stars[Math.floor(index / 2.2)] as Point;
      g.beginPath();
      g.moveTo(star.x, star.y);
      g.lineTo(other.x, other.y);
      g.lineWidth = 1.6;
      g.strokeStyle = fade(mutedOnPanel, 0.7 * come * alpha);
      g.stroke();
    }
    for (const [index, star] of stars.entries()) {
      const lit = pulse(part(p, 0.4 + (index % 6) * 0.04, 0.7 + (index % 6) * 0.04));
      dot(g, star, (index ? 5 : 12) + 2.5 * lit, fade(mix(mutedOnPanel, look, index ? lit : 1), come * alpha));
      if (!index) dot(g, star, 5, fade(panel, alpha));
    }
    const [dx, dy] = [at.x - agent.x, at.y - agent.y];
    const long = Math.hypot(dx, dy) || 1;
    for (const [strandAt, color, from] of [[0, own, 0.1], [1, look, 0.42]] as const) {
      const reach = easeInOut(part(p, from, from + 0.3));
      if (reach <= 0) continue;
      const point = (k: number): Point => {
        const share = strandAt ? 1 - k : k;
        const wave = Math.sin(share * Math.PI * 6 + scene.t * 5 + strandAt * Math.PI) * 14 * Math.sin(share * Math.PI);
        return { x: agent.x + dx * share - (dy / long) * wave, y: agent.y + dy * share + (dx / long) * wave };
      };
      g.beginPath();
      for (let step = 0; step <= 50 * reach; step++) {
        const spot = point(step / 50);
        step === 0 ? g.moveTo(spot.x, spot.y) : g.lineTo(spot.x, spot.y);
      }
      g.lineWidth = 2.6;
      g.lineCap = "round";
      g.strokeStyle = fade(color, 0.9 * alpha);
      g.stroke();
      const head = point(reach);
      glow(g, head, 40, color, alpha * (1 - part(p, 0.85, 1)));
      dot(g, head, 5, fade("#ffffff", alpha));
    }
    tag(g, scene, data.host, { x: at.x, y: at.y + 84 }, { size: 24, anchor: "top", alpha: part(p, 0.12, 0.28) * alpha });
  },
});

/** The files that were changed until now, or all of them if none was. */
const changedFiles = (scene: Scene): FileState[] => {
  const paths = new Set(scene.steps.flatMap(({ step, start }) => (start > scene.t ? [] : [...(step.action === "edit" ? [step.data.path] : []), ...(step.also ?? []).map(({ path }) => path)])));
  const files = scene.files.filter((file) => file.born > 0.5);
  const own = files.filter((file) => paths.has(file.path));
  return own.length > 0 ? own : files;
};

/** The outline around some points, in order. */
function hull(points: Point[]): Point[] {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const half = (list: Point[]) => {
    const line: Point[] = [];
    for (const point of list) {
      while (line.length > 1) {
        const [a, b] = [line.at(-2), line.at(-1)] as [Point, Point];
        if ((b.x - a.x) * (point.y - a.y) - (b.y - a.y) * (point.x - a.x) > 0) break;
        line.pop();
      }
      line.push(point);
    }
    return line.slice(0, -1);
  };
  return [...half(sorted), ...half(sorted.reverse())];
}

/** What was changed is roped in, pulled together, and sealed as one node. */
export const snapshot = defineAnimation<"commit">({
  id: "graph/snapshot",
  handles: "commit",
  draw(g, { data, p, out, scene, theme, frame }) {
    const { agent: color, panel, good } = theme.colors;
    const alpha = 1 - out;
    const files = changedFiles(scene);
    const center = { x: frame.width / 2, y: Math.max(frame.height * 0.42, scene.inset + 190) };
    const pull = easeInOut(part(p, 0.26, 0.5));
    const points = files.flatMap((file) => {
      const { x, y } = middle(file.view);
      const far = sizeOf(file) + 18;
      return Array.from({ length: 8 }, (_, index) => ({ x: x + Math.cos((index * Math.PI) / 4) * far, y: y + Math.sin((index * Math.PI) / 4) * far }));
    });
    const rope = hull(points).map((point) => ({ x: point.x + (center.x - point.x) * pull * 0.96, y: point.y + (center.y - point.y) * pull * 0.96 }));
    if (rope.length > 2 && pull < 1) {
      g.beginPath();
      for (const [index, point] of rope.entries()) index === 0 ? g.moveTo(point.x, point.y) : g.lineTo(point.x, point.y);
      g.closePath();
      g.fillStyle = fade(color, 0.1 * part(p, 0.12, 0.25) * alpha);
      g.fill();
      g.setLineDash([part(p, 0.02, 0.24) * 7000, 9000]);
      g.lineWidth = 3;
      g.lineJoin = "round";
      g.lineCap = "round";
      g.strokeStyle = fade(color, alpha);
      g.stroke();
      g.setLineDash([]);
    }
    for (const file of files) {
      const from = middle(file.view);
      const k = easeInOut(part(p, 0.24, 0.5));
      if (k <= 0 || k >= 1) continue;
      const at = { x: from.x + (center.x - from.x) * k, y: from.y + (center.y - from.y) * k };
      glow(g, at, 34, good, alpha);
      dot(g, at, 6, fade(good, alpha));
    }
    const seal = pop(part(p, 0.46, 0.62));
    if (seal > 0) {
      const done = part(p, 0.5, 0.9);
      ring(g, center, 46 + 130 * easeOut(done), 6 * (1 - done), fade(color, alpha));
      glow(g, center, 140, color, 0.7 * alpha);
      dot(g, center, 46 * seal, fade(panel, alpha));
      ring(g, center, 46 * seal, 5, fade(color, alpha));
      ring(g, center, 36 * seal, 2, fade(color, 0.6 * alpha));
      tick(g, center, 36, part(p, 0.56, 0.7), fade(color, alpha));
    }
    terminal(g, scene, data.subject, part(p, 0, 0.35), { alpha: alpha, from: "●", mark: color });
  },
  affect: ({ p }) => ({ shake: 5 * part(p, 0.5, 0.52) * (1 - part(p, 0.54, 0.74)) }),
});

/** The history as a graph of its own: a branch leaves the last commit, and comes back in as the next one. */
export const chain = defineAnimation<"commit">({
  id: "graph/chain",
  handles: "commit",
  draw(g, { data, p, out, scene, theme, frame, step }) {
    const { agent: color, good, panel, mutedOnPanel } = theme.colors;
    const alpha = 1 - out;
    const earlier = scene.steps.filter((slot) => slot.step.action === "commit" && slot.step.id !== step.id && slot.start < scene.t).length;
    const show = part(p, 0, 0.14) * alpha;
    const y = Math.max(frame.height * 0.36, scene.inset + 170);
    const gap = frame.width * 0.2;
    const shift = easeInOut(part(p, 0.6, 0.85)) * gap * 0.35;
    const goal = { x: frame.width * 0.62 - shift, y };
    const shade = g.createLinearGradient(0, y - 160, 0, y + 120);
    for (const [stop, strength] of [[0, 0], [0.3, 0.84], [0.72, 0.84], [1, 0]] as const) shade.addColorStop(stop, fade(panel, strength * show));
    g.fillStyle = shade;
    g.fillRect(0, y - 160, frame.width, 280);
    const spot = (back: number): Point => ({ x: goal.x - back * gap, y });
    g.lineWidth = 4;
    g.lineCap = "round";
    g.strokeStyle = fade(mutedOnPanel, show);
    g.beginPath();
    g.moveTo(earlier > 0 ? -20 : spot(1).x, y);
    g.lineTo(spot(1).x, y);
    g.stroke();
    // The straight line, and the branch over it with a node for every changed file.
    const straight = easeInOut(part(p, 0.3, 0.55));
    g.beginPath();
    g.moveTo(spot(1).x, y);
    g.lineTo(spot(1).x + gap * straight, y);
    g.strokeStyle = fade(color, show);
    g.stroke();
    const bough = (k: number): Point => ({ x: spot(1).x + gap * k, y: y - 62 * Math.sin(Math.PI * k) ** 0.7 });
    const grown = easeInOut(part(p, 0.08, 0.52));
    g.beginPath();
    for (let at = 0; at <= 40 * grown; at++) {
      const point = bough(at / 40);
      at === 0 ? g.moveTo(point.x, point.y) : g.lineTo(point.x, point.y);
    }
    g.lineWidth = 3;
    g.strokeStyle = fade(good, show);
    g.stroke();
    const buds = Math.min(6, changedFiles(scene).length);
    for (let bud = 0; bud < buds; bud++) {
      const share = (bud + 1) / (buds + 1);
      dot(g, bough(share), 6 * pop(part(grown, share, share + 0.12)), fade(good, show));
    }
    for (let back = 1; back <= Math.max(1, Math.min(3, earlier)); back++) {
      dot(g, spot(back), 15, fade(panel, show));
      ring(g, spot(back), 13, 4, fade(mutedOnPanel, show));
    }
    const land = part(p, 0.5, 0.64);
    if (land > 0) {
      const done = part(p, 0.54, 0.9);
      glow(g, goal, 100, color, 0.8 * land * alpha);
      ring(g, goal, 24 + 74 * easeOut(done), 5 * (1 - done), fade(color, alpha));
      dot(g, goal, 24 * pop(land), fade(color, alpha));
      tick(g, goal, 20, part(p, 0.58, 0.72), fade(panel, alpha));
    }
    terminal(g, scene, data.subject, part(p, 0, 0.35), { alpha, from: "●", mark: color });
  },
});

/** Where the names of new subagents go: in a row in a wide frame, and below each other in others. */
function posts(scene: Scene, agent: Point, count: number): Point[] {
  const { width, height } = scene.frame;
  const wide = width > height;
  const columns = wide ? Math.min(4, count) : Math.min(2, count);
  const rows = Math.ceil(count / columns);
  const top = clamp(agent.y + 170, scene.inset + 120, safeBottom(scene.frame, 0) - 130 - rows * 130);
  return Array.from({ length: count }, (_, index) => {
    const row = Math.floor(index / columns);
    const own = row === rows - 1 ? count - row * columns : columns;
    return { x: width / 2 + ((index % columns) - (own - 1) / 2) * (wide ? 430 : 490), y: top + row * 130 };
  });
}

/** The agent forks: a link grows to a node for each new one, and it goes there. */
export const fork = defineAnimation<"spawn">({
  id: "graph/fork",
  handles: "spawn",
  draw(g, { data, p, out, scene, theme, agent }) {
    const { colors } = theme;
    const alpha = 1 - out;
    const places = posts(scene, agent, data.agents.length);
    for (const [index, item] of data.agents.entries()) {
      const at = places[index] as Point;
      const color = scene.agents.find(({ id }) => id === item.id)?.color ?? colors.look;
      const from = 0.05 + (index / data.agents.length) * 0.28;
      const k = easeInOut(part(p, from, from + 0.32));
      g.beginPath();
      g.moveTo(agent.x, agent.y);
      g.bezierCurveTo(agent.x, agent.y + 100, at.x, at.y - 110, at.x, at.y);
      g.setLineDash([1500 * k, 3000]);
      g.lineWidth = 3;
      g.lineCap = "round";
      g.strokeStyle = fade(color, k > 0 ? alpha : 0);
      g.stroke();
      g.setLineDash([]);
      const there = part(p, from + 0.26, from + 0.42);
      glow(g, at, 52, color, there * alpha);
      ring(g, at, 13 + 30 * easeOut(there), 3.5 * (1 - there) * (there > 0 ? 1 : 0), fade(color, alpha));
      dot(g, at, 12 * pop(there), fade(colors.panel, alpha));
      ring(g, at, 11 * pop(there), 3.5, fade(color, alpha));
      if (item.name) tag(g, scene, item.name, { x: at.x, y: at.y + 22 }, { size: 22, anchor: "top", alpha: there * alpha });
    }
    ring(g, agent, 22 + 16 * pulse(part(p, 0, 0.3)), 3, fade(colors.agent, alpha * part(p, 0, 0.08)));
  },
});

/** The agent divides like a cell: it stretches, and parts of it come off and drift to their places. */
export const hive = defineAnimation<"spawn">({
  id: "graph/hive",
  handles: "spawn",
  draw(g, { data, p, out, scene, theme, agent }) {
    const { colors } = theme;
    const alpha = 1 - out;
    const places = posts(scene, agent, data.agents.length);
    const swell = pulse(part(p, 0, 0.34));
    glow(g, agent, 80 + 40 * swell, colors.agent, 0.7 * alpha);
    g.beginPath();
    shape(g, agent, 24 + 20 * swell, 6, p * 1.4);
    g.fillStyle = fade(colors.agent, 0.25 * alpha);
    g.fill();
    g.lineWidth = 3;
    g.strokeStyle = fade(colors.agent, alpha);
    g.stroke();
    for (const [index, item] of data.agents.entries()) {
      const goal = places[index] as Point;
      const color = scene.agents.find(({ id }) => id === item.id)?.color ?? colors.look;
      const from = 0.16 + (index / data.agents.length) * 0.12;
      const k = easeOut(part(p, from, from + 0.38));
      if (k <= 0) continue;
      const at = { x: agent.x + (goal.x - agent.x) * k, y: agent.y + (goal.y - agent.y) * k };
      // A neck that gets thinner until it breaks.
      if (k < 0.8) {
        g.beginPath();
        g.moveTo(agent.x, agent.y);
        g.lineTo(at.x, at.y);
        g.lineWidth = 22 * (1 - k / 0.8);
        g.lineCap = "round";
        g.strokeStyle = fade(mix(colors.agent, color, k), 0.75 * alpha);
        g.stroke();
      }
      glow(g, at, 60, color, alpha * 0.7);
      g.beginPath();
      shape(g, at, 18 + 4 * Math.sin(k * 14) * (1 - k), 6, (1 - k) * 4 + scene.t * 0.4);
      g.fillStyle = fade(mix(colors.panel, color, 0.45), alpha);
      g.fill();
      g.lineWidth = 3;
      g.strokeStyle = fade(color, alpha);
      g.stroke();
      dot(g, at, 5, fade("#ffffff", alpha));
      if (item.name) tag(g, scene, item.name, { x: at.x, y: at.y + 28 }, { size: 22, anchor: "top", alpha: part(p, from + 0.2, from + 0.36) * alpha });
    }
  },
});

/** The whole network, once more: light runs through all of it, and what was changed stays lit. */
export const overview = defineAnimation<"end">({
  id: "graph/overview",
  handles: "end",
  draw(g, shot) {
    const { data, p, scene, theme, agent } = shot;
    const { colors } = theme;
    const main = data.ok ? colors.agent : colors.bad;
    const { wires: paths, steps, far } = wave(scene, [closest(scene, agent)]);
    const each = 0.45 / far;
    for (const { wire, step } of paths) {
      const k = part(p, 0.1 + step * each, 0.1 + (step + 1) * each);
      strand(g, wire, 0, k, 3.5, fade(main, 0.45));
      packet(g, wire, k, 9, main);
      if (p > 0.6) packet(g, wire, (scene.t * 0.5 + noise(wire.a.index, wire.b.index)) % 1, 5, main, part(p, 0.6, 0.75) * 0.8);
    }
    for (const file of scene.files) {
      const step = steps.get(file.path);
      if (step === undefined) continue;
      const k = part(p, 0.08 + step * each, 0.26 + step * each);
      const at = middle(file.view);
      const size = sizeOf(file);
      ring(g, at, size * (1 + 0.8 * easeOut(k)), 4 * (1 - k) * (k > 0 ? 1 : 0), main);
      if (file.touch !== "edit") continue;
      const color = data.ok ? colors.good : colors.bad;
      glow(g, at, size * 2.4, color, 0.5 * k);
      ring(g, at, (size + 7) * pop(k), 3, color);
    }
    totals(g, shot);
  },
});

/** The changed files as a constellation: lines join them into one figure, inside rings that turn. */
export const constellation = defineAnimation<"end">({
  id: "graph/constellation",
  handles: "end",
  draw(g, shot) {
    const { data, p, scene, theme, frame } = shot;
    const { colors } = theme;
    const main = data.ok ? colors.agent : colors.bad;
    const files = changedFiles(scene);
    const views = scene.files.map((file) => middle(file.view));
    const center = views.length > 0 ? { x: views.reduce((sum, { x }) => sum + x, 0) / views.length, y: views.reduce((sum, { y }) => sum + y, 0) / views.length } : { x: frame.width / 2, y: frame.height / 2 };
    g.fillStyle = fade(colors.panel, 0.4 * part(p, 0, 0.2));
    g.fillRect(0, 0, frame.width, frame.height);
    for (const [index, share] of [0.3, 0.37, 0.45].entries()) {
      const far = Math.min(frame.width, frame.height * 1.2) * share;
      const k = easeInOut(part(p, 0.08 + index * 0.08, 0.5 + index * 0.08));
      const turn = scene.t * 0.25 * (index % 2 ? -1 : 1);
      g.beginPath();
      g.arc(center.x, center.y, far, turn, turn + Math.PI * 1.94 * k);
      g.lineWidth = index === 1 ? 2.6 : 1.4;
      g.strokeStyle = fade(index === 1 ? main : colors.look, 0.55);
      g.stroke();
      for (let mark = 0; mark < 6 + index * 3; mark++) {
        const angle = (mark / (6 + index * 3)) * Math.PI * 1.94;
        if (mark / (6 + index * 3) < k) dot(g, { x: center.x + Math.cos(turn + angle) * far, y: center.y + Math.sin(turn + angle) * far }, index === 1 ? 4.5 : 3, index === 1 ? main : colors.look);
      }
    }
    // Around the middle, so that the lines make a figure and do not cross.
    const stars = files.map((file) => ({ file, at: middle(file.view) })).sort((a, b) => Math.atan2(a.at.y - center.y, a.at.x - center.x) - Math.atan2(b.at.y - center.y, b.at.x - center.x));
    const color = data.ok ? colors.good : colors.bad;
    for (const [index, { file, at }] of stars.entries()) {
      const next = stars[(index + 1) % stars.length] as (typeof stars)[number];
      const from = 0.16 + (index / stars.length) * 0.42;
      const k = easeInOut(part(p, from, from + 0.14));
      if (stars.length > 1 && k > 0) {
        g.beginPath();
        g.moveTo(at.x, at.y);
        g.lineTo(at.x + (next.at.x - at.x) * k, at.y + (next.at.y - at.y) * k);
        g.lineWidth = 2.8;
        g.lineCap = "round";
        g.strokeStyle = fade(color, 0.85);
        g.stroke();
      }
      const lit = pop(part(p, from - 0.06, from + 0.08));
      glow(g, at, sizeOf(file) * 2.6, color, 0.7 * lit);
      dot(g, at, sizeOf(file) * 0.7 * lit, color);
      dot(g, at, sizeOf(file) * 0.3 * lit, "#ffffff");
    }
    totals(g, shot);
  },
});
