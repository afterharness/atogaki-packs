import { clamp, type AgentState, type Brush, type Point, type Scene } from "@atogaki/stage";
import { inksOf, plate, stroke } from "./print.js";
import { Service, type Position } from "./service.js";

/** Trains, seen from above. All sizes are in world units. */

/** Length and width of a car, and the gap between two. */
const CAR = 19;
const BROAD = 15;
const GAP = 2.5;

/** How much larger a train is drawn when the map is far away, so that it can always be found. */
export const scaleOf = ({ camera }: Pick<Scene, "camera">): number => clamp(1.25 / camera.zoom, 1, 1.35);

/** What tells one train from another. */
export interface Livery {
  body: string;
  outline: string;
  stripe: string;
  glass: string;
  cars: number;
}

/** The main train is all in the color of the agent. Those of subagents are plain, with a stripe in their own color. */
export function liveryOf(scene: Scene, { id, color }: Pick<AgentState, "id" | "color">): Livery {
  const { colors } = scene.theme;
  if (id === "main" || !color) return { body: colors.agent, outline: colors.panel, stripe: colors.agent, glass: colors.panel, cars: 3 };
  return { body: colors.onPanel, outline: colors.panel, stripe: color, glass: colors.panel, cars: 2 };
}

/** One car around the origin, lengthwise along `x`. `nose` is the end with a driver's cab, or 0 for a car in the middle. */
function car(g: Brush, { body, outline, stripe, glass }: Livery, nose: number): void {
  const [w, h] = [CAR, BROAD];
  const radii = (inset: number) => {
    const [round, flat] = [6.5 - inset, 2.2 - inset * 0.5];
    return nose > 0 ? [flat, round, round, flat] : nose < 0 ? [round, flat, flat, round] : flat;
  };
  const shape = (inset: number, color: string) => {
    g.beginPath();
    g.roundRect(-w / 2 + inset, -h / 2 + inset, w - inset * 2, h - inset * 2, radii(inset));
    g.fillStyle = color;
    g.fill();
  };
  shape(0, outline);
  shape(1.9, body);
  if (stripe !== body) {
    g.fillStyle = stripe;
    g.fillRect(-w / 2 + 1.9, -2.6, w - 3.8, 5.2);
  }
  g.fillStyle = glass;
  if (nose !== 0) g.fillRect(nose > 0 ? w / 2 - 6.4 : -w / 2 + 3.6, -3.7, 2.8, 7.4);
  else for (const x of [-3.6, 1.4]) g.fillRect(x, -1.2, 2.2, 2.4);
}

/** Draws a train on its track, in world units. Each car is turned by itself, so that it bends around curves. */
export function train(g: Brush, { track, s }: Position, livery: Livery, size: number, paper: string): void {
  const pitch = (CAR + GAP) * size;
  const cars = Array.from({ length: livery.cars }, (_, index) => {
    const at = s + (index - (livery.cars - 1) / 2) * pitch;
    const [a, b] = [track.spot(at - CAR * 0.34 * size), track.spot(at + CAR * 0.34 * size)];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, turn: Math.atan2(b.y - a.y, b.x - a.x), nose: index === 0 ? -1 : index === livery.cars - 1 ? 1 : 0 };
  });
  const draw = (work: (nose: number) => void) => {
    for (const { x, y, turn, nose } of cars) {
      g.save();
      g.translate(x, y);
      g.rotate(turn);
      g.scale(size, size);
      work(livery.cars === 1 ? 1 : nose);
      g.restore();
    }
  };
  // A rim of paper cuts it out of whatever it runs over.
  draw(() => plate(g, { x: -CAR / 2 - 3, y: -BROAD / 2 - 3, w: CAR + 6, h: BROAD + 6 }, paper, 8));
  draw((nose) => car(g, livery, nose));
}

/** A train by itself around a point of the screen, for animations. `turn` is its direction in radians, and `ground` what it runs on. */
export function looseTrain(g: Brush, scene: Scene, at: Point, turn: number, size: number, livery: Livery, ground = inksOf(scene).paper): void {
  const far = { x: Math.cos(turn) * 1000, y: Math.sin(turn) * 1000 };
  const line = { spot: (s: number) => ({ x: at.x + (far.x * s) / 1000, y: at.y + (far.y * s) / 1000 }) } as Position["track"];
  train(g, { track: line, s: 0 }, livery, size, ground);
}

/** The way that a train has just come, as a thin line in its color that fades after it has arrived. */
export function wake(g: Brush, scene: Scene, service: Service, id: string, color: string): void {
  const trip = service.tripAt(id, scene.t);
  const at = service.position(id, scene.t);
  if (!trip || !at) return;
  const left = 1 - clamp((scene.t - trip.end) / 0.5);
  if (left <= 0) return;
  for (const { track, long } of trip.legs) {
    const isHere = track === at.track;
    const head = isHere ? at.s : track.length - (track.length - long) / 2;
    stroke(g, track.slice((track.length - long) / 2, head), 3.4 * left, color, { cap: "round" });
    if (isHere) break;
  }
}

/** One agent: a train on the tracks. */
export function agentTrain(g: Brush, agent: AgentState, scene: Scene): void {
  const service = scene.course;
  const { camera, frame } = scene;
  const livery = liveryOf(scene, agent);
  const size = scaleOf(scene) * (0.4 + 0.6 * agent.presence);
  g.globalAlpha *= agent.presence;
  if (!(service instanceof Service)) return looseTrain(g, scene, agent, 0, size * camera.zoom, livery);
  const at = service.position(agent.id, scene.t);
  if (!at) return;
  g.translate(frame.width / 2, frame.height / 2);
  g.scale(camera.zoom, camera.zoom);
  g.translate(-camera.x, -camera.y);
  wake(g, scene, service, agent.id, livery.stripe);
  train(g, at, livery, size, inksOf(scene).paper);
}
