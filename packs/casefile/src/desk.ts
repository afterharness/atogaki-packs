import { clamp, defineAnimation, easeInOut, easeOut, fade, middle, mix, part, pulse, rounded, safeBottom, type Box, type Brush, type FileState, type Point, type Scene, type Shot } from "@atogaki/stage";
import { Case } from "./case.js";
import { picture } from "./cards.js";
import { between, changedFiles, held, label, onScreen, pinAt, plain, pop, slip, tick, totals } from "./kit.js";
import { PIN } from "./layout.js";
import { cord, noise, onPaper, outline, pin, sheet, slack, tonesOf } from "./material.js";

/** What goes on around the board: calls and letters, files that are closed, others who join in, and the end of the case. */

/** A point of a coiled cord between two others. The coil is tightest in the middle, and `swing` sets it moving. */
function coil(a: Point, b: Point, k: number, turns: number, r: number, swing: number): Point {
  const spot = between(a, b, k);
  const sag = 4 * k * (1 - k) * Math.hypot(b.x - a.x, b.y - a.y) * 0.16;
  const turn = k * turns * Math.PI * 2;
  const wide = r * Math.min(1, 9 * k, 9 * (1 - k));
  const aim = Math.atan2(b.y - a.y, b.x - a.x);
  const [along, across] = [Math.cos(turn) * wide * 0.8, Math.sin(turn) * wide + Math.sin(k * Math.PI) * swing];
  return { x: spot.x + Math.cos(aim) * along - Math.sin(aim) * across, y: spot.y + sag + Math.sin(aim) * along + Math.cos(aim) * across };
}

/** A telephone receiver with its middle at 0, 0, as long as `size`. */
function receiver(g: Brush, scene: Scene, size: number): void {
  const { ink, paper, dark } = tonesOf(scene);
  const body = mix(mix(ink, "#000000", 0.3), paper, 0.07);
  const shape = (x: number, y: number) => {
    g.beginPath();
    g.moveTo(x - size * 0.5, y + size * 0.16);
    g.quadraticCurveTo(x - size * 0.52, y - size * 0.1, x - size * 0.3, y - size * 0.13);
    g.quadraticCurveTo(x, y - size * 0.2, x + size * 0.3, y - size * 0.13);
    g.quadraticCurveTo(x + size * 0.52, y - size * 0.1, x + size * 0.5, y + size * 0.16);
    g.lineTo(x + size * 0.27, y + size * 0.16);
    g.quadraticCurveTo(x + size * 0.28, y + size * 0.02, x + size * 0.18, y);
    g.quadraticCurveTo(x, y - size * 0.045, x - size * 0.18, y);
    g.quadraticCurveTo(x - size * 0.28, y + size * 0.02, x - size * 0.27, y + size * 0.16);
    g.closePath();
  };
  shape(size * 0.035, size * 0.09);
  g.fillStyle = fade(dark, 0.3);
  g.fill();
  shape(0, 0);
  g.fillStyle = body;
  g.fill();
  for (const side of [-1, 1]) {
    rounded(g, { x: side * size * 0.385 - size * 0.135, y: size * 0.14, w: size * 0.27, h: size * 0.07 }, size * 0.02);
    g.fillStyle = mix(body, paper, 0.16);
    g.fill();
  }
  g.beginPath();
  g.moveTo(-size * 0.43, size * 0.02);
  g.quadraticCurveTo(-size * 0.42, -size * 0.07, -size * 0.28, -size * 0.095);
  g.quadraticCurveTo(0, -size * 0.165, size * 0.28, -size * 0.095);
  g.lineWidth = size * 0.022;
  g.lineCap = "round";
  g.strokeStyle = mix(body, paper, 0.42);
  g.stroke();
}

/** Where something from outside comes to: a place up in the frame, on the side that is further from the agent. */
function outside({ frame, inset }: Scene, agent: Point): { at: Point; side: 1 | -1 } {
  const side = agent.x > frame.width / 2 ? -1 : 1;
  return { at: { x: frame.width * (side > 0 ? 0.72 : 0.28), y: Math.max(frame.height * 0.27, inset + 150) }, side };
}

/** A call: a receiver comes into the frame on its cord. The question goes out along the coil, and the answer comes back to the agent. */
export const phone = defineAnimation<"web">({
  id: "casefile/phone",
  handles: "web",
  draw(g, { data, p, out, age, scene, theme, agent, frame }) {
    const { colors } = theme;
    const tones = tonesOf(scene);
    const { at, side } = outside(scene, agent);
    const come = easeOut(part(p, 0, 0.2));
    const alpha = 1 - out;
    const edge = { x: side > 0 ? frame.width + 20 : -20, y: at.y - 190 };
    const ring = Math.sin(age * 52) * 5 * (1 - part(p, 0.16, 0.26)) * part(p, 0.02, 0.08);
    const spot = { x: at.x + side * (1 - come) * 420, y: at.y - (1 - come) * 130 + ring * 0.4 };
    const size = 236;
    const lean = side * -0.24 + ring * 0.008;
    const end = { x: spot.x + side * size * 0.42, y: spot.y - size * 0.02 };
    const turns = 15;
    const line = Array.from({ length: turns * 14 + 1 }, (_, step) => coil(end, edge, step / (turns * 14), turns, 15, Math.sin(age * 9) * 7 * (1 - part(p, 0.6, 1))));
    const stroke = (x: number, y: number, width: number, color: string) => {
      g.beginPath();
      for (const [index, point] of line.entries()) index === 0 ? g.moveTo(point.x + x, point.y + y) : g.lineTo(point.x + x, point.y + y);
      g.lineWidth = width;
      g.lineJoin = "round";
      g.strokeStyle = color;
      g.stroke();
    };
    const body = mix(mix(tones.ink, "#000000", 0.3), tones.paper, 0.07);
    const failed = data.status !== null && data.status >= 400;
    const tint = failed ? colors.bad : colors.look;
    g.save();
    g.globalAlpha *= alpha;
    stroke(6, 13, 7, fade(tones.dark, 0.26));
    stroke(0, 0, 7, body);
    stroke(-1, -1.5, 2, mix(body, tones.paper, 0.34));
    // A signal is a stretch of the coil that lights up: first away, then back.
    for (const [from, to, back] of [[0.22, 0.48, false], [0.5, 0.74, true]] as const) {
      const k = easeInOut(part(p, from, to));
      if (k <= 0 || k >= 1) continue;
      const head = Math.floor((back ? 1 - k : k) * (line.length - 1));
      g.beginPath();
      for (let step = Math.max(0, head - 13); step <= Math.min(line.length - 1, head + 13); step++) {
        const point = line[step] as Point;
        step === Math.max(0, head - 13) ? g.moveTo(point.x, point.y) : g.lineTo(point.x, point.y);
      }
      g.lineWidth = 6;
      g.lineCap = "round";
      g.strokeStyle = mix(back ? tint : colors.look, "#ffffff", 0.55);
      g.stroke();
    }
    g.translate(spot.x, spot.y);
    g.rotate(lean);
    receiver(g, scene, size);
    g.restore();
    // What is said comes out of the receiver, and a string of it reaches the agent.
    const told = part(p, 0.68, 1);
    const ear = { x: spot.x - side * size * 0.4, y: spot.y + size * 0.3 };
    const aim = Math.atan2(agent.y - ear.y, agent.x - ear.x);
    for (let wave = 0; wave < 3; wave++) {
      const k = part(told, wave * 0.2, 0.6 + wave * 0.2);
      if (k <= 0 || k >= 1) continue;
      g.beginPath();
      g.arc(ear.x, ear.y, 24 + 150 * easeOut(k), aim - 0.5, aim + 0.5);
      g.lineWidth = 6 * (1 - k) + 1.5;
      g.lineCap = "round";
      g.strokeStyle = fade(mix(tint, "#ffffff", 0.45), (1 - k) * alpha);
      g.stroke();
    }
    label(g, scene, data.host, { x: spot.x, y: spot.y + 84 }, { size: 26, alpha: part(p, 0.12, 0.26) * alpha, key: 31 });
  },
});

/** A letter: it comes in over the edge of the frame, is opened, and what it says goes to the agent. */
export const letter = defineAnimation<"web">({
  id: "casefile/letter",
  handles: "web",
  draw(g, { data, p, out, scene, theme, agent, frame }) {
    const { colors } = theme;
    const tones = tonesOf(scene);
    const { at, side } = outside(scene, agent);
    const [w, h] = [430, 236];
    const come = easeOut(part(p, 0.02, 0.3));
    const alpha = 1 - out;
    const spot = { x: at.x + side * (1 - come) * 620, y: at.y + 30 + (1 - come) * 60 };
    const failed = data.status !== null && data.status >= 400;
    const rise = easeInOut(part(p, 0.36, 0.56));
    const go = easeInOut(part(p, 0.62, 0.9));
    const paper = (): void => {
      const size = 1 - 0.86 * go;
      const from = { x: spot.x, y: spot.y - 64 - 84 * rise };
      const spotted = between(from, agent, go);
      g.save();
      g.globalAlpha *= 1 - part(go, 0.9, 1);
      g.translate(spotted.x, spotted.y - 70 * pulse(go));
      g.rotate((side * 0.05 - 0.04) * (1 - go) + go * side * -0.5);
      g.scale(size, size);
      sheet(g, scene, { x: -w * 0.44, y: -94, w: w * 0.88, h: 188 }, { key: 702, lift: 6 + 16 * go, color: tones.leaf });
      g.beginPath();
      for (let row = 0; row < 7; row++) {
        g.moveTo(-w * 0.44 + 30, -66 + row * 21);
        g.lineTo(-w * 0.44 + 30 + (w * 0.88 - 60) * (row === 6 ? 0.4 : 0.72 + 0.28 * noise(row, 91)), -66 + row * 21);
      }
      g.lineWidth = 5;
      g.strokeStyle = fade(failed ? onPaper(theme, colors.bad) : tones.ink, 0.5);
      g.stroke();
      g.restore();
    };
    g.save();
    g.globalAlpha *= alpha;
    // The envelope goes back to where it came from, as a fade would show what is behind its parts.
    const leave = part(p, 0.8, 1) ** 2;
    const tilt = side * 0.05 + side * (1 - come) * 0.3;
    // Until it is out, the sheet is behind the front of the envelope.
    if (go <= 0 && rise > 0) paper();
    g.save();
    g.translate(spot.x + side * 960 * leave, spot.y);
    g.rotate(tilt + side * 0.2 * leave);
    sheet(g, scene, { x: -w / 2, y: -h / 2, w, h }, { key: 701, lift: 16, color: mix(tones.leaf, "#ffffff", 0.2) });
    // The striped edge that letters have that came a long way.
    g.save();
    g.beginPath();
    g.rect(-w / 2 + 5, -h / 2 + 5, w - 10, h - 10);
    g.rect(-w / 2 + 19, -h / 2 + 19, w - 38, h - 38);
    g.clip("evenodd");
    for (let stripe = 0; stripe < 34; stripe++) {
      const x = -w / 2 - h + stripe * 24;
      g.beginPath();
      g.moveTo(x, h / 2);
      g.lineTo(x + 13, h / 2);
      g.lineTo(x + 13 + h, -h / 2);
      g.lineTo(x + h, -h / 2);
      g.closePath();
      g.fillStyle = fade(stripe % 2 ? colors.look : colors.agent, 0.72);
      g.fill();
    }
    g.restore();
    g.save();
    g.translate(w / 2 - 100, -h / 2 + 32);
    g.fillStyle = mix(tones.leaf, "#ffffff", 0.5);
    g.fillRect(0, 0, 66, 78);
    g.translate(6, 6);
    g.beginPath();
    g.rect(0, 0, 54, 66);
    g.clip();
    picture(g, data.host.length, 54, 66, mix(colors.look, tones.ink, 0.3), mix(colors.look, tones.paper, 0.45), mix(colors.look, tones.paper, 0.8));
    g.restore();
    g.beginPath();
    for (let wave = 0; wave < 4; wave++) {
      const y = -h / 2 + 46 + wave * 14;
      g.moveTo(w / 2 - 196, y);
      for (let step = 1; step <= 5; step++) g.quadraticCurveTo(w / 2 - 196 + (step - 0.5) * 28, y + (step % 2 ? -7 : 7), w / 2 - 196 + step * 28, y);
    }
    g.lineWidth = 2;
    g.strokeStyle = fade(tones.ink, 0.5);
    g.stroke();
    g.restore();
    if (go > 0) paper();
    g.restore();
    label(g, scene, data.host, { x: spot.x - 18, y: spot.y + 18 }, { size: 26, alpha: part(p, 0.14, 0.28) * alpha * (1 - part(p, 0.78, 0.84)), key: 32 });
  },
});

/** Sheets on their way from the board into something. At `k` of 1 they are all in it. */
function collect(g: Brush, scene: Scene, files: FileState[], to: Point, k: number, size: number, alpha: number): void {
  const some = files.slice(0, 9);
  for (const [index, file] of some.entries()) {
    const own = easeInOut(part(k, (index / some.length) * 0.5, (index / some.length) * 0.5 + 0.5));
    if (own <= 0 || own >= 1) continue;
    const spot = between(middle(file.view), to, own);
    held(g, scene, file, { x: spot.x, y: spot.y - 70 * pulse(own) }, scene.camera.zoom + (size - scene.camera.zoom) * own, (noise(file.index, 95) - 0.5) * 0.9 * own, alpha, 10 + 14 * pulse(own));
  }
}

/** What a commit is called, on its slip. A pin stands for the sign of a prompt. */
function named(g: Brush, { data, p, out, scene, theme }: Shot<"commit">): Box {
  const box = slip(g, scene, data.subject, part(p, 0, 0.35), { p, alpha: 1 - out, from: " ", mark: theme.colors.agent });
  pin(g, { x: box.x + 42, y: box.y + 35 }, 8.5 * easeOut(part(p, 0.03, 0.12)) * clamp(1 - 3 * out), theme.colors.agent, tonesOf(scene).dark);
  return box;
}

/**
 * Takes what was made of a commit away to the archive: up and out of the
 * frame. Papers that lie on each other cannot fade, as they would all shine
 * through each other on their way out.
 */
function away(g: Brush, center: Point, h: number, out: number): void {
  const go = out * out;
  g.translate(center.x, center.y - (center.y + h) * go);
  g.rotate(-0.09 * go);
  g.translate(-center.x, -center.y);
}

/** Everything that was changed goes into a folder, which is shut and stamped. */
export const dossier = defineAnimation<"commit">({
  id: "casefile/dossier",
  handles: "commit",
  draw(g, shot) {
    const { p, out, scene, theme, frame } = shot;
    const { colors } = theme;
    const tones = tonesOf(scene);
    const size = Math.min(1, frame.width / 1500 + 0.1);
    const [w, h] = [470 * size, 320 * size];
    const come = easeOut(part(p, 0, 0.16));
    const center = { x: frame.width / 2, y: Math.max(frame.height * 0.42, scene.inset + h / 2 + 50) + (1 - come) * 90 };
    const buff = mix(colors.files[0] as string, tones.paper, 0.45);
    const box = { x: center.x - w / 2, y: center.y - h / 2, w, h };
    g.save();
    away(g, center, h, out);
    g.save();
    g.globalAlpha *= come;
    // The back of the folder, with a tab that sticks out.
    rounded(g, { x: box.x + w * 0.06, y: box.y - 30 * size, w: w * 0.34, h: 50 * size }, 10 * size);
    g.fillStyle = mix(buff, tones.ink, 0.14);
    g.fill();
    sheet(g, scene, box, { key: 720, lift: 20, color: mix(buff, tones.ink, 0.1) });
    // A few edges of what is in it already.
    const inside = Math.round(4 * part(p, 0.2, 0.52));
    for (let index = 0; index < inside; index++) sheet(g, scene, { x: box.x + 26 * size + index * 9, y: box.y + (20 - index * 7) * size, w: w - 76 * size, h: h - 40 * size }, { key: 730 + index, lift: 4, color: tones.leaf });
    g.restore();
    collect(g, scene, changedFiles(scene), center, part(p, 0.08, 0.56), 1.05 * size, 1);
    // The front swings up from its lower edge.
    const shut = easeInOut(part(p, 0.5, 0.66));
    if (shut > 0) {
      g.save();
      g.translate(box.x, box.y + h);
      g.transform(1, 0, 0.12 * (1 - shut), shut, 0, 0);
      outline(g, w, -h * 0.96, 721, 1.4);
      g.fillStyle = mix(buff, "#ffffff", 0.1 * shut);
      g.fill();
      g.lineWidth = 1.2;
      g.strokeStyle = fade(tones.ink, 0.3);
      g.stroke();
      g.globalAlpha *= part(shut, 0.6, 1);
      const field = { x: w * 0.12, y: -h * 0.8, w: w * 0.5, h: h * 0.3 };
      sheet(g, scene, field, { key: 722, lift: 2, color: tones.leaf });
      g.beginPath();
      for (const [row, long] of [0.8, 0.62, 0.34].entries()) {
        g.moveTo(field.x + 18, field.y + field.h * (0.28 + row * 0.24));
        g.lineTo(field.x + 18 + (field.w - 36) * long, field.y + field.h * (0.28 + row * 0.24));
      }
      g.lineWidth = 6 * size;
      g.strokeStyle = fade(tones.ink, 0.55);
      g.stroke();
      const seal = part(p, 0.7, 0.72);
      if (seal > 0) {
        const r = h * 0.19;
        g.translate(w * 0.79, -h * 0.34);
        g.rotate(-0.18);
        g.globalAlpha *= 0.86;
        const red = onPaper(theme, colors.agent);
        g.strokeStyle = red;
        for (const [share, width] of [[1, 5], [0.84, 2]] as const) {
          g.beginPath();
          g.arc(0, 0, r * share, 0, Math.PI * 2);
          g.lineWidth = width * size;
          g.stroke();
        }
        tick(g, { x: 0, y: 2 }, r * 0.95, 1, red, 8 * size);
      }
      g.restore();
    }
    g.restore();
    named(g, shot);
  },
  affect: ({ p }) => ({ shake: 2.5 * part(p, 0.69, 0.7) * (1 - part(p, 0.71, 0.82)) }),
});

/** Everything that was changed is stacked, and tied up with the red string, in a bow. */
export const bundle = defineAnimation<"commit">({
  id: "casefile/bundle",
  handles: "commit",
  draw(g, shot) {
    const { p, out, scene, theme, frame } = shot;
    const { colors } = theme;
    const tones = tonesOf(scene);
    const size = Math.min(1, frame.width / 1500 + 0.1);
    const [w, h] = [300 * size, 350 * size];
    const files = changedFiles(scene);
    const center = { x: frame.width / 2, y: Math.max(frame.height * 0.42, scene.inset + h / 2 + 30) };
    collect(g, scene, files, center, part(p, 0.02, 0.5), 1.5 * size, 1);
    const count = Math.min(9, files.length);
    const there = Math.round(count * part(p, 0.24, 0.5));
    g.save();
    away(g, center, h, out);
    for (let index = 0; index < there; index++) {
      g.save();
      g.translate(center.x + (noise(index, 96) - 0.5) * 16, center.y + (noise(index, 97) - 0.5) * 14 - index * 1.5);
      g.rotate((noise(index, 98) - 0.5) * 0.14 * (1 - 0.6 * part(p, 0.5, 0.6)));
      sheet(g, scene, { x: -w / 2, y: -h / 2, w, h }, { key: 740 + index, lift: index === 0 ? 18 : 3, color: index === there - 1 ? tones.leaf : mix(tones.leaf, tones.ink, 0.08) });
      if (index === there - 1) {
        g.beginPath();
        for (let row = 0; row < 12; row++) {
          const from = -w * 0.38 + 22 * size * Math.floor(noise(row, 99) * 3);
          g.moveTo(from, -h * 0.38 + row * h * 0.066);
          g.lineTo(from + w * (0.24 + 0.34 * noise(row, 100)), -h * 0.38 + row * h * 0.066);
        }
        g.lineWidth = 5 * size;
        g.strokeStyle = fade(tones.ink, 0.36);
        g.stroke();
      }
      g.restore();
    }
    const across = easeInOut(part(p, 0.48, 0.58));
    const down = easeInOut(part(p, 0.54, 0.64));
    const knot = { x: center.x, y: center.y - h * 0.06 };
    if (across > 0) cord(g, { x: center.x - w * 0.53, y: knot.y }, { x: center.x - w * 0.53 + w * 1.06 * across, y: knot.y }, 0, 6 * size, colors.agent, tones.dark);
    if (down > 0) cord(g, { x: knot.x, y: center.y - h * 0.525 }, { x: knot.x, y: center.y - h * 0.525 + h * 1.05 * down }, 0, 6 * size, colors.agent, tones.dark);
    const bow = pop(part(p, 0.62, 0.76));
    if (bow > 0) {
      for (const side of [-1, 1]) {
        for (const [off, width, color] of [[4, 7, fade(tones.dark, 0.32)], [0, 6, mix(colors.agent, "#000000", 0.2)], [-1, 2.6, mix(colors.agent, "#ffffff", 0.18)]] as const) {
          g.beginPath();
          g.moveTo(knot.x, knot.y + off);
          g.bezierCurveTo(knot.x + side * 36 * bow * size, knot.y - 58 * bow * size + off, knot.x + side * 104 * bow * size, knot.y - 38 * bow * size + off, knot.x + side * 78 * bow * size, knot.y + 2 + off);
          g.quadraticCurveTo(knot.x + side * 40 * bow * size, knot.y + 18 * size + off, knot.x, knot.y + off);
          g.moveTo(knot.x, knot.y + off);
          g.quadraticCurveTo(knot.x + side * 20 * size, knot.y + 44 * bow * size + off, knot.x + side * 54 * bow * size, knot.y + 86 * bow * size + off);
          g.lineWidth = width * size;
          g.lineCap = "round";
          g.strokeStyle = color;
          g.stroke();
        }
      }
      pin(g, knot, 10 * size * bow, colors.agent, tones.dark);
    }
    g.restore();
    named(g, shot);
  },
});

/** Where the cards of new helpers go: in a row in a wide frame, and below each other in others. */
function posts({ frame, inset }: Scene, agent: Point, count: number): { at: Point[]; w: number } {
  const wide = frame.width > frame.height;
  const columns = Math.min(wide ? (count > 6 ? 5 : Math.min(4, count)) : 2, count);
  const rows = Math.ceil(count / columns);
  const w = Math.min(wide ? 400 : 450, Math.min(frame.width - 90, frame.safe.w) / columns - 26);
  const high = 132;
  const top = clamp(agent.y + 150, inset + 90, Math.max(inset + 90, safeBottom(frame, 0) - 110 - rows * high));
  const at = Array.from({ length: count }, (_, index) => {
    const row = Math.floor(index / columns);
    const own = row === rows - 1 ? count - row * columns : columns;
    return { x: frame.width / 2 + ((index % columns) - (own - 1) / 2) * (w + 26), y: top + row * high };
  });
  return { at, w };
}

/** The card of a helper, held by a pin in the color of its string. `at` is that pin. */
function badge(g: Brush, scene: Scene, text: string, at: Point, w: number, color: string, k: number, key: number, alpha: number): void {
  if (k <= 0) return;
  const box = { x: -w / 2, y: -12, w, h: 72 };
  const drop = 1 - easeOut(k);
  const size = 24;
  const room = Math.floor((w - 44) / (size * 0.602));
  g.save();
  g.globalAlpha *= clamp(k * 3) * alpha;
  g.translate(at.x, at.y - 30 * drop);
  g.rotate((noise(key, 101) - 0.5) * 0.05 + 0.14 * drop);
  g.scale(1 + 0.25 * drop, 1 + 0.25 * drop);
  sheet(g, scene, box, { key: 760 + key, lift: 9 + 26 * drop, rough: 1.2 });
  g.fillStyle = color;
  g.fillRect(box.x + 2, box.y + box.h - 11, box.w - 4, 9);
  plain(g, scene, text.length > room ? `${text.slice(0, room - 1)}…` : text, 0, 24, size);
  g.restore();
  pin(g, at, 10 * alpha, color, tonesOf(scene).dark, drop);
}

/** The agent hands out the work: a card for every helper is pinned up, and a string in its color goes there. */
export const assigned = defineAnimation<"spawn">({
  id: "casefile/assigned",
  handles: "spawn",
  draw(g, { data, p, out, scene, theme, agent }) {
    const tones = tonesOf(scene);
    const { at, w } = posts(scene, agent, data.agents.length);
    const alpha = 1 - out;
    for (const [index, item] of data.agents.entries()) {
      const goal = at[index] as Point;
      const color = scene.agents.find(({ id }) => id === item.id)?.color ?? theme.colors.look;
      const start = 0.04 + (index / data.agents.length) * 0.34;
      const k = easeInOut(part(p, start, start + 0.24));
      const held = between(agent, goal, k);
      cord(g, agent, held, slack(agent, held) * (0.3 + 0.7 * part(k, 0.9, 1)), 3.4, k > 0 ? color : theme.colors.agent, tones.dark, k > 0 ? alpha : 0);
      if (k > 0 && k < 1) pin(g, held, 10, color, tones.dark, 1);
      badge(g, scene, item.name, goal, w, color, part(p, start + 0.16, start + 0.34), index, alpha);
    }
  },
});

/** The red string comes apart: it is made of strands, one for every helper, and each of them leads to a card. */
export const unravel = defineAnimation<"spawn">({
  id: "casefile/unravel",
  handles: "spawn",
  draw(g, { data, p, out, scene, theme, agent, frame }) {
    const tones = tonesOf(scene);
    const { at, w } = posts(scene, agent, data.agents.length);
    const alpha = 1 - out;
    const count = data.agents.length;
    const run = easeInOut(part(p, 0.02, 0.26));
    const loose = easeInOut(part(p, 0.24, 0.62));
    const first = at[0] as Point;
    // The rope hangs down from the agent, and opens like a brush at its end.
    const fork = { x: agent.x + (frame.width / 2 - agent.x) * 0.3 * run, y: agent.y + Math.max(50, (first.y - agent.y) * 0.45) * run };
    for (let turn = 0; turn < 2; turn++) {
      for (const [index, item] of data.agents.entries()) {
        const color = scene.agents.find(({ id }) => id === item.id)?.color ?? theme.colors.look;
        const goal = at[index] as Point;
        const own = easeInOut(part(loose, (index / count) * 0.3, (index / count) * 0.3 + 0.7));
        const end = { x: fork.x + (goal.x - fork.x) * own, y: fork.y + (goal.y - fork.y) * own };
        const steps = 26;
        g.beginPath();
        for (let step = 0; step <= steps; step++) {
          const k = step / steps;
          const spot = between(agent, fork, k);
          // Twisted around the others, each with its own share of the turn.
          const twist = k * 9 + (index / count) * Math.PI * 2 + loose * 3;
          const off = Math.sin(twist) * (4 + count * 0.9) * Math.min(1, k * 5);
          const point = { x: spot.x + off + (turn ? 0 : 4), y: spot.y + (turn ? 0 : 9) };
          step === 0 ? g.moveTo(point.x, point.y) : g.lineTo(point.x, point.y);
        }
        const last = { x: fork.x + Math.sin(9 + (index / count) * Math.PI * 2 + loose * 3) * (4 + count * 0.9), y: fork.y };
        if (own > 0) g.bezierCurveTo(last.x + (turn ? 0 : 4), last.y + 60 * own + (turn ? 0 : 9), end.x + (turn ? 0 : 4), end.y - 90 * own + (turn ? 0 : 9), end.x + (turn ? 0 : 4), end.y + (turn ? 0 : 9));
        g.lineWidth = 4.2;
        g.lineCap = "round";
        g.strokeStyle = turn === 0 ? fade(tones.dark, 0.26 * alpha) : fade(mix(theme.colors.agent, color, 0.25 + 0.75 * loose), alpha);
        g.stroke();
      }
    }
    for (const [index, item] of data.agents.entries()) {
      const color = scene.agents.find(({ id }) => id === item.id)?.color ?? theme.colors.look;
      badge(g, scene, item.name, at[index] as Point, w, color, part(p, 0.4 + (index / count) * 0.18, 0.56 + (index / count) * 0.18), index, alpha);
    }
  },
});

/** The pins of the changed files in an order that makes one figure of them: always on to the nearest one that is left. */
function figure(scene: Scene, start: Point): { file: FileState; at: Point }[] {
  const left = changedFiles(scene).slice(0, 14).map((file) => ({ file, at: pinAt(file, scene) }));
  const order: typeof left = [];
  let here = start;
  while (left.length > 0) {
    const near = left.reduce((best, item, index) => (Math.hypot(item.at.x - here.x, item.at.y - here.y) < Math.hypot((left[best] as typeof item).at.x - here.x, (left[best] as typeof item).at.y - here.y) ? index : best), 0);
    const [next] = left.splice(near, 1) as [(typeof left)[number]];
    order.push(next);
    here = next.at;
  }
  return order;
}

const briefPin = (scene: Scene, agent: Point): Point => {
  if (!(scene.course instanceof Case)) return agent;
  const { x, y, w } = onScreen(scene, scene.course.layout.note);
  return { x: x + w / 2, y: y + PIN * scene.camera.zoom };
};

/** The case is solved: one string, pulled tight, goes from the question over everything that was changed, and back to it. */
export const solved = defineAnimation<"end">({
  id: "casefile/solved",
  handles: "end",
  draw(g, shot) {
    const { data, p, scene, theme, agent, seconds } = shot;
    const { colors } = theme;
    const tones = tonesOf(scene);
    const start = briefPin(scene, agent);
    const stops = figure(scene, start);
    const ring = [start, ...stops.map(({ at }) => at), start];
    const legs = ring.length - 1;
    const along = part(p, 0.06, 0.6) * legs;
    const color = mix(colors.agent, "#ffffff", 0.06);
    for (let leg = 0; leg < legs; leg++) {
      const k = easeInOut(part(along - leg, 0, 1));
      if (k <= 0) continue;
      const [a, b] = [ring[leg] as Point, ring[leg + 1] as Point];
      // A case that stays open never gets back to where it started.
      if (!data.ok && leg === legs - 1) {
        const end = between(a, b, 0.3 * k);
        cord(g, a, { x: end.x, y: end.y + 130 * k }, 14, 5, mix(color, tones.dark, 0.3), tones.dark);
        continue;
      }
      const since = Math.max(0, (along - leg - 1) / legs) * 0.54 * seconds;
      cord(g, a, between(a, b, k), slack(a, b) * 0.9 * Math.exp(-5 * since) * Math.cos(14 * since), 5, data.ok ? color : mix(color, tones.dark, 0.3), tones.dark);
    }
    for (const [index, { file, at }] of stops.entries()) {
      const k = part(along - index, 0.75, 1.4);
      pin(g, at, 12 * pop(k), colors.agent, tones.dark);
      const size = clamp(file.view.w * 0.25, 22, 52);
      if (data.ok) tick(g, { x: file.view.x + file.view.w * 0.84, y: file.view.y + file.view.h * 0.12 }, size, easeOut(part(along - index, 1, 2)), fade(colors.good, 0.92), size * 0.17);
    }
    pin(g, start, 14 * (0.8 + 0.2 * pop(part(along, legs - 0.3, legs))), colors.agent, tones.dark);
    totals(g, shot);
  },
});

/** The board is photographed for the archive: a white edge closes around the frame, with the numbers in its margin. */
export const archived = defineAnimation<"end">({
  id: "casefile/archived",
  handles: "end",
  draw(g, shot) {
    const { data, p, scene, theme, frame } = shot;
    const tones = tonesOf(scene);
    const { width, height } = frame;
    const k = easeOut(part(p, 0.06, 0.34));
    const [side, foot] = [30 * k, (140 + height - safeBottom(frame, 0)) * k];
    const inner = { x: side, y: side, w: width - side * 2, h: height - side - foot };
    const edge = mix(tones.paper, "#ffffff", 0.45);
    // What is in the picture gets a little darker to its edges, as it does through a lens.
    const shade = g.createRadialGradient(width / 2, height * 0.45, Math.min(width, height) * 0.4, width / 2, height * 0.45, Math.hypot(width, height) * 0.58);
    shade.addColorStop(0, fade(tones.dark, 0));
    shade.addColorStop(1, fade(tones.dark, 0.5 * k));
    g.fillStyle = shade;
    g.fillRect(0, 0, width, height);
    for (const [index, { file }] of figure(scene, { x: 0, y: 0 }).entries()) {
      const size = clamp(file.view.w * 0.25, 22, 52);
      if (data.ok) tick(g, { x: file.view.x + file.view.w * 0.84, y: file.view.y + file.view.h * 0.12 }, size, easeOut(part(p, 0.3 + index * 0.025, 0.42 + index * 0.025)), fade(theme.colors.good, 0.92), size * 0.17);
    }
    g.beginPath();
    g.rect(0, 0, width, height);
    g.rect(inner.x, inner.y, inner.w, inner.h);
    g.fillStyle = edge;
    g.fill("evenodd");
    for (const deep of [4, 9]) {
      g.fillStyle = fade(tones.dark, 0.16 * k);
      g.fillRect(inner.x, inner.y, inner.w, deep);
      g.fillRect(inner.x, inner.y, deep, inner.h);
    }
    // Corners of black paper hold it in the album.
    const corner = 92 * easeOut(part(p, 0.26, 0.44));
    for (const [x, y, dx, dy] of [[0, 0, 1, 1], [width, 0, -1, 1], [0, height, 1, -1], [width, height, -1, -1]] as const) {
      // One corner comes off when the case stays open.
      if (!data.ok && dx < 0 && dy > 0) continue;
      for (const [off, color] of [[7, fade(tones.dark, 0.22)], [0, mix(tones.ink, "#000000", 0.25)]] as const) {
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + dx * (corner + off), y);
        g.lineTo(x, y + dy * (corner + off));
        g.closePath();
        g.fillStyle = color;
        g.fill();
      }
    }
    totals(g, shot);
  },
});
