import { clamp, defineAnimation, easeInOut, easeOut, fade, mix, part, pulse, rounded, safeBottom, type Box, type Brush, type Point, type Shot } from "@atogaki/stage";
import { disc, line, paint, plate } from "./hardware.js";
import { ahead, below, command, headOf, left, ownColor, shared, sideOf, songOf, tapeOf } from "./kit.js";
import { VERDICT } from "./song.js";
import { hash, noise, traceWave } from "./wave.js";

/** Commands: everything is played back, and the levels tell whether it is any good. */

/** The place for a picture of a command: on the empty tape, or in the middle of it in a square frame. */
function stand(shot: Pick<Shot, "scene" | "age" | "seconds">, w: number, h: number): Box {
  const space = ahead(shot);
  const size = { w: Math.min(w, space.w), h: Math.min(h, space.h - 40) };
  return { x: space.x + (space.w - size.w) / 2, y: space.y + (space.h - size.h) * 0.42, ...size };
}

/** The moment of a step as seconds from the verdict, negative before it. */
const since = (p: number, seconds: number): number => (p - VERDICT) * seconds;

/** A bridge of meters, one for every folder. They dance to the playback, hit the end of the scale all at once, and go dark with their red lamps left on. */
export const overload = defineAnimation<"run">({
  id: "mixdown/overload",
  handles: "run",
  when: { ok: false },
  draw(g, shot) {
    const { p, out, seconds, scene, theme } = shot;
    const { colors } = theme;
    const { metal } = paint(scene);
    const alpha = easeOut(p / 0.1) * left(out);
    const folders = [...Map.groupBy(scene.files, (file) => file.group).entries()].sort(([a], [b]) => a - b).slice(0, 10);
    const count = Math.max(4, folders.length);
    const box = stand(shot, 700, 400);
    const after = since(p, seconds);
    const hit = after > 0 ? easeOut(after / 0.07) : 0;
    const fall = after > 0 ? easeInOut(part(after, 0.3, 0.3 + Math.min(0.5, seconds * 0.35))) : 0;
    g.save();
    g.globalAlpha *= alpha;
    plate(g, box, 14, fade(colors.panel, 0.95));
    const pad = 26;
    const each = (box.w - pad * 2) / count;
    const steps = 18;
    const floor = box.y + box.h - pad;
    const high = (box.h - pad * 2 - 38) / steps;
    for (let index = 0; index < count; index++) {
      const [group, files] = folders[index] ?? [index, []];
      const key = hash(files[0]?.dir ?? String(index)) + index;
      const at = scene.t * 7;
      // A new level every seventh of a second, and a soft way down from it.
      const level = (beat: number) => 0.28 + 0.42 * noise(key, Math.floor(beat));
      const dance = Math.max(level(at) * Math.exp(-(at % 1) * 0.55), level(at - 1) * Math.exp(-((at % 1) + 1) * 0.55)) * easeOut(part(p, 0.05, 0.25));
      const now = Math.max(dance * (1 - hit), hit * (1 - fall * (0.86 + 0.28 * noise(key, 3))));
      const x = box.x + pad + index * each + each * 0.16;
      const w = each * 0.68;
      const own = ownColor(scene, group);
      const lit = Math.round(now * steps);
      for (let step = 0; step < steps; step++) {
        const hot = step >= steps - 4 ? colors.bad : step >= steps - 7 ? mix(colors.agent, colors.bad, 0.4) : own;
        plate(g, { x, y: floor - (step + 1) * high + 2, w, h: high - 4 }, 2, step < lit ? hot : mix(colors.panel, metal, 0.24));
      }
      // The lamp on top remembers that it was too much.
      plate(g, { x, y: box.y + pad - 4, w, h: 20 }, 5, mix(mix(colors.panel, metal, 0.3), colors.bad, hit));
    }
    g.restore();
    command(g, shot);
  },
  affect: ({ p, seconds }) => ({ shake: 7 * part(since(p, seconds), 0, 0.03) * (1 - part(since(p, seconds), 0.03, 0.28)) }),
});

/** The tape jumps off its reel, and piles up in loops over the tracks. */
export const spill = defineAnimation<"run">({
  id: "mixdown/spill",
  handles: "run",
  when: { ok: false },
  draw(g, shot) {
    const { p, out, seconds, scene, theme, frame } = shot;
    const { colors } = theme;
    const song = songOf(scene);
    const wide = frame.width > frame.height;
    const reel = song?.desk.reels[1] ?? { x: frame.width * 0.2, y: safeBottom(frame, 90), r: 50 };
    const after = since(p, seconds);
    // When the command is over, it is wound up again.
    const k = easeOut(after / Math.max(0.35, seconds * 0.42)) * (1 - easeInOut(out));
    if (k > 0) {
      // Down to the deck, also where the tracks have moved up.
      const { x, y, w } = tapeOf(scene);
      const tape: Box = { x, y, w, h: (song?.desk.floor ?? safeBottom(frame, 160)) - y };
      const [from, reach] = [{ x: reel.x + reel.r * 0.6, y: reel.y - reel.r * 0.7 }, wide ? 1500 : 760];
      const settle = easeInOut(part(after, 0.25, 0.9));
      const spot = (at: number): Point => {
        const grown = Math.min(1, at * 7);
        const loops = at * Math.PI * 2 * (wide ? 6.5 : 4.5);
        const size = (wide ? 92 : 74) * grown * (0.8 + 0.35 * Math.sin(at * 17));
        const arch = Math.sin(Math.min(1, at * 1.08) * Math.PI) ** 0.75;
        const ground = tape.y + tape.h - 60;
        return {
          x: from.x + reach * at + Math.sin(loops) * size * 1.25,
          y: from.y + (ground - from.y) * Math.min(1, at * 9) - arch * tape.h * 0.3 * (1 - 0.45 * settle) + Math.cos(loops) * size * (1 - 0.3 * settle) - size * 0.4,
        };
      };
      const pieces = 210;
      const [front, back] = [mix(mix(colors.panel, colors.agent, 0.3), colors.bad, 0.42), mix(mix(colors.panel, colors.agent, 0.62), colors.bad, 0.3)];
      const twist = (index: number) => Math.cos((index / pieces) * 31 + 0.6);
      // The two edges of the tape at a place, `more` pixels further out.
      const edges = (index: number, more: number): [Point, Point] => {
        const [a, b, c] = [spot(Math.max(0, index - 0.5) / pieces), spot(index / pieces), spot((index + 0.5) / pieces)];
        const long = Math.hypot(c.x - a.x, c.y - a.y) || 1;
        const half = 2.5 + 7.5 * Math.abs(twist(index)) + more;
        const [nx, ny] = [(-(c.y - a.y) / long) * half, ((c.x - a.x) / long) * half];
        return [{ x: b.x + nx, y: b.y + ny }, { x: b.x - nx, y: b.y - ny }];
      };
      const ribbon = (from: number, to: number, more: number, ink: string) => {
        const steps = [from, Math.ceil(from + 0.01), to].map((index) => edges(Math.max(0, index), more));
        g.beginPath();
        for (const [left] of steps) g.lineTo(left.x, left.y);
        for (const [, right] of steps.reverse()) g.lineTo(right.x, right.y);
        g.closePath();
        g.fillStyle = ink;
        g.fill();
      };
      // Piece by piece, with a dark rim, so that it can be seen which loop lies on top. Tape is flat: it
      // shows one side and then the other, and hardly anything of itself in between.
      for (let index = 0; index < pieces * k; index++) {
        ribbon(index - 0.1, index + 1, 3, colors.panel);
        ribbon(index - 1, index + 1, 0, twist(index + 0.5) > 0 ? front : back);
      }
    }
    command(g, shot);
  },
  affect: ({ p, seconds }) => ({ shake: 6 * part(since(p, seconds), 0, 0.03) * (1 - part(since(p, seconds), 0.03, 0.3)) }),
});

/** All that is on the tape is played again in one sweep. What has been heard is green, and the line arrives at the playhead with the verdict. */
export const playback = defineAnimation<"run">({
  id: "mixdown/playback",
  handles: "run",
  when: { ok: true },
  draw(g, shot) {
    const { p, out, age, seconds, scene, theme, agent } = shot;
    const { good } = theme.colors;
    const song = songOf(scene);
    const tape = tapeOf(scene);
    const head = headOf(scene, agent);
    const { t } = scene;
    const verdict = t - age + seconds * VERDICT;
    const swept = easeInOut(part(p, 0.06, VERDICT));
    const after = Math.max(0, t - verdict);
    const fading = (1 - out) * (1 - 0.75 * easeInOut(part(p, 0.62, 1)));
    const [from, to] = [tape.x, head.x];
    const x = from + (to - from) * swept;
    if (song) {
      g.save();
      g.beginPath();
      g.rect(from, tape.y - 8, Math.max(0, x - from), tape.h + 8);
      g.clip();
      g.fillStyle = fade(good, 0.05 * fading);
      g.fillRect(from, tape.y - 8, to - from, tape.h + 8);
      const [first] = song.visible(t);
      for (const clip of song.clips) {
        if (clip.start > t - 0.1 || clip.to < first) continue;
        const lane = song.lane(clip.path, t);
        if (lane.h < 9) continue;
        const slim = clip.kind === "listen";
        const h = slim ? Math.min(lane.h * 0.5, 34) : lane.h - Math.min(6, lane.h * 0.18);
        const box = { x: song.x(clip.from, t) + 0.5, y: lane.y + lane.h / 2 - h / 2, w: song.x(clip.to, t) - song.x(clip.from, t) - 2, h };
        // Brightest right behind the line.
        const near = swept < 1 ? Math.exp(-Math.max(0, x - box.x - box.w) / 260) : 1;
        rounded(g, box, Math.min(6, h / 3));
        g.lineWidth = 3;
        g.strokeStyle = fade(good, (0.35 + 0.65 * near) * fading);
        g.stroke();
        traceWave(g, (at) => song.x(at, t), Math.max(first, clip.from), Math.min(clip.to, song.tape(t)), lane.y + lane.h / 2, h / 2 - 1, (at) => Math.min(0.94, song.loud(clip, at) * 0.95));
        g.fillStyle = fade(good, (0.3 + 0.7 * near) * fading);
        g.fill();
      }
      g.restore();
      // The loop on the ruler: a bar with a foot at both ends.
      const y = tape.y - 44;
      if (x > from + 6) plate(g, { x: from + 6, y, w: x - from - 6, h: 7 }, 3.5, fade(good, fading));
      plate(g, { x: from + 6, y, w: 5, h: 26 }, 2.5, fade(good, fading));
      if (swept > 0.05) plate(g, { x: x - 5, y, w: 5, h: 26 }, 2.5, fade(good, fading));
    }
    if (swept < 1) {
      const band = g.createLinearGradient(x - 120, 0, x, 0);
      band.addColorStop(0, fade(good, 0));
      band.addColorStop(1, fade(good, 0.3 * left(out)));
      g.fillStyle = band;
      g.fillRect(Math.max(from, x - 120), tape.y - 8, Math.min(120, x - from), tape.h + 8);
      plate(g, { x: x - 2, y: tape.y - 14, w: 4, h: tape.h + 14 }, 2, fade(good, left(out)));
    } else if (!shared(shot)) {
      // It goes on over the empty tape, and gets lost there.
      const on = easeOut(after / 0.7);
      const far = head.x + (scene.frame.width - head.x) * on;
      const wave = g.createLinearGradient(head.x, 0, Math.max(head.x + 1, far), 0);
      wave.addColorStop(0, fade(good, 0));
      wave.addColorStop(0.7, fade(good, 0.2 * (1 - on) * left(out)));
      wave.addColorStop(1, fade(good, 0));
      g.fillStyle = wave;
      g.fillRect(head.x, tape.y - 8, far - head.x, tape.h + 8);
    }
    command(g, shot);
  },
});

/** Waves that are all a little off find each other, and add up to one that is as high as all of them. */
export const inPhase = defineAnimation<"run">({
  id: "mixdown/in-phase",
  handles: "run",
  when: { ok: true },
  draw(g, shot) {
    const { p, out, scene, theme } = shot;
    const { colors } = theme;
    const alpha = easeOut(p / 0.1) * left(out);
    const box = stand(shot, 760, 360);
    const joined = easeInOut(part(p, 0.12, VERDICT));
    const grown = easeOut(part(p, VERDICT - 0.02, 0.62));
    g.save();
    g.globalAlpha *= alpha;
    plate(g, box, 14, fade(colors.panel, 0.95));
    rounded(g, box, 14);
    g.clip();
    const middle = box.y + box.h / 2;
    line(g, [{ x: box.x, y: middle }, { x: box.x + box.w, y: middle }], 1.5, fade(scene.scenery.line, 0.5));
    const groups = [...new Set(scene.files.map((file) => file.group))].slice(0, 6);
    while (groups.length < 4) groups.push(groups.length);
    const turn = scene.t * 5;
    const trace = (phase: number, pace: number, high: number, width: number, color: string) => {
      g.beginPath();
      for (let step = 0; step <= 130; step++) {
        const k = step / 130;
        const x = box.x + k * box.w;
        const y = middle + Math.sin(k * Math.PI * 6 * pace - turn + phase) * high * Math.sin(k * Math.PI) ** 0.6;
        step === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
      }
      g.lineWidth = width;
      g.lineJoin = "round";
      g.strokeStyle = color;
      g.stroke();
    };
    for (const [index, group] of groups.entries()) {
      const off = 1 - joined;
      const own = mix(ownColor(scene, group), colors.good, joined);
      trace((index - groups.length / 2) * 1.15 * off + 1.4 * Math.sin(index * 2.3) * off, 1 + 0.24 * Math.sin(index * 1.9) * off, 50 + 22 * Math.sin(index * 1.3) * off, 3, fade(own, 0.9 - 0.5 * grown));
    }
    if (grown > 0) {
      trace(0, 1, 50 + 92 * grown, 12, fade(colors.good, 0.22 * grown));
      trace(0, 1, 50 + 92 * grown, 5, mix(colors.good, "#ffffff", 0.35 * pulse(part(p, VERDICT, 0.75))));
    }
    g.restore();
    command(g, shot);
  },
});

/** A metronome keeps time while the command runs. It stops in the middle with its lamp on. */
export const metronome = defineAnimation<"run">({
  id: "mixdown/metronome",
  handles: "run",
  when: { ok: true },
  draw(g: Brush, shot) {
    const { p, out, seconds, scene, theme, agent } = shot;
    const { colors } = theme;
    const { metal, dark } = paint(scene);
    const song = songOf(scene);
    const head = headOf(scene, agent);
    const free = below(shot);
    const space = ahead(shot);
    const tape = free ? space : tapeOf(scene);
    const wide = scene.frame.width > scene.frame.height;
    const size = Math.min(wide ? 1 : 0.9, (tape.h - 30) / 410);
    const side = sideOf(shot, head);
    const x = free ? space.x + space.w / 2 : wide && song ? space.x + Math.min(300, space.w / 2) : clamp(head.x + side * 230, tape.x + 180, tape.x + tape.w - 180);
    const come = easeOut(p / 0.14);
    const foot = { x, y: tape.y + tape.h - 20 + (1 - come) * 60 };
    const done = part(p, VERDICT, VERDICT + 0.08);
    g.save();
    g.globalAlpha *= come * left(out);
    g.translate(foot.x, foot.y);
    g.scale(size, size);
    const body = (grow: number) => {
      g.beginPath();
      g.moveTo(-130 - grow, grow);
      g.lineTo(130 + grow, grow);
      g.lineTo(62 + grow * 0.6, -360 - grow);
      g.lineTo(-62 - grow * 0.6, -360 - grow);
      g.closePath();
    };
    g.lineJoin = "round";
    const wood = mix(mix(colors.panel, colors.agent, 0.3), colors.files[0] ?? colors.agent, 0.2);
    body(6);
    g.fillStyle = dark;
    g.fill();
    body(0);
    g.fillStyle = wood;
    g.fill();
    g.beginPath();
    g.moveTo(-88, -70);
    g.lineTo(88, -70);
    g.lineTo(46, -336);
    g.lineTo(-46, -336);
    g.closePath();
    g.fillStyle = mix(colors.panel, wood, 0.16);
    g.fill();
    for (let tick = 0; tick < 9; tick++) line(g, [{ x: -9 - (tick % 2) * 7, y: -112 - tick * 25 }, { x: 9 + (tick % 2) * 7, y: -112 - tick * 25 }], 2.5, fade(colors.mutedOnPanel, 0.55));
    // Swings slower and slower towards the verdict, and ends upright.
    const swings = part(p, 0.04, VERDICT + 0.06);
    const angle = 0.5 * Math.cos(swings * seconds * 7.4) * (1 - easeInOut(swings) ** 3);
    g.save();
    g.translate(0, -82);
    g.rotate(angle);
    line(g, [{ x: 0, y: 0 }, { x: 0, y: -318 }], 6, mix(metal, colors.onPanel, 0.65));
    plate(g, { x: -24, y: -214, w: 48, h: 40 }, 6, colors.agent);
    plate(g, { x: -24, y: -196, w: 48, h: 4 }, 2, mix(colors.agent, dark, 0.5));
    g.restore();
    disc(g, { x: 0, y: -82 }, 13, mix(metal, colors.onPanel, 0.3));
    plate(g, { x: -102, y: -46, w: 204, h: 24 }, 12, mix(dark, colors.good, done));
    if (done > 0) plate(g, { x: -102, y: -46, w: 204, h: 24 }, 12, fade("#ffffff", 0.45 * pulse(part(p, VERDICT, VERDICT + 0.25))));
    g.restore();
    command(g, shot);
  },
});
