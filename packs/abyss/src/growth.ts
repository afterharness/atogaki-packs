import { besideFile, clamp, codeBeside, defineAnimation, easeInOut, easeOut, fade, keepInside, middle, mix, panel, part, pulse, rounded, shortName, type Box, type Brush, type FileState, type Point, type PanelStyle, type Scene, type Shot } from "@atogaki/stage";
import { glowing, label, mote, noise, pop, regrow, spread, summary, tipsOf } from "./kit.js";
import { isReef } from "./reef.js";
import { offCode } from "./room.js";
import { cone, hullOf, lampAt, poseOf, vessel } from "./vessel.js";
import { nameAgain } from "./world.js";

/** Edits: what an agent writes makes the reef grow. */

/** Where the code of an edit will be, or nothing if there is none to read. */
function codeBox({ visits, data, scene }: Shot<"edit">): (Box & { head: number }) | undefined {
  const file = visits[0]?.file;
  if (!file || scene.abstract || data.lines.length === 0) return undefined;
  const style: PanelStyle = { title: `${shortName(file.path)}  +${data.added}${data.removed ? ` −${data.removed}` : ""}` };
  const fit = panel(scene, data.lines, style);
  return { ...keepInside(scene, { ...besideFile(scene, file, fit), w: fit.w, h: fit.h }), head: fit.head };
}

/**
 * The code of an edit as the view on an instrument: behind dark glass with a
 * thin rim. The glass is firm, as the reef behind it is full of color.
 */
function code(g: Brush, shot: Shot<"edit">, accent: string): void {
  const { visits, data, p, out, scene } = shot;
  const box = codeBox(shot);
  if (!box) {
    const file = visits[0]?.file;
    if (file) label(g, scene, summary(file.path, data), file, part(p, 0.05, 0.2) * (1 - out));
    return;
  }
  const show = clamp(p / 0.12) * (1 - out);
  const rim = 9;
  rounded(g, { x: box.x - rim, y: box.y - rim, w: box.w + rim * 2, h: box.h + rim * 2 }, 20);
  g.fillStyle = fade(scene.theme.colors.panel, 0.84 * show);
  g.fill();
  g.lineWidth = 2;
  g.strokeStyle = fade(accent, 0.55 * show);
  g.stroke();
  codeBeside(g, shot);
}

/** What is removed breaks off at the tips and sinks, rocking like a leaf. */
export function shed(g: Brush, scene: Scene, tips: Point[], removed: number, p: number, alpha: number): void {
  const count = removed > 0 ? clamp(Math.round(Math.sqrt(removed) * 1.6), 2, 9) : 0;
  for (const [index, tip] of spread(tips, count).entries()) {
    const k = part(p, 0.04 + index * 0.035, 0.5 + index * 0.035);
    if (k <= 0 || k >= 1) continue;
    const at = { x: tip.x + Math.sin(k * 8 + index) * 15, y: tip.y + 105 * k ** 1.5 };
    const angle = Math.sin(k * 8 + index) * 0.8;
    g.beginPath();
    g.moveTo(at.x - Math.cos(angle) * 7, at.y - Math.sin(angle) * 7);
    g.lineTo(at.x + Math.cos(angle) * 7, at.y + Math.sin(angle) * 7);
    g.lineWidth = 6.5 * (1 - 0.4 * k);
    g.lineCap = "round";
    g.strokeStyle = fade(scene.theme.colors.bad, alpha * Math.min(1, (1 - k) * 3));
    g.stroke();
  }
}

/** Runs a band of light through the branches of a growth. `at` is the share of its height where the band is. */
export function band(g: Brush, scene: Scene, file: FileState, at: number, wide: number, color: string, alpha: number): void {
  if (alpha <= 0.01 || at < -wide * 2 || at > 1 + wide * 2) return;
  regrow(g, scene, file, () => ({ color: (_, share) => fade(color, alpha * Math.exp(-(((share - at) / wide) ** 2))) }));
}

/** Light climbs from the root through all branches, wave after wave, and every tip it reaches grows a little further. */
export const sap = defineAnimation<"edit">({
  id: "abyss/sap",
  handles: "edit",
  draw(g, shot) {
    offCode(g, shot.scene, () => {
      const { visits, data, p, out, scene, theme } = shot;
      const file = visits[0]?.file;
      if (!file) return;
      const color = glowing(scene, theme.colors.good, 0.45);
      const alpha = 1 - out;
      const tips = tipsOf(scene, file);
      const waves = clamp(Math.round(1 + Math.sqrt(data.added) / 2.4), 2, 4);
      for (let wave = 0; wave < waves; wave++) {
        const from = 0.06 + (wave / waves) * 0.64;
        const k = part(p, from, from + 0.24);
        if (k <= 0) continue;
        band(g, scene, file, -0.2 + 1.45 * easeInOut(k), 0.2, color, 0.92 * alpha);
        const reached = part(p, from + 0.15, from + 0.36);
        if (reached <= 0 || reached >= 1) continue;
        for (const [index, tip] of tips.entries()) {
          if (index % waves !== wave % waves) continue;
          mote(g, tip, 5.4 * pulse(reached), color, alpha);
          // A spark lets go of the tip and drifts off.
          const off = { x: tip.x + Math.sin(index * 2.4) * 22 * reached, y: tip.y - 40 * easeOut(reached) };
          mote(g, off, 2.2 * (1 - reached), color, alpha);
        }
      }
      shed(g, scene, tips, data.removed, p, alpha);
    }, 2);
    code(g, shot, shot.theme.colors.good);
  },
});

/** A cutting of a growth: a stem with two side shoots. */
function cutting(g: Brush, at: Point, size: number, angle: number, color: string, tint: string, alpha: number): void {
  const put = (x: number, y: number): Point => ({ x: at.x + (x * Math.cos(angle) - y * Math.sin(angle)) * size, y: at.y + (x * Math.sin(angle) + y * Math.cos(angle)) * size });
  const ends = [put(0, -1), put(-0.5, -0.72), put(0.5, -0.82)];
  g.beginPath();
  for (const [index, end] of ends.entries()) {
    const from = put(0, index === 0 ? 0 : -0.3 - index * 0.06);
    g.moveTo(from.x, from.y);
    g.lineTo(end.x, end.y);
  }
  g.lineWidth = size * 0.26;
  g.lineCap = "round";
  g.strokeStyle = fade(color, alpha);
  g.stroke();
  g.beginPath();
  for (const end of ends) {
    g.moveTo(end.x + size * 0.17, end.y);
    g.arc(end.x, end.y, size * 0.17, 0, Math.PI * 2);
  }
  g.fillStyle = fade(tint, alpha);
  g.fill();
}

/** The arm of a vessel in its color `agent`, from the keel to a point, bent at an elbow, with a grip that is open by `open`. */
function arm(g: Brush, scene: Scene, agent: string, from: Point, to: Point, side: number, open: number, alpha: number): void {
  const { panel: dark } = scene.theme.colors;
  const far = Math.hypot(to.x - from.x, to.y - from.y);
  const reach = Math.max(70, far * 0.56);
  const up = Math.sqrt(Math.max(0, reach ** 2 - (far / 2) ** 2));
  const aim = Math.atan2(to.y - from.y, to.x - from.x);
  const elbow = { x: (from.x + to.x) / 2 + Math.sin(aim) * up * side, y: (from.y + to.y) / 2 - Math.cos(aim) * up * side };
  const last = Math.atan2(to.y - elbow.y, to.x - elbow.x);
  const wrist = { x: to.x - Math.cos(last) * 13, y: to.y - Math.sin(last) * 13 };
  g.lineCap = "round";
  g.lineJoin = "round";
  for (const [wide, color] of [[10, mix(agent, dark, 0.62)], [5, mix(agent, dark, 0.1)]] as const) {
    g.beginPath();
    g.moveTo(from.x, from.y);
    g.lineTo(elbow.x, elbow.y);
    g.lineTo(wrist.x, wrist.y);
    g.lineWidth = wide;
    g.strokeStyle = fade(color, alpha);
    g.stroke();
  }
  g.beginPath();
  for (const finger of [-1, 1]) {
    const bend = last + finger * (0.5 + 0.5 * open);
    g.moveTo(wrist.x, wrist.y);
    g.quadraticCurveTo(wrist.x + Math.cos(bend) * 13, wrist.y + Math.sin(bend) * 13, to.x + Math.cos(last + finger * 0.3) * 5 - Math.sin(last) * finger * 8 * open, to.y + Math.sin(last + finger * 0.3) * 5 + Math.cos(last) * finger * 8 * open);
  }
  g.lineWidth = 4.5;
  g.strokeStyle = fade(mix(agent, dark, 0.5), alpha);
  g.stroke();
  for (const [joint, size] of [[from, 7], [elbow, 7.5], [wrist, 5.5]] as const) {
    g.beginPath();
    g.arc(joint.x, joint.y, size, 0, Math.PI * 2);
    g.fillStyle = fade(mix(agent, dark, 0.45), alpha);
    g.fill();
  }
}

/** The submarine reaches out and sets cuttings on the growth, one after another, as gardeners of reefs do. */
export const graft = defineAnimation<"edit">({
  id: "abyss/graft",
  handles: "edit",
  draw(g, shot) {
    offCode(g, shot.scene, () => {
      const { visits, data, p, out, scene, theme, agent } = shot;
      const file = visits[0]?.file;
      if (!file) return;
      const alpha = 1 - out;
      const own = theme.colors.files[file.group % theme.colors.files.length] as string;
      const tint = mix(mix(own, "#ffffff", 0.5), theme.colors.good, 0.35);
      const tips = tipsOf(scene, file);
      const r = hullOf(scene, agent);
      const { facing } = poseOf(scene, agent);
      const keel = { x: agent.x + facing * r * 0.5, y: agent.y + r * 0.85 };
      const rest = { x: keel.x + facing * 44, y: keel.y + 40 };
      const count = clamp(Math.round(Math.sqrt(data.added) / 1.9), 1, 4);
      // From the side of the submarine, so that the arm does not reach across the growth.
      const goals = spread([...tips].sort((a, b) => a.x * facing - b.x * facing).slice(0, Math.max(count, Math.ceil(tips.length * 0.7))), count);
      const each = 0.76 / count;
      shed(g, scene, tips, data.removed, p, alpha);
      let hand = rest;
      let open = 0.3;
      let carried = false;
      for (const [index, goal] of goals.entries()) {
        const k = part(p, 0.05 + index * each, 0.05 + (index + 1) * each);
        const lean = clamp((goal.x - middle(file.view).x) / Math.max(40, file.view.w), -0.5, 0.5) * 1.4;
        if (k > 0.5) {
          const fresh = 1 - part(k, 0.5, 1) * (index === goals.length - 1 ? 1 : 0.8);
          cutting(g, goal, 27 * (0.9 + 0.2 * pop(part(k, 0.5, 0.7))), lean, own, tint, alpha);
          for (let spark = 0; spark < 5; spark++) {
            const angle = (spark / 5) * Math.PI * 2 + index;
            const far = 10 + 28 * easeOut(part(k, 0.5, 0.95));
            mote(g, { x: goal.x + Math.cos(angle) * far, y: goal.y - 12 + Math.sin(angle) * far * 0.8 }, 2.2 * pulse(part(k, 0.5, 0.95)), theme.colors.good, fresh * alpha);
          }
        }
        if (k <= 0 || k >= 1) continue;
        const there = easeInOut(part(k, 0.06, 0.48)) * (1 - easeInOut(part(k, 0.62, 1)));
        hand = { x: rest.x + (goal.x - rest.x) * there, y: rest.y + (goal.y - 4 - rest.y) * there - Math.sin(there * Math.PI) * 26 };
        open = part(k, 0.5, 0.6) * (1 - part(k, 0.85, 1));
        carried = k < 0.5;
      }
      if (carried) cutting(g, hand, 27, 0, own, tint, alpha);
      arm(g, scene, agent.color ?? theme.colors.agent, keel, hand, facing < 0 ? -1 : 1, open, alpha * part(p, 0, 0.06) * (1 - part(p, 0.9, 1)));
    }, 2);
    code(g, shot, shot.theme.colors.good);
  },
});

/** What is written leaves the glass as a swarm of luminous specks, crosses the water, and settles as new polyps. */
export const settle = defineAnimation<"edit">({
  id: "abyss/settle",
  handles: "edit",
  abstract: false,
  needs: ["lines"],
  draw(g, shot) {
    offCode(g, shot.scene, () => {
      const { visits, data, p, out, scene, theme, frame } = shot;
      const file = visits[0]?.file;
      const box = codeBox(shot);
      if (!file || !box) return;
      const color = glowing(scene, theme.colors.good, 0.45);
      const alpha = 1 - out;
      const tips = tipsOf(scene, file);
      const at = middle(file.view);
      const isWide = frame.width > frame.height;
      const right = box.x > at.x;
      const count = clamp(Math.round(data.added * 1.4), 16, 64);
      for (let index = 0; index < count; index++) {
        const from = 0.12 + (index / count) * 0.6;
        const k = part(p, from, from + 0.2);
        if (k <= 0) continue;
        const tip = tips[(index * 7) % tips.length] as Point;
        if (k >= 1) {
          // It opens where it has landed.
          const open = pop(part(p, from + 0.2, from + 0.3));
          mote(g, tip, 3.2 * open * (1 - 0.35 * part(p, 0.86, 1)), color, alpha * 0.9);
          continue;
        }
        // From the line that is being written, as far as the glass shows it.
        const row = box.y + box.head + (box.h - box.head) * clamp(0.06 + (index / count) * 0.8 + 0.06 * noise(index, 2));
        const start = isWide ? { x: right ? box.x + 6 : box.x + box.w - 6, y: row } : { x: box.x + box.w * (0.15 + 0.7 * noise(index, 1)), y: box.y + 4 };
        const way = easeInOut(k);
        const swirl = Math.sin(k * Math.PI);
        const spot = {
          x: start.x + (tip.x - start.x) * way + Math.sin(k * 6 + index) * 16 * swirl,
          y: start.y + (tip.y - start.y) * way - swirl * (20 + 34 * noise(index, 3)) + Math.cos(k * 5 + index) * 8 * swirl,
        };
        mote(g, spot, 2.1 + 1.5 * noise(index, 4), index % 5 ? color : mix(theme.colors.agent, "#ffffff", 0.35), alpha * Math.min(1, k * 6));
      }
      shed(g, scene, tips, data.removed, p, alpha);
    }, 2);
    code(g, shot, shot.theme.colors.good);
  },
});

/** Everything but one growth goes dark, and the submarine and its lamp come back over it. */
export function spotlight(g: Brush, { scene, theme, frame, agent, p, out }: Shot<"edit">, file: FileState, deep: number): void {
  const alpha = 1 - out;
  const dark = part(p, 0, 0.16) * (1 - part(p, 0.86, 1)) * alpha;
  g.fillStyle = fade(mix(theme.colors.panel, scene.scenery.sky, 0.15), deep * dark);
  g.fillRect(0, 0, frame.width, frame.height);
  const light = mix(theme.colors.agent, "#ffffff", 0.66);
  const at = middle(file.view);
  // The lamp is unsure at first, and then as strong as it can be.
  const strength = easeInOut(part(p, 0.06, 0.28)) * dark;
  cone(g, lampAt(scene, agent), at, Math.max(file.view.w, file.view.h) * 0.62, light, 1.15 * strength);
  if (dark > 0) {
    g.save();
    g.globalAlpha *= Math.min(1, dark * 1.6);
    regrow(g, scene, file);
    nameAgain(g, scene, file);
    if (isReef(scene)) vessel(g, agent, scene, 0);
    g.restore();
    // Drawn with its lamp off, as the strong light is there already, so the lamp itself needs its shine.
    mote(g, lampAt(scene, agent), 6 * strength, light, strength);
  }
}

/** How far the color has come back into a growth, which the world shows too. */
export const healed = (p: number): number => easeInOut(part(p, 0.2, 0.86));

/** The turning point: the lamp comes back on the sick growth, and color returns from the root, branch by branch. */
export const relight = defineAnimation<"edit">({
  id: "abyss/relight",
  handles: "edit",
  abstract: false,
  spotlight: true,
  needs: ["lines"],
  draw(g, shot) {
    offCode(g, shot.scene, () => {
      const { visits, data, p, out, scene, theme } = shot;
      const file = visits[0]?.file;
      if (!file) return;
      const { good, agent } = theme.colors;
      const alpha = 1 - out;
      spotlight(g, shot, file, 0.62);
      const k = healed(p);
      band(g, scene, file, k * 1.3 - 0.12, 0.12, mix(agent, "#ffffff", 0.55), 0.95 * alpha * pulse(part(p, 0.18, 0.9)) ** 0.4);
      const tips = tipsOf(scene, file);
      for (const [index, tip] of tips.entries()) {
        const own = part(p, 0.62 + 0.2 * (index / tips.length), 0.8 + 0.2 * (index / tips.length));
        mote(g, tip, 5.5 * pulse(own), good, alpha);
        if (own > 0) mote(g, { x: tip.x + Math.sin(own * 5 + index) * 9, y: tip.y - 74 * easeOut(own) * (0.5 + 0.5 * noise(index, 2)) }, 2.6 * (1 - own), mix(good, "#ffffff", 0.3), alpha);
      }
      shed(g, scene, tips, data.removed, p, alpha);
    }, 2);
    code(g, shot, mix(shot.theme.colors.agent, shot.theme.colors.good, healed(shot.p)));
  },
  affect: ({ p }) => ({ dark: 0.22 * part(p, 0, 0.16) * (1 - part(p, 0.84, 1)) }),
});
