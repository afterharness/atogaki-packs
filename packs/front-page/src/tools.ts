import { clamp, easeOut, fade, mix, type AgentState, type Box, type Brush, type Point, type Scene } from "@atogaki/stage";
import { shadow, stockOf, traceLines } from "./paper.js";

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

/**
 * How a pencil is held: it leans to the right, and a little more into the
 * direction it moves in. At the edge of the frame it is upright, to stay in sight.
 */
export function held({ x, vx }: AgentState, size: number, frame: Scene["frame"]): number {
  const over = clamp((x + size * 4.8 - frame.width + 6) / (size * 4.8));
  return -0.88 - 0.86 * over + clamp(vx / 9000, -0.16, 0.16);
}

/** An agent of this world. The main one is the blue pencil of an editor, and the others have a smaller one of their own color. */
export function editor(g: Brush, agent: AgentState, scene: Scene): void {
  const main = agent.id === "main";
  const color = main ? scene.theme.colors.agent : (agent.color ?? scene.theme.colors.look);
  const speed = Math.hypot(agent.vx, agent.vy);
  const size = (main ? 22 : 16) * clamp(scene.camera.zoom, 0.85, 1.35) * easeOut(agent.presence);
  pencil(g, scene, agent, size, held(agent, size, scene.frame), clamp(speed / 1600), color, clamp(agent.presence * 1.4));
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

/** A knife with its edge at `at`, to cut paper with. */
export function knife(g: Brush, scene: Scene, at: Point, size: number, lean: number): void {
  const [dark, , bright] = stockOf(scene).steel;
  const blade = () => {
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(size * 1.5, -size * 0.34);
    g.lineTo(size * 1.9, -size * 0.34);
    g.lineTo(size * 1.9, size * 0.26);
    g.lineTo(size * 1.2, size * 0.26);
    g.closePath();
    g.fill();
  };
  g.save();
  g.translate(at.x + 7, at.y + 12);
  g.rotate(lean);
  g.fillStyle = fade("#000000", 0.2);
  blade();
  g.fillRect(size * 1.8, -size * 0.4, size * 4.2, size * 0.72);
  g.restore();
  g.save();
  g.translate(at.x, at.y);
  g.rotate(lean);
  g.fillStyle = bright;
  blade();
  g.lineWidth = 1.2;
  g.strokeStyle = dark;
  g.stroke();
  barrel(g, scene, { x: size * 1.8, y: -size * 0.4, w: size * 4.2, h: size * 0.72 }, false, mix(stockOf(scene).ink, stockOf(scene).steel[0], 0.4));
  g.fillStyle = dark;
  for (const ring of [2.1, 2.4, 2.7]) g.fillRect(size * ring, -size * 0.4, size * 0.1, size * 0.72);
  g.restore();
}

/** A hand roller, seen from above, as wide as `w`. Its handle points down if `way` is 1, and up if it is −1. */
export function brayer(g: Brush, scene: Scene, at: Point, w: number, thick: number, way: 1 | -1, tone: string): void {
  const [dark, plain] = stockOf(scene).steel;
  const body = { x: at.x - w / 2, y: at.y - thick / 2, w, h: thick };
  const reach = thick * 1.25 * way;
  const grip = { x: at.x - thick * 0.27, y: way > 0 ? at.y + reach : at.y + reach - thick * 2.1, w: thick * 0.54, h: thick * 2.1 };
  shadow(g, grip, 14);
  g.fillStyle = dark;
  for (const side of [-1, 1]) g.fillRect(at.x + side * (w / 2 + 5) - 2, Math.min(at.y, at.y + reach), 4, Math.abs(reach));
  g.fillRect(body.x - 7, at.y + reach - 2, w + 14, 4);
  barrel(g, scene, grip, true, scene.theme.colors.look);
  shadow(g, body, 13);
  barrel(g, scene, body, false, tone);
  g.fillStyle = plain;
  for (const x of [body.x - 7, body.x + w]) g.fillRect(x, at.y - thick * 0.18, 7, thick * 0.36);
}

/** One line of type, cast in metal. `key` tells the words on it from those of others. */
export function slug(g: Brush, scene: Scene, box: Box, key: number, high = 4): void {
  sort(g, scene, box, high);
  g.beginPath();
  // The second line of a text, as the first one has an indent.
  traceLines(g, box.x + box.h * 0.4, box.y - box.h, box.w - box.h * 0.8, { key, pitch: box.h, from: 1, to: 2, weight: 0.36 });
  g.fillStyle = stockOf(scene).ink;
  g.fill();
}
