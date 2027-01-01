import { besideFile, clamp, codeBeside, defineAnimation, diff, easeInOut, easeOut, fade, glow, middle, mix, panel, part, pulse, ring, roomySide, type Brush, type FileState, type Point, type Scene, type Shot } from "@atogaki/stage";
import { label, noise, pop, summary } from "./kit.js";
import { dot, on, packet, shape, sizeOf, strand, wave, wiresOf } from "./wires.js";

/** Edits: what an agent builds grows out of the network. */

/** The direction in which there is room next to a node: away from the code. */
function open(scene: Scene, file: FileState): number {
  if (scene.frame.width <= scene.frame.height) return -Math.PI / 2;
  return roomySide(scene, file) > 0 ? Math.PI : 0;
}

/** The code beside the node, or its name if there is no code to read. */
function finish(g: Brush, shot: Shot<"edit">, file: FileState): void {
  if (!codeBeside(g, shot)) label(g, shot.scene, summary(file.path, shot.data), file, part(shot.p, 0.05, 0.2) * (1 - shot.out));
}

/** New lines are shoots: they grow out of the node, branch, and carry a bud each. Removed ones fall off. */
export const sprout = defineAnimation<"edit">({
  id: "graph/sprout",
  handles: "edit",
  draw(g, shot) {
    const { visits, data, p, out, scene, theme } = shot;
    const file = visits[0]?.file;
    if (!file) return;
    const { good, bad, agent } = theme.colors;
    const at = middle(file.view);
    const size = sizeOf(file);
    const aim = open(scene, file);
    const alpha = 1 - out;
    const count = clamp(Math.round(2 * Math.sqrt(data.added)), 3, 15);
    const spread = scene.abstract ? Math.PI * 2 : Math.PI * 1.15;
    for (let index = 0; index < count; index++) {
      const from = 0.1 + (index / count) * 0.55;
      const k = easeOut(part(p, from, from + 0.22));
      if (k <= 0) continue;
      const angle = aim + ((index + 0.5) / count - 0.5) * spread;
      const long = (46 + 58 * noise(file.index + 2, index)) * k;
      const sway = Math.sin(scene.t * 2 + index) * 3 * k;
      const point = (far: number, turn = 0): Point => ({ x: at.x + Math.cos(angle + turn) * (size + far), y: at.y + Math.sin(angle + turn) * (size + far) + sway });
      const tip = point(long, 0.12);
      const bow = point(long * 0.55, -0.16);
      g.beginPath();
      g.moveTo(at.x + Math.cos(angle) * size, at.y + Math.sin(angle) * size);
      g.quadraticCurveTo(bow.x, bow.y, tip.x, tip.y);
      g.lineWidth = 2.4;
      g.lineCap = "round";
      g.strokeStyle = fade(good, 0.8 * alpha);
      g.stroke();
      for (const side of [-1, 1]) {
        const leaf = part(p, from + 0.14, from + 0.3);
        if (leaf <= 0) continue;
        const end = { x: tip.x + Math.cos(angle + side * 0.8) * 17 * leaf, y: tip.y + Math.sin(angle + side * 0.8) * 17 * leaf };
        g.beginPath();
        g.moveTo(tip.x, tip.y);
        g.lineTo(end.x, end.y);
        g.lineWidth = 1.8;
        g.stroke();
        dot(g, end, 3.2 * pop(leaf), fade(good, alpha));
      }
      const fresh = 1 - part(p, from + 0.2, from + 0.4);
      dot(g, tip, 5 * pop(k), fade(mix(good, "#ffffff", fresh), alpha));
      if (fresh > 0) glow(g, tip, 26, agent, 0.8 * fresh * alpha);
    }
    for (let index = 0; index < clamp(Math.round(Math.sqrt(data.removed) * 1.5), data.removed ? 1 : 0, 9); index++) {
      const fall = part(p, 0.05 + index * 0.05, 0.6 + index * 0.05);
      const angle = aim + (noise(index, 5) - 0.5) * 2;
      const spot = { x: at.x + Math.cos(angle) * (size + 9 + 34 * fall), y: at.y + Math.sin(angle) * (size + 9) + 130 * fall * fall };
      if (fall > 0) dot(g, spot, 4.5 * (1 - fall), fade(bad, alpha));
    }
    ring(g, at, size + 5, 3, fade(good, alpha));
    finish(g, shot, file);
  },
});

/** Links of the file come off, swing around, and are plugged in anew, one after another. */
export const rewire = defineAnimation<"edit">({
  id: "graph/rewire",
  handles: "edit",
  draw(g, shot) {
    const { visits, p, out, scene, theme } = shot;
    const file = visits[0]?.file;
    if (!file) return;
    const { good, bad, agent } = theme.colors;
    const at = middle(file.view);
    const size = sizeOf(file);
    const alpha = 1 - out;
    const links = wiresOf(scene, file).slice(0, 9);
    for (const [index, link] of links.entries()) {
      const from = 0.06 + (index / links.length) * 0.42;
      const loose = part(p, from, from + 0.12);
      const back = easeInOut(part(p, from + 0.16, from + 0.34));
      if (loose <= 0) continue;
      const near = on(link, clamp((size + 6) / (Math.hypot(link.to.x - at.x, link.to.y - at.y) || 1)));
      const angle = Math.atan2(near.y - at.y, near.x - at.x);
      const swing = Math.sin(loose * Math.PI * 0.5) * (1 - back) * (index % 2 ? 1.1 : -1.1);
      const far = size + 6 + 40 * pulse(part(p, from, from + 0.34));
      const plug = { x: at.x + Math.cos(angle + swing) * far, y: at.y + Math.sin(angle + swing) * far };
      const color = mix(bad, good, back);
      g.beginPath();
      g.moveTo(link.to.x, link.to.y);
      g.quadraticCurveTo(link.bow.x, link.bow.y, plug.x, plug.y);
      g.lineWidth = 2.6;
      g.lineCap = "round";
      g.strokeStyle = fade(color, 0.85 * alpha);
      g.stroke();
      dot(g, plug, 5, fade(color, alpha));
      const click = part(p, from + 0.33, from + 0.5);
      if (click > 0 && click < 1) {
        glow(g, plug, 42, agent, (1 - click) * alpha);
        ring(g, plug, 7 + 22 * easeOut(click), 3 * (1 - click), fade(agent, alpha));
      }
      if (back >= 1) packet(g, link, (scene.t * 1.1 + index * 0.31) % 1, 6, good, alpha * (1 - part(p, 0.86, 1)));
    }
    g.beginPath();
    shape(g, at, size + 9, 6, easeInOut(part(p, 0.05, 0.8)) * Math.PI);
    g.lineWidth = 2.6;
    g.strokeStyle = fade(good, alpha * part(p, 0, 0.1));
    g.stroke();
    finish(g, shot, file);
  },
});

/** The node opens into its code: a line runs from it to every row as it is written. */
export const readout = defineAnimation<"edit">({
  id: "graph/readout",
  handles: "edit",
  abstract: false,
  needs: ["lines"],
  draw(g, { visits, data, p, out, scene, theme, frame }) {
    const file = visits[0]?.file;
    if (!file) return;
    const { good, bad, mutedOnPanel, agent } = theme.colors;
    const alpha = 1 - out;
    const at = middle(file.view);
    const size = sizeOf(file);
    const title = summary(file.path, data);
    const fit = panel(scene, data.lines, { title });
    const place = besideFile(scene, file, fit, 130);
    const show = part(p, 0.04, 0.16);
    const box = show > 0 ? diff(g, scene, data.lines, place, part(p, 0.14, 0.82), { alpha: show * alpha, title }) : undefined;
    ring(g, at, size + 7, 3, fade(agent, alpha));
    glow(g, at, size * 2.4, agent, 0.4 * alpha);
    if (!box) return;
    const wide = frame.width > frame.height;
    const right = at.x < box.x + box.w / 2;
    const rows = Math.min(fit.visible, 9);
    for (let row = 0; row < rows; row++) {
      const share = (row + 0.5) / rows;
      const k = easeOut(part(p, 0.08 + share * 0.5, 0.24 + share * 0.5));
      if (k <= 0) continue;
      const line = fit.rows[row];
      const color = line?.op === "+" ? good : line?.op === "-" ? bad : mutedOnPanel;
      const end = wide ? { x: right ? box.x : box.x + box.w, y: box.y + fit.head + (box.h - fit.head) * share } : { x: box.x + box.w * share, y: box.y };
      const angle = Math.atan2(end.y - at.y, end.x - at.x);
      const start = { x: at.x + Math.cos(angle) * (size + 7), y: at.y + Math.sin(angle) * (size + 7) };
      const bow = wide ? { x: (start.x + end.x) / 2, y: end.y } : { x: end.x, y: (start.y + end.y) / 2 };
      g.beginPath();
      g.moveTo(start.x, start.y);
      g.quadraticCurveTo(bow.x, bow.y, end.x, end.y);
      g.setLineDash([700 * k, 2000]);
      g.lineWidth = 1.6;
      g.strokeStyle = fade(color, 0.6 * alpha);
      g.stroke();
      g.setLineDash([]);
      if (k >= 1) dot(g, end, 3.5, fade(color, alpha));
    }
    g.lineWidth = 2;
    g.strokeStyle = fade(agent, show * alpha);
    g.beginPath();
    g.roundRect(box.x, box.y, box.w, box.h, 10);
    g.stroke();
  },
});

/** The turning point: all of the network goes dark but this node, and every link in it feeds the change. */
export const keystone = defineAnimation<"edit">({
  id: "graph/keystone",
  handles: "edit",
  abstract: false,
  spotlight: true,
  needs: ["lines"],
  draw(g, { visits, data, p, out, scene, theme, frame }) {
    const file = visits[0]?.file;
    if (!file) return;
    const { colors } = theme;
    const alpha = 1 - out;
    const at = middle(file.view);
    const size = sizeOf(file);
    g.fillStyle = fade(colors.panel, 0.55 * part(p, 0, 0.14) * alpha);
    g.fillRect(0, 0, frame.width, frame.height);
    const { wires: paths, far } = wave(scene, [file]);
    for (const { wire, step } of paths) {
      // From the edge of the network inwards.
      const from = 0.05 + ((far - step - 1) / far) * 0.22;
      const k = part(p, from, from + 0.1);
      strand(g, wire, 1 - k, 1, 5, fade(colors.agent, (0.75 - 0.4 * part(p, 0.4, 0.6)) * alpha));
      if (step === 0) packet(g, wire, 1 - ((scene.t * 1.2 + wire.b.index * 0.29) % 1), 7, colors.agent, alpha * part(p, 0.25, 0.35));
    }
    glow(g, at, size * 3.4, colors.agent, alpha * (0.35 + 0.4 * part(p, 0.2, 0.34)));
    for (let circle = 0; circle < 3; circle++) {
      const far = size + 10 + circle * 11;
      const turn = scene.t * (circle % 2 ? -1.3 : 1) * (1 + circle * 0.3);
      g.beginPath();
      g.arc(at.x, at.y, far * pop(part(p, 0.04 + circle * 0.05, 0.24 + circle * 0.05)), turn, turn + Math.PI * (1.7 - circle * 0.35));
      g.lineWidth = 3.6 - circle;
      g.lineCap = "round";
      g.strokeStyle = fade(circle === 1 ? colors.good : colors.agent, alpha);
      g.stroke();
    }
    const style = { wide: frame.width * (frame.width > frame.height ? 0.42 : 0.82), high: frame.safe.h * (frame.width < frame.height ? 0.44 : 0.6), least: 24, most: 34, title: summary(file.path, data) };
    const show = easeOut(part(p, 0.1, 0.24));
    if (show <= 0) return;
    const wide = frame.width > frame.height;
    const { w, h } = panel(scene, data.lines, style);
    const place = scene.board || !wide ? besideFile(scene, file, { w, h }) : { x: roomySide(scene, file) > 0 ? frame.width - 90 - w : 90, y: (frame.height - h) / 2 };
    const box = diff(g, scene, data.lines, place, part(p, 0.2, 0.76), { ...style, alpha: show * alpha });
    g.beginPath();
    g.roundRect(box.x - 8, box.y - 8, box.w + 16, box.h + 16, 14);
    g.lineWidth = 2.5;
    g.strokeStyle = fade(colors.agent, show * alpha);
    g.stroke();
    for (const [x, y] of [[box.x - 8, box.y - 8], [box.x + box.w + 8, box.y - 8], [box.x - 8, box.y + box.h + 8], [box.x + box.w + 8, box.y + box.h + 8]] as const) dot(g, { x, y }, 6 * show, fade(colors.agent, alpha));
  },
  affect: ({ p }) => ({ dark: 0.35 * part(p, 0, 0.14) * (1 - part(p, 0.8, 1)) }),
});

/** Cells are added around the node, ring by ring, until it sits in a lattice of its own. */
export const lattice = defineAnimation<"edit">({
  id: "graph/lattice",
  handles: "edit",
  draw(g, shot) {
    const { visits, data, p, out, scene, theme } = shot;
    const file = visits[0]?.file;
    if (!file) return;
    const { good, agent } = theme.colors;
    const at = middle(file.view);
    const size = sizeOf(file);
    const alpha = 1 - out;
    const cell = clamp(size * 0.4, 9, 17);
    const step = cell * 1.78;
    const count = clamp(Math.round(3.4 * Math.sqrt(data.added + data.removed)), 9, 54);
    const cells: Point[] = [];
    for (let row = -9; row <= 9; row++) {
      for (let column = -9; column <= 9; column++) {
        const spot = { x: (column + (row % 2 ? 0.5 : 0)) * step, y: row * step * 0.866 };
        if (Math.hypot(spot.x, spot.y) > size + cell * 1.1) cells.push(spot);
      }
    }
    cells.sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y) || Math.atan2(a.y, a.x) - Math.atan2(b.y, b.x));
    for (const [index, spot] of cells.slice(0, count).entries()) {
      const from = 0.08 + (index / count) * 0.62;
      const k = part(p, from, from + 0.12);
      if (k <= 0) continue;
      const fresh = 1 - part(p, from + 0.08, from + 0.3);
      const place = { x: at.x + spot.x * (1.5 - 0.5 * easeOut(k)), y: at.y + spot.y * (1.5 - 0.5 * easeOut(k)) };
      g.beginPath();
      shape(g, place, cell * pop(k), 6);
      g.fillStyle = fade(mix(good, "#ffffff", 0.6 * fresh), (0.16 + 0.5 * fresh) * alpha);
      g.fill();
      g.lineWidth = 1.6;
      g.strokeStyle = fade(mix(good, agent, fresh), 0.8 * alpha);
      g.stroke();
      if (noise(index, file.index) > 0.55) dot(g, place, 2.4 * k, fade(good, alpha));
    }
    glow(g, at, size * 2.6, good, (0.2 + 0.5 * pulse(part(p, 0.7, 0.95))) * alpha);
    finish(g, shot, file);
  },
});

/** Light from all over the network flows into the node, which swells with every packet. */
export const converge = defineAnimation<"edit">({
  id: "graph/converge",
  handles: "edit",
  draw(g, shot) {
    const { visits, p, out, scene, theme } = shot;
    const file = visits[0]?.file;
    if (!file) return;
    const { good, agent, look } = theme.colors;
    const at = middle(file.view);
    const size = sizeOf(file);
    const alpha = 1 - out;
    const { wires: paths } = wave(scene, [file]);
    const busy = part(p, 0.04, 0.14) * (1 - part(p, 0.78, 0.9));
    for (const [index, { wire, step }] of paths.entries()) {
      if (step > 2) continue;
      strand(g, wire, 0, 1, 4 - step, fade(good, 0.4 * busy * alpha));
      for (const late of [0, 0.5]) packet(g, wire, 1 - ((scene.t * 1.25 + late + noise(index, 9)) % 1), 7 - step, step ? look : agent, busy * alpha);
    }
    for (let circle = 0; circle < 4; circle++) {
      const k = (scene.t * 0.9 + circle / 4) % 1;
      ring(g, at, size + 64 * (1 - k), 2.6 * k, fade(good, k * busy * alpha));
    }
    const done = part(p, 0.8, 1);
    ring(g, at, size + 6 + 48 * easeOut(done), 5 * (1 - done), fade(agent, done > 0 ? alpha : 0));
    ring(g, at, size + 5, 3, fade(good, alpha));
    glow(g, at, size * (2 + part(p, 0.1, 0.8) * 0.9), good, (0.3 + 0.12 * Math.sin(scene.t * 14)) * alpha);
    finish(g, shot, file);
  },
});
