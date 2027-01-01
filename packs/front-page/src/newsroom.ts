import { clamp, defineAnimation, easeInOut, easeOut, fade, mix, part, pulse, safeBottom, wrap, write, type Brush, type Point, type Scene } from "@atogaki/stage";
import { belowHeadline, ledger, onPage, pageView, slip, thumbnail, ticket } from "./kit.js";
import { Page } from "./page.js";
import { doubleRule, noise, shadow, stockOf } from "./paper.js";
import { barrel, pencil } from "./tools.js";
import { clearTable, world } from "./world.js";

/** What goes on around the page: news from outside, work that is handed out, and the finished paper. */

/** Holes punched into a strip of paper, in a pattern that is different in every column. */
function holes(g: Brush, scene: Scene, from: number, to: number, y: number, high: number, far: number): void {
  const pitch = 15;
  g.beginPath();
  for (let nth = Math.floor((from - far) / pitch); far + nth * pitch < to; nth++) {
    const x = far + nth * pitch;
    if (x < from + 6 || x > to - 6) continue;
    // A row of small holes moves the strip on, and the others are what it says.
    g.rect(x - 1.5, y - 1.5, 3, 3);
    for (const [row, place] of [-0.32, -0.16, 0.17, 0.33].entries()) {
      if (noise(nth + 900, row) < 0.46) continue;
      g.moveTo(x + 4.4, y + place * high);
      g.arc(x, y + place * high, 4.4, 0, Math.PI * 2);
    }
  }
  g.fillStyle = mix(stockOf(scene).ink, "#000000", 0.1);
  g.fill();
}

/** News from outside comes over the wire: a punched strip runs in from the edge of the frame, and is torn off when all of it is there. */
export const wire = defineAnimation<"web">({
  id: "front-page/wire",
  handles: "web",
  draw(g, { data, p, out, scene, theme, frame }) {
    const { look, bad } = theme.colors;
    const isBad = (data.status ?? 0) >= 400;
    const high = 58;
    const y = belowHeadline(scene) + 110;
    const long = frame.width * 0.72;
    const k = easeOut(part(p, 0.02, 0.66));
    const torn = easeOut(part(p, 0.7, 0.84));
    const edge = frame.width + 20;
    const head = edge - long * k - torn * 50;
    const box = { x: head, y: y - high / 2 + torn * 14, w: (torn > 0 ? long : edge - head) - 4, h: high };
    g.save();
    g.globalAlpha *= 1 - out;
    g.translate(head, y);
    g.rotate(-0.014 * torn);
    g.translate(-head, -y);
    shadow(g, box, 13);
    g.fillStyle = stockOf(scene).fresh;
    g.fillRect(box.x, box.y, box.w, box.h);
    // The end that is ahead is cut off at a slant.
    g.fillStyle = isBad && p > 0.66 ? bad : look;
    g.fillRect(box.x, box.y, 10, box.h);
    holes(g, scene, box.x + 18, box.x + box.w, box.y + high / 2, high, head);
    g.restore();
    ticket(g, scene, data.host, { x: Math.max(head + 30, 200) + 150, y: y - high / 2 - 16 }, { size: 28, alpha: part(p, 0.14, 0.3) * (1 - out), anchor: "bottom", ...(isBad && p > 0.66 ? { color: bad } : {}) });
    // The machine at the edge that prints it, which goes when it is done.
    const box2 = { x: frame.width - 74 + 90 * (1 - part(p, 0, 0.1)) + 90 * torn, y: y - 70, w: 90, h: 140 };
    g.save();
    g.globalAlpha *= 1 - out;
    shadow(g, box2, 18);
    barrel(g, scene, box2, true, mix(stockOf(scene).ink, stockOf(scene).steel[0], 0.4));
    barrel(g, scene, { x: box2.x - 16, y: y - 48 - 2 * pulse((p * 14) % 1) * (k < 1 ? 1 : 0), w: 30, h: 96 }, true);
    g.restore();
  },
});

/** A request goes through the pneumatic post: a capsule shoots through a glass tube over the page, and comes back with an answer. */
export const tube = defineAnimation<"web">({
  id: "front-page/tube",
  handles: "web",
  draw(g, { data, p, out, scene, theme, frame }) {
    const stock = stockOf(scene);
    const { look, good, bad } = theme.colors;
    const r = 31;
    const y = belowHeadline(scene) + r + 26;
    const come = easeOut(part(p, 0, 0.14));
    g.save();
    g.globalAlpha *= come * (1 - out);
    g.translate(0, -26 * (1 - come));
    const pipe = { x: -20, y: y - r, w: frame.width + 40, h: r * 2 };
    shadow(g, pipe, 16);
    g.fillStyle = fade(mix(stock.table, "#ffffff", 0.28), 0.62);
    g.fillRect(pipe.x, pipe.y, pipe.w, pipe.h);
    // Out to the right, and back from there with the answer.
    const away = easeInOut(part(p, 0.08, 0.42));
    const back = easeInOut(part(p, 0.44, 0.86));
    const x = back > 0 ? frame.width + 140 - (frame.width * 0.62 + 140) * back : frame.width * 0.2 + (frame.width * 0.8 + 140) * away;
    const color = back > 0 ? ((data.status ?? 0) >= 400 ? bad : good) : look;
    const speed = back > 0 ? pulse(part(p, 0.44, 0.86)) : pulse(part(p, 0.08, 0.42));
    const way = back > 0 ? 1 : -1;
    for (let nth = 0; nth < 4; nth++) {
      g.fillStyle = fade("#ffffff", 0.3 * speed * (1 - nth / 4));
      g.fillRect(x + way * (88 + nth * 34) - 15, y - 14 + nth * 9, 30 + 50 * speed, 2.4);
    }
    const body = { x: x - 74, y: y - r + 7, w: 148, h: r * 2 - 14 };
    barrel(g, scene, { ...body, x: body.x + 20, w: body.w - 40 }, false, mix(stock.fresh, stock.ink, 0.12));
    for (const side of [body.x, body.x + body.w - 24]) barrel(g, scene, { x: side, y: y - r + 3, w: 24, h: r * 2 - 6 }, false, color);
    // The glass lies over the capsule.
    for (const [at, high, strength] of [[0.14, 6, 0.55], [0.3, 3, 0.35], [0.88, 4, 0.16]] as const) {
      g.fillStyle = fade("#ffffff", strength);
      g.fillRect(pipe.x, pipe.y + pipe.h * at, pipe.w, high);
    }
    for (let joint = 0.12; joint < 1; joint += 0.38) barrel(g, scene, { x: frame.width * joint - 13, y: y - r - 7, w: 26, h: r * 2 + 14 }, false, mix(look, "#ffffff", 0.24));
    g.restore();
    ticket(g, scene, data.host, { x: frame.width / 2, y: y + r + 22 }, { size: 28, alpha: part(p, 0.1, 0.26) * (1 - out), anchor: "top", ...(back > 0.6 && (data.status ?? 0) >= 400 ? { color: bad } : {}) });
  },
});

/** The work is handed out: a slip of paper for every editor is dealt from the desk, with the task on it and a pencil of their own. */
export const assignments = defineAnimation<"spawn">({
  id: "front-page/assignments",
  handles: "spawn",
  draw(g, { data, p, out, scene, theme, frame, agent }) {
    const { onPanel, files } = theme.colors;
    const count = data.agents.length;
    const isWide = frame.width > frame.height;
    const columns = count <= (isWide ? 4 : 2) ? count : isWide ? Math.min(4, Math.ceil(count / 2)) : frame.width < frame.height ? 2 : 3;
    const rows = Math.ceil(count / columns);
    const gap = isWide ? 34 : 22;
    const w = Math.min(isWide ? 380 : 430, (Math.min(frame.width - 110, frame.safe.w) - gap * (columns - 1)) / columns);
    const h = Math.min(170, (frame.height * 0.66 - gap * (rows - 1)) / rows);
    const size = clamp(w / 13, 22, 27);
    const top = belowHeadline(scene) + Math.max(20, (safeBottom(frame, 0) - belowHeadline(scene) - rows * h - (rows - 1) * gap) / 2 - 40);
    const each = Math.min(0.1, 0.5 / count);
    for (const [nth, { id, name }] of data.agents.entries()) {
      const k = easeOut(part(p, 0.03 + nth * each, 0.3 + nth * each));
      if (k <= 0) continue;
      const row = Math.floor(nth / columns);
      // The last row is in the middle if it is not full.
      const inRow = row === rows - 1 ? count - row * columns : columns;
      const to = { x: frame.width / 2 + ((nth % columns) - (inRow - 1) / 2) * (w + gap), y: top + h / 2 + row * (h + gap) };
      const at: Point = { x: agent.x + (to.x - agent.x) * k, y: agent.y + (to.y - agent.y) * k - Math.sin(k * Math.PI) * 60 };
      const color = scene.agents.find((item) => item.id === id)?.color ?? (files[nth % files.length] as string);
      const grow = 0.4 + 0.6 * k;
      g.save();
      g.globalAlpha *= Math.min(1, k * 3) * (1 - out);
      g.translate(at.x, at.y - 30 * out);
      g.rotate((noise(nth, 12) - 0.5) * 0.07 + (1 - k) * 0.7 * (nth % 2 ? 1 : -1));
      g.scale(grow, grow);
      const box = { x: -w / 2, y: -h / 2, w, h };
      slip(g, scene, box, 10 + 26 * (1 - k));
      g.fillStyle = color;
      g.fillRect(box.x, box.y, box.w, 7);
      doubleRule(g, box.x + 16, box.y + 24, box.w - 32, onPanel, 2.4);
      const all = wrap(name, Math.floor((w - 40) / (size * 0.602)));
      const lines = all.slice(0, 2).map((text, index) => (index === 1 && all.length > 2 ? `${text.slice(0, Math.floor((w - 40) / (size * 0.602)) - 1)}…` : text));
      for (const [index, text] of lines.entries()) write(g, scene, text, box.x + 20, box.y + 52 + index * size * 1.3, { size, weight: 800, color: onPanel, line: nth * 3 + index });
      const fill = part(p, 0.34 + nth * each, 0.62 + nth * each);
      // Notes below it, in pencil.
      g.fillStyle = fade(onPanel, 0.3);
      const from = box.y + 52 + lines.length * size * 1.3;
      for (let note = 0; from + note * 15 < box.y + h - 16; note++) g.fillRect(box.x + 20, from + note * 15, (w * 0.56 - 50 * (note % 2)) * clamp(fill * 3 - note), 3);
      pencil(g, scene, { x: box.x + w * 0.66, y: box.y + h - 10 }, 15 * easeOut(part(p, 0.24 + nth * each, 0.42 + nth * each)), -0.5, 0, color);
      g.restore();
    }
  },
});

/** Draws the page as it is right now, in a box on the screen that has the same proportions. */
function pageIn(g: Brush, scene: Scene, x: number, y: number, scale: number, from: number, to: number): void {
  const view = pageView(scene);
  const page = scene.course;
  g.save();
  g.beginPath();
  g.rect(x, y + view.h * scale * from, view.w * scale, view.h * scale * (to - from));
  g.clip();
  g.translate(x, y);
  g.scale(scale, scale);
  g.translate(-view.x, -view.y);
  if (page instanceof Page) {
    onPage(g, scene, () => {
      world.ground?.(g, scene);
      world.files(g, scene);
    });
  } else thumbnail(g, scene, view, 1);
  g.restore();
}

/** The place of the finished paper, with room for the credit and the numbers below it. */
function rack({ frame }: Scene, wide: number, high: number): { scale: number; x: number; y: number } {
  const room = { w: frame.width * 0.88, h: frame.safe.h - 300 };
  const scale = Math.min(room.w / wide, room.h / high);
  return { scale, x: (frame.width - wide * scale) / 2, y: frame.safe.y + 62 + (room.h - high * scale) / 2 };
}

/**
 * The end of a film: the page is lifted off the table, folded once, and laid on
 * the pile of the others, with its headline up. The numbers are below it.
 */
export const fold = defineAnimation<"end">({
  id: "front-page/fold",
  handles: "end",
  draw(g, shot) {
    const { p, scene, frame } = shot;
    const view = pageView(scene);
    const stock = stockOf(scene);
    const lift = easeInOut(part(p, 0.02, 0.2));
    const turn = part(p, 0.14, 0.38);
    const drop = easeInOut(part(p, 0.36, 0.54));
    clearTable(g, scene, part(p, 0, 0.16));
    const half = 0.5;
    const end = rack(scene, view.w, view.h * half);
    const scale = 1 - 0.1 * lift + (end.scale - 0.9) * drop;
    const x = frame.width / 2 - (view.w * scale) / 2;
    const open = { x, y: view.y + (view.h * (1 - scale)) / 2 };
    const y = open.y + (end.y - open.y) * drop;
    const w = view.w * scale;
    const h = view.h * half * scale;
    // The pile that it lands on comes up as it is folded.
    const pile = easeOut(part(p, 0.26, 0.46));
    for (let nth = 7; nth > 0; nth--) {
      const box = { x: end.x + (noise(nth, 71) - 0.5) * 16, y: end.y + nth * 9 + (1 - pile) * 340, w: view.w * end.scale, h: view.h * half * end.scale };
      g.save();
      g.globalAlpha *= pile;
      shadow(g, box, nth === 7 ? 26 : 6);
      g.fillStyle = mix(stock.paper, "#000000", 0.05 + 0.02 * nth);
      g.fillRect(box.x, box.y, box.w, box.h);
      g.fillStyle = fade(stock.ink, 0.28);
      g.fillRect(box.x, box.y + box.h - 1.4, box.w, 1.4);
      g.restore();
    }
    const high = 16 + 50 * lift * (1 - drop);
    // The lower half turns away under the upper one. It gets shorter, and darker as it leaves the light.
    const flat = Math.cos(easeInOut(turn) * Math.PI);
    if (flat > 0) {
      const lower = { x, y: y + h, w, h: h * flat };
      shadow(g, lower, high);
      g.save();
      g.translate(0, y + h);
      g.scale(1, flat);
      g.translate(0, -(y + h));
      pageIn(g, scene, x, y, scale, half, 1);
      g.restore();
      g.fillStyle = fade("#000000", 0.5 * (1 - flat));
      g.fillRect(lower.x, lower.y, lower.w, lower.h);
    }
    shadow(g, { x, y, w, h }, high, part(turn, 0.1, 0.8));
    pageIn(g, scene, x, y, scale, 0, half);
    const crease = part(turn, 0.2, 1);
    const shade = g.createLinearGradient(0, y + h - 34, 0, y + h);
    shade.addColorStop(0, fade("#000000", 0));
    shade.addColorStop(1, fade("#000000", 0.2 * crease));
    g.fillStyle = shade;
    g.fillRect(x, y + h - 34, w, 34);
    ledger(g, shot, safeBottom(frame, 38), part(p, 0.44, 0.56));
  },
});

/** The end of a film on the drying line: the pages that were printed hang side by side, and the last one is pegged up in the middle. */
export const dryingLine = defineAnimation<"end">({
  id: "front-page/drying-line",
  handles: "end",
  draw(g, shot) {
    const { p, scene, theme, frame } = shot;
    const view = pageView(scene);
    const stock = stockOf(scene);
    const isWide = frame.width > frame.height;
    clearTable(g, scene, part(p, 0, 0.16));
    const k = easeInOut(part(p, 0.03, 0.38));
    const end = rack(scene, view.w, view.h);
    const line = end.y - 8;
    const sag = (x: number) => line + Math.sin((x / frame.width) * Math.PI) * 15 - 15;
    const pull = easeOut(part(p, 0.02, 0.24));
    for (const [shift, width, color] of [[7, 4, fade("#000000", 0.25)], [0, 3.4, mix(theme.colors.look, "#ffffff", 0.3)]] as const) {
      g.beginPath();
      for (let x = 0; x <= frame.width * pull; x += 24) x === 0 ? g.moveTo(x, sag(x) + shift) : g.lineTo(x, sag(x) + shift);
      g.lineWidth = width;
      g.strokeStyle = color;
      g.stroke();
    }
    const scale = 1 + (end.scale - 1) * k;
    const w = view.w * scale;
    const peg = (x: number, alpha: number) => {
      if (alpha <= 0) return;
      g.save();
      g.globalAlpha *= alpha;
      const box = { x: x - 8, y: sag(x) - 17, w: 16, h: 44 };
      shadow(g, box, 5);
      barrel(g, scene, box, true, mix(theme.colors.look, "#ffffff", 0.36));
      g.fillStyle = fade(stock.ink, 0.55);
      g.fillRect(x - 8, sag(x) - 2, 16, 3);
      g.restore();
    };
    // The earlier prints, further back.
    for (const [nth, side] of [-1, 1].entries()) {
      const come = easeOut(part(p, 0.2 + nth * 0.06, 0.46 + nth * 0.06));
      if (come <= 0) continue;
      const wide = view.w * end.scale * (isWide ? 0.86 : 0.7);
      const high = view.h * end.scale * (isWide ? 0.86 : 0.7);
      const x = frame.width / 2 + side * (view.w * end.scale * 0.5 + wide * 0.5 + 34) - wide / 2;
      const sway = side * 0.02 * Math.sin(scene.t * 2.1 + nth) * (1 - part(p, 0.4, 1) * 0.6);
      g.save();
      g.translate(x + wide / 2, line);
      g.rotate(sway);
      g.translate(-x - wide / 2, -line + (1 - come) * -40);
      g.globalAlpha *= come;
      const box = { x, y: sag(x + wide / 2) + 6, w: wide, h: high };
      shadow(g, box, 20);
      pageIn(g, scene, box.x, box.y, wide / view.w, 0, 1);
      g.restore();
      for (const share of [0.16, 0.84]) peg(x + wide * share, come);
    }
    const x = view.x + (end.x - view.x) * k;
    const y = view.y + (end.y - view.y) * k;
    shadow(g, { x, y, w, h: view.h * scale }, 16 + 26 * k);
    pageIn(g, scene, x, y, scale, 0, 1);
    for (const share of [0.12, 0.88]) peg(x + w * share, part(p, 0.34, 0.42));
    ledger(g, shot, safeBottom(frame, 38), part(p, 0.44, 0.56));
  },
});
