import { clamp, defineAnimation, diff, easeInOut, easeOut, fade, middle, mix, panel, part, safeBottom, type Box, type FileState, type Point, type Shot } from "@atogaki/stage";
import { galley, lineAt, setWork, slip, summary } from "./kit.js";
import { caret, doubleRule, handRing, noise, penned, rule, shadow, stockOf, strike, traceHand, traceLines } from "./paper.js";
import { traceStory, type Setting } from "./story.js";
import { barrel, brayer, knife, slug } from "./tools.js";

/** How changed lines get into an article. The code itself is on a galley proof next to it. */

/** How many lines of an article will have text once an edit is done, so that what is drawn there keeps its place. */
function settled(set: Setting, file: FileState, { data, p, seconds }: Shot<"edit">): number {
  const done = easeInOut((p - 0.2) / (0.8 + 0.1 / seconds));
  const to = file.lines + (data.added - data.removed) * (1 - done);
  return clamp((set.filled * to) / Math.max(1, file.lines), 1, Math.max(1, set.room));
}

/** The last lines that an edit leaves in an article: as many as were added, within reason. All are in one column. */
function newest(set: Setting, file: FileState, shot: Shot<"edit">, least: number, most: number): Box & { from: number; to: number } {
  const end = Math.ceil(settled(set, file, shot));
  const last = lineAt(set, Math.max(0, end - 1));
  const column = set.columns.find(({ x }) => x === last.x) ?? { lines: 1, y: last.y };
  const above = Math.round((last.y - column.y) / set.pitch) + 1;
  const count = Math.min(above, clamp(Math.ceil(Math.max(shot.data.added, shot.data.removed) / 4), least, most));
  return { x: last.x, y: last.y - (count - 1) * set.pitch, w: last.w, h: count * set.pitch, from: end - count, to: end };
}

/** New lines are cast in metal, and slide into a composing stick one below the other, until it is full and goes to the page. */
export const composingStick = defineAnimation<"edit">({
  id: "front-page/composing-stick",
  handles: "edit",
  draw(g, shot) {
    const { p, data, scene, frame } = shot;
    setWork(g, shot, (set, file) => {
      const [dark, plain] = stockOf(scene).steel;
      const spot = newest(set, file, shot, 2, 6);
      const count = clamp(Math.ceil(data.added / 3), 2, 6);
      const high = clamp(set.pitch * 1.75, 15, 22);
      const away = easeInOut(part(p, 0.82, 0.96));
      const come = easeOut(part(p, 0, 0.14));
      const tray = { x: spot.x - 6, y: Math.min(spot.y + spot.h, safeBottom(frame, 46)) - count * high, w: spot.w + 12, h: count * high };
      g.globalAlpha *= come * (1 - away);
      g.translate(0, (1 - come) * 40 + away * 14);
      const back = { x: tray.x - 16, y: tray.y - 12, w: tray.w + 34, h: tray.h + 28 };
      shadow(g, back, 15);
      g.fillStyle = mix(dark, "#000000", 0.35);
      g.fillRect(back.x, back.y, back.w, back.h);
      for (let nth = 0; nth < count; nth++) {
        const k = easeOut(part(p, 0.12 + (nth * 0.56) / count, 0.12 + (nth * 0.56) / count + 0.2));
        if (k <= 0) continue;
        g.save();
        g.globalAlpha *= Math.min(1, k * 2.5);
        slug(g, scene, { x: tray.x + (1 - k) * spot.w * 0.8, y: tray.y + nth * high, w: tray.w, h: high - 1 }, file.index * 7 + nth, 2 + (1 - k) * 12);
        g.restore();
      }
      // The stick: a rim on three sides, and the knee that holds the lines.
      barrel(g, scene, { x: back.x, y: back.y + back.h - 12, w: back.w, h: 12 });
      barrel(g, scene, { x: back.x, y: back.y, w: 12, h: back.h }, true);
      barrel(g, scene, { x: back.x + back.w - 14, y: back.y + 8, w: 14, h: back.h - 8 }, true);
      g.fillStyle = plain;
      g.beginPath();
      g.arc(back.x + back.w - 7, back.y + back.h - 24, 4.6, 0, Math.PI * 2);
      g.fillStyle = mix(dark, "#000000", 0.3);
      g.fill();
    });
  },
});

/** A piece of the article is cut out with a knife, and a strip with the new lines is pasted in its place. */
export const pasteUp = defineAnimation<"edit">({
  id: "front-page/paste-up",
  handles: "edit",
  draw(g, shot) {
    const { p, scene } = shot;
    setWork(g, shot, (set, file) => {
      const stock = stockOf(scene);
      const spot = newest(set, file, shot, 6, 11);
      const cut = { x: spot.x - 8, y: spot.y - 5, w: spot.w + 16, h: spot.h + 10 };
      const pitch = set.pitch;
      const lines = Math.round(spot.h / pitch);
      const text = (key: number, weight: number, color: string) => {
        g.beginPath();
        traceLines(g, spot.x, spot.y, spot.w, { key, pitch, to: lines, weight });
        g.fillStyle = color;
        g.fill();
      };
      const k = part(p, 0.03, 0.34);
      const off = easeInOut(part(p, 0.34, 0.56));
      const on = easeOut(part(p, 0.46, 0.7));
      const stuck = part(p, 0.8, 0.94);
      if (stuck >= 1) return;
      g.globalAlpha *= 1 - stuck;
      // The opening, and the old piece on its way out.
      if (k >= 1 && on < 1) {
        g.fillStyle = stock.table;
        g.fillRect(cut.x, cut.y, cut.w, cut.h);
      }
      g.save();
      g.globalAlpha *= part(p, 0, 0.05) * (1 - part(off, 0.55, 1));
      g.translate(cut.x + cut.w / 2 - 70 * off, cut.y + cut.h / 2 + 60 * off);
      g.rotate(-0.16 * off);
      g.translate(-cut.x - cut.w / 2, -cut.y - cut.h / 2);
      if (k >= 1) shadow(g, cut, 4 + 20 * off);
      g.fillStyle = stock.paper;
      g.fillRect(cut.x, cut.y, cut.w, cut.h);
      text(file.index + 80, 0.4, fade(stock.ink, 0.6));
      g.restore();
      if (on > 0) {
        g.save();
        g.globalAlpha *= Math.min(1, on * 3);
        g.translate(cut.x + cut.w / 2 + 150 * (1 - on), cut.y + cut.h / 2 - 90 * (1 - on));
        g.rotate(0.14 * (1 - on));
        g.translate(-cut.x - cut.w / 2, -cut.y - cut.h / 2);
        shadow(g, cut, 3 + 26 * (1 - on));
        g.fillStyle = stock.fresh;
        g.fillRect(cut.x, cut.y, cut.w, cut.h);
        text(file.index + 41, 0.54, stock.ink);
        g.restore();
      }
      if (k < 1) {
        // The knife goes once around it, and leaves a fine dark line.
        const corners: Point[] = [{ x: cut.x, y: cut.y }, { x: cut.x + cut.w, y: cut.y }, { x: cut.x + cut.w, y: cut.y + cut.h }, { x: cut.x, y: cut.y + cut.h }, { x: cut.x, y: cut.y }];
        const around = 2 * (cut.w + cut.h);
        g.beginPath();
        for (const [index, { x, y }] of corners.entries()) index === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
        penned(g, around, k, 2.2, stock.ink);
        let left = k * around;
        let at = corners[0] as Point;
        for (const [index, next] of corners.slice(1).entries()) {
          const from = corners[index] as Point;
          const long = Math.hypot(next.x - from.x, next.y - from.y);
          at = { x: from.x + (next.x - from.x) * clamp(left / long), y: from.y + (next.y - from.y) * clamp(left / long) };
          left -= long;
          if (left <= 0) break;
        }
        g.globalAlpha *= 1 - part(k, 0.9, 1);
        knife(g, scene, at, 20, -0.7);
      }
    });
  },
});

/** A roller with fresh ink goes over the new lines, down and up again, and leaves them black. */
export const inking = defineAnimation<"edit">({
  id: "front-page/inking",
  handles: "edit",
  draw(g, shot) {
    const { p, scene } = shot;
    setWork(g, shot, (set, file) => {
      const stock = stockOf(scene);
      const spot = newest(set, file, shot, 8, 16);
      const come = easeOut(part(p, 0, 0.14));
      const gone = part(p, 0.8, 0.92);
      const swing = part(p, 0.12, 0.8) * 3;
      // Down, up, and down: the first pass does the work, and the others go over it.
      const ways = Math.floor(swing);
      const k = ways >= 3 ? 1 : ways % 2 ? 1 - easeInOut(swing % 1) : easeInOut(swing % 1);
      const thick = 30;
      const y = spot.y - thick * 0.4 + (spot.h + thick * 0.8) * k;
      const dry = ways === 0 ? spot.h * (1 - k) : 0;
      // The new lines are there only where the roller has been.
      g.fillStyle = stock.paper;
      if (dry > 0) g.fillRect(spot.x - 3, spot.y + spot.h - dry, spot.w + 6, dry + 3);
      for (const [from, to, color] of [[spot.y - 4, spot.y + spot.h - dry, stock.ink], [spot.y + spot.h - dry, spot.y + spot.h + 4, fade(stock.pencil, 0.5)]] as const) {
        if (to <= from) continue;
        g.save();
        g.beginPath();
        g.rect(spot.x - 4, from, spot.w + 8, to - from);
        g.clip();
        g.beginPath();
        traceStory(g, set, file.index + 11, spot.from, spot.to, 0.56);
        g.fillStyle = color;
        g.fill();
        g.restore();
      }
      // What was just rolled over still shines.
      const wet = Math.min(spot.h, 46);
      const from = ways % 2 ? y : y - wet;
      const shine = g.createLinearGradient(0, from, 0, from + wet);
      shine.addColorStop(ways % 2 ? 1 : 0, fade(stock.ink, 0));
      shine.addColorStop(ways % 2 ? 0 : 1, fade(stock.ink, 0.22 * (1 - gone)));
      g.save();
      g.beginPath();
      g.rect(spot.x - 4, spot.y - 2, spot.w + 8, spot.h + 4);
      g.clip();
      g.fillStyle = shine;
      g.fillRect(spot.x - 4, from, spot.w + 8, wet);
      g.restore();
      g.globalAlpha *= come * (1 - gone);
      brayer(g, scene, { x: spot.x + spot.w / 2, y: y - (1 - come) * 40 }, spot.w + 14, thick, -1, mix(stock.ink, stock.steel[0], 0.3));
    });
  },
});

/** The change is marked in the article as on a proof: struck lines, roofs for what goes in, and a line that leads to the new text. */
export const proofMarks = defineAnimation<"edit">({
  id: "front-page/proof-marks",
  handles: "edit",
  needs: ["lines"],
  abstract: false,
  draw(g, shot) {
    const { p, data, theme, out, frame } = shot;
    const color = theme.colors.agent;
    let ring: Box | undefined;
    const box = setWork(g, shot, (set, file) => {
      const spot = newest(set, file, shot, 5, 9);
      const key = file.index + 9;
      ring = { x: spot.x - 16, y: spot.y - 14, w: spot.w + 32, h: spot.h + 28 };
      handRing(g, ring, key, easeInOut(part(p, 0.02, 0.24)), 3.2, color);
      const rows = Math.round(spot.h / set.pitch);
      const row = (nth: number) => spot.y + ((nth % rows) + 0.5) * set.pitch;
      const struck = Math.min(3, data.removed, Math.ceil(rows / 2));
      for (let nth = 0; nth < struck; nth++) {
        const from = spot.x + spot.w * 0.08 * noise(key, nth);
        strike(g, { x: from, y: row(nth) }, { x: from + spot.w * (0.5 + 0.35 * noise(key, nth + 9)), y: row(nth) }, part(p, 0.2 + nth * 0.06, 0.36 + nth * 0.06), 2.8, color, key + nth);
      }
      for (let nth = 0; nth < Math.min(4, data.added, Math.ceil(rows / 2)); nth++) {
        caret(g, { x: spot.x + spot.w * (0.14 + 0.74 * noise(key + 2, nth)), y: row(struck + 1 + nth * 2) }, set.pitch * 1.15, part(p, 0.36 + nth * 0.05, 0.46 + nth * 0.05), 2.8, color);
      }
    });
    // Where the code had to go on top of the article, there is nothing to lead to.
    if (!box || !ring || (ring.x < box.x + box.w && ring.x + ring.w > box.x && ring.y < box.y + box.h && ring.y + ring.h > box.y)) return;
    // The line goes to the side of the slip that is next to the article.
    const from = middle(ring);
    const isOver = from.x > box.x && from.x < box.x + box.w;
    const way = isOver ? (box.y > from.y ? 1 : -1) : box.x > from.x ? 1 : -1;
    const start = isOver ? { x: from.x + ring.w * 0.24, y: way > 0 ? ring.y + ring.h : ring.y } : { x: way > 0 ? ring.x + ring.w : ring.x, y: from.y };
    const end = isOver ? { x: clamp(start.x, box.x + 40, box.x + box.w - 40), y: way > 0 ? box.y : box.y + box.h } : { x: way > 0 ? box.x : box.x + box.w, y: clamp(from.y, box.y + 40, box.y + box.h - 30) };
    // Right across the page it would only strike out what it passes.
    if (Math.hypot(end.x - start.x, end.y - start.y) > frame.width * 0.3) return;
    const k = easeInOut(part(p, 0.2, 0.42));
    const points = Array.from({ length: 13 }, (_, index) => {
      const at = index / 12;
      const bow = Math.sin(at * Math.PI) * 14;
      return { x: start.x + (end.x - start.x) * at + (isOver ? bow : 0), y: start.y + (end.y - start.y) * at + (isOver ? 0 : bow) };
    });
    g.globalAlpha *= 1 - out;
    g.beginPath();
    traceHand(g, points, 5, 0.9);
    penned(g, Math.hypot(end.x - start.x, end.y - start.y) * 1.1 + 10, k, 3.2, color);
    if (k >= 1) {
      const [dx, dy] = isOver ? [0, -way] : [-way, 0];
      g.beginPath();
      for (const side of [-1, 1]) {
        g.moveTo(end.x + dx * 15 + dy * side * 9, end.y + dy * 15 + dx * side * 9);
        g.lineTo(end.x, end.y);
      }
      penned(g, 60, 1, 3.2, color);
    }
  },
});

/** The page opens up for a new article: marks at its corners move apart, and a bar of metal sets one line after another. */
export const newStory = defineAnimation<"edit">({
  id: "front-page/new-story",
  handles: "edit",
  when: { created: true },
  draw(g, shot) {
    const { p, scene, theme } = shot;
    setWork(g, shot, (set, file) => {
      const stock = stockOf(scene);
      const { x, y, w, h } = set.box;
      const color = theme.colors.agent;
      const show = part(p, 0.02, 0.2) * (1 - part(p, 0.84, 0.97));
      const gap = 7 + 16 * (1 - easeOut(part(p, 0.05, 0.4)));
      g.save();
      g.globalAlpha *= show;
      for (const [cx, cy, dx, dy] of [[x, y, -1, -1], [x + w, y, 1, -1], [x, y + h, -1, 1], [x + w, y + h, 1, 1]] as const) {
        rule(g, { x: cx + dx * gap, y: cy + dy * 3 }, { x: cx + dx * (gap + 24), y: cy + dy * 3 }, 2.4, color);
        rule(g, { x: cx + dx * 3, y: cy + dy * gap }, { x: cx + dx * 3, y: cy + dy * (gap + 24) }, 2.4, color);
      }
      g.restore();
      // The cross that kept the place goes as soon as there is something to put there.
      const sketch = part(p, 0.08, 0.2) * (1 - part(p, 0.26, 0.4));
      const top = set.columns[0]?.y ?? y;
      if (sketch > 0 && y + h > top + 12) {
        g.beginPath();
        traceHand(g, [{ x, y: top }, { x: x + w, y: y + h }], 8, 1);
        traceHand(g, [{ x: x + w, y: top }, { x, y: y + h }], 9, 1);
        penned(g, 2 * Math.hypot(w, h), 1, 1.8, fade(stock.pencil, sketch));
      }
      const row = lineAt(set, Math.max(0, set.filled - 1));
      const busy = part(p, 0.24, 0.32) * (1 - part(p, 0.86, 0.95));
      if (busy > 0 && set.room > 0) {
        g.globalAlpha *= busy;
        const high = clamp(set.pitch * 1.9, 16, 24);
        slug(g, scene, { x: row.x - 8, y: Math.min(row.y + set.pitch * 0.4, y + h - high * 0.4), w: row.w + 16, h: high }, file.index * 3 + Math.floor(set.filled), 11);
      }
    });
  },
});

/**
 * The turning point of the film stops the press. The corrected line replaces
 * the struck one in the largest type there is, on a sheet of its own, and two
 * black bars close around it once it is done.
 */
export const stopPress = defineAnimation<"edit">({
  id: "front-page/stop-press",
  handles: "edit",
  needs: ["lines"],
  spotlight: true,
  abstract: false,
  draw(g, shot) {
    const { p, out, scene, data, frame, theme, visits } = shot;
    const file = visits[0]?.file;
    // Next to other edits there is no room for a sheet as large as this.
    if (!file || scene.board) {
      galley(g, shot);
      return;
    }
    const { onPanel, agent } = theme.colors;
    const isWide = frame.width > frame.height;
    const title = summary({ ...data, path: file.path });
    const pad = { x: isWide ? 64 : 32, y: 66 };
    const most = frame.safe.w - pad.x * 2;
    const room = safeBottom(frame, 0) - scene.inset;
    const options = { wide: Math.min(most, frame.width * (isWide ? 0.72 : 0.84)), high: room * 0.56, most: isWide ? 54 : 40, least: 24, title };
    const size = panel(scene, data.lines, options);
    const w = Math.max(size.w, Math.min(most, frame.width * (isWide ? 0.56 : 0.8))) + pad.x * 2;
    const full = { x: (frame.width - w) / 2, y: scene.inset + (room - size.h) / 2 - pad.y, w, h: size.h + pad.y * 2 };
    const come = easeInOut(part(p, 0, 0.15));
    const view = file.view;
    const k = come * (1 - easeInOut(out) * 0.5);
    const at = (a: number, b: number) => a + (b - a) * k;
    const alpha = part(p, 0, 0.08) * (1 - out);
    g.save();
    g.globalAlpha *= come * (1 - out);
    g.fillStyle = fade(stockOf(scene).table, 0.62);
    g.fillRect(0, 0, frame.width, frame.height);
    g.restore();
    g.save();
    g.globalAlpha *= alpha;
    // It grows out of the article that it is about, and goes back there.
    const from = middle(view);
    const to = middle(full);
    const scale = at(Math.min(1, view.w / full.w), 1);
    g.translate(at(from.x, to.x), at(from.y, to.y));
    g.scale(scale, scale);
    g.translate(-to.x, -to.y);
    slip(g, scene, full, 26);
    const shut = easeOut(part(p, 0.78, 0.88));
    for (const [y, way] of [[full.y + 22, 1], [full.y + full.h - 22, -1]] as const) {
      doubleRule(g, full.x + 24, y, full.w - 48, onPanel, 5, way);
      const wide = (full.w - 48) * shut;
      g.fillStyle = onPanel;
      if (wide > 0) g.fillRect(full.x + full.w / 2 - wide / 2, y - 11, wide, 16);
    }
    const code = { x: full.x + (full.w - size.w) / 2, y: full.y + pad.y };
    const typed = (p - 0.14) / 0.62;
    const box = diff(g, scene, data.lines, code, typed, options);
    // A hand-drawn roof in the margin points to where the new text goes in.
    const first = size.rows.findIndex((line) => line.op === "+");
    if (first >= 0 && first < size.visible && size.rows.length <= size.visible) {
      const y = box.y + size.size * 0.45 + size.head + (first + 0.5) * size.size * 1.45;
      caret(g, { x: box.x - 16, y: y - size.size * 0.34 }, size.size * 0.6, part(p, 0.24, 0.36), 4, agent);
    }
    g.restore();
  },
  affect: ({ p, out }) => ({ dark: 0.16 * part(p, 0, 0.15) * (1 - out) }),
});
