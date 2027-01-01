import { clamp, defineAnimation, easeInOut, easeOut, fade, middle, mix, part, pulse, rounded, type Box, type Brush, type FileState, type Point, type Scene } from "@atogaki/stage";
import { between, command, isCheck, pencil, pinAt, tick } from "./kit.js";
import { grease, loop, noise, sheet, tonesOf } from "./material.js";

/** Commands: what is tried out on the case, and whether it holds. */

/** The print of a stamp: a check in a frame, with spots that took no ink. */
function print(g: Brush, scene: Scene, { x, y, w, h }: Box, color: string, strength: number): void {
  if (strength <= 0) return;
  g.save();
  g.globalAlpha *= strength;
  g.translate(x + w / 2, y + h / 2);
  g.rotate(-0.07);
  g.strokeStyle = color;
  for (const [inset, width] of [[0, h * 0.075], [h * 0.13, h * 0.03]] as const) {
    rounded(g, { x: -w / 2 + inset, y: -h / 2 + inset, w: w - inset * 2, h: h - inset * 2 }, h * 0.14);
    g.lineWidth = width;
    g.stroke();
  }
  tick(g, { x: -w * 0.02, y: h * 0.03 }, h * 0.5, 1, color, h * 0.1);
  g.beginPath();
  for (const side of [-1, 1]) {
    for (const row of [-0.14, 0, 0.14]) {
      g.moveTo(side * w * 0.38, row * h);
      g.lineTo(side * w * 0.24, row * h);
    }
  }
  g.lineWidth = h * 0.05;
  g.stroke();
  g.fillStyle = fade(scene.theme.colors.panel, 0.75);
  for (let spot = 0; spot < 26; spot++) g.fillRect((noise(spot, 51) - 0.5) * w, (noise(spot, 52) - 0.5) * h, 1.5 + 3 * noise(spot, 53), 1.5 + 2 * noise(spot, 54));
  g.restore();
}

/** A stamp with a wooden handle, seen from the front. `at` is the middle of its lower edge. */
function stamper(g: Brush, scene: Scene, at: Point, w: number, lift: number, alpha: number): void {
  if (alpha <= 0) return;
  const { ink, dark, paper } = tonesOf(scene);
  const wood = mix(scene.theme.colors.files[5 % scene.theme.colors.files.length] as string, ink, 0.45);
  const part3 = (box: Box, radius: number, color: string) => {
    rounded(g, box, radius);
    g.fillStyle = color;
    g.fill();
  };
  g.save();
  g.globalAlpha *= alpha;
  g.beginPath();
  g.ellipse(at.x + 10 + lift * 0.3, at.y + 6 + lift * 0.55, w * 0.56, 12 + lift * 0.05, 0, 0, Math.PI * 2);
  g.fillStyle = fade(dark, 0.36 - 0.0012 * lift);
  g.fill();
  const y = at.y - lift;
  part3({ x: at.x - w * 0.5, y: y - 14, w, h: 14 }, 3, mix(ink, "#000000", 0.3));
  part3({ x: at.x - w * 0.54, y: y - 46, w: w * 1.08, h: 34 }, 6, wood);
  part3({ x: at.x - w * 0.54, y: y - 46, w: w * 1.08, h: 9 }, 4, mix(wood, paper, 0.22));
  part3({ x: at.x - 13, y: y - 104, w: 26, h: 62 }, 8, mix(wood, "#000000", 0.18));
  part3({ x: at.x - 9, y: y - 100, w: 6, h: 54 }, 3, mix(wood, paper, 0.18));
  g.beginPath();
  g.ellipse(at.x, y - 124, 33, 29, 0, 0, Math.PI * 2);
  g.fillStyle = wood;
  g.fill();
  g.beginPath();
  g.ellipse(at.x - 10, y - 134, 11, 7, -0.5, 0, Math.PI * 2);
  g.fillStyle = mix(wood, paper, 0.4);
  g.fill();
  g.restore();
}

/** What passed is stamped, on the same slip that the command is on. */
export const stamped = defineAnimation<"run">({
  id: "casefile/stamped",
  handles: "run",
  when: { ok: true },
  draw(g, shot) {
    const { p, out, scene, theme, data } = shot;
    const alpha = clamp(1 - 3 * out);
    const box = command(g, shot, 168);
    const mark = { w: 124, h: 58 };
    const at = { x: box.x + box.w - mark.w / 2 - 30, y: box.y + 7 + mark.h };
    const color = isCheck(data.class) ? theme.colors.good : theme.colors.look;
    const down = easeInOut(part(p, 0.24, 0.45)) ** 1.6;
    const up = easeInOut(part(p, 0.53, 0.74));
    print(g, scene, { x: at.x - mark.w / 2, y: at.y - mark.h, ...mark }, color, 0.92 * part(p, 0.45, 0.46) * alpha);
    stamper(g, scene, { x: at.x + 70 * up, y: at.y + 3 }, mark.w, 170 * (1 - down) + 150 * up, part(p, 0.22, 0.3) * (1 - part(up, 0.55, 1)) * alpha);
  },
  affect: ({ p }) => ({ shake: 2.5 * part(p, 0.44, 0.45) * (1 - part(p, 0.46, 0.56)) }),
});

/** Tests that pass clear the files one after another: a green pencil ticks off every sheet that is known. */
export const cleared = defineAnimation<"run">({
  id: "casefile/cleared",
  handles: "run",
  when: { ok: true, class: "test" },
  draw(g, shot) {
    const { p, out, scene, theme, agent } = shot;
    const green = theme.colors.good;
    const files = scene.files.filter((file) => file.born > 0.5 && (file.seen > 0.5 || file.created));
    const corner = ({ view }: FileState): Point => ({ x: view.x + view.w * 0.84, y: view.y + view.h * 0.1 });
    // From the agent outward, so that it is one way and not a jump back and forth.
    const order = [...files].sort((a, b) => Math.hypot(corner(a).x - agent.x, corner(a).y - agent.y) - Math.hypot(corner(b).x - agent.x, corner(b).y - agent.y));
    for (const [index, file] of order.entries()) {
      const start = 0.42 + (index / Math.max(1, order.length)) * 0.34;
      const size = clamp(file.view.w * 0.27, 22, 58);
      tick(g, corner(file), size, easeOut(part(p, start, start + 0.12)), fade(green, 0.92 * (1 - out)), size * 0.17);
    }
    command(g, shot);
  },
});

/** A command that runs for a while is a paper tape with holes, which passes by while it is read. */
export const punched = defineAnimation<"run">({
  id: "casefile/punched",
  handles: "run",
  when: { ok: true },
  draw(g, shot) {
    const { p, out, age, scene, theme, frame, data } = shot;
    const tones = tonesOf(scene);
    const slipBox = command(g, shot);
    const high = 62;
    const pitch = 16;
    const y = slipBox.y - high - 34;
    const show = easeOut(part(p, 0.04, 0.16)) * (1 - out);
    const cut = part(p, 0.46, 0.6);
    const shift = age * 430;
    // It comes in from the left, and its end goes by once the command is done.
    const from = -40 + easeInOut(part(p, 0.5, 0.86)) * (frame.width * 0.36);
    const to = -40 + easeOut(part(p, 0.04, 0.34)) * (frame.width + 80);
    if (show <= 0 || to <= from) return;
    g.save();
    g.globalAlpha *= clamp(1 - 3 * out);
    sheet(g, scene, { x: from, y, w: to - from, h: high }, { key: 90, color: mix(tones.leaf, theme.colors.files[0] as string, 0.18), lift: 12, rough: 0.6 });
    g.beginPath();
    for (let column = Math.ceil((from + 14 - shift) / pitch); column * pitch + shift < to - 10; column++) {
      const x = column * pitch + shift;
      for (let row = 0; row < 6; row++) {
        // The small holes in the middle are for the wheel that moves it.
        const isGuide = row === 3;
        if (!isGuide && noise(column, row + 70) > 0.52) continue;
        const r = isGuide ? 1.7 : 3.6;
        const at = y + 9.5 + row * 8.6;
        g.moveTo(x + r, at);
        g.arc(x, at, r, 0, Math.PI * 2);
      }
    }
    g.fillStyle = mix(tones.cork, tones.dark, 0.72);
    g.fill();
    // The reader, with a lamp that is lit for as long as the tape runs.
    const reader = { x: frame.width / 2 - 46, y: y - 16, w: 92, h: high + 32 };
    const steel = mix(mix(tones.ink, "#000000", 0.3), tones.paper, 0.1);
    g.fillStyle = fade(tones.dark, 0.25);
    rounded(g, { ...reader, x: reader.x + 5, y: reader.y + 12 }, 8);
    g.fill();
    for (const edge of [reader.y, reader.y + reader.h - 20]) {
      rounded(g, { x: reader.x, y: edge, w: reader.w, h: 20 }, 6);
      g.fillStyle = steel;
      g.fill();
    }
    g.lineWidth = 3;
    g.strokeStyle = steel;
    g.beginPath();
    for (const x of [reader.x + 30, reader.x + reader.w - 30]) {
      g.moveTo(x, reader.y + 16);
      g.lineTo(x, reader.y + reader.h - 16);
    }
    g.stroke();
    g.beginPath();
    g.arc(reader.x + reader.w / 2, reader.y + 10, 5, 0, Math.PI * 2);
    g.fillStyle = mix(theme.colors.files[0] as string, theme.colors.good, cut);
    g.fill();
    if (cut > 0) tick(g, { x: slipBox.x + slipBox.w - 4, y: slipBox.y + 4 }, 46, easeOut(cut), isCheck(data.class) ? theme.colors.good : theme.colors.look, 8);
    g.restore();
  },
});

/** The files that a failure is about, or the one that the agent is at if it is about none. */
function suspects(scene: Scene, agent: Point): { files: FileState[]; isKnown: boolean } {
  const bad = scene.files.filter((file) => file.bad > 0.01);
  if (bad.length > 0) return { files: bad, isKnown: true };
  const here = scene.files.filter((file) => file.born > 0.5).sort((a, b) => Number(a.idle) - Number(b.idle) || Math.hypot(pinAt(a, scene).x - agent.x, pinAt(a, scene).y - agent.y) - Math.hypot(pinAt(b, scene).x - agent.x, pinAt(b, scene).y - agent.y))[0];
  return { files: here ? [here] : [], isKnown: false };
}

/** A failure puts out the lamp: it hangs into the picture, flickers a single time, and swings over what is left in the dark. */
export const lampOut = defineAnimation<"run">({
  id: "casefile/lamp-out",
  handles: "run",
  when: { ok: false },
  draw(g, shot) {
    const { p, out, age, seconds, scene, theme, agent, frame } = shot;
    const tones = tonesOf(scene);
    const { files, isKnown } = suspects(scene, agent);
    // It hangs over the file that was changed last, which is the first to be looked at now.
    const edit = scene.steps.findLast(({ step, start }) => step.action === "edit" && start < scene.t - age)?.step;
    const changed = edit?.action === "edit" ? scene.file(edit.data.path) : undefined;
    const focus = changed ? middle(changed.view).x : frame.width / 2;
    const since = age - seconds * 0.45;
    const come = easeOut(part(p, 0, 0.24)) * (1 - easeInOut(part(p, 0.9, 1)) * 0.3) * (1 - out);
    const swing = 0.03 * Math.sin(scene.t * 2.1) + (since > 0 ? 0.16 * Math.exp(-1.3 * since) * Math.sin(since * 6) : 0);
    const size = Math.min(frame.width, frame.height) / 1080;
    const top = { x: clamp(focus, frame.width * 0.2, frame.width * 0.8), y: Math.max(0, scene.inset) - 250 + 250 * come };
    // One soft dip, after which the bulb only glimmers.
    const power = since < 0 ? 1 : 1 - 0.9 * part(since, 0, 0.08) + 0.3 * pulse(part(since, 0.1, 0.42));
    g.save();
    g.translate(top.x, top.y - 210 * size);
    g.rotate(swing);
    g.translate(0, 210 * size);
    g.scale(size, size);
    g.save();
    g.globalCompositeOperation = "lighter";
    const beam = g.createLinearGradient(0, 112, 0, 760);
    const warm = mix(scene.scenery.horizon, theme.colors.files[0] as string, 0.4);
    beam.addColorStop(0, fade(warm, 0.07 * (1 - 0.65 * scene.light) * power * come));
    beam.addColorStop(1, fade(warm, 0));
    g.fillStyle = beam;
    // Cones within each other, so that its edge is soft.
    for (const share of [1, 0.9, 0.8, 0.7]) {
      g.beginPath();
      g.moveTo(-88 * share, 112);
      g.lineTo(88 * share, 112);
      g.lineTo(340 * share, 760);
      g.lineTo(-340 * share, 760);
      g.closePath();
      g.fill();
    }
    g.restore();
    const enamel = mix(mix(theme.colors.look, theme.colors.files[1 % theme.colors.files.length] as string, 0.4), tones.ink, 0.5);
    g.beginPath();
    g.moveTo(0, -460);
    g.lineTo(0, 20);
    g.lineWidth = 5;
    g.strokeStyle = mix(tones.ink, "#000000", 0.4);
    g.stroke();
    g.beginPath();
    g.ellipse(0, 112, 30, 22, 0, 0, Math.PI * 2);
    g.fillStyle = mix(mix(tones.ink, warm, 0.3), mix(warm, "#ffffff", 0.75), power);
    g.fill();
    g.beginPath();
    g.moveTo(-20, 18);
    g.quadraticCurveTo(-30, 52, -66, 70);
    g.quadraticCurveTo(-96, 86, -104, 114);
    g.lineTo(104, 114);
    g.quadraticCurveTo(96, 86, 66, 70);
    g.quadraticCurveTo(30, 52, 20, 18);
    g.closePath();
    g.fillStyle = enamel;
    g.fill();
    g.beginPath();
    g.moveTo(-14, 26);
    g.quadraticCurveTo(-24, 58, -58, 76);
    g.quadraticCurveTo(-80, 88, -88, 106);
    g.lineWidth = 5;
    g.lineCap = "round";
    g.strokeStyle = fade(mix(enamel, "#ffffff", 0.5), 0.35 + 0.4 * power);
    g.stroke();
    rounded(g, { x: -108, y: 110, w: 216, h: 9 }, 4);
    g.fillStyle = mix(tones.paper, tones.ink, 0.2 + 0.4 * (1 - power));
    g.fill();
    g.restore();
    if (!isKnown) for (const file of files) grease(g, loop(file.view, file.index, 20), 6, theme.colors.bad, easeOut(part(p, 0.46, 0.64)), 1 - out);
    command(g, shot);
  },
  affect: ({ p }) => ({ shake: 5 * part(p, 0.44, 0.45) * (1 - part(p, 0.47, 0.66)), dark: 0.34 * part(p, 0.45, 0.48) * (1 - part(p, 0.86, 1)) }),
});

/** A failure is followed up with a red pencil: from what the command said, an arrow goes to every file that is to blame. */
export const accused = defineAnimation<"run">({
  id: "casefile/accused",
  handles: "run",
  when: { ok: false },
  draw(g, shot) {
    const { p, out, scene, theme, agent } = shot;
    const red = theme.colors.bad;
    const alpha = 1 - out;
    const { files, isKnown } = suspects(scene, agent);
    const some = files.slice(0, 4);
    // The world circles what a check points at. For other commands it has to be done here.
    if (!isKnown) for (const file of some) grease(g, loop(file.view, file.index, 20), 6, red, easeOut(part(p, 0.46, 0.64)), alpha);
    const box = command(g, shot);
    let tip: Point | undefined;
    for (const [index, file] of some.entries()) {
      const { view } = file;
      const goal = middle(view);
      const from = { x: clamp(goal.x, box.x + 40, box.x + box.w - 40) + (index - (some.length - 1) / 2) * 24, y: box.y - 8 };
      const aim = Math.atan2(goal.y - from.y, goal.x - from.x);
      // It ends at the loop that is drawn around the sheet.
      const end = { x: goal.x - Math.cos(aim) * (view.w / 2 + 48), y: goal.y - Math.sin(aim) * (view.h / 2 + 44) };
      if (end.y > from.y - 30) continue;
      const long = Math.hypot(end.x - from.x, end.y - from.y);
      const start = 0.48 + index * 0.1;
      const k = easeInOut(part(p, start, start + 0.18));
      const line = Array.from({ length: 21 }, (_, step) => {
        const spot = between(from, end, step / 20);
        const bow = Math.sin((step / 20) * Math.PI) * long * 0.09 * (index % 2 ? 1 : -1);
        return { x: spot.x - Math.sin(aim) * bow, y: spot.y + Math.cos(aim) * bow };
      });
      grease(g, line, 6, red, k, alpha);
      const head = easeOut(part(p, start + 0.17, start + 0.25));
      const lean = Math.atan2(end.y - (line[17] as Point).y, end.x - (line[17] as Point).x);
      for (const side of [-1, 1]) grease(g, [0, 0.5, 1].map((step) => ({ x: end.x - Math.cos(lean + side * 0.55) * 30 * step, y: end.y - Math.sin(lean + side * 0.55) * 30 * step })), 6, red, head, alpha);
      if (k > 0) tip = line[Math.floor(k * 20)];
    }
    const under = easeInOut(part(p, 0.44, 0.5));
    grease(g, [0, 0.2, 0.4, 0.6, 0.8, 1].map((step) => ({ x: box.x + 30 + (box.w - 64) * step, y: box.y + box.h - 7 + Math.sin(step * 9) * 1.6 })), 4, red, under, clamp(1 - 3 * out));
    if (tip ?? under > 0) pencil(g, scene, tip ?? { x: box.x + 30 + (box.w - 64) * under, y: box.y + box.h - 7 }, red, { alpha: part(p, 0.43, 0.47) * (1 - part(p, 0.86, 0.95)) * alpha, size: 1.05 });
  },
  affect: ({ p }) => ({ shake: 6 * part(p, 0.44, 0.45) * (1 - part(p, 0.47, 0.64)), dark: 0.16 * part(p, 0.45, 0.55) }),
});
