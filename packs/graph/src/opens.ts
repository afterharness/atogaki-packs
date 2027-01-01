import { clamp, defineOpening, easeInOut, easeOut, fade, glow, mix, part, ring, safeArea, vignette, type Brush, type OpeningShot, type Point } from "@atogaki/stage";

/** The cold opens: the network before it knows about any files. */

const TURN = Math.PI * 2;

/** A stable number from 0 to 1 for a pair of whole numbers, with no pattern in rows of them. */
function chance(a: number, b: number): number {
  let value = Math.imul((a + 11) * 7919 + 13, (b + 5) * 104729 + 7);
  value = Math.imul(value ^ (value >>> 15), 0x2c1b3c6d);
  return ((value ^ (value >>> 12)) >>> 0) / 4294967296;
}

interface Spot extends Point {
  z: number;
}

const apart = (a: Spot, b: Spot): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/** Connects every spot with the closest ones before it, so that the whole of it hangs together. */
function connect(spots: Spot[], each: number, most = Infinity): [number, number][] {
  return spots.flatMap((spot, index) =>
    spots.slice(0, index).map((other, nth) => [apart(spot, other), nth] as const).sort((a, b) => a[0] - b[0]).slice(0, each).filter(([far]) => far < most).map(([, nth]): [number, number] => [index, nth]));
}

/** The black of space, with the faintest light in one place. */
function space(g: Brush, { frame: { width, height }, theme: { start } }: OpeningShot, at: Point, strength = 1): void {
  g.fillStyle = mix(start.sky, "#000000", 0.35);
  g.fillRect(0, 0, width, height);
  glow(g, at, Math.hypot(width, height) * 0.55, mix(start.horizon, start.line, 0.35), 0.5 * strength);
}

function node(g: Brush, at: Point, r: number, color: string, alpha: number, lit = 1): void {
  if (r <= 0.2 || alpha <= 0.01) return;
  if (lit > 0.05) glow(g, at, r * 4.5, color, 0.75 * lit * alpha);
  g.beginPath();
  g.arc(at.x, at.y, r, 0, TURN);
  g.fillStyle = fade(mix(color, "#ffffff", 0.45 * lit), alpha);
  g.fill();
}

/** Where the nodes of the big bang come to rest, in a ball of radius 1. */
const STARS: Spot[] = Array.from({ length: 230 }, (_, index) => {
  const up = 1 - 2 * chance(index, 1);
  const around = chance(index, 2) * TURN;
  const far = 0.16 + 0.95 * chance(index, 3) ** 0.55;
  const flat = Math.sqrt(1 - up * up);
  return { x: Math.cos(around) * flat * far, y: up * far * 0.82, z: Math.sin(around) * flat * far };
});
const THREADS = connect(STARS, 2);

/** When it bursts. */
const BANG = 0.28;

/** One node holds its breath, bursts, and there is a whole network. */
export const bigBang = defineOpening({
  id: "graph/big-bang",
  alone: true,
  draw(g, shot) {
    const { p, age, frame, theme } = shot;
    const { width, height } = frame;
    const { colors } = theme;
    const area = safeArea(frame, 0);
    const c = { x: width / 2, y: area.y + area.h * 0.5 };
    const short = Math.min(width, height);
    const out = part(p, BANG, 1);
    space(g, shot, c, 1 + out);
    if (out <= 0) {
      const holds = part(p, -0.1, BANG);
      // Everything around is drawn into it, and it gets smaller and brighter.
      g.lineCap = "round";
      for (let streak = 0; streak < 90; streak++) {
        const a = chance(streak, 11) * TURN;
        const k = (chance(streak, 12) + holds * (1.2 + holds)) % 1;
        const far = short * 0.85 * (1 - k) ** 1.5 + short * 0.02;
        g.beginPath();
        g.moveTo(c.x + Math.cos(a + k) * far, c.y + Math.sin(a + k) * far);
        g.lineTo(c.x + Math.cos(a + k - 0.05) * (far + short * 0.07 * (1 - k)), c.y + Math.sin(a + k - 0.05) * (far + short * 0.07 * (1 - k)));
        g.lineWidth = 1 + 3 * k;
        g.strokeStyle = fade(colors.files[streak % 8] as string, k * (0.3 + 0.7 * holds));
        g.stroke();
      }
      for (const late of [0, 0.5]) ring(g, c, short * 0.42 * (1 - ((holds * 1.6 + late) % 1)), 3, fade(colors.agent, 0.6 * ((holds * 1.6 + late) % 1)));
      const r = short * (0.06 - 0.042 * holds) * (1 + 0.14 * Math.sin(age * 60) * holds);
      glow(g, c, short * (0.3 - 0.16 * holds), colors.agent, 0.6 + holds);
      node(g, c, r, colors.agent, 1, 1);
      vignette(g, frame, c, "#000000", 0.7);
      return;
    }
    const spread = easeOut(out) * 0.9 + 0.1 * out;
    const turn = 0.5 + 0.9 * easeOut(out) + age * 0.25;
    const size = short * (width > height ? 0.62 : 0.66);
    const stretch = width > height ? 1.45 : 1;
    const places = STARS.map((star, index) => {
      const own = clamp(spread * (1.15 - 0.15 * chance(index, 5)) + (1 - out) * out * 0.9 * chance(index, 6));
      const [x, z] = [star.x * Math.cos(turn) - star.z * Math.sin(turn), star.x * Math.sin(turn) + star.z * Math.cos(turn)];
      const near = 1.9 / (1.9 - z * own);
      return { x: c.x + x * own * size * near * stretch, y: c.y + star.y * own * size * near, near, color: colors.files[index % 8] as string };
    });
    const linked = part(out, 0.16, 0.62);
    for (const [index, [a, b]] of THREADS.entries()) {
      const k = clamp(linked * 1.6 - chance(index, 7) * 0.6);
      if (k <= 0) continue;
      const [from, to] = [places[a], places[b]] as [(typeof places)[number], (typeof places)[number]];
      g.beginPath();
      g.moveTo(from.x, from.y);
      g.lineTo(from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k);
      g.lineWidth = 1.6 * from.near;
      g.strokeStyle = fade(mix(from.color, "#ffffff", 0.2), 0.2 + 0.28 * clamp(from.near - 0.7));
      g.stroke();
    }
    for (const [index, place] of places.entries()) {
      const r = (2.5 + 9 * chance(index, 8) ** 2.5) * place.near * (1 + (1 - out) * 0.8) * (short / 1080);
      // While they fly they leave a trace behind them.
      if (out < 0.4) {
        g.beginPath();
        g.moveTo(place.x, place.y);
        g.lineTo(place.x - (place.x - c.x) * 0.3 * (1 - out / 0.4), place.y - (place.y - c.y) * 0.3 * (1 - out / 0.4));
        g.lineWidth = r;
        g.strokeStyle = fade(place.color, 0.5 * (1 - out / 0.4));
        g.stroke();
      }
      node(g, place, r, place.color, clamp(0.25 + 0.6 * place.near), 1);
    }
    const flash = (1 - part(out, 0, 0.3)) ** 2;
    glow(g, c, short * (0.4 + 1.3 * part(out, 0, 0.3)), "#ffffff", 1.7 * flash);
    for (const late of [0, 0.08]) ring(g, c, Math.hypot(width, height) * 0.6 * easeOut(part(out, late, 0.6 + late)), 14 * (1 - part(out, late, 0.6 + late)), fade(late ? colors.look : colors.agent, 0.9 * (1 - part(out, late, 0.6 + late))));
    vignette(g, frame, c, "#000000", 0.65);
  },
  affect: ({ p }) => ({ shake: 24 * part(p, BANG, BANG + 0.01) * (1 - part(p, BANG + 0.04, 0.7)) }),
});

/** The nodes that the signal passes, along a way that is `LONG` deep. */
const LONG = 15;
const CELLS: Spot[] = Array.from({ length: 300 }, (_, index) => {
  const a = chance(index, 21) * TURN;
  const far = 0.42 + 2.1 * chance(index, 22) ** 0.8;
  return { x: Math.cos(a) * far, y: Math.sin(a) * far, z: (index / 300) * LONG };
});
const DENDRITES = connect(CELLS, 3, 1.5);

/** Right behind a signal on its way through the network, which lights up what it passes. */
export const signal = defineOpening({
  id: "graph/signal",
  alone: true,
  draw(g, shot) {
    const { p, age, frame, theme } = shot;
    const { width, height } = frame;
    const { colors } = theme;
    const area = safeArea(frame, 0);
    const c = { x: width / 2, y: area.y + area.h * 0.5 };
    const short = Math.min(width, height);
    space(g, shot, c, 1.4);
    const eye = 9.2 * (0.35 * p + 0.65 * p ** 2);
    const lead = eye + 1.7 + 1.2 * easeInOut(p);
    // The way bends, and the camera follows it.
    const way = (z: number): Point => ({ x: Math.sin(z * 0.55) * 0.75, y: Math.cos(z * 0.43) * 0.5 - 0.5 });
    const here = way(eye);
    const turn = 0.24 * Math.sin(p * 2.6);
    const project = (x: number, y: number, z: number): (Point & { near: number }) | undefined => {
      const deep = z - eye;
      if (deep < 0.1) return undefined;
      const near = 1 / deep;
      const [dx, dy] = [(x - here.x) * near, (y - here.y) * near];
      return { x: c.x + (dx * Math.cos(turn) - dy * Math.sin(turn)) * short * 0.62, y: c.y + (dx * Math.sin(turn) + dy * Math.cos(turn)) * short * 0.62, near };
    };
    const cells = CELLS.map((cell, index) => {
      const bend = way(cell.z);
      const lit = clamp(1.5 - Math.abs(cell.z - lead + 0.3) * 1.1) + 0.35 * clamp(lead - cell.z);
      return { at: project(cell.x + bend.x, cell.y + bend.y, cell.z), lit: clamp(lit), color: colors.files[index % 8] as string, size: 0.018 + 0.05 * chance(index, 23) ** 2 };
    });
    g.lineCap = "round";
    for (const [a, b] of DENDRITES) {
      const [from, to] = [cells[a], cells[b]] as [(typeof cells)[number], (typeof cells)[number]];
      if (!from.at || !to.at) continue;
      const lit = Math.max(from.lit, to.lit);
      g.beginPath();
      g.moveTo(from.at.x, from.at.y);
      g.quadraticCurveTo((from.at.x + to.at.x) / 2 + 16 * from.at.near, (from.at.y + to.at.y) / 2 - 16 * from.at.near, to.at.x, to.at.y);
      g.lineWidth = clamp(3.2 * Math.min(from.at.near, to.at.near) * (1 + lit), 0.8, 12);
      g.strokeStyle = fade(mix(theme.start.line, mix(from.color, "#ffffff", 0.25), lit), (0.14 + 0.62 * lit) * clamp(from.at.near * 3));
      g.stroke();
      if (lit > 0.5 && (a + b) % 3 === 0) {
        const k = (age * 2.4 + chance(a, 24)) % 1;
        node(g, { x: from.at.x + (to.at.x - from.at.x) * k, y: from.at.y + (to.at.y - from.at.y) * k }, clamp(5 * from.at.near, 2, 14), colors.agent, lit, 1);
      }
    }
    for (const cell of [...cells].reverse()) {
      if (!cell.at) continue;
      const near = cell.at.near;
      const r = Math.min(short * 0.62 * cell.size * near, short * 0.3);
      // What comes too close is out of focus: wide and faint.
      const clear = clamp(1.25 - near * 0.24);
      node(g, cell.at, r, mix(mix(theme.start.line, theme.start.sky, 0.3), cell.color, 0.3 + 0.7 * cell.lit), clamp(near * 2.6) * clear, 0.15 + 0.85 * cell.lit);
    }
    // The signal on its own line, with a tail.
    for (const [wide, alpha] of [[40, 0.1], [18, 0.25], [6, 1]] as const) {
      g.beginPath();
      let isFirst = true;
      for (let step = 0; step <= 40; step++) {
        const z = Math.max(eye + 0.22, lead - 3.2) + ((lead - Math.max(eye + 0.22, lead - 3.2)) * step) / 40;
        const bend = way(z);
        const at = project(bend.x, bend.y + 0.16, z);
        if (!at) continue;
        isFirst ? g.moveTo(at.x, at.y) : g.lineTo(at.x, at.y);
        isFirst = false;
      }
      g.lineWidth = wide;
      g.strokeStyle = fade(mix(colors.agent, "#ffffff", wide < 10 ? 0.4 : 0), alpha);
      g.stroke();
    }
    const end = way(lead);
    const tip = project(end.x, end.y + 0.16, lead);
    if (tip) {
      glow(g, tip, short * 0.42, colors.agent, 1.3);
      node(g, tip, short * 0.016 + 5 * Math.sin(age * 50), "#ffffff", 1, 1);
    }
    vignette(g, frame, c, "#000000", 0.7);
  },
});

/** A head from the side, looking to the right, in a box of 1 by 1.16. */
const PROFILE: [number, number][] = [
  [0.3, 1.16], [0.31, 1.0], [0.27, 0.88], [0.17, 0.78], [0.08, 0.64], [0.05, 0.48], [0.08, 0.31], [0.17, 0.16], [0.3, 0.06], [0.46, 0.02], [0.62, 0.04], [0.75, 0.11], [0.83, 0.21], [0.86, 0.31],
  [0.855, 0.39], [0.87, 0.45], [0.93, 0.56], [0.955, 0.61], [0.93, 0.645], [0.875, 0.66], [0.885, 0.71], [0.865, 0.745], [0.88, 0.785], [0.855, 0.83], [0.85, 0.89], [0.8, 0.935], [0.7, 0.945], [0.64, 0.99], [0.65, 1.16],
];

const isInside = (x: number, y: number): boolean => {
  let inside = false;
  for (const [index, [x1, y1]] of PROFILE.entries()) {
    const [x2, y2] = PROFILE[(index + 1) % PROFILE.length] as [number, number];
    if (y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1) inside = !inside;
  }
  return inside;
};

/** Nodes along the outline, and then some inside that keep a distance from each other. */
const MIND: (Spot & { isEdge: boolean })[] = (() => {
  const spots: (Spot & { isEdge: boolean })[] = [];
  for (const [index, [x1, y1]] of PROFILE.slice(0, -1).entries()) {
    const [x2, y2] = PROFILE[index + 1] as [number, number];
    const many = Math.max(1, Math.round(Math.hypot(x2 - x1, y2 - y1) / 0.032));
    for (let step = 0; step < many; step++) spots.push({ x: x1 + ((x2 - x1) * step) / many, y: y1 + ((y2 - y1) * step) / many, z: 0, isEdge: true });
  }
  for (let attempt = 0; attempt < 2600 && spots.length < 300; attempt++) {
    const spot = { x: chance(attempt, 31), y: chance(attempt, 32) * 1.16, z: 0, isEdge: false };
    if (isInside(spot.x, spot.y) && spots.every((other) => apart(spot, other) > 0.042)) spots.push(spot);
  }
  return spots;
})();
const THOUGHTS = connect(MIND, 3, 0.16);

/** Loose nodes find each other and turn out to be a head, and then it has an idea. */
export const mind = defineOpening({
  id: "graph/mind",
  alone: true,
  draw(g, shot) {
    const { p, age, frame, theme } = shot;
    const { width, height } = frame;
    const { colors } = theme;
    const area = safeArea(frame, 0);
    const short = Math.min(width, height);
    const size = Math.min(area.h * 0.84, width * 0.86) * (0.94 + 0.1 * easeInOut(p));
    const c = { x: width / 2 - size * 0.02, y: area.y + area.h * 0.52 };
    const idea = { x: 0.45, y: 0.36 };
    space(g, shot, c, 1.3);
    const wave = part(p, 0.46, 0.86);
    const places = MIND.map((spot, index) => {
      const own = easeInOut(part(p, -0.34 + 0.16 * chance(index, 41), 0.34 + 0.12 * chance(index, 42)));
      const a = chance(index, 43) * TURN;
      const far = short * (0.5 + 0.9 * chance(index, 44));
      const home = { x: c.x + (spot.x - 0.5) * size, y: c.y + (spot.y - 0.56) * size };
      const loose = { x: c.x + Math.cos(a + own) * far * (width / short) * 0.7, y: c.y + Math.sin(a + own) * far * 0.8 };
      const away = Math.hypot(spot.x - idea.x, spot.y - idea.y);
      const front = wave * 1.15;
      const lit = wave > 0 ? clamp(1 - Math.abs(away - front) * 7) + clamp((front - away) * 3) * 0.62 : 0;
      return { x: loose.x + (home.x - loose.x) * own, y: loose.y + (home.y - loose.y) * own, own, lit: clamp(lit), isEdge: spot.isEdge, color: colors.files[index % 8] as string };
    });
    for (const [index, [a, b]] of THOUGHTS.entries()) {
      const [from, to] = [places[a], places[b]] as [(typeof places)[number], (typeof places)[number]];
      const there = part(Math.min(from.own, to.own), 0.8, 1);
      if (there <= 0) continue;
      const isEdge = from.isEdge && to.isEdge && Math.abs(a - b) === 1;
      const lit = Math.min(from.lit, to.lit);
      const spark = clamp(1 - Math.abs(((age * 3 + chance(index, 45) * 3) % 3) - 0.5) * 3) * part(p, 0.46, 0.6);
      g.beginPath();
      g.moveTo(from.x, from.y);
      g.lineTo(to.x, to.y);
      g.lineWidth = isEdge ? 4 : 1.5 + 2.4 * lit;
      g.strokeStyle = fade(mix(isEdge ? colors.look : mix(theme.start.line, from.color, 0.4), "#ffffff", 0.35 * lit + 0.5 * spark), there * (isEdge ? 0.95 : 0.3 + 0.5 * lit + 0.3 * spark));
      g.stroke();
    }
    for (const [index, place] of places.entries()) {
      const r = (place.isEdge ? 4.2 : 3 + 6 * chance(index, 46) ** 2) * (size / 1000) * (1 + 0.9 * place.lit);
      node(g, place, r, place.isEdge ? mix(colors.look, "#ffffff", 0.3) : mix(mix(theme.start.line, place.color, 0.55), place.color, place.lit), 0.55 + 0.45 * Math.max(place.own, place.lit), place.isEdge ? 0.35 + 0.5 * place.lit : 0.1 + place.lit);
    }
    const core = { x: c.x + (idea.x - 0.5) * size, y: c.y + (idea.y - 0.56) * size };
    const glows = part(p, 0.4, 0.5);
    if (glows > 0) {
      const beat = 1 + 0.25 * Math.sin(age * 26) * (1 - wave);
      glow(g, core, size * (0.2 + 0.5 * easeOut(wave)) * beat, colors.agent, glows * (1.5 - 0.8 * wave));
      node(g, core, size * 0.016 * glows * beat, colors.agent, 1, 1);
      for (const late of [0, 0.25]) ring(g, core, size * 0.95 * easeOut(part(wave, late, 1)), 7 * (1 - part(wave, late, 1)), fade(colors.agent, 0.7 * (1 - part(wave, late, 1)) * glows));
    }
    vignette(g, frame, c, "#000000", 0.65);
  },
});
