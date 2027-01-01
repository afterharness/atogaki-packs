import { clamp, defineAnimation, easeInOut, easeOut, fade, glow, middle, mix, part, pulse, ring, rounded, shortName, terminal, wrap, write, type Brush, type Point, type Shot } from "@atogaki/stage";
import { folded, label, noise, origin, pop } from "./kit.js";
import { closest, dot, packet, sizeOf, strand, wave, way, wiresOf } from "./wires.js";

/** The prompts, and how an agent finds its way: reading and searching. */

/** Size and place of the text of a prompt. The first one has the frame to itself, and later ones leave the work in view. */
function sheet({ data, age, scene, frame }: Shot<"prompt">, roomy: number) {
  const first = scene.t - age < 0.01;
  const size = Math.max(24, (first ? (data.text.length < 90 ? 38 : data.text.length < 170 ? 34 : 29) : 25) * (frame.width < frame.height ? 0.9 : Math.min(1, frame.width / 1500)));
  const wide = frame.width * (first ? (frame.width > frame.height ? 0.6 : 0.8) : 0.56);
  const lines = wrap(data.text, Math.floor((wide - size * 2.6) / (size * roomy)));
  return { first, size, wide, lines, x: (frame.width - wide) / 2 };
}

/** Draws what follows smaller and closer to where it goes, as far as it is folded up. */
function shrink(g: Brush, from: Point, to: Point, fold: number): void {
  if (fold <= 0) return;
  const size = 1 - 0.94 * fold;
  g.translate(from.x + (to.x - from.x) * fold, from.y + (to.y - from.y) * fold);
  g.scale(size, size);
  g.translate(-from.x, -from.y);
}

/** The light that a prompt folds up into, which stays until the first node is there. */
function collapse(g: Brush, from: Point, to: Point, fold: number, alpha: number, color: string): void {
  const at = { x: from.x + (to.x - from.x) * fold, y: from.y + (to.y - from.y) * fold };
  glow(g, at, 40 + 50 * pulse(fold), color, part(fold, 0.3, 0.8) * alpha * (fold < 1 ? 1 : 0));
  dot(g, at, 6 * part(fold, 0.5, 0.9) * (fold < 1 ? 1 : 0), fade(color, alpha));
}

/**
 * The prompt as a node of its own. The first one has the frame to itself, and
 * then folds up into the point that the network grows from. Later ones send
 * links into what is there.
 */
export const query = defineAnimation<"prompt">({
  id: "graph/query",
  handles: "prompt",
  abstract: false,
  draw(g, shot) {
    const { data, p, out, scene, theme, frame, agent } = shot;
    const { colors } = theme;
    const { first, size, wide, lines, x } = sheet(shot, 0.602);
    const row = size * 1.55;
    const head = data.commit ? row : 0;
    const high = lines.length * row + size * 1.8 + head;
    const y = first ? frame.safe.y + (frame.safe.h - high) / 2 : Math.max(46, scene.inset);
    const fold = first ? folded(p) : 0;
    if (fold > 0) collapse(g, { x: frame.width / 2, y: y + high / 2 }, origin(scene, agent), fold, 1 - out, colors.agent);
    if (fold >= 1) return;
    const alpha = (first ? 1 - part(fold, 0.55, 1) : part(p, 0, 0.12)) * (1 - out);
    g.globalAlpha = alpha;
    shrink(g, { x: frame.width / 2, y: y + high / 2 }, origin(scene, agent), fold);
    const files = first ? [] : scene.files.filter((file) => file.born > 0.5).sort((a, b) => a.index - b.index).slice(0, 8);
    for (const [index, file] of files.entries()) {
      const to = middle(file.view);
      const isBeside = to.x < x - 60 || to.x > x + wide + 60;
      // A file behind the card would have its link come out for nothing.
      if (!isBeside && to.y > y - 30 && to.y < y + high + 30) continue;
      const side = isBeside ? Math.sign(to.x - x - wide / 2) : 0;
      const down = isBeside ? 0 : Math.sign(to.y - y - high / 2);
      const from = isBeside
        ? { x: side < 0 ? x : x + wide, y: clamp(to.y, y + 30, y + high - 30) }
        : { x: clamp(to.x + (index % 2 ? 40 : -40), x + 40, x + wide - 40), y: down < 0 ? y : y + high };
      const k = easeInOut(part(p, 0.3 + index * 0.03, 0.72 + index * 0.03));
      const pull = Math.min(110, Math.hypot(to.x - from.x, to.y - from.y) * 0.5);
      g.beginPath();
      g.moveTo(from.x, from.y);
      g.bezierCurveTo(from.x + side * pull, from.y + down * pull, to.x - side * pull, to.y - down * pull, to.x, to.y);
      g.setLineDash([1600 * k, 4000]);
      g.lineWidth = 2;
      g.strokeStyle = fade(colors.agent, 0.7);
      g.stroke();
      g.setLineDash([]);
      dot(g, from, 6, colors.agent);
      if (k > 0.75) ring(g, to, sizeOf(file) * (1 + 0.8 * part(k, 0.75, 1)), 3 * (1 - part(k, 0.75, 1)) + 1.5, colors.agent);
    }
    const box = { x, y, w: wide, h: high };
    g.fillStyle = fade(colors.panel, 0.95);
    rounded(g, box, 20);
    g.fill();
    g.lineWidth = 2.5;
    g.strokeStyle = colors.agent;
    g.stroke();
    if (data.commit) write(g, scene, data.commit, x + size * 1.3, y + size * 0.9 + row / 2, { size: Math.max(20, size * 0.8), color: colors.agent, weight: 800 });
    let typed = Math.round(lines.join("").length * clamp(0.2 + part(p, 0, 0.46)));
    for (const [index, line] of lines.entries()) {
      const at = y + size * 0.9 + head + (index + 0.5) * row;
      const shown = line.slice(0, Math.max(0, typed));
      write(g, scene, shown, x + size * 1.3, at, { size, color: colors.onPanel });
      if (typed > 0 && typed < line.length) {
        g.fillStyle = colors.agent;
        g.fillRect(x + size * 1.35 + shown.length * size * 0.602, at - size * 0.5, size * 0.5, size);
      }
      typed -= line.length;
    }
  },
});

/** The prompt cut into tokens: every word is a node, and a spark links one to the next. */
export const tokens = defineAnimation<"prompt">({
  id: "graph/tokens",
  handles: "prompt",
  abstract: false,
  draw(g, shot) {
    const { data, p, out, scene, theme, frame, agent } = shot;
    const { colors } = theme;
    const { first, size, wide, lines, x } = sheet(shot, 0.8);
    const row = size * 2.15;
    const all = data.commit ? [data.commit, ...lines] : lines;
    const high = all.length * row;
    const y = first ? frame.safe.y + (frame.safe.h - high) / 2 : Math.max(46, scene.inset);
    const fold = first ? folded(p) : 0;
    if (fold > 0) collapse(g, { x: frame.width / 2, y: y + high / 2 }, origin(scene, agent), fold, 1 - out, colors.agent);
    if (fold >= 1) return;
    const alpha = (first ? 1 - part(fold, 0.55, 1) : part(p, 0, 0.12)) * (1 - out);
    g.globalAlpha = alpha;
    shrink(g, { x: frame.width / 2, y: y + high / 2 }, origin(scene, agent), fold);
    g.fillStyle = fade(colors.panel, 0.9);
    if (!first) {
      rounded(g, { x, y: y - 10, w: wide, h: high + 20 }, 22);
      g.fill();
    }
    const char = size * 0.602;
    const chips = all.flatMap((line, index) => {
      const words = line.split(" ").filter(Boolean);
      const width = words.reduce((sum, word) => sum + word.length * char + size * 0.7, 0) + (words.length - 1) * size * 0.5;
      let at = (frame.width - width) / 2;
      return words.map((word) => {
        const box = { x: at, y: y + index * row + row * 0.13, w: word.length * char + size * 0.7, h: row * 0.74 };
        at += box.w + size * 0.5;
        return { word, box, head: data.commit !== undefined && index === 0 };
      });
    });
    // Some of it is there at once, as the first frame is the cover.
    const reached = chips.length * clamp((first ? 0.25 : 0) + part(p, 0, 0.46));
    for (const [index, { box }] of chips.entries()) {
      const next = chips[index + 1]?.box;
      const k = clamp(reached - index - 0.5);
      if (!next || k <= 0) continue;
      const [from, to] = [middle(box), middle(next)];
      const same = Math.abs(from.y - to.y) < 1;
      g.beginPath();
      if (same) {
        g.moveTo(box.x + box.w, from.y);
        g.lineTo(box.x + box.w + (next.x - box.x - box.w) * k, from.y);
      } else {
        g.moveTo(from.x, box.y + box.h);
        g.lineTo(from.x + (to.x - from.x) * k, box.y + box.h + (next.y - box.y - box.h) * k);
      }
      g.lineWidth = 2;
      g.strokeStyle = fade(colors.agent, 0.6);
      g.stroke();
    }
    for (const [index, { word, box, head }] of chips.entries()) {
      const k = clamp(reached - index);
      if (k <= 0) continue;
      const hot = 1 - part(reached - index, 1, 3.5);
      const grow = 1 + 0.06 * hot * k;
      if (hot > 0) glow(g, middle(box), box.w * 0.6 + 16, colors.agent, 0.45 * hot);
      const own = head ? colors.agent : (colors.files[word.length % colors.files.length] as string);
      g.globalAlpha = alpha * k;
      rounded(g, { x: box.x - (box.w * (grow - 1)) / 2, y: box.y - (box.h * (grow - 1)) / 2, w: box.w * grow, h: box.h * grow }, size * 0.5);
      g.fillStyle = colors.panel;
      g.fill();
      g.lineWidth = 2;
      g.strokeStyle = mix(own, colors.agent, hot);
      g.stroke();
      write(g, scene, word, box.x + size * 0.35, box.y + box.h / 2 + 1, { size, color: head ? colors.agent : colors.onPanel, weight: head ? 800 : 500 });
      g.globalAlpha = alpha;
    }
  },
});

/** Reading a file lights up what it is linked to: light runs out from it, and its neighbors answer. */
export const visit = defineAnimation<"read">({
  id: "graph/visit",
  handles: "read",
  draw(g, { visits, scene, theme, out }) {
    const { look, onPanel } = theme.colors;
    for (const { file, p } of visits) {
      const alpha = (1 - part(p, 1.3, 2)) * (1 - out);
      if (p <= 0.2 || alpha <= 0) continue;
      const at = middle(file.view);
      const size = sizeOf(file);
      const k = part(p, 0.3, 0.95);
      for (const link of wiresOf(scene, file)) {
        strand(g, link, k * 0.7, k, 7, fade(look, 0.85 * alpha));
        strand(g, link, 0, k, 3, fade(look, 0.6 * alpha));
        const answer = part(p, 0.8, 1.25);
        ring(g, link.to, sizeOf(link.b) * (1 + 0.5 * easeOut(answer)), 3 * pulse(answer), fade(look, alpha));
      }
      for (const late of [0, 0.18]) {
        const wide = easeOut(part(p, 0.24 + late, 0.8 + late));
        ring(g, at, size * (1 + 1.2 * wide), 5 * (1 - wide), fade(look, alpha));
      }
      ring(g, at, size + 6, 2.5, fade(onPanel, alpha * part(p, 0.24, 0.4)));
      label(g, scene, shortName(file.path), file, alpha * part(p, 0.2, 0.42));
    }
  },
});

/** The node opens like a flower: its symbols fan out on stems, as an index of what is in it. */
export const unfold = defineAnimation<"read">({
  id: "graph/unfold",
  handles: "read",
  draw(g, { visits, scene, theme, out }) {
    const { colors } = theme;
    for (const { file, p } of visits) {
      const open = pop(part(p, 0.2, 0.6)) * (1 - easeInOut(part(p, 1, 1.45)));
      const alpha = 1 - out;
      if (open <= 0.01 || alpha <= 0) continue;
      const at = middle(file.view);
      const size = sizeOf(file);
      const own = colors.files[file.group % colors.files.length] as string;
      const count = clamp(Math.round(file.lines / 14), 7, 20);
      const far = size + clamp(size * 0.9, 24, 48) * open;
      glow(g, at, far * 1.4, colors.look, 0.35 * open * alpha);
      for (let index = 0; index < count; index++) {
        const angle = (index / count) * Math.PI * 2 - Math.PI / 2 + (1 - open) * 1.5;
        const reach = far + (index % 2 ? 0 : 9 * open);
        const tip = { x: at.x + Math.cos(angle) * reach, y: at.y + Math.sin(angle) * reach };
        g.beginPath();
        g.moveTo(at.x + Math.cos(angle) * size, at.y + Math.sin(angle) * size);
        g.lineTo(tip.x, tip.y);
        g.lineWidth = 1.8;
        g.strokeStyle = fade(colors.look, 0.6 * alpha);
        g.stroke();
        // One after another they are looked at.
        const lit = pulse(part(p, 0.4 + (index / count) * 0.4, 0.55 + (index / count) * 0.4));
        dot(g, tip, 3.2 + 2.6 * lit, fade(mix(index % 2 ? colors.look : own, "#ffffff", lit), alpha));
      }
      label(g, scene, shortName(file.path), file, Math.min(part(p, 0.2, 0.45), 1 - part(p, 1.2, 1.7)) * alpha);
    }
  },
});

/** Everything that is linked to a file reports to it: packets come in from all sides, and its rim closes. */
export const gather = defineAnimation<"read">({
  id: "graph/gather",
  handles: "read",
  draw(g, { visits, scene, theme, out }) {
    const { look, onPanel } = theme.colors;
    for (const { file, p } of visits) {
      const alpha = (1 - part(p, 1.2, 1.9)) * (1 - out);
      if (p <= 0.1 || alpha <= 0) continue;
      const at = middle(file.view);
      const size = sizeOf(file);
      for (const [index, link] of wiresOf(scene, file).entries()) {
        strand(g, link, 0, 1, 2.5, fade(look, 0.45 * alpha * part(p, 0.1, 0.3)));
        for (const late of [0, 0.22, 0.44]) packet(g, link, 1 - easeInOut(part(p, 0.15 + late + index * 0.03, 0.62 + late + index * 0.03)), 7, look, alpha);
      }
      const closed = easeOut(part(p, 0.25, 0.9));
      g.lineCap = "round";
      for (const side of [0, 1, 2]) {
        const from = side * ((Math.PI * 2) / 3) + p * 1.6;
        g.beginPath();
        g.arc(at.x, at.y, size + 26 - 18 * closed, from, from + ((Math.PI * 2) / 3) * (0.25 + 0.75 * closed));
        g.lineWidth = 3.5;
        g.strokeStyle = fade(mix(look, onPanel, pulse(part(p, 0.8, 1.2))), alpha);
        g.stroke();
      }
      glow(g, at, size * 2.4, look, 0.7 * pulse(part(p, 0.7, 1.3)) * alpha);
      label(g, scene, shortName(file.path), file, alpha * part(p, 0.2, 0.42));
    }
  },
});

/** What was looked for, with the number of matches when there is one. */
function asked(g: Brush, { data, p, out, scene, theme }: Shot<"search">): void {
  const found = data.hits !== null && p > 0.6 ? [{ text: `${data.hits} ${data.hits === 1 ? "match" : "matches"}`, color: theme.colors.look }] : [];
  terminal(g, scene, data.query, part(p, 0, 0.35), { from: "/", mark: theme.colors.look, lines: found, alpha: 1 - out });
}

/** Crosshairs that close in on a match. */
function target(g: Brush, at: Point, size: number, k: number, color: string): void {
  if (k <= 0) return;
  const far = size + 9 + 34 * (1 - easeOut(k));
  ring(g, at, far, 3.5, color);
  g.beginPath();
  for (let side = 0; side < 4; side++) {
    const angle = (side * Math.PI) / 2 + (1 - k);
    g.moveTo(at.x + Math.cos(angle) * (far - 6), at.y + Math.sin(angle) * (far - 6));
    g.lineTo(at.x + Math.cos(angle) * (far + 10), at.y + Math.sin(angle) * (far + 10));
  }
  g.lineWidth = 3.5;
  g.lineCap = "round";
  g.strokeStyle = color;
  g.stroke();
}

/** The search runs through the whole network as a wave, link by link, and stays where it finds something. */
export const ripple = defineAnimation<"search">({
  id: "graph/ripple",
  handles: "search",
  draw(g, shot) {
    const { visits, p, out, scene, theme, agent } = shot;
    const { look } = theme.colors;
    const alpha = 1 - out;
    const start = closest(scene, agent);
    const { wires: paths, steps, far } = wave(scene, [start]);
    const each = 0.62 / far;
    for (const { wire, step } of paths) {
      const k = part(p, 0.08 + step * each, 0.08 + (step + 1) * each);
      const cool = 1 - part(p, 0.12 + (step + 1) * each, 0.5 + (step + 1) * each);
      strand(g, wire, 0, k, 3 + 3 * cool, fade(look, (0.2 + 0.7 * cool) * alpha));
      if (k > 0 && k < 1) packet(g, wire, k, 7, look, alpha);
    }
    for (const file of scene.files) {
      const step = steps.get(file.path);
      if (step === undefined) continue;
      const k = part(p, 0.06 + step * each, 0.36 + step * each);
      ring(g, middle(file.view), sizeOf(file) * (1 + 0.7 * easeOut(k)), 3.5 * (1 - k) * (k > 0 ? 1 : 0), fade(look, alpha));
    }
    for (const { file, p: own } of visits) {
      target(g, middle(file.view), sizeOf(file), part(own, 0, 0.5) * alpha, fade(look, alpha));
      label(g, scene, shortName(file.path), file, part(own, 0, 0.4) * alpha);
    }
    asked(g, shot);
  },
});

/** The search sends out scouts, each on the shortest way to a match. Without any they try a few files in vain. */
export const routes = defineAnimation<"search">({
  id: "graph/routes",
  handles: "search",
  draw(g, shot) {
    const { visits, p, out, scene, theme, agent } = shot;
    const { look, mutedOnPanel } = theme.colors;
    const alpha = 1 - out;
    const start = closest(scene, agent);
    if (start) {
      const hits = visits.map(({ file }) => file);
      const others = scene.files.filter((file) => file !== start && file.born > 0.5 && !hits.includes(file)).sort((a, b) => noise(a.index, 3) - noise(b.index, 3));
      const goals = [...hits.map((file) => ({ file, hit: true })), ...others.slice(0, Math.max(2, 7 - hits.length)).map((file) => ({ file, hit: false }))];
      for (const [index, { file, hit }] of goals.entries()) {
        const path = way(scene, start, file);
        const k = easeInOut(part(p, 0.06 + index * 0.02, 0.56 + index * 0.02)) * path.length;
        const color = hit ? look : mutedOnPanel;
        const left = hit ? alpha : alpha * (1 - part(p, 0.62, 0.8));
        for (const [nth, wire] of path.entries()) {
          strand(g, wire, 0, clamp(k - nth), hit ? 6 : 3, fade(color, (hit ? 0.8 : 0.5) * left));
          if (k > nth && k < nth + 1) packet(g, wire, k - nth, hit ? 9 : 6, color, left);
        }
        if (!hit) {
          const missed = part(p, 0.56, 0.78);
          const at = middle(file.view);
          const arm = sizeOf(file) * 0.55 * pulse(missed);
          g.beginPath();
          g.moveTo(at.x - arm, at.y - arm);
          g.lineTo(at.x + arm, at.y + arm);
          g.moveTo(at.x + arm, at.y - arm);
          g.lineTo(at.x - arm, at.y + arm);
          g.lineWidth = 3.5;
          g.lineCap = "round";
          g.strokeStyle = fade(color, alpha);
          if (arm > 0) g.stroke();
        }
      }
      ring(g, middle(start.view), sizeOf(start) + 9, 3, fade(look, alpha * part(p, 0, 0.1)));
    }
    for (const { file } of visits) {
      const k = part(p, 0.52, 0.68);
      target(g, middle(file.view), sizeOf(file), k * alpha, fade(look, alpha));
      glow(g, middle(file.view), sizeOf(file) * 2.6, look, k * alpha * 0.6);
      label(g, scene, shortName(file.path), file, k * alpha);
    }
    asked(g, shot);
  },
});
