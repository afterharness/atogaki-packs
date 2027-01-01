import { clamp, defineOpening, easeInOut, easeOut, fade, glow, mix, part, safeArea, vignette, type Brush, type OpeningShot, type Point } from "@atogaki/stage";
import { burst, mote, noise, traceFish } from "./kit.js";
import { cone, vessel } from "./vessel.js";

/** The cold opens: what may be down here with the submarine, before anybody has seen the reef. */

const TURN = Math.PI * 2;

/** The water around, which is darker below, with the snow that always falls in the deep sea. */
function deep(g: Brush, { frame: { width, height }, theme, age }: OpeningShot, sinking = 0): void {
  const { start } = theme;
  const water = g.createLinearGradient(0, 0, 0, height);
  water.addColorStop(0, mix(start.horizon, start.sky, 0.45));
  water.addColorStop(0.55, start.sky);
  water.addColorStop(1, mix(start.sky, "#000000", 0.6));
  g.fillStyle = water;
  g.fillRect(0, 0, width, height);
  g.fillStyle = fade(theme.colors.look, 0.28);
  for (let flake = 0; flake < 80; flake++) {
    const near = 0.3 + noise(flake, 1);
    const y = (((noise(flake, 2) * height + age * 26 * near - sinking * near) % height) + height) % height;
    g.beginPath();
    g.arc(noise(flake, 3) * width + Math.sin(age + flake) * 8, y, 1 + 1.8 * near, 0, TURN);
    g.fill();
  }
}

/** The submarine at any size. `r` is the radius of its hull. */
function submarine(g: Brush, { scene, age }: OpeningShot, at: Point, r: number, facing: 1 | -1, lamp = 1): void {
  const agent = scene.agents[0];
  if (!agent || r <= 0) return;
  const { course: _, ...water } = scene;
  g.save();
  g.translate(at.x, at.y);
  g.scale(r / 34, r / 34);
  vessel(g, { ...agent, x: 0, y: 0, presence: 1, vx: facing * 60, vy: 0 }, { ...water, light: 0, t: age + 4, camera: { x: 0, y: 0, zoom: 1 }, agentAt: () => ({ x: -facing * 20, y: 0 }) }, lamp);
  g.restore();
}

/**
 * The lamp runs over a wall that is no wall. An eye opens in it, larger than
 * the submarine, and looks back.
 */
export const eye = defineOpening({
  id: "abyss/eye",
  alone: true,
  draw(g, shot) {
    const { p, age, frame, theme } = shot;
    const { width, height } = frame;
    const { colors, start } = theme;
    const area = safeArea(frame, 0);
    const wide = width > height;
    const short = Math.min(width, height);
    const e = short * 0.34;
    const at = { x: width * (wide ? 0.64 : 0.55), y: area.y + area.h * (wide ? 0.47 : 0.38) };
    const open = easeOut(part(p, 0.36, 0.54));
    const seen = easeInOut(part(p, 0.54, 0.68));
    const shy = easeOut(part(p, 0.5, 0.8));
    deep(g, shot);
    g.save();
    const zoom = 1 + 0.16 * easeInOut(p);
    g.translate(at.x, at.y);
    g.scale(zoom, zoom);
    g.translate(-at.x, -at.y);
    const sub = { x: width * (wide ? 0.215 : 0.27) - shy * short * 0.03, y: area.y + area.h * (wide ? 0.66 : 0.74) + Math.sin(age * 3) * 6 };
    const lamp = { x: sub.x + short * 0.075, y: sub.y - short * 0.05 };
    const search = easeInOut(part(p, 0, 0.36));
    const aim = { x: at.x + (wide ? -e * 1.5 : e * 1.0) * (1 - search), y: at.y + e * 1.15 * (1 - search) };

    // The body: one great curve, of which only what is lit can be told from the water.
    const body = { x: at.x + short * 0.62, y: at.y + short * 0.34, r: short * 1.18 };
    g.beginPath();
    g.arc(body.x, body.y, body.r, 0, TURN);
    g.fillStyle = mix(start.ground, "#000000", 0.42);
    g.fill();
    g.save();
    g.clip();
    const lit = g.createRadialGradient(aim.x, aim.y, 0, aim.x, aim.y, e * 1.7);
    lit.addColorStop(0, fade(mix(start.line, colors.agent, 0.2), 0.62));
    lit.addColorStop(0.5, fade(start.line, 0.26));
    lit.addColorStop(1, fade(start.line, 0));
    g.fillStyle = lit;
    g.fillRect(0, 0, width * 1.2, height * 1.2);
    // Folds around the eye, and old scars.
    g.lineCap = "round";
    for (let fold = 0; fold < 9; fold++) {
      const r = e * (1.12 + fold * 0.17);
      for (const side of [0, 1]) {
        g.beginPath();
        g.ellipse(at.x, at.y, r * 1.12, r * (0.72 + 0.03 * fold), 0, Math.PI * (side + 0.12 + 0.05 * noise(fold, side)), Math.PI * (side + 0.88 - 0.1 * noise(fold, side + 4)));
        g.lineWidth = 3 + 5 * noise(fold, 6);
        g.strokeStyle = fade("#000000", 0.3 * (1 - fold / 10));
        g.stroke();
      }
    }
    for (let spot = 0; spot < 60; spot++) {
      const a = noise(spot, 11) * TURN;
      const far = e * (1.25 + 2.1 * noise(spot, 12));
      const place = { x: at.x + Math.cos(a) * far, y: at.y + Math.sin(a) * far * 0.8 };
      const light = clamp(1 - Math.hypot(place.x - aim.x, place.y - aim.y) / (e * 1.7));
      g.beginPath();
      g.arc(place.x, place.y, 3 + 9 * noise(spot, 13), 0, TURN);
      g.fillStyle = fade(mix(start.line, colors.look, 0.4), 0.05 + 0.4 * light);
      g.fill();
    }
    g.restore();

    // The eye itself, between two lids.
    const gap = e * 0.66 * open;
    const lids = () => {
      g.beginPath();
      g.moveTo(at.x - e, at.y + e * 0.06);
      g.quadraticCurveTo(at.x - e * 0.1, at.y - gap * 1.75, at.x + e, at.y);
      g.quadraticCurveTo(at.x + e * 0.1, at.y + gap * 1.5, at.x - e, at.y + e * 0.06);
      g.closePath();
    };
    if (open > 0.01) {
      const look = { x: at.x - e * 0.2 * seen * (wide ? 1 : 0.5), y: at.y + e * (wide ? 0.07 : 0.16) * seen };
      const r = e * 0.58;
      glow(g, at, e * 2.1, colors.agent, 0.5 * open);
      g.save();
      lids();
      g.clip();
      g.fillStyle = mix(start.sky, "#000000", 0.3);
      g.fillRect(at.x - e, at.y - e, e * 2, e * 2);
      const iris = g.createRadialGradient(look.x, look.y, r * 0.1, look.x, look.y, r);
      iris.addColorStop(0, mix(colors.agent, "#ffffff", 0.35));
      iris.addColorStop(0.45, colors.agent);
      iris.addColorStop(0.8, mix(colors.files[1] as string, start.horizon, 0.45));
      iris.addColorStop(1, mix(start.horizon, "#000000", 0.5));
      g.beginPath();
      g.arc(look.x, look.y, r, 0, TURN);
      g.fillStyle = iris;
      g.fill();
      g.lineWidth = 3;
      for (let ray = 0; ray < 70; ray++) {
        const a = (ray / 70) * TURN;
        g.beginPath();
        g.moveTo(look.x + Math.cos(a) * r * 0.3, look.y + Math.sin(a) * r * 0.3);
        g.lineTo(look.x + Math.cos(a) * r * (0.7 + 0.28 * noise(ray, 3)), look.y + Math.sin(a) * r * (0.7 + 0.28 * noise(ray, 3)));
        g.strokeStyle = fade(ray % 2 ? "#ffffff" : start.sky, ray % 2 ? 0.2 : 0.3);
        g.stroke();
      }
      // It is wide open in the dark, and narrows as it finds the light.
      const pupil = r * (0.62 - 0.36 * seen);
      g.beginPath();
      g.arc(look.x, look.y, pupil, 0, TURN);
      g.fillStyle = mix(start.sky, "#000000", 0.75);
      g.fill();
      for (const [dx, dy, size, alpha] of [[-0.34, -0.3, 0.13, 0.95], [-0.16, -0.44, 0.06, 0.7], [0.3, 0.34, 0.09, 0.25]] as const) {
        g.beginPath();
        g.arc(look.x + dx * r, look.y + dy * r, r * size, 0, TURN);
        g.fillStyle = fade("#ffffff", alpha);
        g.fill();
      }
      const shade = g.createLinearGradient(0, at.y - gap, 0, at.y + gap * 0.5);
      shade.addColorStop(0, "rgba(0,0,0,0.75)");
      shade.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = shade;
      g.fillRect(at.x - e, at.y - e, e * 2, e * 2);
      g.restore();
    }
    lids();
    g.lineWidth = e * 0.07;
    g.lineJoin = "round";
    g.strokeStyle = mix(start.ground, "#000000", 0.5);
    g.stroke();
    cone(g, lamp, aim, e * 0.62, mix(colors.agent, "#ffffff", 0.6), 1.15 - 0.3 * open);
    if (shy > 0) burst(g, { x: sub.x - short * 0.03, y: sub.y - short * 0.05 }, 16, short * 0.42, part(p, 0.5, 1.15), colors.look, 0.9, 5, 11);
    submarine(g, shot, sub, short * 0.066, 1, 0.5);
    g.restore();
    vignette(g, frame, at, mix(start.sky, "#000000", 0.7), 0.85);
  },
});

/** One jellyfish: a bell that closes as it swims, and threads that trail behind it. */
function jelly(g: Brush, at: Point, r: number, color: string, beat: number, sway: number, alpha: number, key: number): void {
  if (r <= 1 || alpha <= 0) return;
  const squeeze = 0.5 + 0.5 * Math.sin(beat);
  const [w, h] = [r * (1.06 - 0.2 * squeeze), r * (0.78 + 0.2 * squeeze)];
  glow(g, { x: at.x, y: at.y - h * 0.2 }, r * 2.3, color, 0.62 * alpha);
  g.save();
  g.translate(at.x, at.y);
  g.globalAlpha *= alpha;
  g.lineCap = "round";
  for (let thread = 0; thread < 11; thread++) {
    const x = ((thread / 10) * 2 - 1) * w * 0.84;
    const long = r * (1.5 + 1.5 * noise(key, thread));
    g.beginPath();
    g.moveTo(x, 0);
    for (let step = 1; step <= 9; step++) g.lineTo(x * (1 - 0.03 * step) + Math.sin(beat * 0.6 - step * 0.75 + thread) * r * 0.035 * step + sway * step * r * 0.03, (long * step) / 9);
    g.lineWidth = Math.max(1, r * 0.018);
    g.strokeStyle = fade(mix(color, "#ffffff", 0.25), 0.6);
    g.stroke();
  }
  for (const side of [-0.28, 0, 0.28]) {
    g.beginPath();
    g.moveTo(side * w, 0);
    for (let step = 1; step <= 8; step++) g.lineTo(side * w * (1 - 0.06 * step) + Math.sin(beat * 0.8 - step * 0.9 + side * 9) * r * 0.05 * step ** 0.8, (r * 1.35 * step) / 8);
    g.lineWidth = r * 0.1;
    g.strokeStyle = fade(mix(color, "#ffffff", 0.45), 0.4);
    g.stroke();
  }
  g.beginPath();
  g.moveTo(-w, 0);
  g.bezierCurveTo(-w * 1.05, -h * 1.36, w * 1.05, -h * 1.36, w, 0);
  for (let wave = 0; wave < 8; wave++) g.quadraticCurveTo(w - ((wave + 0.5) / 8) * 2 * w, r * 0.16, w - ((wave + 1) / 8) * 2 * w, 0);
  g.closePath();
  const bell = g.createRadialGradient(0, -h * 0.35, r * 0.08, 0, -h * 0.3, r * 1.15);
  bell.addColorStop(0, fade(mix(color, "#ffffff", 0.75), 0.95));
  bell.addColorStop(0.45, fade(color, 0.62));
  bell.addColorStop(1, fade(color, 0.28));
  g.fillStyle = bell;
  g.fill();
  g.lineWidth = Math.max(1.5, r * 0.025);
  g.strokeStyle = fade(mix(color, "#ffffff", 0.6), 0.85);
  g.stroke();
  for (let rib = -3; rib <= 3; rib++) {
    g.beginPath();
    g.moveTo(rib * w * 0.1, -h * 0.92);
    g.quadraticCurveTo(rib * w * 0.3, -h * 0.6, rib * w * 0.27, -r * 0.02);
    g.lineWidth = Math.max(1, r * 0.012);
    g.strokeStyle = fade("#ffffff", 0.32);
    g.stroke();
  }
  g.restore();
}

/** Down through a swarm of jellyfish that rise out of the dark like lanterns. */
export const lanterns = defineOpening({
  id: "abyss/lanterns",
  alone: true,
  draw(g, shot) {
    const { p, age, frame, theme } = shot;
    const { width, height } = frame;
    const { colors, start } = theme;
    const short = Math.min(width, height);
    const sunk = (0.35 * p + 0.65 * p ** 2) * height * 1.5;
    deep(g, shot, sunk);
    const swarm = Array.from({ length: 24 }, (_, index) => ({ index, near: 0.12 + 0.88 * (index / 23) ** 2.1 }));
    for (const { index, near } of swarm) {
      const isLast = index === 23;
      const x = isLast ? width * 0.5 : width * ((index * 0.618 + 0.13) % 1);
      const y = isLast ? height * 1.5 - sunk * 0.98 : height * (0.08 + 1.75 * noise(index, 41)) - sunk * near * 1.15;
      const r = short * (isLast ? 0.4 : 0.035 + 0.24 * near);
      const color = colors.files[[0, 4, 2, 5, 7][index % 5] as number] as string;
      if (index === 15) {
        const sub = { x: width * (0.3 + 0.16 * p), y: height * 0.5 + Math.sin(age * 3) * 8 };
        cone(g, { x: sub.x + short * 0.05, y: sub.y - short * 0.03 }, { x: sub.x + short * 0.36, y: sub.y + short * 0.3 }, short * 0.16, mix(colors.agent, "#ffffff", 0.6), 0.9);
        submarine(g, shot, sub, short * 0.045, 1, 0.5);
      }
      jelly(g, { x: x + Math.sin(age * 0.9 + index) * r * 0.2, y }, r, color, age * 5.2 + index * 1.9, Math.sin(index), clamp(0.35 + near), index);
    }
    for (let light = 0; light < 50; light++) mote(g, { x: noise(light, 51) * width, y: (((noise(light, 52) * height * 1.3 - sunk * (0.3 + noise(light, 53))) % height) + height) % height }, 1.5 + 3 * noise(light, 54), colors.files[light % 8] as string, 0.3 + 0.5 * noise(light, 55));
    vignette(g, frame, { x: width / 2, y: height / 2 }, mix(start.sky, "#000000", 0.6), 0.7);
  },
});

/** How many fish are in the ball. */
const FISH = 620;

/**
 * A ball of fish turns in the dark, with a light in it. Then it bursts, and
 * the submarine comes out of it, straight at the camera.
 */
export const shoalBall = defineOpening({
  id: "abyss/shoal-ball",
  alone: true,
  draw(g, shot) {
    const { p, age, frame, theme } = shot;
    const { width, height } = frame;
    const { colors, start } = theme;
    const area = safeArea(frame, 0);
    const c = { x: width / 2, y: area.y + area.h * 0.5 };
    const short = Math.min(width, height);
    const flee = part(p, 0.44, 1);
    const comes = part(p, 0.4, 1);
    deep(g, shot);
    glow(g, c, short * (0.7 + 0.5 * comes), colors.agent, 0.75 + 0.5 * comes);
    const draw = (isFront: boolean) => {
      const groups: [string, number][] = [[mix(start.line, colors.look, 0.35), 0.55], [colors.look, 0.9], [mix(colors.look, "#ffffff", 0.7), 1]];
      for (const [tone, [color, alpha]] of groups.entries()) {
        g.beginPath();
        for (let fish = tone; fish < FISH; fish += 3) {
          const up = 1 - 2 * ((fish + 0.5) / FISH);
          const around = Math.sqrt(1 - up * up);
          const spin = fish * 2.39996 + age * (2.1 + 0.8 * noise(fish, 61)) * (0.7 + 0.5 * around);
          const depth = Math.sin(spin) * around;
          if (depth > 0 !== isFront) continue;
          const shell = short * (0.33 + 0.1 * noise(fish, 62) + 0.02 * Math.sin(age * 4 + up * 6)) * (1 + 3.4 * flee ** 1.5 * (0.6 + 0.8 * noise(fish, 63)));
          const near = 1 / (1.9 - depth * (0.75 + 0.6 * flee));
          const at = { x: c.x + Math.cos(spin) * around * shell * near * 1.9, y: c.y + up * shell * near * 1.8 };
          const away = Math.atan2(at.y - c.y, at.x - c.x);
          const along = Math.sin(spin) < 0 ? 0 : Math.PI;
          traceFish(g, at, short * 0.019 * near * 1.7, flee > 0 ? away : along + up * 0.25 * (isFront ? -1 : 1), Math.sin(age * 24 + fish));
        }
        g.fillStyle = fade(isFront ? color : mix(color, start.sky, 0.5), alpha * (isFront ? 1 : 0.7));
        g.fill();
      }
    };
    draw(false);
    const r = short * (0.05 + 0.27 * comes ** 2.4);
    const at = { x: c.x, y: c.y + Math.sin(age * 4) * 6 };
    for (const [wide, strong] of [[6, 0.9], [2.6, 1.2]] as const) glow(g, at, r * wide, mix(colors.agent, "#ffffff", 0.4), strong);
    submarine(g, shot, at, r, 1, 1);
    draw(true);
    if (flee > 0) burst(g, c, 26, short * 0.9, flee, colors.look, 0.9, 3, 16);
    vignette(g, frame, c, mix(start.sky, "#000000", 0.7), 0.8);
  },
});
