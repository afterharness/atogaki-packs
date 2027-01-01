import { clamp, easeOut, fade, mix, type AgentState, type Box, type Brush, type Point, type Scene } from "@atogaki/stage";
import { shadow, stockOf } from "./paper.js";

/** The tools of the composing room, drawn as they lie on the table: pencils, rollers, rulers, and type. */

/**
 * A pencil with its point at `at`, seen from above. `lift` is how far it is off
 * the paper, which moves its shadow away from it.
 */
export function pencil(g: Brush, scene: Scene, at: Point, size: number, lean: number, lift: number, color: string, alpha = 1): void {
  if (size <= 0 || alpha <= 0) return;
  const { isLight } = stockOf(scene);
  const wood = mix(scene.theme.colors.look, "#ffffff", 0.66);
  const long = 7.2;
  const half = 0.42;
  // All in units of the pencil's size, along the x axis, with the point at 0.
  const body = (from: number, to: number, top: number, bottom: number) => {
    g.beginPath();
    g.moveTo(from, top);
    g.lineTo(to, top);
    g.lineTo(to, bottom);
    g.lineTo(from, bottom);
    g.closePath();
    g.fill();
  };
  g.save();
  g.globalAlpha *= alpha;
  g.save();
  g.translate(at.x + 5 + lift * 10, at.y + 8 + lift * 20);
  g.rotate(lean);
  g.scale(size, size);
  g.fillStyle = fade("#000000", (isLight ? 0.2 : 0.4) - 0.06 * lift);
  g.beginPath();
  g.moveTo(0.1, 0);
  g.lineTo(1.25, -half);
  g.lineTo(long, -half);
  g.lineTo(long, half);
  g.lineTo(1.25, half);
  g.closePath();
  g.fill();
  g.restore();
  g.translate(at.x, at.y);
  g.rotate(lean);
  g.scale(size, size);
  // The cone of wood, and the lead in it.
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(1.3, -half);
  g.lineTo(1.3, half);
  g.closePath();
  g.fillStyle = wood;
  g.fill();
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(0.48, -half * 0.37);
  g.lineTo(0.48, half * 0.37);
  g.closePath();
  g.fillStyle = color;
  g.fill();
  // Three of its six sides are in view, and the light is on the upper one.
  for (const [top, bottom, shade] of [[-half, -half * 0.36, mix(color, "#ffffff", 0.3)], [-half * 0.36, half * 0.42, color], [half * 0.42, half, mix(color, "#000000", 0.34)]] as const) {
    g.fillStyle = shade;
    body(1.24 + (top === -half * 0.36 ? 0.14 : 0), long, top, bottom);
  }
  g.fillStyle = mix(color, "#000000", 0.5);
  body(long - 0.5, long, -half, half);
  g.fillStyle = mix(color, "#ffffff", 0.75);
  body(long - 0.72, long - 0.56, -half, half);
  g.restore();
}

/** How a pencil is held: it leans to the right, and a little more into the direction it moves in. */
export function held(agent: AgentState): number {
  return -0.88 + clamp(agent.vx / 9000, -0.16, 0.16);
}

/** An agent of this world. The main one is the blue pencil of an editor, and the others have a smaller one of their own color. */
export function editor(g: Brush, agent: AgentState, scene: Scene): void {
  const main = agent.id === "main";
  const color = main ? scene.theme.colors.agent : (agent.color ?? scene.theme.colors.look);
  const speed = Math.hypot(agent.vx, agent.vy);
  const size = (main ? 22 : 16) * clamp(scene.camera.zoom, 0.85, 1.35) * easeOut(agent.presence);
  pencil(g, scene, agent, size, held(agent), clamp(speed / 1600), color, clamp(agent.presence * 1.4));
}

/** A band of metal that catches the light along its middle, as a cylinder does that is seen from above. */
export function barrel(g: Brush, scene: Scene, box: Box, upright = false, tone?: string): void {
  const steel = stockOf(scene).steel;
  const [dark, plain, bright] = tone ? [mix(tone, "#000000", 0.45), tone, mix(tone, "#ffffff", 0.5)] : steel;
  const light = upright ? g.createLinearGradient(box.x, 0, box.x + box.w, 0) : g.createLinearGradient(0, box.y, 0, box.y + box.h);
  light.addColorStop(0, plain);
  light.addColorStop(0.28, bright);
  light.addColorStop(0.55, plain);
  light.addColorStop(1, dark);
  g.fillStyle = light;
  g.fillRect(box.x, box.y, box.w, box.h);
}

/** One piece of metal type, seen from above, without what is on its face. */
export function sort(g: Brush, scene: Scene, box: Box, high = 5): void {
  const [dark, plain, bright] = stockOf(scene).steel;
  shadow(g, box, high);
  g.fillStyle = plain;
  g.fillRect(box.x, box.y, box.w, box.h);
  const edge = Math.max(1, Math.min(box.w, box.h) * 0.07);
  g.fillStyle = bright;
  g.fillRect(box.x, box.y, box.w, edge);
  g.fillRect(box.x, box.y, edge, box.h);
  g.fillStyle = dark;
  g.fillRect(box.x, box.y + box.h - edge, box.w, edge);
  g.fillRect(box.x + box.w - edge, box.y, edge, box.h);
}
