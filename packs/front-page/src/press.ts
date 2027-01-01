import { clamp, defineAnimation, easeInOut, easeOut, fade, mix, part, pulse, safeBottom, type Box, type Brush, type Frame, type Point, type Scene } from "@atogaki/stage";
import { belowHeadline, command, notice, pageView, thumbnail } from "./kit.js";
import { check, handRing, noise, penned, shadow, stockOf, traceHand } from "./paper.js";
import { barrel } from "./tools.js";

/** The press room: commands run the press, and a commit prints the page. */

/** Height of a print of the page for its width. */
const printOf = ({ width, height }: Frame): number => (width > height ? 0.62 : width < height ? 1.38 : 1);

/** A thumbnail of the page on a sheet of its own, turned a little, with what is drawn on it. */
function proof(g: Brush, scene: Scene, at: Point, w: number, turn: number, high: number, ink: number, on?: (box: Box) => void): void {
  const { frame } = scene;
  const h = w * printOf(frame);
  const box = { x: -w / 2, y: -h / 2, w, h };
  g.save();
  g.translate(at.x, at.y);
  g.rotate(turn);
  shadow(g, box, high);
  thumbnail(g, scene, box, ink);
  g.lineWidth = 1;
  g.strokeStyle = fade(stockOf(scene).ink, 0.3);
  g.strokeRect(box.x, box.y, box.w, box.h);
  on?.(box);
  g.restore();
}

/**
 * Where a proof is held up: over the articles, clear of the headline and of the
 * command. While a team is at work it is smaller and at the side, as others are
 * busy on the page then. A square or upright frame is full of their code, so there it is
 * hardly larger than the command that it belongs to.
 */
const stand = (scene: Scene): { at: Point; w: number } => {
  const { frame, crew } = scene;
  const isWide = frame.width > frame.height;
  const top = belowHeadline(scene);
  const room = safeBottom(frame, 0) - 190 - top;
  const aside = crew?.presence ?? 0;
  const alone = Math.min(frame.width * 0.66, (room * 0.98) / printOf(frame));
  const w = alone + ((isWide ? alone * 0.56 : frame.width * 0.19) - alone) * aside;
  const center = top + 8 + room / 2;
  const low = isWide ? center + room * 0.16 : safeBottom(frame) - (w / 2) * printOf(frame);
  return { at: { x: frame.width / 2 + (frame.width * 0.47 - w / 2 - 20) * aside, y: center + (low - center) * aside }, w };
};

/** A proof rises out of the press through a pair of rollers at the foot of the sheet, as far as `k`. */
function pull(scene: Scene, k: number, draw: (at: Point, w: number, high: number) => void): void {
  const { at, w } = stand(scene);
  const { frame } = scene;
  const rise = (1 - easeOut(k)) * (frame.height - at.y + w * 0.3);
  draw({ x: at.x, y: at.y + rise }, w, 10 + 18 * k);
}

/** A check has passed: a clean proof comes up from the press, and somebody makes one tick in its margin. */
export const cleanProof = defineAnimation<"run">({
  id: "front-page/clean-proof",
  handles: "run",
  when: { ok: true },
  draw(g, shot) {
    const { p, out, scene, theme } = shot;
    const away = easeInOut(part(p, 0.88, 1)) * 0.5 + out * 0.5;
    g.save();
    g.globalAlpha *= (1 - out) * part(p, 0, 0.06);
    pull(scene, part(p, 0.02, 0.4), (at, w, high) => {
      proof(g, scene, { x: at.x, y: at.y - away * 20 }, w, -0.018, high, 0.35 + 0.65 * part(p, 0.1, 0.4), (box) => {
        const size = w * 0.17;
        check(g, { x: box.x + box.w - size * 0.8, y: box.y + box.h - size * 0.75 }, size, easeOut(part(p, 0.44, 0.6)), w * 0.013, theme.colors.good);
      });
    });
    g.restore();
    command(g, shot);
  },
});

/** A check has failed: the proof comes up crooked, and is struck through and ringed in red from edge to edge. */
export const spoiledProof = defineAnimation<"run">({
  id: "front-page/spoiled-proof",
  handles: "run",
  when: { ok: false },
  draw(g, shot) {
    const { p, out, scene, theme } = shot;
    const { bad } = theme.colors;
    // The press halts before the sheet is all the way out, and lets it hang.
    const k = part(p, 0.02, 0.4) * 0.97;
    const slip = easeOut(part(p, 0.42, 0.54));
    g.save();
    g.globalAlpha *= (1 - out) * part(p, 0, 0.06);
    pull(scene, k, (at, w, high) => {
      proof(g, scene, { x: at.x, y: at.y + 10 * slip }, w, -0.018 + 0.066 * slip, high, 0.35 + 0.45 * part(p, 0.1, 0.4), (box) => {
        const width = w * 0.011;
        for (const [nth, [from, to]] of ([[{ x: 0.12, y: 0.86 }, { x: 0.9, y: 0.16 }], [{ x: 0.14, y: 0.2 }, { x: 0.88, y: 0.84 }]] as const).entries()) {
          const a = { x: box.x + box.w * from.x, y: box.y + box.h * from.y };
          const b = { x: box.x + box.w * to.x, y: box.y + box.h * to.y };
          g.beginPath();
          traceHand(g, Array.from({ length: 10 }, (_, index) => ({ x: a.x + ((b.x - a.x) * index) / 9, y: a.y + ((b.y - a.y) * index) / 9 + Math.sin(index * 0.9 + nth) * w * 0.006 })), nth + 3, 1.6);
          penned(g, Math.hypot(b.x - a.x, b.y - a.y) * 1.02, easeOut(part(p, 0.44 + nth * 0.08, 0.56 + nth * 0.08)), width, bad);
        }
        handRing(g, { x: box.x + box.w * 0.05, y: box.y + box.h * 0.07, w: box.w * 0.9, h: box.h * 0.27 }, 4, easeInOut(part(p, 0.6, 0.78)), width * 0.8, bad);
      });
    });
    g.restore();
    command(g, shot);
  },
  affect: ({ p }) => ({ shake: 7 * part(p, 0.42, 0.44) * (1 - part(p, 0.46, 0.66)), dark: 0.22 * part(p, 0.42, 0.54) }),
});

/** The paper of a press that runs: pages in a row on one long web, between two rollers. */
interface Web {
  y: number;
  high: number;
  /** Width of one page on it. */
  page: number;
  left: number;
  right: number;
  roller: number;
}

const webOf = (scene: Scene): Web => {
  const { frame } = scene;
  const isWide = frame.width > frame.height;
  // It is narrower while a team is at work, and above the code of a square or upright frame.
  const aside = scene.crew?.presence ?? 0;
  const high = isWide ? 330 - 110 * aside : 270 - 150 * aside;
  const roller = isWide ? 92 : 70;
  const top = belowHeadline(scene);
  const center = top + (safeBottom(frame, 0) - 190 - top) / 2;
  const y = isWide ? center : center + (top + 4 - center) * aside;
  return { y, high, page: high * (isWide ? 1.42 : 1), left: isWide ? 190 : 76, right: frame.width - (isWide ? 190 : 76), roller };
};

/** Draws the web between two places, with its pages `far` pixels along. `on` draws on a page once it is there. */
function paperWeb(g: Brush, scene: Scene, { y, high, page }: Web, from: number, to: number, far: number, on?: (box: Box, nth: number) => void): void {
  if (to <= from) return;
  const stock = stockOf(scene);
  const box = { x: from, y: y - high / 2, w: to - from, h: high };
  shadow(g, box, 18);
  g.fillStyle = stock.fresh;
  g.fillRect(box.x, box.y, box.w, box.h);
  g.save();
  g.beginPath();
  g.rect(box.x, box.y, box.w, box.h);
  g.clip();
  const first = Math.floor((from - far) / page);
  for (let nth = first; far + nth * page < to; nth++) {
    const x = far + nth * page;
    thumbnail(g, scene, { x: x + 10, y: box.y + 14, w: page - 20, h: high - 28 }, 0.9);
    on?.({ x: x + 10, y: box.y + 14, w: page - 20, h: high - 28 }, nth);
    g.fillStyle = fade(stock.ink, 0.35);
    for (let dot = box.y + 6; dot < box.y + high; dot += 14) g.fillRect(x - 0.8, dot, 1.6, 7);
  }
  // Marks along the edge, which the press steers by.
  g.fillStyle = stock.ink;
  for (let x = far + first * page; x < to; x += page / 8) g.fillRect(x, box.y + high - 7, 9, 4);
  g.restore();
}

/** One of the two cylinders, turned by `turn` pixels of paper. */
function cylinder(g: Brush, scene: Scene, x: number, { y, high, roller }: Web, turn: number): void {
  const { steel } = stockOf(scene);
  const body = { x: x - roller / 2, y: y - high / 2 - 34, w: roller, h: high + 68 };
  shadow(g, body, 24);
  barrel(g, scene, body, true);
  // Seams on its face show that it turns.
  g.fillStyle = fade(steel[0], 0.55);
  for (let seam = 0; seam < 3; seam++) {
    const at = (((turn / (roller * 1.57) + seam / 3) % 1) + 1) % 1;
    const wide = 5 * Math.sin(at * Math.PI);
    g.fillRect(x - (roller / 2) * Math.cos(at * Math.PI) - wide / 2, body.y + 8, wide, body.h - 16);
  }
  for (const end of [body.y - 20, body.y + body.h]) barrel(g, scene, { x: x - roller * 0.2, y: end, w: roller * 0.4, h: 20 }, true);
}

/** Distance that the web has run at `p`: it gets up to speed, and slows down at the end, or stops at once when it breaks. */
const run = (p: number, until: number): number => {
  const k = Math.min(p, until);
  return k < 0.25 ? 2 * k * k : 0.125 + (k - 0.25) - (until >= 1 ? 0.7 * Math.max(0, k - 0.7) ** 2 * 1.6 : 0);
};

/** The press is running: page after page comes off the cylinders on one long web. */
export const pressRun = defineAnimation<"run">({
  id: "front-page/press-run",
  handles: "run",
  when: { ok: true },
  draw(g, shot) {
    const { p, out, scene, theme, seconds } = shot;
    const web = webOf(scene);
    const come = easeOut(part(p, 0, 0.16));
    const far = run(p, 1) * (900 + 620 * seconds);
    g.save();
    g.globalAlpha *= come * (1 - out);
    g.translate(0, (1 - come) * -50);
    paperWeb(g, scene, web, web.left, web.right, far, (box, nth) => {
      // Every page is checked off as it goes by, one after another.
      const at = { x: box.x + box.w * 0.82, y: box.y + box.h * 0.74 };
      const first = Math.floor((web.right - far) / web.page);
      check(g, at, box.h * 0.26, easeOut(part(p, 0.42 + (first - nth) * 0.07, 0.56 + (first - nth) * 0.07)), 9, theme.colors.good);
    });
    cylinder(g, scene, web.left, web, far);
    cylinder(g, scene, web.right, web, far);
    g.restore();
    command(g, shot);
  },
});

/** A torn edge of paper, from top to bottom, with teeth that are the same on both halves. */
const tear = (key: number, high: number): number[] => Array.from({ length: 17 }, (_, nth) => (noise(key, nth) - 0.5) * 42 + Math.sin((nth / 16) * Math.PI * 2) * high * 0.05);

/** The web breaks: the paper tears across in full run, both halves spring back, and the press stands still. */
export const webBreak = defineAnimation<"run">({
  id: "front-page/web-break",
  handles: "run",
  when: { ok: false },
  draw(g, shot) {
    const { p, out, scene, theme, seconds } = shot;
    const web = webOf(scene);
    const stock = stockOf(scene);
    const come = easeOut(part(p, 0, 0.16));
    const far = run(p, 0.44) * (900 + 620 * seconds);
    const k = part(p, 0.44, 0.62);
    const back = easeOut(k);
    const middle = (web.left + web.right) / 2;
    const teeth = tear(5, web.high);
    g.save();
    g.globalAlpha *= come * (1 - out);
    g.translate(0, (1 - come) * -50);
    if (k <= 0) paperWeb(g, scene, web, web.left, web.right, far);
    else {
      for (const side of [-1, 1] as const) {
        const gap = 26 + back * (web.right - web.left) * 0.15;
        const root = side < 0 ? web.left : web.right;
        g.save();
        // Each half hangs from its roller, and its loose end drops.
        g.translate(root, web.y);
        g.rotate(-side * 0.11 * back + side * 0.018 * Math.sin(k * 9) * (1 - k));
        g.translate(-root, -web.y);
        const edge = teeth.map((x, nth) => ({ x: middle + side * gap + x, y: web.y - web.high / 2 + (web.high * nth) / 16 }));
        const outline = (shift: number) => {
          g.beginPath();
          g.moveTo(root, web.y - web.high / 2);
          for (const { x, y } of edge) g.lineTo(x + side * shift, y);
          g.lineTo(root, web.y + web.high / 2);
          g.closePath();
        };
        g.save();
        g.translate(9, 18);
        outline(0);
        g.fillStyle = fade("#000000", 0.2);
        g.fill();
        g.restore();
        outline(0);
        g.fillStyle = mix(stock.paper, "#ffffff", stock.isLight ? 0.7 : 0.25);
        g.fill();
        // Torn paper shows its fibers along the edge, so the print begins a little further in.
        outline(9);
        g.clip();
        const [a, b] = side < 0 ? [web.left, middle + 60] : [middle - 60, web.right];
        paperWeb(g, scene, web, a, b, far);
        g.restore();
      }
      for (let nth = 0; nth < 16; nth++) {
        const fly = part(p, 0.44, 0.74 + 0.2 * noise(nth, 2));
        if (fly <= 0 || fly >= 1) continue;
        const angle = noise(nth, 3) * Math.PI * 2;
        const size = 5 + 11 * noise(nth, 4);
        g.save();
        g.translate(middle + Math.cos(angle) * 190 * easeOut(fly), web.y + (noise(nth, 5) - 0.5) * web.high + Math.sin(angle) * 90 * easeOut(fly) + 220 * fly * fly);
        g.rotate(angle + fly * 5);
        g.fillStyle = fade(nth % 4 === 0 ? theme.colors.bad : mix(stock.paper, "#ffffff", 0.5), 1 - fly ** 3);
        g.fillRect(-size / 2, -size / 3, size, size * 0.66);
        g.restore();
      }
    }
    cylinder(g, scene, web.left, web, far);
    cylinder(g, scene, web.right, web, far);
    if (k > 0) {
      // A red flag goes down on either side: the press is stopped.
      for (const x of [web.left, web.right]) {
        const drop = easeOut(part(p, 0.5, 0.62));
        const lamp = { x: x - web.roller / 2, y: web.y - web.high / 2 - 34 + (web.high + 68) * 0.5 - 21, w: web.roller * drop, h: 42 };
        g.fillStyle = theme.colors.bad;
        g.fillRect(lamp.x, lamp.y, lamp.w, lamp.h);
      }
    }
    g.restore();
    command(g, shot);
  },
  affect: ({ p }) => ({ shake: 9 * part(p, 0.44, 0.455) * (1 - part(p, 0.47, 0.68)), dark: 0.24 * part(p, 0.44, 0.56) }),
});

/** A commit prints the page: the cylinder of the press rolls over it from top to bottom, and leaves it black and crisp. */
export const impression = defineAnimation<"commit">({
  id: "front-page/impression",
  handles: "commit",
  draw(g, { p, out, scene, data }) {
    const view = pageView(scene);
    const stock = stockOf(scene);
    const k = easeInOut(part(p, 0.04, 0.78));
    const thick = clamp(view.h * 0.15, 90, 150);
    const y = view.y - thick * 1.1 + (view.h + thick * 2.2) * k;
    const alpha = (1 - out) * part(p, 0, 0.06);
    g.save();
    g.globalAlpha *= alpha;
    // Right behind the cylinder the ink is wet.
    const wet = 210;
    const sheen = g.createLinearGradient(0, y - thick / 2 - wet, 0, y - thick / 2);
    sheen.addColorStop(0, fade(stock.ink, 0));
    sheen.addColorStop(1, fade(stock.ink, 0.17));
    g.fillStyle = sheen;
    const top = Math.max(view.y, y - thick / 2 - wet);
    const foot = Math.min(view.y + view.h, y - thick / 2);
    if (foot > top) g.fillRect(view.x, top, view.w, foot - top);
    if (k < 1) {
      const body = { x: view.x - 18, y: y - thick / 2, w: view.w + 36, h: thick };
      shadow(g, body, 34);
      barrel(g, scene, body);
      // The page is on the plate around it, and comes around as it rolls.
      g.save();
      g.beginPath();
      g.rect(view.x, body.y, view.w, body.h);
      g.clip();
      g.fillStyle = fade(stock.steel[0], 0.5);
      for (let row = 0; row < 12; row++) {
        const at = (((row / 12 + (k * (view.h + thick * 2)) / (thick * 1.57)) % 1) + 1) % 1;
        const lineY = y + (thick / 2) * Math.cos(at * Math.PI);
        const high = 7 * Math.sin(at * Math.PI);
        for (let column = 0; column < 6; column++) {
          const w = view.w / 6;
          if (noise(row, column + 40) > 0.16) g.fillRect(view.x + column * w + 12, lineY - high / 2, (w - 24) * (0.55 + 0.45 * noise(row, column)), high);
        }
      }
      g.restore();
      for (const x of [body.x - 30, body.x + body.w]) barrel(g, scene, { x, y: y - thick * 0.19, w: 30, h: thick * 0.38 });
    }
    g.restore();
    notice(g, scene, data.subject, part(p, 0.06, 0.4), part(p, 0.04, 0.16) * (1 - clamp(out * 2)));
  },
  affect: ({ p }) => ({ shake: 2.2 * pulse(part(p, 0.1, 0.72)) }),
});

/** A commit as a finished edition: folded papers drop onto a pile, one for each commit so far, and a string ties them up. */
export const bundle = defineAnimation<"commit">({
  id: "front-page/bundle",
  handles: "commit",
  draw(g, { p, out, scene, data, theme, frame }) {
    const stock = stockOf(scene);
    const count = clamp(scene.steps.filter(({ step, start }) => step.action === "commit" && start <= scene.t).length + 3, 4, 9);
    const isWide = frame.width > frame.height;
    const w = frame.width * (isWide ? 0.4 : 0.6);
    const h = w * 0.5;
    const step = 11;
    const at = { x: frame.width / 2, y: stand(scene).at.y };
    g.save();
    g.globalAlpha *= 1 - out;
    for (let nth = 0; nth < count; nth++) {
      const k = easeInOut(part(p, 0.02 + (nth / count) * 0.28, 0.2 + (nth / count) * 0.28));
      if (k <= 0) continue;
      const box = { x: -w / 2, y: -h / 2, w, h };
      g.save();
      g.translate(at.x + (noise(nth, 61) - 0.5) * 10, at.y + ((count - 1) / 2 - nth) * step - (1 - k) * (at.y + h));
      g.rotate((noise(nth, 62) - 0.5) * 0.03 + (1 - k) * 0.12 * (nth % 2 ? 1 : -1));
      shadow(g, box, 7 + 40 * (1 - k));
      g.save();
      g.beginPath();
      g.rect(box.x, box.y, box.w, box.h);
      g.clip();
      // Folded once, so only the upper half of the page is on top.
      thumbnail(g, scene, { ...box, h: h * 2 * printOf(frame) }, 1);
      g.restore();
      g.fillStyle = fade(stock.ink, 0.35);
      g.fillRect(box.x, box.y + h - 1.5, w, 1.5);
      g.restore();
    }
    const tie = easeInOut(part(p, 0.5, 0.68));
    const top = { x: at.x, y: at.y - ((count - 1) / 2) * step };
    const string = mix(theme.colors.look, "#ffffff", 0.1);
    const across = (a: Point, b: Point) => {
      for (const [shift, width, color] of [[4, 7, fade("#000000", 0.25)], [0, 6, string], [-1, 2, mix(string, "#ffffff", 0.45)]] as const) {
        g.beginPath();
        g.moveTo(a.x, a.y + shift);
        g.lineTo(a.x + (b.x - a.x) * tie, a.y + (b.y - a.y) * tie + shift);
        g.lineWidth = width;
        g.lineCap = "butt";
        g.strokeStyle = color;
        g.stroke();
      }
    };
    if (tie > 0) {
      across({ x: top.x - w / 2 - 3, y: top.y + 4 }, { x: top.x + w / 2 + 3, y: top.y - 4 });
      across({ x: top.x + 3, y: top.y - h / 2 - 3 }, { x: top.x - 3, y: top.y + h / 2 + 3 });
    }
    const knot = easeOut(part(p, 0.68, 0.8));
    if (knot > 0) {
      for (const side of [-1, 1]) {
        g.beginPath();
        g.ellipse(top.x + side * 24 * knot, top.y - 8 * knot, 25 * knot, 12 * knot, side * -0.35, 0, Math.PI * 2);
        g.lineWidth = 6;
        g.strokeStyle = string;
        g.stroke();
        g.beginPath();
        g.moveTo(top.x, top.y);
        g.quadraticCurveTo(top.x + side * 24, top.y + 24 * knot, top.x + side * 32 * knot, top.y + 44 * knot);
        g.stroke();
      }
      g.beginPath();
      g.arc(top.x, top.y, 9 * knot, 0, Math.PI * 2);
      g.fillStyle = mix(string, "#000000", 0.2);
      g.fill();
    }
    g.restore();
    notice(g, scene, data.subject, part(p, 0.06, 0.4), part(p, 0.04, 0.16) * (1 - clamp(out * 2)));
  },
});
