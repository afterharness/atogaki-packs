import { clamp, defineOpening, easeInOut, easeOut, fade, fitText, glow, mix, part, safeArea, vignette, write, type Box, type Brush, type OpeningShot, type Point } from "@atogaki/stage";
import { doubleRule, noise, shadow, stockOf, traceLines } from "./paper.js";

/** The cold opens: the night shift at the press, where tomorrow's paper is made. */

const TURN = Math.PI * 2;

/** The press hall at night. */
function hall(g: Brush, { frame: { width, height }, theme }: OpeningShot, at: Point): void {
  g.fillStyle = mix(theme.start.sky, "#000000", 0.62);
  g.fillRect(0, 0, width, height);
  glow(g, at, Math.hypot(width, height) * 0.6, theme.start.horizon, 1.1);
}

/** Columns and rows of the dots in the photograph. */
const DOTS = { across: 104, down: 66 };

/** The dark plains of the moon: where they are on it, and how wide. */
const PLAINS = [[-0.35, -0.38, 0.34], [0.2, -0.52, 0.24], [0.46, -0.12, 0.2], [-0.5, 0.3, 0.26], [0.1, 0.52, 0.3], [0.52, 0.42, 0.16]] as const;

/** How dark the photograph is at a spot, from 0 to 1: a city by night, a large moon, and an airship in front of it. */
function darkness(x: number, y: number): number {
  const moon = Math.hypot(x - 0.64, (y - 0.36) * 0.64) / 0.19;
  const plain = Math.max(0, ...PLAINS.map(([px, py, r]) => 1 - Math.hypot((x - 0.64) / 0.19 - px, ((y - 0.36) * 0.64) / 0.19 - py) / r));
  let dark = moon < 1 ? 0.04 + 0.24 * clamp(plain * 2.4) + 0.14 * moon ** 6 : 0.9 - 0.5 * Math.exp(-(moon - 1) * 2.6);
  if (((x - 0.58) / 0.135) ** 2 + ((y - 0.38) / 0.062) ** 2 < 1) dark = 0.97 - (y < 0.365 ? 0.24 : 0);
  if (x > 0.55 && x < 0.61 && y > 0.43 && y < 0.462) dark = 1;
  if (x > 0.44 && x < 0.468 && Math.abs(y - 0.38) < 0.075) dark = 1;
  const block = Math.floor(x * 17);
  const roof = 0.9 - 0.42 * noise(block, 7) - (block === 4 ? 0.12 : 0);
  if (y > roof) {
    const isWindow = noise(Math.floor(x * 92), Math.floor(y * 52) + 3) > 0.74 && Math.floor(x * 92) % 2 === 0;
    dark = isWindow ? 0.12 : 1;
  }
  return clamp(dark);
}

/** The photograph as what it is: black dots of different sizes. */
function photograph(g: Brush, { x, y, w, h }: Box, paper: string, ink: string): void {
  g.fillStyle = paper;
  g.fillRect(x, y, w, h);
  const step = w / DOTS.across;
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  g.beginPath();
  for (let row = 0; row <= DOTS.down * 2; row++) {
    for (let column = 0; column <= DOTS.across; column++) {
      const spot = { x: (column + (row % 2) / 2) / DOTS.across, y: row / (DOTS.down * 2) };
      const r = step * 0.56 * Math.sqrt(darkness(spot.x, spot.y));
      if (r < step * 0.08) continue;
      g.moveTo(x + spot.x * w + r, y + spot.y * h);
      g.arc(x + spot.x * w, y + spot.y * h, r, 0, TURN);
    }
  }
  g.fillStyle = ink;
  g.fill();
  g.restore();
}

/** Size of the page that is drawn here, in its own units. */
const SHEET = { w: 1000, h: 1380 };
const PHOTO: Box = { x: 60, y: 470, w: 640, h: 406 };

/** A front page around the origin, as wide as `w`, with a headline on it. */
function frontPage(g: Brush, shot: OpeningShot, w: number, words: string): void {
  const { scene, theme } = shot;
  const { fresh, ink } = stockOf(scene);
  const k = w / SHEET.w;
  g.save();
  g.scale(k, k);
  g.translate(-SHEET.w / 2, -SHEET.h / 2);
  shadow(g, { x: 0, y: 0, ...SHEET }, 30);
  g.fillStyle = fresh;
  g.fillRect(0, 0, SHEET.w, SHEET.h);
  // The head of the page stands for a name, and spells none.
  g.fillStyle = ink;
  for (const [x, wide] of [[250, 120], [388, 60], [466, 190], [674, 76]] as const) g.fillRect(x, 58, wide, 50);
  doubleRule(g, 60, 140, SHEET.w - 120, ink, 7);
  const font = theme.fonts.display;
  const fit = fitText(g, scene, words, { w: SHEET.w - 130, h: 270 }, { most: 168, least: 48, weight: 800, font, leading: 1.06 });
  for (const [index, line] of fit.lines.entries()) write(g, scene, line, SHEET.w / 2, 306 + (index - (fit.lines.length - 1) / 2) * fit.row, { size: fit.size, color: ink, weight: 800, font, align: "center", scenery: true });
  photograph(g, PHOTO, fresh, ink);
  g.beginPath();
  for (const [x, y, wide, rows, key] of [[730, 470, 210, 24, 1], [60, 912, 205, 24, 2], [290, 912, 205, 24, 3], [520, 912, 205, 24, 4], [750, 912, 190, 24, 5]] as const) traceLines(g, x, y, wide, { key, pitch: 17, to: rows });
  g.fillStyle = fade(ink, 0.8);
  g.fill();
  g.restore();
}

/** What the headline says: what the session committed, if it did, as that is the news. */
function news({ scene, words }: OpeningShot): string {
  for (const { step } of scene.steps) if (step.action === "commit") return step.data.subject.replace(/^[a-z]+(\([^)]*\))?!?: */, "");
  return words;
}

/** When the newspaper stops. */
const STOPS = 0.56;

/** The front page spins out of the dark and stops right in front of the camera. */
export const extra = defineOpening({
  id: "front-page/extra",
  alone: true,
  draw(g, shot) {
    const { p, frame, theme } = shot;
    const { width, height } = frame;
    const area = safeArea(frame, 0);
    const c = { x: width / 2, y: area.y + area.h * 0.5 };
    hall(g, shot, c);
    const comes = part(p, -0.12, STOPS);
    const after = part(p, STOPS, 1);
    const full = Math.min(width * 0.94, area.h * 1.05);
    const size = full * (0.06 + 0.94 * comes ** 1.7) * (1 + 0.05 * Math.sin(Math.min(1, after * 4) * Math.PI) + 0.07 * easeInOut(after));
    const angle = (1 - comes) * TURN * 2.6 * (1.25 - 0.25 * comes) - 0.05;
    const words = news(shot);
    // Light behind it, in rays that turn the other way.
    g.save();
    g.translate(c.x, c.y);
    for (let ray = 0; ray < 18; ray++) {
      const a = (ray / 18) * TURN - p * 0.5;
      g.beginPath();
      g.moveTo(0, 0);
      g.arc(0, 0, Math.hypot(width, height), a, a + TURN / 36);
      g.fillStyle = fade(theme.start.line, 0.1 + 0.12 * comes);
      g.fill();
    }
    g.translate(0, size * 0.1 * comes);
    for (const back of comes < 1 ? [3, 2, 1, 0] : [0]) {
      g.save();
      g.globalAlpha = back ? 0.2 : 1;
      g.rotate(angle + back * 0.13 * (1 - comes * 0.5));
      frontPage(g, shot, size, words);
      g.restore();
    }
    g.restore();
    vignette(g, frame, c, "#000000", 0.7);
  },
  affect: ({ p }) => ({ shake: 20 * part(p, STOPS, STOPS + 0.01) * (1 - part(p, STOPS + 0.03, 0.85)) }),
});

/** Black dots on paper, larger than a head. The camera backs off, and they turn out to be the picture on the front page. */
export const halftone = defineOpening({
  id: "front-page/halftone",
  alone: true,
  draw(g, shot) {
    const { p, frame } = shot;
    const { width, height } = frame;
    const area = safeArea(frame, 0);
    const c = { x: width / 2, y: area.y + area.h * 0.5 };
    const back = easeInOut(part(p, -0.14, 0.86));
    // Every moment it is further away by the same share, or the end would rush by.
    const near = Math.min(width, height) * 30;
    const whole = Math.min(width * 0.9, area.h * 0.78);
    const size = near * (whole / near) ** back;
    const from = { x: PHOTO.x + PHOTO.w * 0.655, y: PHOTO.y + PHOTO.h * 0.455 };
    const gone = part(back, 0.55, 1);
    const eye = { x: from.x + (SHEET.w / 2 - from.x) * easeInOut(gone), y: from.y + (SHEET.h / 2 - from.y) * easeInOut(gone) };
    const k = size / SHEET.w;
    hall(g, shot, c);
    g.save();
    g.translate(c.x, c.y);
    g.rotate(0.5 * (1 - back) - 0.03);
    g.translate((SHEET.w / 2 - eye.x) * k, (SHEET.h / 2 - eye.y) * k);
    frontPage(g, shot, size, news(shot));
    g.restore();
    vignette(g, frame, c, "#000000", 0.55);
  },
});

/** Over and under the camera, endless paper runs out of the press, faster and faster. */
export const nightRun = defineOpening({
  id: "front-page/night-run",
  alone: true,
  draw(g, shot) {
    const { p, scene, frame, theme } = shot;
    const { width, height } = frame;
    const { fresh, ink } = stockOf(scene);
    const area = safeArea(frame, 0);
    const c = { x: width / 2, y: area.y + area.h * 0.5 };
    const short = Math.min(width, height);
    const black = mix(theme.start.sky, "#000000", 0.62);
    hall(g, shot, c);
    const run = 2.5 * p + 15 * p ** 2.4;
    const long = 2.3;
    const wide = width > height ? 1.06 : 0.72;
    const edge = 7.5;
    for (const side of [1, -1]) {
      const high = side === 1 ? short * 0.5 : short * 0.56;
      const at = (x: number, z: number): [number, number] => [c.x + (x * short * 0.9) / z, c.y + (side * high) / z];
      const quad = (x1: number, x2: number, near: number, far: number): void => {
        const [a, b] = [Math.max(0.3, near), Math.min(edge, far)];
        if (b <= a) return;
        g.moveTo(...at(x1, a));
        g.lineTo(...at(x2, a));
        g.lineTo(...at(x2, b));
        g.lineTo(...at(x1, b));
        g.closePath();
      };
      for (let lane = -2; lane <= 2; lane++) {
        const middle = lane * wide * 1.13;
        g.beginPath();
        quad(middle - wide / 2, middle + wide / 2, 0.3, edge);
        g.fillStyle = mix(fresh, black, side === 1 ? 0.12 : 0.42);
        g.fill();
        const shift = (run * (lane % 2 ? 1 : 1.06) + lane * 0.7 + (side === 1 ? 0 : 1.1)) % long;
        for (const shade of [1, 0.5]) {
          g.beginPath();
          for (let page = -1; page < 5; page++) {
            // The head of a page comes out of the press last, so it is the far end.
            const top = page * long - shift + long;
            const put = (x: number, y: number, w: number, h: number) => quad(middle + (x - 0.5) * wide, middle + (x + w - 0.5) * wide, top - (y + h) * long, top - y * long);
            if (shade === 1) {
              put(0.06, 0.03, 0.88, 0.012);
              put(0.2, 0.05, 0.6, 0.05);
              put(0.08, 0.13, 0.84, 0.06);
              put(0.16, 0.21, 0.68, 0.06);
              put(0.06, 0.31, 0.58, 0.27);
              put(0, 0.99, 1, 0.006);
            } else {
              for (let row = 0; row < 17; row++) put(0.69, 0.31 + row * 0.016, 0.25, 0.008);
              for (let row = 0; row < 21; row++) for (let column = 0; column < 4; column++) put(0.06 + column * 0.226, 0.62 + row * 0.016, 0.2 * (row % 6 === 5 ? 0.55 : 1), 0.008);
            }
          }
          g.fillStyle = fade(ink, 0.88 * shade);
          g.fill();
        }
      }
      // It gets lost in the dark of the hall, towards the press.
      const [, y] = at(0, edge);
      const haze = g.createLinearGradient(0, y, 0, c.y + side * high * 1.1);
      haze.addColorStop(0, black);
      haze.addColorStop(0.16, fade(black, 0.78));
      haze.addColorStop(0.55, fade(black, 0.12));
      haze.addColorStop(1, fade(black, 0));
      g.fillStyle = haze;
      g.fillRect(0, side === 1 ? y : 0, width, side === 1 ? height - y : y);
    }
    // The press at the end: its cylinders against the light, and the lamp above them.
    const r = short * 0.072;
    glow(g, c, short * (0.55 + 0.35 * p), mix(theme.start.line, "#ffe2b0", 0.75), 1.2 + 0.8 * p);
    for (const way of [-1, 1]) {
      const y = c.y + way * r * 0.98;
      const steel = g.createLinearGradient(0, y - r, 0, y + r);
      const tones = stockOf(scene).steel;
      steel.addColorStop(0, mix(tones[0], black, 0.5));
      steel.addColorStop(way === 1 ? 0.25 : 0.75, tones[2]);
      steel.addColorStop(0.5, tones[1]);
      steel.addColorStop(1, mix(tones[0], black, 0.5));
      g.fillStyle = steel;
      g.fillRect(-10, y - r, width + 20, r * 2);
      g.fillStyle = fade(black, 0.5);
      for (let bolt = 0; bolt < 40; bolt++) {
        const a = ((bolt % 8) / 8) * TURN + run * 2.4;
        if (Math.cos(a) > 0) g.fillRect(width * (Math.floor(bolt / 8) / 4 - 0.02), y + Math.sin(a) * r * 0.94, width * 0.04, 4 * Math.cos(a) + 1);
      }
    }
    vignette(g, frame, c, black, 0.75);
  },
  affect: ({ p }) => ({ shake: 4 + 12 * p }),
});
