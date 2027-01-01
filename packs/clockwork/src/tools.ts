import { clamp, easeInOut, mix, type AgentState, type Brush, type Point, type Scene } from "@atogaki/stage";
import { bevel, cast, tones } from "./metal.js";

/** What the agents are: tools that somebody works with above the movement. */

const WHITE = "#ffffff";

/** A tapered bar along the x axis, given by half its width at a number of distances from the tip. */
function turned(points: [number, number][]): Path2D {
  const path = new Path2D();
  path.moveTo(points[0]?.[0] ?? 0, -(points[0]?.[1] ?? 0));
  for (const [x, half] of points.slice(1)) path.lineTo(x, -half);
  for (const [x, half] of [...points].reverse()) path.lineTo(x, half);
  path.closePath();
  return path;
}

/** One arm of a pair of tweezers, along the x axis, that bends out to `side`. */
function prong(side: 1 | -1, open: number): Path2D {
  const path = new Path2D();
  path.moveTo(0, side * open);
  path.quadraticCurveTo(46, side * (3 + open), 92, side * 12);
  path.quadraticCurveTo(150, side * 20, 236, side * 9);
  path.lineTo(236, side * 0.5);
  path.quadraticCurveTo(150, side * 11, 92, side * 5.5);
  path.quadraticCurveTo(46, side * (0.4 + open), 0, side * open);
  path.closePath();
  return path;
}

/**
 * A pair of tweezers, for the main agent. It is in one place with its tip, and
 * its shadow says how high above the movement it is.
 *
 * @param open how far its tips are apart, in pixels.
 */
export function tweezers(g: Brush, at: Point, angle: number, size: number, color: string, height: number, open: number): void {
  g.save();
  g.translate(at.x, at.y);
  g.rotate(angle);
  g.scale(size, size);
  const arms = ([1, -1] as const).map((side) => prong(side, open));
  const end = new Path2D();
  end.roundRect(222, -9.5, 26, 19, 5);
  // The light does not turn with the tool, so its shadow is put where it belongs.
  const fall = { x: Math.cos(-angle) * height * 0.66 - Math.sin(-angle) * height * 0.75, y: Math.sin(-angle) * height * 0.66 + Math.cos(-angle) * height * 0.75 };
  g.save();
  g.translate(fall.x, fall.y);
  for (const path of [...arms, end]) {
    g.fillStyle = "rgba(0,0,0,0.38)";
    g.fill(path);
  }
  g.restore();
  const metal = mix(color, "#000000", 0.14);
  for (const [index, path] of arms.entries()) {
    g.lineWidth = 2.4;
    g.strokeStyle = tones(metal).edge;
    g.stroke(path);
    g.fillStyle = index === 0 ? metal : mix(color, WHITE, 0.55);
    g.fill(path);
  }
  g.stroke(end);
  g.fillStyle = mix(metal, "#000000", 0.28);
  g.fill(end);
  g.restore();
}

/**
 * A fine screwdriver, for a subagent: a blade on a steel shaft, and a grip in
 * the color that stands for it, as a set of them has a color for every size.
 */
export function screwdriver(g: Brush, at: Point, angle: number, size: number, color: string, steel: string, height: number): void {
  g.save();
  g.translate(at.x, at.y);
  g.rotate(angle);
  g.scale(size, size);
  const shaft = turned([[0, 3.4], [6, 3.6], [16, 2.5], [58, 2.5], [62, 5.5], [70, 7.5]]);
  const grip = turned([[68, 7], [72, 9.5], [132, 9.5], [138, 7.5], [146, 7.5], [150, 10.5], [158, 10.5], [161, 8]]);
  const fall = { x: Math.cos(-angle) * height * 0.66 - Math.sin(-angle) * height * 0.75, y: Math.sin(-angle) * height * 0.66 + Math.cos(-angle) * height * 0.75 };
  g.save();
  g.translate(fall.x, fall.y);
  g.fillStyle = "rgba(0,0,0,0.38)";
  g.fill(shaft);
  g.fill(grip);
  g.restore();
  for (const [path, metal] of [[shaft, mix(steel, WHITE, 0.5)], [grip, color]] as const) {
    g.lineWidth = 2;
    g.strokeStyle = tones(metal).edge;
    g.stroke(path);
    g.fillStyle = metal;
    g.fill(path);
  }
  // Two flat lights and a knurled grip.
  g.fillStyle = tones(color).shine;
  g.fillRect(74, -6.4, 56, 3.2);
  g.fillStyle = tones(color).dark;
  g.fillRect(74, 4.2, 56, 4.4);
  for (let line = 0; line < 9; line++) g.fillRect(79 + line * 6, -9, 1.6, 18);
  g.restore();
}

/** One agent. Its tool is high up on the way, and comes down where it works. */
export function tool(g: Brush, agent: AgentState, scene: Scene): void {
  const { colors } = scene.theme;
  const speed = clamp(Math.hypot(agent.vx, agent.vy) / 900);
  const up = 1 - easeInOut(agent.presence);
  const size = clamp(0.72 + 0.2 * scene.camera.zoom, 0.8, 1.1);
  const height = 9 + 26 * speed + 60 * up;
  g.globalAlpha *= clamp(agent.presence * 1.6);
  const lean = clamp(agent.vx / 2600, -0.22, 0.22);
  if (agent.id === "main") tweezers(g, agent, -0.86 + lean, size * (1 + 0.25 * up), colors.agent, height, 0.8 + 4 * speed);
  else {
    const index = scene.agents.findIndex(({ id }) => id === agent.id);
    const turn = [-0.5, -2.3, -1.25, 0.35, -2.8, -1.8][index % 6] as number;
    screwdriver(g, agent, turn + lean, size * 0.92 * (1 + 0.25 * up), agent.color ?? colors.look, scene.scenery.line, height);
  }
}
