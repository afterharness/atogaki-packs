import { clamp, defineAnimation, easeBack, easeInOut, easeOut, fade, mix, part, rounded, safeBottom, tail, wrap, write, type Box, type Brush, type Point, type Scene, type Shot } from "@atogaki/stage";
import { cap, disc, line, paint, plate } from "./hardware.js";
import { ahead, crop, headOf, label, left, ownColor, pop, readout, sideOf, songOf, tapeOf } from "./kit.js";
import { hash, noise, traceWave } from "./wave.js";

/** Everything that plugs in, goes out, or is shared out: the web, commits, and subagents. */

/** A point on a cable that hangs between two others. */
const hang = (a: Point, b: Point, k: number, sag: number): Point => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k + 4 * k * (1 - k) * sag });

/** Draws a cable up to a share of its length, with a light edge so that it looks round without being shaded. */
function cable(g: Brush, scene: Scene, a: Point, b: Point, sag: number, reach: number, color: string, width = 9): Point {
  const points = Array.from({ length: 33 }, (_, index) => hang(a, b, (index / 32) * reach, sag));
  line(g, points, width + 5, fade(scene.theme.colors.panel, 0.8));
  line(g, points, width, color);
  line(g, points.map(({ x, y }) => ({ x, y: y - width * 0.22 })), width * 0.22, fade(mix(color, "#ffffff", 0.5), 0.7));
  return points.at(-1) as Point;
}

/** The plug at the end of a cable. It points to the left, or to the right. */
function plug(g: Brush, scene: Scene, { x, y }: Point, side: 1 | -1, color: string): void {
  const { metal, dark } = paint(scene);
  const box = (from: number, to: number, high: number, ink: string) => plate(g, { x: side > 0 ? x + from : x - to, y: y - high / 2, w: to - from, h: high }, 4, ink);
  box(18, 84, 34, dark);
  box(20, 82, 29, color);
  box(30, 36, 29, mix(color, dark, 0.35));
  box(-28, 20, 13, mix(metal, scene.theme.colors.onPanel, 0.6));
}

/** A socket, with a ring that lights up when something is in it. */
function socket(g: Brush, scene: Scene, at: Point, radius: number, lit: number, color: string): void {
  const { metal, dark } = paint(scene);
  disc(g, at, radius, mix(mix(dark, metal, 0.7), color, lit));
  disc(g, at, radius * 0.72, mix(dark, metal, 0.25));
  disc(g, at, radius * 0.42, dark);
}

/** The name of a host, with its answer behind it once there is one. */
function caller({ data, p }: Pick<Shot<"web">, "data" | "p">): { text: string; ok: boolean } {
  const known = p > 0.66 && data.status !== null;
  return { text: `${tail(data.host, 34)}${known ? `  ${data.status}` : ""}`, ok: data.status === null || data.status < 400 };
}

/** A cable comes in from the edge of the frame and is plugged in next to the handle. What it brings runs along it. */
export const patch = defineAnimation<"web">({
  id: "mixdown/patch",
  handles: "web",
  draw(g, shot) {
    const { p, out, agent, scene, theme, frame } = shot;
    const { colors } = theme;
    const tape = tapeOf(scene);
    const head = headOf(scene, agent);
    const side = sideOf(shot, head);
    const alpha = left(out);
    const wide = frame.width > frame.height;
    const jack = { x: head.x + side * 130, y: tape.y + Math.min(150, tape.h * 0.24) };
    const from = { x: side > 0 ? frame.width + 40 : tape.x - 30, y: tape.y + tape.h * 0.2 };
    const into = easeOut(part(p, 0, 0.3));
    const pushed = easeInOut(part(p, 0.24, 0.34));
    const linked = part(p, 0.34, 0.4);
    const { text, ok } = caller(shot);
    const color = mix(colors.look, colors.panel, 0.12);
    g.save();
    g.globalAlpha *= alpha;
    g.beginPath();
    g.rect(tape.x, 0, frame.width - tape.x, frame.height);
    g.clip();
    // From the socket to the handle.
    line(g, [{ x: jack.x, y: jack.y }, { x: jack.x, y: head.y + 2 }, { x: head.x + side * 24, y: head.y + 2 }], 3, fade(colors.look, 0.25 + 0.65 * linked));
    plate(g, { x: jack.x - 44, y: jack.y - 44, w: 88, h: 88 }, 14, mix(paint(scene).deck, paint(scene).metal, 0.25));
    socket(g, scene, jack, 33, linked, ok ? colors.look : colors.bad);
    const sag = wide ? 250 : 190;
    const tip = { x: jack.x + side * (62 - 40 * pushed + 420 * (1 - into)), y: jack.y + 90 * (1 - into) };
    const tie = { x: tip.x + side * 82, y: tip.y };
    cable(g, scene, tie, from, sag, 1, color, 12);
    plug(g, scene, tip, side, colors.look);
    for (let index = 0; index < 7; index++) {
      const k = part(p, 0.38 + index * 0.055, 0.66 + index * 0.055);
      if (k <= 0 || k >= 1) continue;
      const at = hang(from, tie, easeInOut(k), sag);
      disc(g, at, 13, fade(ok ? colors.look : colors.bad, 0.3));
      disc(g, at, 7, mix(ok ? colors.look : colors.bad, "#ffffff", 0.6));
    }
    g.restore();
    const middle = hang(tie, from, 0.5, sag);
    label(g, scene, text, { x: clamp(middle.x, tape.x + 200, frame.width - 260), y: middle.y + 26 }, alpha * part(p, 0.1, 0.25), { anchor: "top", size: 28, color: ok ? colors.look : colors.bad });
  },
});

/** A radio. Its needle looks for the station, the noise clears, and there it is. */
export const tuner = defineAnimation<"web">({
  id: "mixdown/tuner",
  handles: "web",
  draw(g, shot) {
    const { data, p, out, scene, theme } = shot;
    const { colors } = theme;
    const { deck, metal, dark, cream } = paint(scene);
    const space = ahead(shot);
    const alpha = easeOut(p / 0.12) * left(out);
    const { text, ok } = caller(shot);
    const color = ok ? colors.look : colors.bad;
    if (space.h < 330) {
      // No room for a radio while a team is at work.
      readout(g, scene, { text, color, alpha: 1 - 2.5 * out, typed: part(p, 0, 0.25), sign: (at, size) => disc(g, at, size * 0.26, color) });
      return;
    }
    const box: Box = { x: space.x + (space.w - Math.min(740, space.w)) / 2, y: space.y + space.h * 0.22, w: Math.min(740, space.w), h: 290 };
    const key = hash(data.host);
    const station = 0.3 + 0.4 * noise(key, 1);
    // Goes past it, comes back, and settles.
    const k = part(p, 0.05, 0.5);
    const needle = 0.04 + (station - 0.04) * easeBack(easeInOut(k));
    const found = easeOut(part(p, 0.4, 0.56));
    g.save();
    g.globalAlpha *= alpha;
    plate(g, { x: box.x - 4, y: box.y - 4, w: box.w + 8, h: box.h + 8 }, 20, dark);
    plate(g, box, 17, mix(deck, metal, 0.2));
    const glass = { x: box.x + 22, y: box.y + 22, w: box.w - 44, h: 160 };
    plate(g, glass, 10, mix(mix(cream, colors.agent, 0.4), dark, 0.62 - 0.5 * found));
    const at = (place: number) => glass.x + 26 + place * (glass.w - 52);
    const ink = mix(dark, colors.panel, 0.5);
    for (let tick = 0; tick <= 60; tick++) {
      const long = tick % 10 === 0 ? 30 : tick % 5 === 0 ? 22 : 12;
      line(g, [{ x: at(tick / 60), y: glass.y + 20 }, { x: at(tick / 60), y: glass.y + 20 + long }], tick % 10 === 0 ? 3 : 2, ink);
    }
    // What is on the air: the sign of the station is a clean wave, and everywhere else there is only noise.
    g.beginPath();
    for (let step = 0; step <= 170; step++) {
      const place = step / 170;
      const near = Math.exp(-(((place - station) / 0.13) ** 2));
      const hiss = (noise(step, Math.floor(scene.t * 24) + 1) - 0.5) * 30 * (1 - 0.8 * found);
      const y = glass.y + 104 + hiss * (1 - near) + Math.sin(place * 150 - scene.t * 16) * 30 * near * found;
      step === 0 ? g.moveTo(at(place), y) : g.lineTo(at(place), y);
    }
    g.lineWidth = 2.5;
    g.lineJoin = "round";
    g.strokeStyle = fade(ink, 0.9);
    g.stroke();
    plate(g, { x: at(needle) - 2.5, y: glass.y + 6, w: 5, h: glass.h - 12 }, 2.5, mix(colors.bad, colors.agent, 0.1));
    const turn = needle * 9;
    for (const x of [box.x + 62, box.x + box.w - 62]) {
      const center = { x, y: box.y + 236 };
      disc(g, center, 34, dark);
      disc(g, center, 30, mix(metal, colors.onPanel, 0.24));
      line(g, [{ x: center.x + Math.cos(turn) * 10, y: center.y + Math.sin(turn) * 10 }, { x: center.x + Math.cos(turn) * 24, y: center.y + Math.sin(turn) * 24 }], 5, dark);
    }
    plate(g, { x: box.x + 112, y: box.y + 204, w: box.w - 224, h: 64 }, 9, colors.panel);
    const room = Math.floor((box.w - 290) / (26 * 0.602));
    disc(g, { x: box.x + 138, y: box.y + 236 }, 8, mix(mix(colors.panel, metal, 0.5), color, found));
    write(g, scene, crop(text, room), box.x + 160, box.y + 237, { size: 26, color, alpha: 0.35 + 0.65 * found });
    g.restore();
  },
});

/** The subject of a commit in the window of the deck. Its sign is the same as on the ruler. */
function subject(g: Brush, scene: Scene, text: string, typed: number, alpha: number): void {
  const { agent } = scene.theme.colors;
  readout(g, scene, {
    text, typed, alpha,
    sign: ({ x, y }, size) => {
      const r = size * 0.36;
      line(g, [{ x, y: y - r }, { x: x + r, y }, { x, y: y + r }, { x: x - r, y }, { x, y: y - r }], 2, agent);
      g.fillStyle = agent;
      g.fill();
    },
  });
}

/** All tracks run together into one. What comes out is a single clip, which goes into the deck. */
export const bounce = defineAnimation<"commit">({
  id: "mixdown/bounce",
  handles: "commit",
  draw(g, shot) {
    const { data, p, out, agent, scene, theme, frame } = shot;
    const { colors } = theme;
    const song = songOf(scene);
    const head = headOf(scene, agent);
    const tape = tapeOf(scene);
    const space = ahead(shot);
    const wide = frame.width > frame.height;
    const side = sideOf(shot, head);
    const recorded = scene.files.filter((file) => (song ? song.on(file.path).some((clip) => clip.kind !== "listen" && clip.start < scene.t) : file.seen > 0));
    // A commit may have nothing that was recorded before it. Then it is made from everything there is.
    const sources = (recorded.length > 0 ? recorded : scene.files).slice(0, 14);
    const count = Math.max(1, sources.length);
    const w = wide ? Math.min(560, space.w - 130) : 400;
    const h = 130;
    const fall = easeInOut(part(p, 0.68, 0.92));
    const x = wide && song ? space.x + 130 : side > 0 ? head.x + 150 : head.x - 150 - w;
    const y = tape.y + tape.h * 0.42 - h / 2 + (safeBottom(frame, 90) - tape.y - tape.h * 0.42) * fall;
    const alpha = left(out);
    const merged = easeInOut(part(p, 0.5, 0.72));
    g.save();
    g.globalAlpha *= alpha;
    for (const [index, file] of sources.entries()) {
      const lane = song ? song.lane(file.path, scene.t) : file.view;
      const from = song ? { x: head.x, y: lane.y + lane.h / 2 } : { x: lane.x + lane.w / 2, y: lane.y + lane.h / 2 };
      const to = { x: side > 0 ? x : x + w, y: y + ((index + 0.5) / count) * h };
      const k = easeInOut(part(p, 0.02 + (index / count) * 0.1, 0.24 + (index / count) * 0.1));
      const own = ownColor(scene, file.group);
      const left = (1 - part(p, 0.56, 0.68));
      if (k <= 0 || left <= 0) continue;
      g.beginPath();
      g.moveTo(from.x, from.y);
      const steps = 24;
      for (let step = 1; step <= steps * k; step++) {
        const s = step / steps;
        const ease = s * s * (3 - 2 * s);
        g.lineTo(from.x + (to.x - from.x) * s, from.y + (to.y - from.y) * ease);
      }
      g.lineWidth = Math.max(3, Math.min(9, (h / count) * 0.8));
      g.lineCap = "round";
      g.strokeStyle = fade(own, 0.9 * left);
      g.stroke();
      const spark = (scene.t * 1.6 + index * 0.17) % 1;
      if (k >= 1) disc(g, { x: from.x + (to.x - from.x) * spark, y: from.y + (to.y - from.y) * spark * spark * (3 - 2 * spark) }, 4.5, fade(mix(own, "#ffffff", 0.7), left));
    }
    const filled = easeOut(part(p, 0.16, 0.6));
    if (filled > 0 && fall < 1) {
      const shrink = 1 - 0.55 * fall;
      const box = { x: x + (w * (1 - shrink)) / 2, y: y + (h * (1 - shrink)) / 2, w: w * shrink, h: h * shrink };
      g.globalAlpha *= 1 - part(fall, 0.75, 1);
      plate(g, { x: box.x - 5, y: box.y - 5, w: box.w + 10, h: box.h + 10 }, 14, fade(colors.panel, 0.9));
      g.save();
      rounded(g, box, 10);
      g.clip();
      const from = side > 0 ? box.x : box.x + box.w * (1 - filled);
      for (const [index, file] of sources.entries()) {
        g.fillStyle = mix(ownColor(scene, file.group), colors.agent, merged);
        g.fillRect(from, box.y + (index / count) * box.h, box.w * filled, box.h / count + 1);
      }
      // All of them together: always something going on, and never too much.
      const level = (at: number) => 0.2 + 0.42 * Math.abs(Math.sin(at * 9.1) * Math.sin(at * 3.7 + 1)) + 0.16 * Math.sin(at * 83) ** 2;
      traceWave(g, (at) => box.x + (at / 3) * box.w, side > 0 ? 0 : 3 * (1 - filled), side > 0 ? 3 * filled : 3, box.y + box.h / 2, (box.h / 2) * 0.92, level);
      g.fillStyle = fade(colors.panel, 0.72);
      g.fill();
      g.restore();
    }
    g.restore();
    subject(g, scene, data.subject, part(p, 0.04, 0.42), 1 - 2.5 * out);
  },
});

/** The commit on a cassette: its subject is written on the label while it is recorded. */
export const cassette = defineAnimation<"commit">({
  id: "mixdown/cassette",
  handles: "commit",
  draw(g, shot) {
    const { data, p, out, scene, theme, frame } = shot;
    const { colors } = theme;
    const { metal, dark, cream, deck } = paint(scene);
    const space = ahead(shot);
    const wide = frame.width > frame.height;
    const [w, h] = wide ? [620, 390] : [600, 378];
    const come = easeOut(part(p, 0, 0.18));
    const leave = easeInOut(part(p, 0.84, 1));
    const center = { x: space.x + space.w / 2, y: space.y + space.h * 0.44 - (1 - come) * 90 + leave * 26 };
    const box = { x: center.x - w / 2, y: center.y - h / 2, w, h };
    g.save();
    g.globalAlpha *= come * left(out);
    plate(g, { x: box.x - 6, y: box.y - 6, w: w + 12, h: h + 12 }, 26, fade(dark, 0.9));
    plate(g, box, 22, mix(deck, metal, 0.42));
    for (const [dx, dy] of [[22, 22], [w - 22, 22], [22, h - 22], [w - 22, h - 22]] as const) {
      disc(g, { x: box.x + dx, y: box.y + dy }, 8, mix(deck, metal, 0.85));
      line(g, [{ x: box.x + dx - 4, y: box.y + dy - 4 }, { x: box.x + dx + 4, y: box.y + dy + 4 }], 2, dark);
    }
    const paper = { x: box.x + 46, y: box.y + 34, w: w - 92, h: h * 0.61 };
    plate(g, paper, 10, cream);
    // A stripe for every folder that the film has been in.
    const groups = [...new Set(scene.files.filter((file) => file.seen > 0).map((file) => file.group))].slice(0, 6);
    for (const [index, group] of groups.entries()) {
      g.fillStyle = ownColor(scene, group);
      g.fillRect(paper.x, paper.y + 92 + index * 9, paper.w, 9);
    }
    const size = 27;
    const room = Math.floor((paper.w - 40) / (size * 0.602));
    const lines = wrap(data.subject, room);
    const shown = lines.length > 2 ? [lines[0] as string, crop(`${lines[1]} ${lines[2]}`, room)] : lines;
    let before = 0;
    const total = shown.join("").length;
    const typed = part(p, 0.16, 0.6) * total;
    for (const [index, text] of shown.entries()) {
      const letters = Math.round(clamp(typed - before, 0, text.length));
      before += text.length;
      if (letters > 0) write(g, scene, text.slice(0, letters), paper.x + 20, paper.y + (shown.length > 1 ? 28 : 46) + index * 36, { size, weight: 800, color: colors.panel, line: index });
    }
    const window = { x: center.x - 150, y: paper.y + 100, w: 300, h: 96 };
    plate(g, { x: window.x - 8, y: window.y - 8, w: window.w + 16, h: window.h + 16 }, 30, mix(cream, dark, 0.3));
    plate(g, window, 24, dark);
    const done = part(p, 0.1, 0.8);
    for (const [index, side] of ([-1, 1] as const).entries()) {
      const hub = { x: center.x + side * 92, y: window.y + window.h / 2 };
      const full = index === 0 ? 1 - done : done;
      g.save();
      rounded(g, window, 24);
      g.clip();
      disc(g, hub, 34 + 44 * full, mix(colors.panel, colors.agent, 0.3));
      g.restore();
      disc(g, hub, 30, cream);
      g.save();
      g.translate(hub.x, hub.y);
      g.rotate(-done * 15);
      for (let arm = 0; arm < 6; arm++) {
        g.rotate(Math.PI / 3);
        plate(g, { x: 11, y: -3.5, w: 12, h: 7 }, 2, dark);
      }
      g.restore();
      disc(g, hub, 11, dark);
    }
    g.beginPath();
    g.moveTo(center.x - 170, box.y + h);
    g.lineTo(center.x - 148, box.y + h - 62);
    g.lineTo(center.x + 148, box.y + h - 62);
    g.lineTo(center.x + 170, box.y + h);
    g.closePath();
    g.fillStyle = mix(deck, metal, 0.66);
    g.fill();
    for (const dx of [-110, -44, 44, 110]) disc(g, { x: center.x + dx, y: box.y + h - 26 }, dx % 110 === 0 ? 8 : 11, dark);
    // The light of the head runs along the edge, and turns into a lamp when it is done.
    const sealed = pop(part(p, 0.66, 0.8));
    disc(g, { x: box.x + w - 62, y: box.y + h - 30 }, 11, mix(dark, colors.good, clamp(sealed)));
    if (sealed > 0) disc(g, { x: box.x + w - 62, y: box.y + h - 30 }, 11 + 9 * sealed, fade(colors.good, 0.25));
    g.restore();
  },
});

/** Every new agent gets a strip of its own next to its handle: a lamp, a name, and a fader that is pushed up. */
export const arm = defineAnimation<"spawn">({
  id: "mixdown/arm",
  handles: "spawn",
  draw(g, shot) {
    const { data, p, out, agent, scene, theme, frame } = shot;
    const { colors } = theme;
    const { deck, metal, dark } = paint(scene);
    const tape = tapeOf(scene);
    const head = headOf(scene, agent);
    const side = sideOf(shot, head);
    const wide = frame.width > frame.height;
    const count = data.agents.length;
    const each = Math.min(104, tape.h / count);
    const h = Math.min(66, each - 8);
    const w = wide ? 580 : 490;
    const run = wide ? 126 : 84;
    for (const [index, { id, name }] of data.agents.entries()) {
      const state = scene.agents.find((item) => item.id === id);
      const color = state?.color ?? colors.look;
      const from = 0.08 + (index / count) * 0.34;
      const k = easeOut(part(p, from, from + 0.26));
      if (k <= 0) continue;
      const lit = part(p, from + 0.24, from + 0.34);
      const y = tape.y + tape.h * ((index + 0.5) / count) - h / 2;
      const x = side > 0 ? head.x + 74 - 60 * (1 - k) : head.x - 74 - w + 60 * (1 - k);
      const near = side > 0 ? x : x + w;
      const own = state && state.presence > 0.2 ? state.y : agent.y;
      g.save();
      g.globalAlpha *= k * left(out);
      line(g, [{ x: head.x + side * 20, y: own }, { x: near - side * 26, y: own }, { x: near - side * 26, y: y + h / 2 }, { x: near, y: y + h / 2 }], 3, fade(color, 0.85));
      plate(g, { x: x - 3, y: y - 3, w: w + 6, h: h + 6 }, 13, fade(dark, 0.9));
      plate(g, { x, y, w, h }, 11, mix(deck, color, 0.13));
      disc(g, { x: x + 30, y: y + h / 2 }, 11, mix(mix(dark, metal, 0.4), color, lit));
      disc(g, { x: x + 30, y: y + h / 2 }, 5, mix(dark, "#ffffff", lit));
      const slide = { x: x + w - run - 24, y: y + h / 2 - 3, w: run, h: 6 };
      const size = 24;
      write(g, scene, crop(name, Math.floor((w - run - 92) / (size * 0.602))), x + 54, y + h / 2 + 1, { size, weight: 800, color: colors.onPanel, line: index });
      plate(g, slide, 3, dark);
      const up = easeBack(part(p, from + 0.2, from + 0.5));
      plate(g, { ...slide, w: slide.w * clamp(up) * 0.86 }, 3, color);
      const grip = { x: slide.x + slide.w * 0.86 * up, y: y + h / 2 };
      g.save();
      g.translate(grip.x, grip.y);
      g.rotate(Math.PI / 2);
      cap(g, scene, { x: 0, y: 0 }, mix(colors.onPanel, color, 0.2), 0.7);
      g.restore();
      g.restore();
    }
  },
});

/** One socket feeds many: a cable in the color of every new agent goes from the main one to its own. */
export const patchbay = defineAnimation<"spawn">({
  id: "mixdown/patchbay",
  handles: "spawn",
  draw(g, shot) {
    const { data, p, out, scene, theme } = shot;
    const { colors } = theme;
    const { deck, metal, dark } = paint(scene);
    const space = ahead(shot);
    const count = data.agents.length;
    const columns = count > 3 ? 2 : 1;
    const rows = Math.ceil(count / columns);
    const w = Math.min(760, space.w);
    const h = 300 + rows * 44;
    const come = easeOut(p / 0.14);
    const box = { x: space.x + (space.w - w) / 2, y: space.y + Math.max(10, (space.h - h) * 0.4) + 30 * (1 - come), w, h };
    g.save();
    g.globalAlpha *= come * left(out);
    plate(g, { x: box.x - 4, y: box.y - 4, w: w + 8, h: h + 8 }, 20, dark);
    plate(g, box, 17, mix(deck, metal, 0.16));
    const inner = { x: box.x + 34, w: w - 68 };
    const [above, below] = [box.y + 52, box.y + 240];
    const holes = 8;
    const spot = (index: number, of: number) => inner.x + ((index + 0.5) / of) * inner.w;
    for (const y of [above, below]) plate(g, { x: inner.x - 10, y: y - 32, w: inner.w + 20, h: 64 }, 12, mix(deck, dark, 0.5));
    for (let index = 0; index < holes; index++) socket(g, scene, { x: spot(index, holes), y: above }, 20, part(p, 0.02, 0.16), colors.agent);
    for (const [index] of data.agents.entries()) {
      const color = scene.agents.find((item) => item.id === data.agents[index]?.id)?.color ?? colors.look;
      const from = 0.12 + (index / count) * 0.4;
      socket(g, scene, { x: spot(index, count), y: below }, 20, part(p, from + 0.2, from + 0.26), color);
    }
    for (const [index, { id, name }] of data.agents.entries()) {
      const color = scene.agents.find((item) => item.id === id)?.color ?? colors.look;
      const from = 0.12 + (index / count) * 0.4;
      const k = easeInOut(part(p, from, from + 0.22));
      if (k <= 0) continue;
      // Leaves from sockets that are far apart, so that the cables cross and can still be told apart.
      const a = { x: spot((index * 3 + 1) % holes, holes), y: above };
      const b = { x: spot(index, count), y: below };
      const end = cable(g, scene, a, b, 46, k, color, 8);
      for (const at of [a, end]) {
        disc(g, at, 14, dark);
        disc(g, at, 11, color);
        disc(g, at, 4, mix(color, "#ffffff", 0.6));
      }
      const pulseAt = ((scene.t * 1.5 + index * 0.3) % 1);
      if (k >= 1) disc(g, hang(a, b, pulseAt, 46), 4, mix(color, "#ffffff", 0.75));
      const [column, row] = [index % columns, Math.floor(index / columns)];
      const wide = inner.w / columns;
      const at = { x: inner.x + column * wide, y: box.y + 300 + row * 44 };
      const size = 24;
      disc(g, { x: at.x + 8, y: at.y }, 8, color);
      write(g, scene, crop(name, Math.floor((wide - 40) / (size * 0.602))), at.x + 28, at.y + 1, { size, weight: 800, color: colors.onPanel, alpha: part(k, 0.3, 0.9), line: index });
    }
    g.restore();
  },
});

