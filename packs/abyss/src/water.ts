import { clamp, createRng, easeInOut, easeOut, fade, mix, part, type Brush, type Point, type Scene } from "@atogaki/stage";
import { Reef } from "./reef.js";

/**
 * The sea around the reef: water that the light reaches ever deeper into,
 * rock far away, and the surface, which comes closer as the film goes on.
 * All of it is a few large shapes, as they have to be painted for every frame.
 */

/** How deep a height of the world is: 0 at the top of the reef and 1 at its foot, or further down if it is a low one. */
const depthOf = ({ course }: Scene, y: number): number => (course instanceof Reef ? (y - course.top) / Math.max(780, course.floor - course.top) : 0.5);

/** How much daylight there is at a height of the world, from 0 to 1. What lies higher gets it first. */
export function daylight(scene: Scene, y: number): number {
  const { light } = scene;
  const deep = clamp(depthOf(scene, y), -0.6, 1.3);
  return clamp(light + (0.45 - deep) * 0.42 * Math.sin(Math.PI * clamp(0.1 + light * 0.9)) + 0.03);
}

/** The color of the water at a height of the world: that of the deep, and further up that of the surface. */
export function waterAt(scene: Scene, y: number): string {
  const { start, finish } = scene.theme;
  const deep = clamp(depthOf(scene, y) * 0.84, -0.5, 1.1);
  const lit = daylight(scene, y);
  return mix(mix(start.horizon, finish.horizon, lit), mix(start.sky, finish.sky, lit), clamp(0.42 + 0.62 * deep));
}

/**
 * The color of rock at a height of the world. It is always darker than the
 * water around it, in every theme, as growths that nobody has found yet are
 * cut out of the same dark paper. `far` is how much water lies before it.
 */
export function stoneAt(scene: Scene, y: number, far: number): string {
  const water = waterAt(scene, y);
  return mix(mix(mix(water, scene.scenery.ground, 0.6), "#000000", 0.46), water, far);
}

const worldY = ({ camera, frame }: Scene, y: number): number => camera.y + (y - frame.height / 2) / camera.zoom;

/** Towers of rock: blocks on top of each other, each narrower than the one below, as the ledges of the reef are. */
function towers(seed: number, count: number, high: [number, number], wide: [number, number]): (x: number) => number {
  const rng = createRng(seed, 23);
  const blocks = Array.from({ length: count }, (_, index) => {
    const [at, size, full] = [(index + rng.between(0.1, 0.9)) / count, rng.between(...wide), rng.between(...high)];
    return [1, rng.between(0.6, 0.78), rng.between(0.3, 0.46), rng.between(0.1, 0.2)].map((share, step) => ({
      at: at + rng.between(-0.2, 0.2) * size * step * 0.5, wide: size * share * (1 + 0.5 * (1 - step / 3)), high: full * (step === 3 ? 1 : 0.42 + 0.2 * step + rng.between(-0.05, 0.05)), lean: rng.between(-0.16, 0.16),
    }));
  }).flat();
  return (x) => blocks.reduce((most, block) => {
    const off = (x - block.at) / block.wide;
    if (Math.abs(off) > 2) return most;
    return Math.max(most, (block.high * (1 + block.lean * off * 0.5)) / (1 + Math.abs(off) ** 9));
  }, 0.06) + 0.006 * Math.sin(x * 61) + 0.003 * Math.sin(x * 143);
}

/** Walls on both sides, which go on upwards out of the frame, as the whole scene is in a canyon. */
function cliffs(x: number): number {
  const wall = (from: number, step: number) => 0.42 / (1 + Math.exp((from - x * step) / 0.011));
  const [left, right] = [wall(-0.085, -1) + wall(-0.03, -1) + wall(0.03, -1), wall(0.91, 1) + wall(0.965, 1) + wall(1.03, 1)];
  return 0.05 + left + right + 0.012 * Math.sin(x * 47) + 0.006 * Math.sin(x * 120);
}

/** Three planes of rock behind the reef: shares of the frame that they are high, and how much they move with the camera. */
const PLANES = [
  { shape: towers(3, 5, [0.4, 0.74], [0.06, 0.13]), moves: 0.1, far: 0.84, base: 0.98 },
  { shape: towers(12, 4, [0.34, 0.7], [0.05, 0.1]), moves: 0.2, far: 0.7, base: 1.06 },
  { shape: cliffs, moves: 0.34, far: 0.56, base: 1.06 },
];

function planes(g: Brush, scene: Scene): void {
  const { width, height } = scene.frame;
  const { camera, progress } = scene;
  for (const { shape, moves, far, base } of PLANES) {
    // They sink as the film goes on, which is what makes it a way up.
    const down = (base + moves * 0.9 * easeInOut(progress)) * height - camera.y * moves * 0.5;
    const aside = -camera.x * moves * camera.zoom;
    g.beginPath();
    g.moveTo(-10, height + 10);
    for (let step = 0; step <= 130; step++) {
      const x = -0.08 + (step / 130) * 1.16;
      g.lineTo(x * width, down - shape(x - aside / width) * height);
    }
    g.lineTo(width + 10, height + 10);
    g.fillStyle = stoneAt(scene, worldY(scene, height * 0.6), far);
    g.fill();
  }
}

/** Light that falls in from above, in broad and slow shafts. They reach deeper as the water clears. */
function shafts(g: Brush, scene: Scene): void {
  const { width, height } = scene.frame;
  const { light, t, scenery } = scene;
  const strength = part(light, 0.16, 1);
  if (strength <= 0) return;
  const long = height * (0.3 + 0.85 * strength);
  const color = mix(scenery.horizon, "#ffffff", 0.55);
  for (const [layer, give] of [[1, 0.17], [0.45, 0.16]] as const) {
    const fall = g.createLinearGradient(0, 0, 0, long);
    fall.addColorStop(0, fade(color, give * strength));
    fall.addColorStop(0.5, fade(color, give * 0.55 * strength));
    fall.addColorStop(1, fade(color, 0));
    g.beginPath();
    for (const [index, [at, wide]] of ([[0.16, 0.06], [0.33, 0.11], [0.56, 0.05], [0.7, 0.13], [0.93, 0.07]] as const).entries()) {
      const drift = Math.sin(t * 0.22 + index * 1.7) * 0.018;
      const own = wide * layer * (0.86 + 0.14 * Math.sin(t * 0.5 + index * 2.3));
      const [head, foot] = [(at + drift) * width, (at + drift * 2.4 - 0.13) * width];
      g.moveTo(head - own * width * 0.5, -4);
      g.lineTo(head + own * width * 0.5, -4);
      g.lineTo(foot + own * width * 1.15, long);
      g.lineTo(foot - own * width * 1.15, long);
      g.closePath();
    }
    g.fillStyle = fall;
    g.fill();
  }
}

/** World height of the surface. It is out of sight for most of a film. */
export function surfaceAt({ course, progress, camera, frame }: Scene): number {
  const above = ((1 - easeInOut(part(progress, 0.35, 0.96))) * frame.height * 0.9) / camera.zoom;
  return (course instanceof Reef ? course.surface : camera.y - (frame.height / 2 - 92) / camera.zoom) - above;
}

/** The surface from below: a bright edge that heaves slowly, with the sky shining through. */
function surface(g: Brush, scene: Scene): void {
  const { width, height } = scene.frame;
  const { camera, light, scenery, t } = scene;
  const y = (surfaceAt(scene) - camera.y) * camera.zoom + height / 2;
  if (y < -40) return;
  for (const [layer, [down, blend]] of ([[26, 0.34], [9, 0.62], [-7, 0.9]] as const).entries()) {
    g.beginPath();
    g.moveTo(-10, -10);
    for (let x = -10; x <= width + 30; x += 30) {
      const wave = Math.sin(x * 0.0052 + t * 0.5 + layer * 1.3) * 9 + Math.sin(x * 0.0131 - t * 0.7 + layer * 2.1) * 5;
      g.lineTo(x, y + down + wave);
    }
    g.lineTo(width + 20, -10);
    g.fillStyle = fade(mix(scenery.horizon, "#ffffff", blend * (0.35 + 0.65 * light)), layer === 0 ? 0.4 : 0.72);
    g.fill();
  }
}

/** Small things that float in the water. They drift down past the camera as it rises. */
function specks(g: Brush, scene: Scene): void {
  const { width, height } = scene.frame;
  const { camera, t, progress, scenery, theme, light } = scene;
  const rng = createRng(77, 4);
  const wrap = (value: number, most: number) => ((value % most) + most) % most;
  const color = mix(mix(scenery.line, theme.colors.look, 0.35), "#ffffff", 0.3);
  for (const [layer, deep] of [0.25, 0.5, 0.85].entries()) {
    g.beginPath();
    for (let index = 0; index < 18; index++) {
      const [x, y, phase] = [rng() * width * 1.1, rng() * height * 1.1, rng() * 6.3];
      const at = {
        x: wrap(x - camera.x * deep * 0.7 + Math.sin(t * 0.3 + phase) * 16, width * 1.1) - width * 0.05,
        y: wrap(y - camera.y * deep * 0.7 + (t * 7 + progress * 620) * deep + Math.sin(t * 0.5 + phase) * 7, height * 1.1) - height * 0.05,
      };
      const size = 0.9 + 1.7 * deep * (0.5 + 0.5 * Math.sin(phase * 3));
      g.moveTo(at.x + size, at.y);
      g.arc(at.x, at.y, size, 0, Math.PI * 2);
    }
    g.fillStyle = fade(color, (0.2 + 0.12 * layer) * (1 - 0.35 * light));
    g.fill();
  }
}

/** When the great animal passes: once in a film, around the first time that the agent asks somebody outside. */
export function passage({ steps, t }: Scene): number {
  const first = steps.find(({ step }) => step.action === "web");
  return first ? (t - first.start + 1.6) / 6.5 : -1;
}

/** Where it is, on screen. */
export function passerAt(scene: Scene): Point {
  const { width, height } = scene.frame;
  const k = passage(scene);
  return { x: width * (0.98 - 0.52 * k), y: height * (0.19 + 0.03 * Math.sin(k * 5)) };
}

/** A great animal far away, hardly more than a darker patch of water. */
function passer(g: Brush, scene: Scene): void {
  const k = passage(scene);
  const show = Math.min(easeOut(part(k, 0, 0.24)), 1 - easeInOut(part(k, 0.72, 1)));
  if (show <= 0) return;
  const at = passerAt(scene);
  const size = Math.min(scene.frame.width * 0.16, 260);
  const beat = Math.sin(scene.t * 1.25);
  g.save();
  g.translate(at.x, at.y);
  g.rotate(0.04 * Math.sin(scene.t * 0.5) + 0.03);
  g.scale(size / 100, size / 100);
  g.beginPath();
  // From the snout over the back to the tail, and back along the belly.
  g.moveTo(-100, 4);
  g.bezierCurveTo(-96, -20, -52, -27, -14, -24);
  g.bezierCurveTo(24, -21, 62, -8 + beat * 3, 98, -3 + beat * 9);
  g.bezierCurveTo(108, -6 + beat * 12, 120, -18 + beat * 13, 133, -16 + beat * 15);
  g.bezierCurveTo(127, -7 + beat * 14, 121, 0 + beat * 13, 118, 2 + beat * 12);
  g.bezierCurveTo(123, 7 + beat * 13, 128, 15 + beat * 14, 128, 20 + beat * 14);
  g.bezierCurveTo(115, 18 + beat * 12, 106, 8 + beat * 11, 98, 5 + beat * 9);
  g.bezierCurveTo(58, 12 + beat * 3, 18, 24, -30, 24);
  g.bezierCurveTo(-68, 24, -98, 20, -100, 4);
  g.closePath();
  g.moveTo(-38, 18);
  g.bezierCurveTo(-34, 34, -18, 50 - beat * 5, 0, 54 - beat * 6);
  g.bezierCurveTo(-4, 42, -10, 28, -14, 18);
  g.closePath();
  g.fillStyle = fade(stoneAt(scene, worldY(scene, at.y), 0.55), 0.72 * show);
  g.fill();
  g.restore();
}

/** Height of the bands that the water is painted in. They are too fine to be seen, and much quicker than a gradient. */
const BAND = 8;

/** Everything behind the reef. */
export function backdrop(g: Brush, scene: Scene): void {
  const { width, height } = scene.frame;
  for (let y = 0; y < height; y += BAND) {
    g.fillStyle = waterAt(scene, worldY(scene, y + BAND / 2));
    g.fillRect(0, y, width, BAND);
  }
  surface(g, scene);
  passer(g, scene);
  planes(g, scene);
  shafts(g, scene);
  specks(g, scene);
}
