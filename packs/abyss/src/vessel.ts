import { clamp, easeOut, fade, mix, type AgentState, type Brush, type Point, type Scene } from "@atogaki/stage";
import { Reef, type Pose } from "./reef.js";

/** Those who work in the water: the submarine, and the drones it sends out. */

const point = (x: number, y: number): Point => ({ x, y });

/** How a vessel lies on screen right now. In a world that is not the reef it only knows which way it goes. */
export function poseOf(scene: Scene, agent: AgentState): Pose {
  const { course, camera, frame, t } = scene;
  if (!(course instanceof Reef)) return { x: agent.x, y: agent.y, facing: agent.vx < 0 ? -1 : 1, vx: agent.vx, vy: agent.vy, aim: { x: agent.x + (agent.vx < 0 ? -180 : 180), y: agent.y + 90 }, beam: 0, spot: 60 };
  const pose = course.pose(agent.id, t);
  const { zoom } = camera;
  return {
    ...pose, x: agent.x, y: agent.y, vx: pose.vx * zoom, vy: pose.vy * zoom,
    aim: { x: (pose.aim.x - camera.x) * zoom + frame.width / 2, y: (pose.aim.y - camera.y) * zoom + frame.height / 2 }, spot: pose.spot * zoom,
  };
}

/** Radius of the hull in pixels. It hardly changes with the camera, so that it can always be found. */
export const hullOf = (scene: Scene, agent: AgentState): number => (agent.id === "main" ? 34 : 19) * clamp(0.5 + 0.5 * scene.camera.zoom, 0.72, 1.16) * agent.presence;

/** How bright the lamps are right now, from 0 to 1. */
export const lampOf = (scene: Scene): number => (scene.course instanceof Reef ? scene.course.lamp(scene.t) : 1);

/** Where the lamp of a vessel is, on screen. */
export function lampAt(scene: Scene, agent: AgentState): Point {
  const { facing, vx, vy } = poseOf(scene, agent);
  const r = hullOf(scene, agent);
  const lean = tilt(facing, vx, vy);
  const own = point(facing * r * 1.02, -r * 0.66);
  return { x: agent.x + own.x * Math.cos(lean) - own.y * Math.sin(lean), y: agent.y + own.x * Math.sin(lean) + own.y * Math.cos(lean) };
}

/** It leans into its way: the bow goes up when it rises, and down when it sinks or starts to move. */
const tilt = (facing: number, vx: number, vy: number): number => clamp(vy / 900, -0.24, 0.24) * facing + clamp(vx / 2600, -0.16, 0.16);

/** A cone of light from a lamp to what it is on, with a soft edge. */
export function cone(g: Brush, from: Point, to: Point, size: number, color: string, strength: number): void {
  const long = Math.hypot(to.x - from.x, to.y - from.y);
  if (strength <= 0.01 || long < 4) return;
  const [ux, uy] = [(to.x - from.x) / long, (to.y - from.y) / long];
  const reach = long + size * 0.9;
  for (const [wide, give] of [[1.18, 0.2], [0.78, 0.26]] as const) {
    const end = size * wide * (reach / long);
    const light = g.createLinearGradient(from.x, from.y, from.x + ux * reach, from.y + uy * reach);
    light.addColorStop(0, fade(color, give * 1.7 * strength));
    light.addColorStop(0.55, fade(color, give * 0.95 * strength));
    light.addColorStop(1, fade(color, 0));
    g.beginPath();
    g.moveTo(from.x - uy * 4, from.y + ux * 4);
    g.lineTo(from.x + ux * reach - uy * end, from.y + uy * reach + ux * end);
    g.lineTo(from.x + ux * reach + uy * end, from.y + uy * reach - ux * end);
    g.lineTo(from.x + uy * 4, from.y - ux * 4);
    g.closePath();
    g.fillStyle = light;
    g.fill();
  }
}

/** Air that leaves the stern and rises, more of it when the vessel is under way. */
function wake(g: Brush, scene: Scene, agent: AgentState, r: number): void {
  const every = 0.19;
  const color = mix(scene.scenery.horizon, "#ffffff", 0.7);
  const first = Math.ceil((scene.t - 1.9) / every);
  g.lineWidth = 1.6;
  g.strokeStyle = fade(color, 0.5 * agent.presence);
  g.beginPath();
  for (let index = Math.max(0, first); index * every <= scene.t; index++) {
    const age = scene.t - index * every;
    const [from, before] = [scene.agentAt(agent.id, index * every), scene.agentAt(agent.id, index * every - 0.05)];
    const speed = Math.hypot(from.x - before.x, from.y - before.y) / 0.05;
    const size = (1.6 + ((index * 7) % 5) * 0.75) * clamp(speed / 260, 0.3, 1) * Math.min(1, age * 5) * (1 - easeOut((age - 1.2) / 0.7));
    if (size < 0.5) continue;
    const at = { x: from.x - Math.sign(from.x - before.x || 1) * r * 1.35 + Math.sin(age * 5 + index) * 5, y: from.y - age * 46 - age * age * 9 };
    g.moveTo(at.x + size, at.y);
    g.arc(at.x, at.y, size, 0, Math.PI * 2);
  }
  g.stroke();
}

/**
 * The hull is a ball, so it turns around the way a ball does: the porthole
 * moves across it to the other side, and the stern goes behind it.
 */
function body(g: Brush, scene: Scene, color: string, r: number, facing: number, main: boolean): void {
  const { theme, scenery, t } = scene;
  const dark = mix(theme.colors.panel, color, 0.16);
  const low = mix(color, mix(theme.colors.panel, scenery.sky, 0.4), 0.38);
  const pale = mix(color, "#ffffff", 0.55);
  const side = Math.sign(facing || 1);
  const turn = Math.abs(facing);
  const oval = (x: number, y: number, w: number, h: number, fill: string) => {
    g.beginPath();
    g.ellipse(x, y, Math.max(0.1, w), Math.max(0.1, h), 0, 0, Math.PI * 2);
    g.fillStyle = fill;
    g.fill();
  };
  // The stern with its ring and the blades in it.
  const back = -side * turn;
  g.beginPath();
  g.moveTo(back * r * 0.5, -r * 0.62);
  g.quadraticCurveTo(back * r * 1.2, -r * 0.3, back * r * 1.46, -r * 0.13);
  g.lineTo(back * r * 1.46, r * 0.13);
  g.quadraticCurveTo(back * r * 1.2, r * 0.36, back * r * 0.5, r * 0.66);
  g.closePath();
  g.fillStyle = low;
  g.fill();
  const spin = Math.sin(t * 7.5);
  for (const [blade, size] of [[1, spin], [-1, spin], [0, Math.cos(t * 7.5)]] as const) {
    if (blade === 0) oval(back * r * 1.56, 0, r * 0.07, r * 0.42 * Math.abs(size), mix(dark, color, 0.5));
    else oval(back * r * 1.56, blade * r * 0.22 * size, r * 0.075, r * 0.22 * Math.abs(size) + 0.5, pale);
  }
  if (main) {
    g.beginPath();
    g.ellipse(back * r * 1.56, 0, r * (0.13 + 0.42 * (1 - turn)), r * 0.52, 0, 0, Math.PI * 2);
    g.lineWidth = r * 0.1;
    g.strokeStyle = color;
    g.stroke();
    // Runners to rest on.
    g.beginPath();
    for (const x of [-0.42, 0.42]) {
      g.moveTo(x * r, r * 0.8);
      g.lineTo(x * r * 1.1, r * 1.16);
    }
    g.moveTo(-r * 0.78, r * 1.18);
    g.quadraticCurveTo(-r * 0.9, r * 1.18, -r * 0.92, r * 1.06);
    g.moveTo(-r * 0.78, r * 1.18);
    g.lineTo(r * 0.78, r * 1.18);
    g.quadraticCurveTo(r * 0.9, r * 1.18, r * 0.92, r * 1.06);
    g.lineWidth = r * 0.1;
    g.lineCap = "round";
    g.strokeStyle = low;
    g.stroke();
    // The hatch, and a light on it.
    g.beginPath();
    g.roundRect(-r * 0.3 - facing * r * 0.1, -r * 1.24, r * 0.6, r * 0.5, r * 0.12);
    g.fillStyle = low;
    g.fill();
    g.beginPath();
    g.roundRect(-r * 0.38 - facing * r * 0.1, -r * 1.34, r * 0.76, r * 0.17, r * 0.08);
    g.fillStyle = color;
    g.fill();
  }
  oval(0, 0, r, r, color);
  // Two-tone, like a toy: the keel is darker, and a stripe runs around the middle.
  g.beginPath();
  g.arc(0, 0, r, Math.PI * 0.13, Math.PI * 0.87);
  g.quadraticCurveTo(0, r * 0.66, r * Math.cos(Math.PI * 0.13), r * Math.sin(Math.PI * 0.13));
  g.fillStyle = low;
  g.fill();
  g.beginPath();
  g.arc(0, 0, r * 0.84, Math.PI * 1.16, Math.PI * 1.44);
  g.lineWidth = r * 0.085;
  g.lineCap = "round";
  g.strokeStyle = fade(pale, 0.95);
  g.stroke();
}

/** The porthole, with somebody's light on inside. It gets darker with the lamps. */
function porthole(g: Brush, scene: Scene, color: string, r: number, facing: number, lamp: number): void {
  const { theme } = scene;
  const at = point(facing * r * 0.36, -r * 0.04);
  const size = r * 0.47;
  const slim = 1 - 0.14 * Math.abs(facing);
  const ellipse = (scale: number) => {
    g.beginPath();
    g.ellipse(at.x, at.y, size * slim * scale, size * scale, 0, 0, Math.PI * 2);
  };
  ellipse(1.24);
  g.fillStyle = mix(color, "#ffffff", 0.6);
  g.fill();
  ellipse(1);
  g.fillStyle = mix(theme.colors.panel, theme.colors.look, 0.2);
  g.fill();
  g.save();
  g.clip();
  // Warm light from below, as from a lamp on a desk.
  g.beginPath();
  g.ellipse(at.x - facing * size * 0.2, at.y + size * 0.72, size * 1.05, size * 0.95, 0, 0, Math.PI * 2);
  g.fillStyle = mix(theme.colors.panel, mix(theme.colors.agent, "#ffffff", 0.35), 0.25 + 0.6 * lamp);
  g.fill();
  g.restore();
  g.beginPath();
  g.ellipse(at.x, at.y, size * slim * 0.7, size * 0.7, 0, Math.PI * 1.1, Math.PI * 1.45);
  g.lineWidth = r * 0.07;
  g.lineCap = "round";
  g.strokeStyle = fade("#ffffff", 0.85);
  g.stroke();
}

/** The lamp on its bracket, turned to what it is on. */
function lampHead(g: Brush, scene: Scene, color: string, r: number, facing: number, aim: number, lamp: number): void {
  const { theme } = scene;
  const at = point(facing * r * 1.02, -r * 0.66);
  g.beginPath();
  g.moveTo(facing * r * 0.62, -r * 0.62);
  g.lineTo(at.x, at.y);
  g.lineWidth = r * 0.13;
  g.lineCap = "round";
  g.strokeStyle = mix(color, theme.colors.panel, 0.45);
  g.stroke();
  g.save();
  g.translate(at.x, at.y);
  g.rotate(aim);
  g.beginPath();
  g.roundRect(-r * 0.2, -r * 0.17, r * 0.34, r * 0.34, r * 0.1);
  g.fillStyle = mix(color, theme.colors.panel, 0.45);
  g.fill();
  g.beginPath();
  g.ellipse(r * 0.16, 0, r * 0.09, r * 0.2, 0, 0, Math.PI * 2);
  g.fillStyle = mix(theme.colors.panel, mix(theme.colors.agent, "#ffffff", 0.75), 0.25 + 0.75 * lamp);
  g.fill();
  g.restore();
}

/**
 * One vessel with its light. Drones are small balls in the color they have in
 * the overview of their team.
 *
 * @param lamp how bright its lamp is, for animations that draw it once more.
 */
export function vessel(g: Brush, agent: AgentState, scene: Scene, lamp = lampOf(scene)): void {
  const main = agent.id === "main";
  const color = main ? scene.theme.colors.agent : (agent.color ?? scene.theme.colors.look);
  const pose = poseOf(scene, agent);
  const r = hullOf(scene, agent);
  const from = lampAt(scene, agent);
  const light = mix(main ? scene.theme.colors.agent : color, "#ffffff", 0.66);
  // By day a lamp adds little to the light there is.
  cone(g, from, pose.aim, pose.spot, light, lamp * (0.3 + 0.7 * pose.beam) * (1 - 0.5 * scene.light) * agent.presence * (main ? 1 : 0.7));
  if (main) wake(g, scene, agent, r);
  const lean = tilt(pose.facing, pose.vx, pose.vy);
  g.save();
  g.translate(agent.x, agent.y);
  g.rotate(lean);
  body(g, scene, color, r, pose.facing, main);
  lampHead(g, scene, color, r, pose.facing, Math.atan2(pose.aim.y - from.y, pose.aim.x - from.x) - lean, lamp);
  porthole(g, scene, color, r, pose.facing, lamp);
  g.restore();
}

/** One line of a crack, in shares of the height of the frame from the point of the blow. */
interface Split {
  points: Point[];
  /** How many blows it takes until it is there, and how far the one it starts from has to be by then. */
  blow: number;
  from: number;
}

/** A stable number from 0 to 1. */
const chance = (a: number, b: number): number => ((Math.imul(a * 31 + b * 131 + 5, 48271) >>> 0) % 9973) / 9973;

/**
 * The pattern of the crack, the same in every film. Around the point of the
 * blow the glass is broken like a web, and a few long lines go on from there.
 */
const SPLITS: Split[] = (() => {
  const rays = 11;
  const ray = (index: number, far: number): Point => {
    const angle = (index / rays) * Math.PI * 2 + (chance(index, 1) - 0.5) * 0.34;
    const bend = Math.sin(far * 34 + index * 2.1) * 0.05 + (chance(index, Math.round(far * 50)) - 0.5) * 0.06;
    return point(Math.cos(angle + bend) * far, Math.sin(angle + bend) * far);
  };
  const splits: Split[] = [];
  for (let index = 0; index < rays; index++) {
    const blow = index % 3 === 1 ? 1 : 0;
    const long = 0.07 + 0.26 * chance(index, 7) ** 1.6 + (index % 4 === 0 ? 0.08 : 0);
    const points = Array.from({ length: 7 }, (_, step) => ray(index, (long * step) / 6));
    splits.push({ points, blow, from: 0 });
    // A second failure makes the lines longer, and a third one longer still.
    splits.push({ points: Array.from({ length: 5 }, (_, step) => ray(index, long * (1 + step * 0.17))), blow: 1 + (index % 2), from: 0 });
    const at = points[3 + (index % 2)] as Point;
    const turn = Math.atan2(at.y, at.x) + (index % 2 ? 0.8 : -0.75);
    splits.push({ points: [at, point(at.x + Math.cos(turn) * long * 0.22, at.y + Math.sin(turn) * long * 0.22)], blow, from: 0.5 });
    for (const [far, skip] of [[0.022, 5], [0.05, 2]] as const) {
      if (index % skip === skip - 1) continue;
      splits.push({ points: [ray(index, far), ray(index + 1, far * (0.86 + 0.3 * chance(index, 3)))], blow: index % 4 === 3 ? 1 : 0, from: 0.3 + far * 4 });
    }
  }
  return splits;
})();

/** Where the blow was, on screen: in the upper right corner, away from code and below the overview of a team. */
export const blowAt = ({ frame, inset }: Scene): Point => point(frame.width - Math.min(frame.width, frame.height) * 0.1, inset + Math.min(frame.width, frame.height) * 0.1);

/**
 * A crack in the glass that all of this is seen through. It stays as long as
 * something is broken, gets longer with the next failure, and closes from its
 * ends when the trouble is over.
 */
export function crack(g: Brush, scene: Scene): void {
  if (!(scene.course instanceof Reef)) return;
  const { count, closed } = scene.course.cracks(scene.t);
  if (count <= 0 || closed >= 1) return;
  const size = Math.min(scene.frame.height, scene.frame.width * 0.72);
  const origin = blowAt(scene);
  for (const [color, strength, aside, wide] of [[scene.theme.colors.panel, 0.42, 1.4, 2.4], ["#ffffff", 0.66, 0, 1.3]] as const) {
    g.beginPath();
    for (const { points, blow, from } of SPLITS) {
      const k = clamp((clamp(count - blow) * (1 - closed) - from) / (1 - from)) * (points.length - 1);
      if (k <= 0) continue;
      for (const [index, { x, y }] of points.entries()) {
        const before = points[index - 1];
        const reach = clamp(k - index + 1);
        if (index > 0 && reach <= 0) break;
        const at = before ? point(before.x + (x - before.x) * reach, before.y + (y - before.y) * reach) : point(x, y);
        const spot = point(origin.x + at.x * size + aside, origin.y + at.y * size + aside);
        index === 0 ? g.moveTo(spot.x, spot.y) : g.lineTo(spot.x, spot.y);
      }
    }
    g.lineWidth = wide;
    g.lineJoin = "round";
    g.lineCap = "round";
    g.strokeStyle = fade(color, strength);
    g.stroke();
  }
}
