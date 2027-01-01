import { clamp, defineOpening, easeInOut, easeOut, fade, glow, mix, part, ring, rounded, safeArea, vignette, type Brush, type OpeningShot, type Point } from "@atogaki/stage";
import { disc } from "./hardware.js";
import { noise } from "./wave.js";

/** The cold opens: the moment before the first note, and the first note. */

const TURN = Math.PI * 2;
const around = (at: Point, far: number, a: number): Point => ({ x: at.x + Math.cos(a) * far, y: at.y + Math.sin(a) * far });

/** The studio with its lights out. */
function dim(g: Brush, { frame: { width, height }, theme }: OpeningShot, at: Point, color: string, strength: number): void {
  g.fillStyle = mix(theme.start.sky, "#000000", 0.62);
  g.fillRect(0, 0, width, height);
  glow(g, at, Math.hypot(width, height) * 0.6, color, strength);
}

/** When the needle is in the groove. */
const DOWN = 0.34;

/** The needle comes down on the record, and the music runs out of the groove as light. */
export const needle = defineOpening({
  id: "mixdown/needle",
  alone: true,
  draw(g, shot) {
    const { p, seconds, frame, theme } = shot;
    const { width, height } = frame;
    const { colors, start } = theme;
    const area = safeArea(frame, 0);
    const short = Math.min(width, height);
    const isWide = width > height;
    const touch = { x: width * (isWide ? 0.56 : 0.52), y: area.y + area.h * (isWide ? 0.5 : 0.46) };
    const plays = part(p, DOWN, 1);
    // The record is so close that its middle is outside of the frame.
    const c = { x: touch.x - short * 0.62, y: touch.y + short * 0.72 };
    const groove = Math.hypot(touch.x - c.x, touch.y - c.y);
    const at = Math.atan2(touch.y - c.y, touch.x - c.x);
    const turned = p * seconds * 0.9;
    dim(g, shot, touch, start.ground, 0.9);
    const outer = groove * 1.5;
    disc(g, c, outer, mix(start.sky, "#000000", 0.78));
    for (let line = 0; line < 64; line++) {
      const r = groove * (0.44 + 1.04 * (line / 64));
      g.beginPath();
      g.arc(c.x, c.y, r, 0, TURN);
      g.lineWidth = 1.3 + 1.2 * noise(line, 3);
      g.strokeStyle = fade(start.line, 0.2 + 0.34 * noise(line, 4));
      g.stroke();
    }
    // Light lies still on the record while the record turns below it.
    for (let step = 0; step < 24; step++) {
      const [middle, half, alpha] = [at - 0.1, 0.34 * (1 - step / 24) ** 1.4, 0.021];
      g.beginPath();
      g.moveTo(c.x, c.y);
      g.arc(c.x, c.y, outer, middle - half, middle + half);
      g.closePath();
      g.fillStyle = fade(colors.agent, alpha * (1 + 0.5 * plays));
      g.fill();
    }
    // The label, and a mark on it that shows the turning.
    disc(g, c, groove * 0.4, colors.files[0] as string);
    disc(g, c, groove * 0.36, mix(colors.files[0] as string, colors.agent, 0.45));
    for (let mark = 0; mark < 8; mark++) {
      g.beginPath();
      g.arc(c.x, c.y, groove * 0.29, turned + (mark / 8) * TURN, turned + (mark / 8 + 0.08) * TURN);
      g.lineWidth = groove * 0.08;
      g.strokeStyle = colors.files[(mark + 1) % 8] as string;
      g.stroke();
    }
    if (plays > 0) {
      // What has been played stands up from its groove as bars, and is carried away with the record.
      const swept = 0.1 + plays * 2.5;
      const bars = 150;
      g.lineCap = "round";
      for (let bar = 0; bar < bars; bar++) {
        const back = (bar / bars) * 2.5;
        if (back > swept - 0.1) break;
        const key = Math.floor((turned * 60 - bar) / 1);
        const beat = 0.5 + 0.5 * Math.cos(back * 9);
        const loud = (0.25 + 0.75 * noise(key & 255, 7)) * (0.35 + 0.65 * beat) * clamp(1.2 - back / 3);
        const a = at - back;
        const long = short * 0.25 * loud * (1 + 0.35 * (1 - plays)) * part(back, 0, 0.1);
        const color = colors.files[Math.floor(back * 3.2) % 8] as string;
        const [from, to] = [around(c, groove - long * 0.5, a), around(c, groove + long, a)];
        g.beginPath();
        g.moveTo(from.x, from.y);
        g.lineTo(to.x, to.y);
        g.lineWidth = short * 0.0085;
        g.strokeStyle = fade(mix(color, "#ffffff", 0.14), 0.95);
        g.stroke();
      }
      g.beginPath();
      g.arc(c.x, c.y, groove, at - swept, at);
      g.lineWidth = 5;
      g.strokeStyle = mix(colors.agent, "#ffffff", 0.4);
      g.stroke();
      for (const late of [0, 0.14, 0.28]) ring(g, touch, short * 1.1 * easeOut(part(plays, late, 0.7 + late)), 9 * (1 - part(plays, late, 0.7 + late)), fade(colors.agent, 0.55 * (1 - part(plays, late, 0.7 + late))));
      glow(g, touch, short * 0.5, colors.agent, 1.5 * (1 - 0.55 * plays));
    }
    // The arm, held over the record, with its shadow below it that comes closer.
    const lift = (1 - part(p, -0.1, DOWN)) ** 1.5;
    const jolt = plays > 0 ? Math.sin(plays * 60) * 3 * (1 - plays) : 0;
    const long = short * 0.95;
    const arm = (dx: number, dy: number, alpha?: number): void => {
      const color = (tone: string) => (alpha === undefined ? tone : fade("#000000", alpha));
      g.save();
      g.translate(touch.x + dx, touch.y + dy);
      g.rotate(-0.72);
      const tube = g.createLinearGradient(0, -short * 0.03, 0, short * 0.012);
      tube.addColorStop(0, color(mix(colors.onPanel, "#ffffff", 0.5)));
      tube.addColorStop(0.5, color(mix(start.line, colors.onPanel, 0.3)));
      tube.addColorStop(1, color(mix(start.line, "#000000", 0.5)));
      g.fillStyle = tube;
      g.fillRect(short * 0.14, -short * 0.085, long, short * 0.034);
      // The head, and the needle below it.
      rounded(g, { x: -short * 0.03, y: -short * 0.108, w: short * 0.2, h: short * 0.076 }, short * 0.014);
      g.fillStyle = color(colors.files[2] as string);
      g.fill();
      if (alpha === undefined) {
        g.fillStyle = fade("#ffffff", 0.4);
        g.fillRect(-short * 0.02, -short * 0.1, short * 0.18, short * 0.01);
      }
      g.beginPath();
      g.moveTo(short * 0.002, -short * 0.034);
      g.lineTo(short * 0.045, -short * 0.034);
      g.lineTo(0, 0);
      g.closePath();
      g.fillStyle = color(colors.onPanel);
      g.fill();
      g.restore();
    };
    arm(short * (0.03 + 0.14 * lift), short * (0.04 + 0.2 * lift), 0.42);
    arm(-short * 0.03 * lift, -short * 0.24 * lift + jolt);
    vignette(g, frame, touch, mix(start.sky, "#000000", 0.75), 0.85);
  },
  affect: ({ p }) => ({ shake: 11 * part(p, DOWN, DOWN + 0.01) * (1 - part(p, DOWN + 0.03, 0.6)), lens: { zoom: 1.22 - 0.22 * easeInOut(part(p, 0.2, 1)) } }),
});

/** The blows of the drum, and how hard each of them is. */
const BEATS = [[0.02, 0.55], [0.34, 0.75], [0.66, 1.15]] as const;

/** How far a blow has pushed things at a moment, from 0 to a little over 1. It swings back behind its rest, and after the last one a low tone keeps it going. */
const push = (p: number): number => BEATS.reduce((sum, [when, hard]) => (p < when ? sum : sum + hard * Math.exp(-(p - when) * 10) * Math.cos((p - when) * 30)), 0) + (p > 0.66 ? 0.3 * part(p, 0.7, 0.8) * Math.sin((p - 0.66) * 75) : 0);

/** A loudspeaker in the dark, as large as the frame. Three beats, and each of them is harder. */
export const speaker = defineOpening({
  id: "mixdown/speaker",
  alone: true,
  draw(g, shot) {
    const { p, frame, theme } = shot;
    const { width, height } = frame;
    const { colors, start } = theme;
    const area = safeArea(frame, 0);
    const c = { x: width / 2, y: area.y + area.h * 0.5 };
    const short = Math.min(width, height);
    const r = short * 0.47;
    const pushed = push(p);
    const last = BEATS.reduce((found, [when], index) => (p >= when ? index : found), 0);
    const [when, hard] = BEATS[last] as (typeof BEATS)[number];
    const color = [colors.files[1], colors.files[5], colors.files[0]][last] as string;
    const since = part(p, when, when + 0.32);
    dim(g, shot, c, color, (last === 2 ? 0.75 : 0.35) + 0.9 * hard * (1 - since));
    // Rings of sound that run out behind it, as jagged as the sound is.
    for (const [beat, [starts, strong]] of BEATS.entries()) {
      if (p < starts) continue;
      for (let wave = 0; wave < 4; wave++) {
        const k = part(p, starts + wave * 0.022, starts + 0.36 + wave * 0.03);
        if (k <= 0 || k >= 1) continue;
        g.beginPath();
        for (let step = 0; step <= 220; step++) {
          const a = (step / 220) * TURN;
          const spike = noise((step % 220) + beat * 300, wave + 9) * short * 0.09 * strong * (1 - k);
          const spot = around(c, r * 1.05 + easeOut(k) * Math.hypot(width, height) * 0.5 * strong + (step % 2 ? spike : 0), a);
          g.lineTo(spot.x, spot.y);
        }
        g.closePath();
        g.lineWidth = (10 - wave * 2) * (1 - k) * strong;
        g.strokeStyle = fade(wave % 2 ? colors.agent : ([colors.files[1], colors.files[5], colors.files[0]][beat] as string), 1 - k);
        g.stroke();
      }
    }
    const metal = mix(start.line, colors.onPanel, 0.18);
    const black = mix(start.sky, "#000000", 0.55);
    // The basket with its screws.
    disc(g, { x: c.x, y: c.y + short * 0.014 }, r * 1.045, "#000000");
    const rim = g.createLinearGradient(c.x - r, c.y - r, c.x + r, c.y + r);
    rim.addColorStop(0, mix(metal, "#ffffff", 0.45));
    rim.addColorStop(0.5, mix(metal, black, 0.45));
    rim.addColorStop(1, mix(metal, "#ffffff", 0.12));
    disc(g, c, r * 1.03, rim as unknown as string);
    disc(g, c, r * 0.94, black);
    for (let screw = 0; screw < 8; screw++) {
      const spot = around(c, r * 0.985, (screw / 8) * TURN + 0.2);
      disc(g, spot, r * 0.022, mix(metal, "#000000", 0.55));
      disc(g, { x: spot.x - 1, y: spot.y - 1 }, r * 0.016, mix(metal, "#ffffff", 0.4));
    }
    // The surround rolls in and out with every blow.
    for (let fold = 0; fold < 7; fold++) {
      const far = r * (0.93 - fold * 0.021 + 0.012 * pushed * (fold / 7));
      disc(g, c, far, mix(black, metal, 0.1 + 0.26 * Math.sin(((fold + 0.5) / 7) * Math.PI) * (1 + 0.3 * pushed)));
    }
    // The cone. It comes towards the camera, so its inner parts grow the most.
    const rings = 34;
    for (let index = 0; index <= rings; index++) {
      const k = index / rings;
      const grow = 1 + 0.34 * pushed * k ** 1.4;
      const far = r * (0.785 - 0.5 * k) * grow;
      const shade = mix(mix(black, start.ground, 0.75), black, 0.72 * k * (1 - 0.6 * clamp(pushed)));
      disc(g, c, far, mix(shade, color, 0.05 + 0.26 * clamp(pushed) * (1 - 0.5 * k) + (index % 2 ? 0.02 : 0)));
    }
    const sheen = g.createLinearGradient(c.x - r * 0.6, c.y - r * 0.7, c.x + r * 0.5, c.y + r * 0.6);
    sheen.addColorStop(0, fade("#ffffff", 0.15));
    sheen.addColorStop(0.45, fade("#ffffff", 0));
    sheen.addColorStop(1, fade("#000000", 0.3));
    disc(g, c, r * 0.785, sheen as unknown as string);
    // The cap in the middle.
    const cap = r * 0.285 * (1 + 0.42 * pushed);
    disc(g, { x: c.x, y: c.y + cap * 0.07 }, cap * 1.05, fade("#000000", 0.5));
    const dome = g.createRadialGradient(c.x - cap * 0.35, c.y - cap * 0.4, cap * 0.05, c.x, c.y, cap);
    dome.addColorStop(0, mix(metal, "#ffffff", 0.55));
    dome.addColorStop(0.35, mix(metal, color, 0.3));
    dome.addColorStop(1, mix(black, color, 0.22));
    disc(g, c, cap, dome as unknown as string);
    // Dust jumps off it.
    for (const [beat, [starts, strong]] of BEATS.entries()) {
      const k = part(p, starts, starts + 0.34);
      if (k <= 0 || k >= 1) continue;
      for (let grain = 0; grain < 80; grain++) {
        const a = noise(grain + beat * 100, 21) * TURN;
        const far = r * (0.25 + 0.55 * noise(grain + beat * 100, 22)) + short * 0.62 * strong * easeOut(k) * (0.3 + 0.7 * noise(grain + beat * 100, 23));
        const spot = around(c, far, a);
        disc(g, { x: spot.x, y: spot.y + short * 0.1 * k * k }, (2 + 5 * noise(grain, 24)) * (1 + k * strong), fade(grain % 3 ? colors.agent : color, 0.85 * (1 - k)));
      }
    }
    vignette(g, frame, c, mix(start.sky, "#000000", 0.75), 0.7);
  },
  affect: ({ p }) => {
    const pushed = clamp(push(p), 0, 1.2);
    return { shake: 20 * BEATS.reduce((sum, [when, hard]) => sum + (p >= when ? hard * (1 - part(p, when, when + 0.2)) ** 2 : 0), 0), lens: { zoom: 1 + 0.1 * pushed } };
  },
});

/** A wall of lights that is the sound: it builds up, goes silent for a moment, and drops. */
export const drop = defineOpening({
  id: "mixdown/drop",
  alone: true,
  draw(g, shot) {
    const { p, age, frame, theme } = shot;
    const { width, height } = frame;
    const { colors, start } = theme;
    const area = safeArea(frame, 0);
    const c = { x: width / 2, y: area.y + area.h * 0.5 };
    const short = Math.min(width, height);
    const builds = part(p, -0.12, 0.5);
    const rests = p >= 0.5 && p < 0.62;
    const falls = part(p, 0.62, 1);
    dim(g, shot, c, colors.files[0] as string, rests ? 0.05 : 0.25 * builds + 1.2 * (falls > 0 ? (1 - falls) ** 1.4 : 0));
    const columns = width > height ? 41 : 23;
    const pitch = (width * 1.02) / columns;
    const cell = short * 0.0245;
    const most = Math.floor((area.h * 0.49) / cell);
    const flutter = Math.floor(age * 24);
    for (let column = 0; column < columns; column++) {
      const away = Math.abs(column - (columns - 1) / 2) / ((columns - 1) / 2);
      const own = 0.35 + 0.65 * noise(column, flutter);
      const shape = Math.exp(-((away * (2.4 - 1.5 * builds)) ** 2));
      let level = builds ** 1.5 * shape * own * 0.9;
      if (rests) level = column === (columns - 1) / 2 ? 0.05 : 0;
      if (falls > 0) {
        // The drop: everything at once in the middle, and then out to the sides.
        const reached = part(falls * 2.6, away * 0.55, away * 0.55 + 0.16);
        level = reached * clamp(1.08 - 0.3 * falls - 0.3 * away + 0.16 * Math.sin(age * 38 + column * 1.3)) * (0.78 + 0.3 * own);
      }
      const cells = Math.round(clamp(level) * most);
      const x = c.x + (column - (columns - 1) / 2) * pitch;
      const color = colors.files[Math.floor((1 - away) * 3.2 + (column % 2) * 0.5) % 8] as string;
      for (let row = 0; row < most; row++) {
        const isOn = row < cells || (rests && row === 0 && level > 0);
        if (!isOn && (row > 6 || rests)) continue;
        const tone = row > most * 0.84 ? colors.bad : row > most * 0.68 ? (colors.files[2] as string) : color;
        g.fillStyle = isOn ? mix(tone, "#ffffff", row === cells - 1 ? 0.55 : 0.08) : fade(start.line, 0.1);
        for (const way of [-1, 1]) g.fillRect(x - pitch * 0.4, c.y + way * (row + 0.5) * cell - cell * 0.38, pitch * 0.8, cell * 0.76);
      }
      if (cells > 2) glow(g, { x, y: c.y }, pitch * 2.4, color, 0.3 * clamp(level));
    }
    if (rests) {
      // One breath: a single line of light.
      const k = part(p, 0.5, 0.62);
      g.fillStyle = mix(colors.agent, "#ffffff", 0.5);
      g.fillRect(c.x - width * 0.5 * (1 - easeOut(k)), c.y - 2, width * (1 - easeOut(k)), 4);
      glow(g, c, short * 0.14 * (1 + k), colors.agent, 1 + k);
    }
    if (falls > 0) for (const late of [0, 0.1, 0.2]) ring(g, c, Math.hypot(width, height) * 0.6 * easeOut(part(falls, late, 0.7 + late)), 18 * (1 - part(falls, late, 0.7 + late)), fade(colors.agent, 0.8 * (1 - part(falls, late, 0.7 + late))));
    vignette(g, frame, c, mix(start.sky, "#000000", 0.75), 0.65);
  },
  affect: ({ p }) => ({ shake: 6 * part(p, 0.2, 0.5) * (p < 0.5 ? 1 : 0) + 30 * part(p, 0.62, 0.63) * (1 - part(p, 0.65, 0.95)), lens: { zoom: 1 + 0.16 * part(p, 0, 0.5) * (p < 0.62 ? 1 : 0) } }),
});
