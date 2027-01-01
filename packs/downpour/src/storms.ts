import { clamp, defineAnimation, easeInOut, easeOut, fade, mix, part, pulse, tag, type FileState, type Point, type Scene } from "@atogaki/stage";
import { bead, changed, command, footOf, isCheck, lit, signOf, skyOf, someoneWrites, splash, streak } from "./kit.js";
import { FLAT, gleam, horizonOf, ripple } from "./rain.js";
import { ink, scatter, type Sign } from "./signs.js";

/** Commands and subagents: what comes down on the water, and what the water does then. */

/** The water at the foot of the closest file, where whatever starts from the agent starts. */
function below(scene: Scene, agent: Point): Point {
  const files = scene.files.filter((file) => file.born > 0.5);
  const far = (file: FileState) => Math.hypot(footOf(file).x - agent.x, footOf(file).y - agent.y);
  const near = files.reduce<FileState | undefined>((best, file) => (best && far(best) <= far(file) ? best : file), undefined);
  return near ? { x: agent.x, y: footOf(near).y } : { x: agent.x, y: Math.max(agent.y, horizonOf(scene) + 40) };
}

/** The files that a failure is about, or the one closest to the agent if it is about none. */
function suspects(scene: Scene, agent: Point): FileState[] {
  const bad = scene.files.filter((file) => file.bad > 0.05);
  if (bad.length > 0) return bad;
  const files = scene.files.filter((file) => file.born > 0.5);
  const far = (file: FileState) => Math.hypot(footOf(file).x - agent.x, footOf(file).y - agent.y);
  return files.length > 0 ? [files.reduce((best, file) => (far(best) <= far(file) ? best : file))] : [];
}

/**
 * A pass sends one wide ring over the water. It is made of signs that lie on
 * the surface, and every column that it reaches lights up from its foot.
 */
export const wideRing = defineAnimation<"run">({
  id: "downpour/wide-ring",
  handles: "run",
  when: { ok: true },
  draw(g, shot) {
    const { p, out, scene, theme, agent, data, frame } = shot;
    const check = isCheck(data.class);
    const color = check ? theme.colors.good : theme.colors.look;
    const shine = gleam(scene);
    const alpha = 1 - out;
    const from = below(scene, agent);
    // A command that checks nothing only stirs the water around the agent. So does any, next to code that is being read.
    const reach = check && !someoneWrites(scene) ? Math.max(from.x, frame.width - from.x) * 1.12 : 300;
    const k = easeOut(part(p, 0.34, 0.92));
    const radius = reach * k;
    splash(g, from, part(p, 0.32, 0.7), 110, mix(color, shine, 0.4), alpha, 5);
    if (k > 0) {
      const fading = 1 - part(p, 0.74, 1);
      for (const [late, width, strength] of [[0, 3.4, 0.9], [34, 1.8, 0.5], [74, 1.2, 0.28]] as const) ripple(g, from, radius - late, width, fade(mix(color, shine, 0.3), strength * fading * alpha), FLAT);
      // The signs are as far apart everywhere on the ring, so there are more of them as it grows.
      const count = Math.min(150, Math.round((radius * 4.3) / 26));
      const signs: Sign[] = [];
      for (let nth = 0; nth < count; nth++) {
        const angle = (nth / count) * Math.PI * 2;
        const at = { x: from.x + Math.cos(angle) * (radius - 17), y: from.y + Math.sin(angle) * (radius - 17) * FLAT };
        if (at.x < -20 || at.x > frame.width + 20) continue;
        signs.push({ x: at.x, y: at.y / 0.5, key: nth * 11, light: fading * alpha * (0.5 + 0.4 * Math.sin(angle)) });
      }
      g.save();
      g.scale(1, 0.5);
      ink(g, signs, 30, (light) => fade(mix(color, shine, 0.3), light));
      g.restore();
    }
    for (const file of scene.files) {
      if (file.born < 0.5 || file.seen < 0.5) continue;
      const foot = footOf(file);
      const far = Math.hypot(foot.x - from.x, (foot.y - from.y) / FLAT);
      const since = (radius - far) / reach;
      if (since <= 0 || far > reach) continue;
      const climb = easeOut(part(since, 0, 0.3));
      const held = alpha * (1 - part(p, 0.84, 1) * 0.7);
      lit(g, scene, file, 0, climb * 1.1, mix(color, theme.colors.onPanel, 0.55 * (1 - part(since, 0.1, 0.5))), held * (0.95 - 0.35 * part(since, 0.2, 0.7)));
      ripple(g, foot, file.view.w * (0.8 + 1.4 * climb), 2.4 * (1 - climb), fade(color, alpha));
    }
    command(g, shot);
  },
});

/** A pass opens the clouds: long, slanted shafts of light come down on the files that were at work, and their rain glitters. */
export const clearing = defineAnimation<"run">({
  id: "downpour/clearing",
  handles: "run",
  when: { ok: true },
  draw(g, shot) {
    const { p, out, scene, theme, agent, data } = shot;
    const check = isCheck(data.class);
    const color = check ? theme.colors.good : theme.colors.look;
    const shine = gleam(scene);
    const light = theme.colors.agent;
    const alpha = 1 - out;
    const own = changed(scene).filter((file) => file.seen > 0.5 || file.created);
    const near = [...own].sort((a, b) => Math.abs(footOf(a).x - agent.x) - Math.abs(footOf(b).x - agent.x));
    // A few shafts with some air between them are light; one for every file would be a fence.
    const files: FileState[] = [];
    for (const file of near) if (files.length < (check ? 5 : 1) && files.every((other) => Math.abs(footOf(other).x - footOf(file).x) > 150 || Math.abs(footOf(other).y - footOf(file).y) > 90)) files.push(file);
    const spots = files.length > 0 ? files.map((file) => ({ foot: footOf(file), wide: clamp(file.view.w * 1.7, 34, 84), file })) : [{ foot: below(scene, agent), wide: 70, file: undefined }];
    const top = skyOf(scene) - 30;
    const lean = 0.2;
    for (const [nth, { foot, wide, file }] of spots.entries()) {
      const on = easeInOut(part(p, 0.32 + nth * 0.045, 0.56 + nth * 0.045)) * (1 - 0.6 * part(p, 0.84, 1)) * alpha;
      if (on <= 0) continue;
      const high = foot.y - top;
      const gap = { x: foot.x + high * lean, y: top };
      const beam = g.createLinearGradient(gap.x, gap.y, foot.x, foot.y);
      beam.addColorStop(0, fade(mix(color, light, 0.6), 0.01 * on));
      beam.addColorStop(0.3, fade(mix(color, light, 0.6), 0.055 * on));
      beam.addColorStop(1, fade(mix(color, light, 0.35), 0.085 * on));
      g.fillStyle = beam;
      // Several of them inside each other, so that it has no hard edge.
      for (const share of [1, 0.84, 0.66, 0.46]) {
        g.beginPath();
        g.moveTo(gap.x - wide * 0.5 * share, gap.y);
        g.lineTo(gap.x + wide * 0.5 * share, gap.y);
        g.lineTo(foot.x + wide * share, foot.y);
        g.ellipse(foot.x, foot.y, wide * share, wide * share * FLAT, 0, 0, Math.PI);
        g.closePath();
        g.fill();
      }
      ripple(g, foot, wide * 0.84, 1.3, fade(mix(color, shine, 0.4), 0.5 * on));
      // What falls through the light is caught by it, one sign at a time.
      const signs: Sign[] = [];
      for (let at = 0; at < 16; at++) {
        const k = (scatter(nth, at, 41) + scene.t * (0.12 + 0.1 * scatter(at, nth, 42))) % 1;
        const side = scatter(nth, at, 43) * 2 - 1;
        const wink = pulse((scatter(nth, at, 44) + scene.t * 0.8) % 1) ** 2;
        signs.push({ x: gap.x + (foot.x - gap.x) * k + side * wide * (0.45 + 0.4 * k), y: top + high * k, key: nth * 17 + at, light: on * wink * pulse(k) ** 0.4 });
      }
      ink(g, signs, 19, (bright) => fade(mix(color, shine, 0.6), bright));
      if (file) lit(g, scene, file, 1 - easeOut(part(p, 0.42 + nth * 0.045, 0.7 + nth * 0.045)), 1.02, mix(color, theme.colors.onPanel, 0.45), 0.9 * on);
    }
    command(g, shot);
  },
});

/**
 * A failure turns the rain around. The world runs its own rain backwards, and
 * here the water under the broken files lets go of it: red streaks are torn
 * out of closing rings, and rise into the sky.
 */
export const updraft = defineAnimation<"run">({
  id: "downpour/updraft",
  handles: "run",
  when: { ok: false },
  draw(g, shot) {
    const { p, out, scene, theme, agent, frame } = shot;
    const { bad } = theme.colors;
    const alpha = 1 - out;
    const sources = suspects(scene, agent);
    const spots = sources.length > 0 ? sources.map((file) => ({ foot: footOf(file), wide: file.view.w, size: signOf(file) })) : [{ foot: below(scene, agent), wide: 30, size: 22 }];
    for (const [nth, { foot, wide, size }] of spots.entries()) {
      // Rings run inwards, as in a film played backwards.
      for (const late of [0, 0.1, 0.2, 0.3]) {
        const k = part(p, 0.36 + late, 0.62 + late);
        if (k > 0 && k < 1) ripple(g, foot, 16 + 190 * (1 - easeInOut(k)), 1 + 3 * k, fade(bad, alpha * pulse(k) ** 0.6));
      }
      const count = Math.max(10, Math.round(26 / spots.length) + 5);
      for (let at = 0; at < count; at++) {
        const own = (key: number) => scatter(nth, at, key, 91);
        const side = (own(1) * 2 - 1) * Math.abs(own(2)) ** 0.5;
        const from = 0.42 + 0.3 * own(3);
        const k = part(p, from, from + 0.36);
        if (k <= 0 || k >= 1) continue;
        const high = (foot.y - skyOf(scene) + 60) * (0.6 + 0.5 * own(4));
        const x = foot.x + side * (wide * 0.8 + 105);
        // Those in the middle are right over the column, and rise the fastest.
        const y = foot.y + 10 - high * k ** 1.7 * (1.15 - 0.4 * Math.abs(side));
        streak(g, { x, y }, { long: 6 + Math.round(8 * own(5)), size: size * (0.7 + 0.35 * own(6)), key: nth * 31 + at, color: bad, alpha: alpha * Math.min(1, k * 6) * (1 - k ** 3) * (1 - 0.35 * Math.abs(side)), up: true, stop: foot.y + 8 });
      }
      const pull = pulse(part(p, 0.4, 0.95));
      const dark = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      dark.addColorStop(0, fade(bad, 0.26 * pull * alpha));
      dark.addColorStop(1, fade(bad, 0));
      g.save();
      g.translate(foot.x, foot.y);
      g.scale(220, 220 * FLAT * 1.4);
      g.fillStyle = dark;
      g.fillRect(-1, -1, 2, 2);
      g.restore();
    }
    // The horizon catches the color for a moment.
    const edge = pulse(part(p, 0.4, 0.9)) * alpha;
    g.fillStyle = fade(bad, 0.5 * edge);
    g.fillRect(0, horizonOf(scene) - 1, frame.width, 2);
    command(g, shot);
  },
  affect: ({ p }) => ({ shake: 6 * part(p, 0.42, 0.44) * (1 - part(p, 0.48, 0.7)), dark: 0.22 * pulse(part(p, 0.4, 1)) }),
});

/** A failure makes the water rough: waves run out from the broken files, and everything that was mirrored in it is torn to pieces. */
export const roughWater = defineAnimation<"run">({
  id: "downpour/rough-water",
  handles: "run",
  when: { ok: false },
  draw(g, shot) {
    const { p, out, scene, theme, agent, frame } = shot;
    const { bad } = theme.colors;
    const alpha = 1 - out;
    const sources = suspects(scene, agent);
    const feet = sources.length > 0 ? sources.map(footOf) : [below(scene, agent)];
    const hit = easeOut(part(p, 0.42, 0.52)) * (1 - 0.75 * easeInOut(part(p, 0.6, 1)));
    const first = Math.min(...feet.map(({ y }) => y));
    const room = frame.height - first;
    // Crests all over the water, the highest in front of the files that are broken. Each comes up and goes down in its own time.
    const shelves: { x: number; y: number; wide: number; high: number; deep: number }[][] = [[], [], [], []];
    for (let nth = 0; nth < 170; nth++) {
      const deep = scatter(nth, 1, 171) ** 1.5;
      const x = scatter(nth, 2, 171) * (frame.width + 80) - 40;
      const y = first + 12 + deep * (room - 30);
      const near = Math.max(...feet.map((foot) => Math.exp(-(((x - foot.x) / (230 + 260 * deep)) ** 2))));
      // The trouble starts at the foot and runs towards the front.
      const late = part(p, 0.42 + deep * 0.12, 0.5 + deep * 0.12);
      const beat = 0.5 + 0.5 * Math.sin(scene.t * (5 + 2 * scatter(nth, 3)) + nth * 2.3);
      const light = near * late * hit * (0.45 + 0.55 * beat);
      if (light < 0.06) continue;
      const wide = (12 + 50 * deep) * (0.7 + 0.5 * scatter(nth, 4));
      shelves[Math.min(3, Math.floor(light * 4))]?.push({ x: x + Math.sin(scene.t * 2 + nth) * 8, y, wide, high: wide * 0.42 * (0.25 + 0.75 * beat) * (0.4 + 0.6 * near), deep });
    }
    for (const [step, crests] of shelves.entries()) {
      g.beginPath();
      for (const { x, y, wide, high } of crests) {
        g.moveTo(x - wide, y);
        g.quadraticCurveTo(x - wide * 0.3, y - high * 0.15, x, y - high);
        g.quadraticCurveTo(x + wide * 0.1, y - high * 0.2, x + wide * 0.8, y + high * 0.06);
      }
      g.lineWidth = 1.7;
      g.lineCap = "round";
      g.lineJoin = "round";
      g.strokeStyle = fade(mix(scene.scenery.line, bad, 0.5 + 0.17 * step), ((step + 1) / 4) * alpha);
      g.stroke();
    }
    for (const [nth, file] of sources.entries()) {
      // Its mirror image is torn into strips, which are thrown to both sides.
      const foot = footOf(file);
      const show = part(p, 0.4, 0.46) * (1 - part(p, 0.8, 1)) * alpha;
      const strip = file.view.w * 0.2;
      for (let row = 0; row < 15; row++) {
        const away = (row % 2 ? 1 : -1) * (6 + 7 * row) * hit * (0.8 + 0.3 * Math.sin(scene.t * 8 + row * 1.7));
        const wide = file.view.w * (0.9 - 0.3 * scatter(nth, row, 9));
        g.fillStyle = fade(bad, 0.62 * show * (1 - row / 15));
        g.fillRect(foot.x + away - wide / 2, foot.y + 5 + row * strip * 1.35, wide, strip * 0.7);
      }
      for (const late of [0, 0.08]) splash(g, { x: foot.x, y: foot.y }, part(p, 0.42 + late, 0.8 + late), 150, bad, alpha, nth);
    }
    command(g, shot);
  },
  affect: ({ p }) => ({ shake: 7 * part(p, 0.42, 0.44) * (1 - part(p, 0.48, 0.74)), dark: 0.24 * pulse(part(p, 0.4, 1)) }),
});

/** The drop falls into the water, which throws up a crown, and every point of the crown is a new agent with a color of its own. */
export const crown = defineAnimation<"spawn">({
  id: "downpour/crown",
  handles: "spawn",
  draw(g, { data, p, out, scene, theme, agent }) {
    const shine = gleam(scene);
    const alpha = 1 - out;
    const at = { x: agent.x, y: agent.y + 6 };
    const colors = data.agents.map(({ id }, nth) => scene.agents.find((item) => item.id === id)?.color ?? (theme.colors.files[nth % theme.colors.files.length] as string));
    const hit = part(p, 0.48, 1);
    // The sheet of water that is thrown up, with a tip for everyone. Between the tips it hangs down in bows.
    const up = pulse(part(p, 0.48, 0.86)) ** 0.7;
    const wide = 34 + 118 * easeOut(hit);
    const tips = clamp(data.agents.length * 2 + 1, 7, 13);
    if (up > 0) {
      const tip = (nth: number): Point => {
        const side = (nth / (tips - 1)) * 2 - 1;
        return { x: at.x + side * wide * (1 + 0.2 * up), y: at.y - (46 + 40 * scatter(nth, 5)) * up * (1 - 0.45 * side * side) };
      };
      g.beginPath();
      g.moveTo(at.x - wide, at.y);
      g.lineTo(tip(0).x, tip(0).y);
      for (let nth = 1; nth < tips; nth++) {
        const [a, b] = [tip(nth - 1), tip(nth)];
        g.quadraticCurveTo((a.x + b.x) / 2, Math.max(a.y, b.y) + 44 * up, b.x, b.y);
      }
      g.lineTo(at.x + wide, at.y);
      g.ellipse(at.x, at.y, wide, wide * FLAT, 0, 0, Math.PI);
      g.closePath();
      const sheet = g.createLinearGradient(0, at.y - 80, 0, at.y + 20);
      sheet.addColorStop(0, fade(shine, 0.5 * up * alpha));
      sheet.addColorStop(1, fade(scene.scenery.line, 0.06 * up * alpha));
      g.fillStyle = sheet;
      g.fill();
      for (let nth = 0; nth < tips; nth++) bead(g, { x: tip(nth).x, y: tip(nth).y - 7 }, 4.2 * up, fade(colors[nth % colors.length] ?? shine, alpha));
    }
    for (const [nth, color] of colors.entries()) {
      const k = part(p, 0.48 + nth * 0.02, 0.94 + nth * 0.006);
      ripple(g, at, (70 + 46 * nth) * easeOut(k), 3 * (1 - k) * (k > 0 ? 1 : 0), fade(color, alpha));
    }
    splash(g, at, hit, 190, shine, 0.8 * alpha, 9);
    for (const [nth, { id, name }] of data.agents.entries()) {
      const helper = scene.agents.find((item) => item.id === id);
      if (!helper || helper.presence <= 0) continue;
      // Each has its name below it, once it is out of the crowd.
      tag(g, scene, name, { x: helper.x, y: helper.y + 30 }, { size: 22, anchor: "top", alpha: part(p, 0.7 + nth * 0.008, 0.82 + nth * 0.008) * alpha });
    }
  },
});
