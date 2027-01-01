import { clamp, defineOpening, easeBack, easeInOut, easeOut, fade, fitText, glow, glyph, measure, mix, part, safeArea, write, type Brush, type OpeningShot, type Point } from "@atogaki/stage";
import { NORTH, TURN, curve, cut } from "./dial.js";
import { noise } from "./kit.js";

/**
 * The cold opens. Three are scenes of a break-in without a word in them: the
 * door of the vault, a corridor full of light beams, and the inside of a lock.
 * In the last one, the number that is still missing is what the film is about.
 */

const SHADE = "rgba(8,2,12,0.95)";

/** The metals of this pack, from the shadows to the edges that catch the light. */
function metals({ theme }: OpeningShot) {
  const { panel, onPanel } = theme.colors;
  const { ground, line } = theme.start;
  return { black: mix(panel, "#000000", 0.55), dark: mix(panel, ground, 0.45), steel: mix(ground, line, 0.14), light: mix(ground, line, 0.72), edge: mix(line, onPanel, 0.42) };
}

/** Lets the corners sink into the dark, which keeps the eye in the middle. */
function vignette(g: Brush, { frame: { width, height } }: OpeningShot, at: Point, color: string, strength: number): void {
  const shade = g.createRadialGradient(at.x, at.y, Math.min(width, height) * 0.32, at.x, at.y, Math.hypot(width, height) * 0.58);
  shade.addColorStop(0, fade(color, 0));
  shade.addColorStop(1, fade(color, strength));
  g.fillStyle = shade;
  g.fillRect(0, 0, width, height);
}

/** Metal that is brushed around a middle: light comes back from it in a few directions only. */
function brushed(g: Brush, turn: number, low: string, high: string): CanvasGradient {
  const metal = g.createConicGradient(turn, 0, 0);
  for (const [stop, amount] of [[0, 0.15], [0.09, 0.9], [0.18, 0.1], [0.38, 0.35], [0.5, 0.05], [0.6, 1], [0.7, 0.1], [0.88, 0.45], [1, 0.15]] as const) metal.addColorStop(stop, mix(low, high, amount));
  return metal;
}

/** Fills the ring between two distances from the middle. */
function band(g: Brush, inner: number, outer: number, fill: string | CanvasGradient): void {
  g.beginPath();
  g.arc(0, 0, outer, 0, TURN);
  g.arc(0, 0, inner, 0, TURN, true);
  g.fillStyle = fill;
  g.fill();
}

function circle(g: Brush, r: number, width: number, color: string): void {
  g.beginPath();
  g.arc(0, 0, r, 0, TURN);
  g.lineWidth = width;
  g.strokeStyle = color;
  g.stroke();
}

/** How many bolts hold the door, and how many leaves it opens in. */
const BOLTS = 12;
const LEAVES = 9;

/** When the last bolt is out, and when the door gives way. */
const FREE = 0.4;
const GIVES = 0.47;

/**
 * The door of the vault fills the frame. Its bolts shoot back one after
 * another, there is a breath of silence, and then it opens, and the camera
 * falls into what is behind it: the film.
 */
export const door = defineOpening({
  id: "hacker/door",
  alone: true,
  draw(g, shot) {
    const { p, frame, theme, picture } = shot;
    const { colors } = theme;
    const metal = metals(shot);
    const area = safeArea(frame, 0);
    const c = { x: frame.width / 2, y: area.y + area.h / 2 };
    const size = Math.min(frame.width, frame.height) * 0.5;
    const far = Math.hypot(frame.width, frame.height);
    const open = part(p, GIVES, 0.97) ** 2;
    g.fillStyle = metal.black;
    g.fillRect(0, 0, frame.width, frame.height);
    g.save();
    g.translate(c.x, c.y);
    const zoom = 1.04 + 0.1 * easeOut(p) + 1.5 * open;
    g.scale(zoom, zoom);

    // The wall: heavy slabs around the door, with seams between them.
    band(g, size * 1.24, far, brushed(g, 0.9, metal.black, mix(metal.dark, metal.steel, 0.5)));
    for (let seam = 0; seam < 8; seam++) {
      const a = (seam + 0.5) * (TURN / 8);
      g.beginPath();
      g.moveTo(Math.cos(a) * size * 1.24, Math.sin(a) * size * 1.24);
      g.lineTo(Math.cos(a) * far, Math.sin(a) * far);
      g.lineWidth = 7;
      g.strokeStyle = fade("#000000", 0.55);
      g.stroke();
    }

    // The frame that the bolts go into.
    band(g, size, size * 1.24, brushed(g, -0.5, metal.dark, metal.light));
    circle(g, size * 1.24, 5, fade(metal.edge, 0.5));
    circle(g, size * 1.02, 12, metal.black);

    // The door with its leaves, which are only seams until it opens.
    const swing = open * 1.25;
    band(g, 0, size, brushed(g, 0.35 + swing, metal.dark, metal.light));
    for (let r = 0.16; r < 1; r += 0.07) circle(g, size * r, 1.5, fade("#000000", 0.22));

    const wound = easeInOut(part(p, 0, FREE)) * 1.9 + swing;
    band(g, size * 0.47, size * 0.63, brushed(g, wound, metal.steel, mix(metal.light, metal.edge, 0.3)));
    circle(g, size * 0.63, 5, metal.black);
    circle(g, size * 0.47, 5, metal.black);
    g.beginPath();
    for (let tooth = 0; tooth < 48; tooth++) {
      const a = wound + (tooth / 48) * TURN;
      const long = tooth % 4 === 0 ? 0.1 : 0.05;
      g.moveTo(Math.cos(a) * size * 0.62, Math.sin(a) * size * 0.62);
      g.lineTo(Math.cos(a) * size * (0.62 - long), Math.sin(a) * size * (0.62 - long));
    }
    g.lineWidth = 4;
    g.strokeStyle = fade(metal.black, 0.9);
    g.stroke();

    for (let bolt = 0; bolt < BOLTS; bolt++) {
      // They follow each other around the door, from the top.
      const back = easeOut(part(p, -0.05 + (bolt / BOLTS) * (FREE - 0.02), 0.06 + (bolt / BOLTS) * (FREE - 0.02)));
      g.save();
      g.rotate(NORTH + (bolt / BOLTS) * TURN + swing);
      g.fillStyle = metal.black;
      g.beginPath();
      g.roundRect(size * 0.68, -size * 0.052, size * 0.5, size * 0.104, 8);
      g.fill();
      const from = size * (0.86 - 0.16 * back);
      const shine = g.createLinearGradient(0, -size * 0.04, 0, size * 0.04);
      shine.addColorStop(0, metal.edge);
      shine.addColorStop(0.35, mix(metal.edge, "#ffffff", 0.35));
      shine.addColorStop(1, metal.steel);
      g.fillStyle = shine;
      g.beginPath();
      g.roundRect(from, -size * 0.038, size * 0.29, size * 0.076, 7);
      g.fill();
      const color = mix(colors.bad, colors.agent, back);
      g.fillStyle = color;
      g.fillRect(from + size * 0.03, -size * 0.038, size * 0.018, size * 0.076);
      g.restore();
      const a = NORTH + (bolt / BOLTS) * TURN;
      glow(g, { x: Math.cos(a) * size * 1.19, y: Math.sin(a) * size * 1.19 }, size * 0.13, color, 0.8 + 0.8 * back);
      g.beginPath();
      g.arc(Math.cos(a) * size * 1.19, Math.sin(a) * size * 1.19, size * 0.016, 0, TURN);
      g.fillStyle = mix(color, "#ffffff", 0.35);
      g.fill();
    }

    // The wheel in the middle, which turns the other way, and faster.
    g.save();
    g.rotate(-wound * 1.7);
    for (let arm = 0; arm < 3; arm++) {
      g.rotate(TURN / 3);
      g.fillStyle = metal.black;
      g.fillRect(0, -size * 0.045, size * 0.41, size * 0.09);
      g.fillStyle = metal.edge;
      g.fillRect(0, -size * 0.026, size * 0.4, size * 0.052);
      g.beginPath();
      g.arc(size * 0.4, 0, size * 0.055, 0, TURN);
      g.fillStyle = metal.edge;
      g.fill();
      g.lineWidth = 5;
      g.strokeStyle = metal.black;
      g.stroke();
    }
    g.restore();
    band(g, 0, size * 0.16, brushed(g, -wound, metal.steel, metal.edge));
    circle(g, size * 0.16, 6, metal.black);
    const ready = part(p, FREE - 0.02, FREE + 0.04);
    band(g, 0, size * 0.06, mix(metal.black, colors.agent, ready));
    glow(g, { x: 0, y: 0 }, size * 0.55, colors.agent, ready * 1.3);

    if (open > 0) {
      // The leaves draw back around an opening with straight sides, as in the shutter of a camera.
      const reach = open * size * 1.02;
      const corner = (index: number): Point => ({ x: Math.cos(swing * 1.4 + (index / LEAVES) * TURN) * reach, y: Math.sin(swing * 1.4 + (index / LEAVES) * TURN) * reach });
      const hole = new Path2D();
      for (let index = 0; index < LEAVES; index++) hole.lineTo(corner(index).x, corner(index).y);
      hole.closePath();
      g.save();
      g.beginPath();
      g.arc(0, 0, size, 0, TURN);
      g.clip();
      g.beginPath();
      for (let index = 0; index < LEAVES; index++) {
        const [a, b] = [corner(index), corner(index + 1)];
        g.moveTo(b.x, b.y);
        g.lineTo(b.x + (b.x - a.x) * 40, b.y + (b.y - a.y) * 40);
      }
      g.lineWidth = 12;
      g.strokeStyle = fade("#000000", 0.7);
      g.stroke();
      g.lineWidth = 3;
      g.strokeStyle = fade(colors.agent, 0.7);
      g.stroke();
      g.restore();
      g.save();
      g.clip(hole);
      g.fillStyle = metal.black;
      g.fillRect(-far, -far, far * 2, far * 2);
      // The film behind the door stays where it will be, and does not grow with the door.
      g.scale(1 / zoom, 1 / zoom);
      g.translate(-c.x, -c.y);
      g.drawImage(picture, 0, 0);
      g.translate(c.x, c.y);
      g.scale(zoom, zoom);
      const light = g.createRadialGradient(0, 0, 0, 0, 0, size * 1.1);
      light.addColorStop(0, fade(mix(colors.agent, "#ffffff", 0.55), 0.95 * (1 - open) ** 2));
      light.addColorStop(1, fade(colors.agent, 0.6 * (1 - open) ** 2));
      g.fillStyle = light;
      g.fillRect(-far, -far, far * 2, far * 2);
      g.restore();
      g.shadowColor = colors.agent;
      g.shadowBlur = 50;
      g.lineWidth = 7;
      g.strokeStyle = mix(colors.agent, "#ffffff", 0.5);
      g.stroke(hole);
      g.shadowBlur = 0;
      glow(g, { x: 0, y: 0 }, size * (0.4 + 1.3 * open), colors.agent, 1.1 * (1 - open));
    }
    g.restore();
    vignette(g, shot, c, metal.black, 0.75 * (1 - open));
  },
  affect: () => ({ lens: { zoom: 1 } }),
});

/** How far the corridor goes, how far the camera gets, and how far ahead of it the agent flies. */
const LONG = 15;
const WALKS = 8.5;
const AHEAD = 1.5;

/** The beams in the corridor: how far in each is, and where it leaves one side and meets the other, from −1 to 1. */
const BEAMS = Array.from({ length: 22 }, (_, index) => ({
  z: 0.75 + index * 0.62,
  isUpright: index % 3 === 1,
  from: noise(index, 21) * 1.8 - 0.9,
  to: noise(index, 22) * 1.8 - 0.9,
  isOther: index % 4 === 2,
}));

/**
 * A dark corridor full of light beams, with the vault at its end. The agent
 * slips through, and the camera is right behind it.
 */
export const corridor = defineOpening({
  id: "hacker/corridor",
  alone: true,
  draw(g, shot) {
    const { p, frame, theme } = shot;
    const { colors } = theme;
    const metal = metals(shot);
    const { width, height } = frame;
    const area = safeArea(frame, 0);
    const eye = { x: width / 2, y: area.y + area.h * 0.47 };
    const walked = WALKS * (0.4 * p + 0.6 * p ** 2.2);
    const sway = Math.sin(p * 5) * 0.1;
    const [wide, high] = [width > height ? 1.5 : width === height ? 1.1 : 0.85, width < height ? 1.25 : 1];
    const near = 0.14;
    /** A place in the corridor on screen. `x` and `y` are shares of its half width and height. */
    const at = (x: number, y: number, z: number): Point & { k: number } => {
      const k = (Math.min(width, height) * 0.9) / Math.max(near, z - walked + 0.55);
      return { x: eye.x + (x * wide - sway) * k, y: eye.y + y * high * k, k };
    };
    g.fillStyle = metal.black;
    g.fillRect(0, 0, width, height);

    // The vault at the end, which is where all of the light comes from.
    const end = at(0, 0, LONG);
    glow(g, end, end.k * 3.4, colors.agent, 1.3);
    for (const [r, strong] of [[0.72, 1], [0.58, 0.6], [0.36, 0.8], [0.14, 1]] as const) {
      g.beginPath();
      g.arc(end.x, end.y, end.k * r, 0, TURN);
      g.lineWidth = Math.max(1.5, end.k * 0.035);
      g.strokeStyle = fade(mix(colors.agent, "#ffffff", 0.3), strong);
      g.stroke();
    }

    // Floor and walls catch some of that light, more of it the further in they are.
    for (const [x1, y1, x2, y2, strong] of [[-1, 1, 1, 1, 0.34], [-1, -1, -1, 1, 0.2], [1, -1, 1, 1, 0.2], [-1, -1, 1, -1, 0.12]] as const) {
      const [a, b, c, d] = [at(x1, y1, walked - 0.4), at(x2, y2, walked - 0.4), at(x2, y2, LONG), at(x1, y1, LONG)];
      const [from, to] = [{ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, { x: (c.x + d.x) / 2, y: (c.y + d.y) / 2 }];
      const light = g.createLinearGradient(from.x, from.y, to.x, to.y);
      light.addColorStop(0, fade(metal.light, strong * 0.55));
      light.addColorStop(0.75, fade(metal.light, strong));
      light.addColorStop(1, fade(mix(metal.edge, colors.agent, 0.25), strong));
      g.beginPath();
      for (const point of [a, b, c, d]) g.lineTo(point.x, point.y);
      g.closePath();
      g.fillStyle = light;
      g.fill();
    }
    // Ribs and seams of the walls, which fade into the dark.
    for (let rib = Math.ceil(walked * 1.25); rib <= LONG * 1.25; rib++) {
      const z = rib / 1.25;
      if (z - walked + 0.55 < near) continue;
      const away = clamp(1 - (z - walked) / LONG);
      const [a, b] = [at(-1, -1, z), at(1, 1, z)];
      g.lineWidth = Math.max(1, a.k * 0.028);
      g.strokeStyle = fade(mix(metal.steel, metal.edge, 0.4), 0.3 + 0.55 * away ** 2);
      g.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
    }
    for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [-0.4, 1], [0.4, 1], [-1, 0.25], [1, 0.25]] as const) {
      const [a, b] = [at(x, y, walked - 0.3), at(x, y, LONG)];
      const line = g.createLinearGradient(a.x, a.y, b.x, b.y);
      line.addColorStop(0, fade(metal.edge, 0.5));
      line.addColorStop(1, fade(metal.edge, 0.12));
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(b.x, b.y);
      g.lineWidth = 2;
      g.strokeStyle = line;
      g.stroke();
    }

    /** The agent's way, as it ducks under one beam and over the next. */
    const flight = (q: number): Point & { k: number } => {
      const z = WALKS * (0.4 * q + 0.6 * q ** 2.2) + AHEAD * (1 + 0.5 * q);
      return at(Math.sin(z * 1.5) * 0.42, Math.cos(z * 1.15) * 0.4 + 0.08, z);
    };
    const beam = (a: Point, b: Point, k: number, color: string, alpha: number): void => {
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(b.x, b.y);
      for (const [thick, strong, tint] of [[0.1, 0.1, 0], [0.045, 0.28, 0], [0.012, 1, 0.65]] as const) {
        g.lineWidth = Math.max(1, k * thick);
        g.strokeStyle = fade(mix(color, "#ffffff", tint), strong * alpha);
        g.stroke();
      }
    };
    const agent = flight(p);
    const drawAgent = () => {
      g.save();
      g.globalCompositeOperation = "lighter";
      let last = agent;
      for (let tail = 1; tail <= 16; tail++) {
        const then = flight(p - tail * 0.011);
        g.beginPath();
        g.moveTo(last.x, last.y);
        g.lineTo(then.x, then.y);
        g.lineCap = "round";
        g.lineWidth = agent.k * 0.07 * (1 - tail / 17);
        g.strokeStyle = fade(colors.agent, 0.6 * (1 - tail / 17));
        g.stroke();
        last = then;
      }
      g.restore();
      glow(g, agent, agent.k * 0.55, colors.agent, 1.6);
      const r = agent.k * 0.085;
      g.beginPath();
      g.moveTo(agent.x, agent.y - r * 1.35);
      g.lineTo(agent.x + r, agent.y);
      g.lineTo(agent.x, agent.y + r * 1.35);
      g.lineTo(agent.x - r, agent.y);
      g.closePath();
      g.fillStyle = mix(colors.agent, "#ffffff", 0.65);
      g.fill();
    };
    const flown = WALKS * (0.4 * p + 0.6 * p ** 2.2) + AHEAD * (1 + 0.5 * p);
    let isDrawn = false;
    for (const { z, isUpright, from, to, isOther } of [...BEAMS].reverse()) {
      if (!isDrawn && z < flown) {
        drawAgent();
        isDrawn = true;
      }
      const left = z - walked + 0.55;
      if (left < near + 0.05) continue;
      const [a, b] = isUpright ? [at(from, -1, z), at(to, 1, z)] : [at(-1, from, z), at(1, to, z)];
      // The closest ones are so close that they are out of focus.
      const alpha = clamp(1.15 - left / (LONG * 0.95)) * part(left, near, 0.5);
      const color = isOther ? colors.look : colors.bad;
      g.save();
      g.globalCompositeOperation = "lighter";
      beam(a, b, a.k, color, alpha);
      // The floor is polished.
      const floor = at(0, 1, z).y;
      if (!isUpright) beam({ x: a.x, y: floor * 2 - a.y }, { x: b.x, y: floor * 2 - b.y }, a.k, color, alpha * 0.16);
      for (const spot of [a, b]) glow(g, spot, a.k * 0.2, color, alpha);
      g.restore();
    }
    if (!isDrawn) drawAgent();
    vignette(g, shot, eye, metal.black, 0.7);
    // At the end, the light of the vault takes over.
    const arrives = part(p, 0.86, 1) ** 2;
    if (arrives > 0) glow(g, end, Math.hypot(width, height) * arrives, colors.agent, 1.5 * arrives);
  },
});

/** When each pin is set. The last one takes its time. */
const SET = [-0.2, 0.05, 0.19, 0.33, 0.66] as const;

/** How far the pins still have to be lifted before the pick gets to them, as shares of the highest lift. */
const LIFTS = [0.5, 0.86, 0.38, 0.7, 1] as const;

/**
 * The inside of a lock, so close that five pins fill the frame. The pick lifts
 * one after another to the line, the last one trembles, and then the whole lock
 * turns.
 */
export const lock = defineOpening({
  id: "hacker/lock",
  alone: true,
  draw(g, shot) {
    const { p, age, frame, theme } = shot;
    const { colors } = theme;
    const metal = metals(shot);
    const { width, height } = frame;
    const area = safeArea(frame, 0);
    const c = { x: width / 2, y: area.y + area.h * 0.5 };
    // An upright frame is filled by the pins from top to bottom, so there they are longer.
    const gap = Math.min(width / 5.1, 330);
    const thick = gap * 0.5;
    const unit = Math.min(height * 0.5, gap * 2.6);
    const line = c.y - unit * 0.12;
    const most = unit * 0.3;
    const done = part(p, SET[4], SET[4] + 0.05);
    const turned = easeInOut(part(p, 0.74, 1));
    g.fillStyle = metal.black;
    g.fillRect(0, 0, width, height);
    g.save();
    g.translate(c.x, line);
    const zoom = 1 + 0.16 * easeInOut(p);
    g.scale(zoom, zoom);
    g.translate(-c.x, -line);
    const far = width;

    // The body of the lock above the line, and the part that turns below it.
    const above = g.createLinearGradient(0, line - height * 0.6, 0, line);
    above.addColorStop(0, metal.black);
    above.addColorStop(0.55, metal.dark);
    above.addColorStop(1, mix(metal.steel, metal.light, 0.35));
    g.fillStyle = above;
    g.fillRect(-far, line - height * 1.5, width + far * 2, height * 1.5);
    const below = g.createLinearGradient(0, line, 0, line + height * 0.62);
    below.addColorStop(0, mix(metal.light, metal.edge, 0.12 + 0.2 * turned));
    below.addColorStop(0.5, metal.steel);
    below.addColorStop(1, metal.black);
    g.fillStyle = below;
    g.fillRect(-far, line, width + far * 2, height * 1.5);

    const xOf = (index: number) => c.x + (index - 2) * gap;
    /** How far a pin is lifted right now, from 0 to 1. */
    const lifted = (index: number): number => {
      const set = SET[index] as number;
      const from = index === 4 ? 0.36 : set - 0.13;
      const k = part(p, from, set);
      // The last one goes up in starts, and shakes the closer it gets.
      return index === 4 ? clamp(0.62 * easeOut(k * 2) + 0.38 * k ** 3 + (k > 0 && k < 1 ? 0.025 * Math.sin(age * 95) * k : 0)) : easeOut(k);
    };
    const slide = turned * gap * 0.8;

    for (let index = 0; index < 5; index++) {
      const x = xOf(index);
      const up = lifted(index);
      const lift = most * (LIFTS[index] as number);
      const isSet = p >= (SET[index] as number);
      // What the pin stands on below the line, where the pick reaches in.
      const split = line + lift * (1 - up);
      const long = unit * (0.44 + 0.16 * noise(index, 31));
      const shaft = (from: number, to: number, shift: number) => {
        g.fillStyle = fade("#000000", 0.62);
        g.fillRect(x - thick * 0.56 + shift, from, thick * 1.12, to - from);
      };
      shaft(line - height * 1.5, line, 0);
      shaft(line, line + unit * 0.95, slide);
      const pin = (top: number, bottom: number, color: string, shift: number, isPointed: boolean) => {
        const body = g.createLinearGradient(x - thick / 2 + shift, 0, x + thick / 2 + shift, 0);
        body.addColorStop(0, mix(color, "#000000", 0.62));
        body.addColorStop(0.3, mix(color, "#ffffff", 0.28));
        body.addColorStop(0.55, color);
        body.addColorStop(1, mix(color, "#000000", 0.72));
        g.beginPath();
        g.moveTo(x - thick / 2 + shift, top);
        g.lineTo(x + thick / 2 + shift, top);
        if (isPointed) {
          g.lineTo(x + thick / 2 + shift, bottom - thick * 0.42);
          g.lineTo(x + thick * 0.14 + shift, bottom);
          g.lineTo(x - thick * 0.14 + shift, bottom);
          g.lineTo(x - thick / 2 + shift, bottom - thick * 0.42);
        } else {
          g.lineTo(x + thick / 2 + shift, bottom);
          g.lineTo(x - thick / 2 + shift, bottom);
        }
        g.closePath();
        g.fillStyle = body;
        g.fill();
      };
      const driver = unit * 0.34;
      // The spring is pressed together as its pin goes up.
      const [top, bottom] = [line - unit * 1.35, split - driver];
      g.beginPath();
      for (let turn = 0; turn <= 18; turn++) g.lineTo(x + (turn % 2 ? 1 : -1) * thick * 0.38, top + ((bottom - top) * turn) / 18);
      g.lineWidth = thick * 0.07;
      g.lineJoin = "round";
      g.strokeStyle = metal.edge;
      g.stroke();
      pin(split - driver, split - 3, mix(colors.look, metal.light, 0.35), 0, false);
      pin(split + 3, split + long, colors.agent, slide, true);
      if (isSet) {
        const fresh = 1 - part(p, SET[index] as number, (SET[index] as number) + 0.2);
        glow(g, { x, y: line }, gap * (0.55 + 0.5 * fresh), colors.good, 0.35 + 1.1 * fresh);
      }
    }

    // The line that all of them have to get to. It is lit as far as they are set.
    for (let index = 0; index < 5; index++) {
      const isSet = p >= (SET[index] as number);
      g.fillStyle = isSet ? mix(colors.good, "#ffffff", 0.35) : fade(colors.bad, 0.85);
      g.fillRect(xOf(index) - gap / 2 + 3, line - (isSet ? 3.5 : 2), gap - 6, isSet ? 7 : 4);
    }
    if (done > 0) {
      const fresh = 1 - part(p, SET[4], 1);
      g.fillStyle = mix(colors.good, "#ffffff", 0.5);
      g.fillRect(-far, line - 4, width + far * 2, 8);
      const light = g.createLinearGradient(0, line - unit * 0.55, 0, line + unit * 0.55);
      light.addColorStop(0, fade(colors.good, 0));
      light.addColorStop(0.38, fade(colors.good, 0.06 + 0.12 * fresh));
      light.addColorStop(0.5, fade(mix(colors.good, "#ffffff", 0.3), 0.35 + 0.5 * fresh));
      light.addColorStop(0.62, fade(colors.good, 0.06 + 0.12 * fresh));
      light.addColorStop(1, fade(colors.good, 0));
      g.fillStyle = light;
      g.fillRect(-far, line - unit * 0.55, width + far * 2, unit * 1.1);
    }

    // The pick goes from pin to pin, and holds the one it is at.
    const stop = SET.findIndex((set) => p < set);
    const now = stop < 0 ? 4 : stop;
    const before = Math.max(0, now - 1);
    const set = SET[before] as number;
    const moved = easeInOut(part(p, set, set + 0.07));
    const tipX = xOf(before) + (xOf(now) - xOf(before)) * moved;
    const endOf = (index: number) => line + most * (LIFTS[index] as number) * (1 - lifted(index)) + unit * (0.44 + 0.16 * noise(index, 31));
    const leaves = easeInOut(part(p, SET[4] + 0.02, 0.84));
    const tip = { x: tipX, y: endOf(before) + (endOf(now) - endOf(before)) * moved + Math.sin(moved * Math.PI) * unit * 0.12 + leaves * unit * 0.7 };
    for (const [wider, color] of [[16, fade("#000000", 0.6)], [0, metal.edge]] as const) {
      g.beginPath();
      g.moveTo(tip.x, tip.y + thick * 0.1);
      g.quadraticCurveTo(tip.x - gap * 0.12, tip.y + unit * 0.24, tip.x - gap * 0.9, tip.y + unit * 0.26);
      g.lineTo(tip.x - width * 1.4, tip.y + unit * 0.42);
      g.lineWidth = thick * 0.2 + wider;
      g.lineCap = "round";
      g.strokeStyle = color;
      g.stroke();
    }
    g.beginPath();
    g.moveTo(tip.x - thick * 0.05, tip.y + thick * 0.06);
    g.quadraticCurveTo(tip.x - gap * 0.16, tip.y + unit * 0.22, tip.x - gap * 0.9, tip.y + unit * 0.24);
    g.lineTo(tip.x - width * 1.4, tip.y + unit * 0.4);
    g.lineWidth = thick * 0.05;
    g.strokeStyle = mix(metal.edge, "#ffffff", 0.7);
    g.stroke();
    g.restore();
    vignette(g, shot, { x: c.x, y: line }, metal.black, 0.72);
  },
});

/** The rings of the dial that fills the frame: how large each is, its number of ticks, and how many turns it still has to go. */
const RINGS = [[0.36, 60, 0.9], [0.5, 90, -0.7], [0.66, 120, 0.5], [0.84, 180, -0.36]] as const;

/** When every ring has come to rest. */
const LOCKED = 0.66;

/**
 * A dial as large as the frame races towards the last number. The words are
 * being decoded at the same speed, and both are done at once.
 */
export const lastNumber = defineOpening({
  id: "hacker/last-number",
  alone: true,
  draw(g, shot) {
    const { p, age, tone, frame, scene, theme, words, note } = shot;
    const { colors, fonts } = theme;
    const short = Math.min(frame.width, frame.height);
    const area = safeArea(frame, 70);
    const dial = { x: frame.width / 2, y: area.y + area.h / 2, zoom: 1 };
    const rest = (1 - part(p, 0, LOCKED)) ** 2;
    const locked = part(p, LOCKED, LOCKED + 0.05);
    g.fillStyle = fade(colors.panel, 0.84);
    g.fillRect(0, 0, frame.width, frame.height);
    for (const [index, [share, ticks, turns]] of RINGS.entries()) {
      const r = short * share * (frame.width < frame.height ? 1.25 : 1.12);
      const spin = NORTH + rest * turns * TURN;
      curve(g, dial, r + 24, 0, TURN, 62, fade(index % 2 ? colors.look : colors.agent, 0.1));
      for (const isLong of [false, true]) {
        g.beginPath();
        for (let tick = 0; tick < ticks; tick++) if ((tick % 10 === 0) === isLong) cut(g, dial, spin + (tick / ticks) * TURN, r, r + (isLong ? 48 : 24));
        g.lineWidth = isLong ? 9 : 3.5;
        g.strokeStyle = fade(isLong ? mix(colors.agent, tone, locked) : colors.mutedOnPanel, isLong ? 1 : 0.75);
        g.stroke();
      }
      // The gap in every ring that has to be at the top.
      curve(g, dial, r + 24, spin - 0.09, spin + 0.09, 62, mix(colors.agent, tone, locked));
      if (index === RINGS.length - 1 && locked > 0 && p < 0.98) curve(g, dial, r * (1 + 0.5 * easeOut(part(p, LOCKED, 1))), 0, TURN, 16 * (1 - part(p, LOCKED, 1)), fade(tone, 0.9));
    }
    const text = fitText(g, scene, words, { w: area.w, h: area.h * 0.55 }, { most: 190, weight: 800, font: fonts.display });
    const top = area.y + (area.h - text.h) / 2;
    if (locked > 0) glow(g, dial, short * 0.6, tone, 0.7 * locked * (1 - 0.5 * part(p, LOCKED, 1)));
    // The words keep clear of the rings by a shadow of their own.
    g.shadowColor = SHADE;
    g.shadowBlur = text.size * 0.5;
    // Most of it can be read from the start, and the rest is signs that have not come to rest.
    const open = 0.18 * (1 - part(p, 0, LOCKED));
    const style = { size: text.size, weight: 800, font: fonts.display, color: mix(colors.onPanel, "#ffffff", locked) } as const;
    let count = 0;
    for (const [index, line] of text.lines.entries()) {
      const y = top + (index + 0.5) * text.row;
      const wide = measure(g, scene, line, style);
      const left = dial.x - wide / 2;
      if (/█/.test(line)) {
        write(g, scene, line, left, y, { ...style, line: index });
        continue;
      }
      for (const [at, sign] of [...line].entries()) {
        const x = left + measure(g, scene, line.slice(0, at), style);
        const own = count++;
        if (sign === " " || noise(own, 3) >= open) write(g, scene, sign, x, y, style);
        else glyph(g, { x: x + measure(g, scene, sign, style) / 2, y }, text.size * 0.9, Math.floor(noise(own, Math.floor(age * 14)) * 5000), mix(colors.agent, tone, 0.3));
      }
    }
    if (!note) return;
    const size = clamp(text.size * 0.3, 34, 46);
    write(g, scene, note.slice(0, Math.floor(area.w / (size * 0.65))), dial.x, top + text.h + size * 1.1, { size, weight: 800, color: mix(tone, "#ffffff", 0.3), align: "center", line: 9 });
  },
  affect: ({ p }) => ({ shake: 16 * part(p, LOCKED, LOCKED + 0.02) * (1 - part(p, LOCKED + 0.03, 0.9)), lens: { zoom: 1 + 0.2 * easeBack(p) } }),
});
