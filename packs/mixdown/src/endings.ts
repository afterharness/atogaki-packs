import { defineAnimation, easeInOut, easeOut, fade, measure, mix, part, safeBottom, write, type Brush, type Point, type Shot } from "@atogaki/stage";
import { disc, line, paint, plate } from "./hardware.js";
import { changes, ownColor, songOf, tapeOf } from "./kit.js";
import { PLAYED, REWOUND, type Song } from "./song.js";
import { traceWave } from "./wave.js";

/** The ending: the song is done, and all of it can be seen and heard at once. */

type Numbers = Pick<Shot<"end">, "data" | "scene" | "theme" | "frame">;

/** Where the numbers of the session go: in the window of the deck, below the name of the harness. */
function place(g: Brush, { data, scene, theme, frame }: Numbers) {
  const window = songOf(scene)?.display(scene.t);
  const size = frame.width > frame.height ? 38 : 34;
  const style = { size, weight: 800 as const, color: data.ok ? theme.colors.onPanel : theme.colors.bad };
  const [files, lines] = [data.files.toLocaleString("en-US"), changes(data)];
  const [icon, gap] = [size * 0.95, size * 1.1];
  const w = icon + size * 0.45 + measure(g, scene, files, style) + gap + measure(g, scene, lines, style);
  return { x: frame.width / 2 - w / 2, y: window ? window.y + window.h - 54 : safeBottom(frame, 62), w, size, style, files, lines, icon, window };
}

/** The numbers of the session. The sign in front of the number of files is a few tracks. */
function totals(g: Brush, shot: Numbers & { p: number }): void {
  const { data, p, scene, theme } = shot;
  if (data.files === 0 && data.added === 0 && data.removed === 0) return;
  const { colors } = theme;
  const { x, y, w, size, style, files, lines, icon, window } = place(g, shot);
  g.save();
  g.globalAlpha *= part(p, 0.3, 0.42);
  if (!window) plate(g, { x: x - 26, y: y - size, w: w + 52, h: size * 2 }, 10, colors.panel);
  for (const [row, [from, long]] of ([[0, 0.7], [0.3, 0.7], [0.1, 0.5]] as const).entries()) {
    plate(g, { x: x + from * icon, y: y - size * 0.34 + row * size * 0.25, w: long * icon, h: size * 0.17 }, 2, colors.files[row] ?? colors.agent);
  }
  write(g, scene, files, x + icon + size * 0.45, y + 1, style);
  const [added, removed] = lines.split(" ") as [string, string | undefined];
  write(g, scene, added, x + w - measure(g, scene, lines, style), y + 1, { ...style, color: colors.good });
  if (removed) write(g, scene, removed, x + w, y + 1, { ...style, color: colors.bad, align: "right" });
  g.restore();
}

/** How loud the whole song is at a place, from the clips that are there. */
function together(song: Song, place: number): number {
  let sum = 0;
  for (const clip of song.clips) if (place >= clip.from && place <= clip.to) sum += song.loud(clip, place) ** 2;
  return Math.min(0.96, 0.06 + 0.8 * Math.sqrt(sum));
}

/** From the top: the view is wide enough for the whole song, which plays once more, with its waveform around the numbers. */
export const fromTheTop = defineAnimation<"end">({
  id: "mixdown/from-the-top",
  handles: "end",
  draw(g, shot) {
    const { p, data, scene, theme } = shot;
    const { colors } = theme;
    const song = songOf(scene);
    if (song) {
      const window = song.display(scene.t);
      const y = window.y + window.h - 54;
      const [from, to] = [window.x + 26, window.x + window.w - 26];
      const grown = easeOut(part(p, 0.1, 0.4));
      const played = part(p, PLAYED[0], PLAYED[1]);
      const x = (at: number) => from + (at / song.length) * (to - from);
      const tone = data.ok ? colors.agent : colors.bad;
      // The numbers have a place of their own in the middle of it.
      const numbers = place(g, shot);
      const open = easeInOut(part(p, 0.26, 0.4));
      const clear = (at: number) => 1 - open * (1 - Math.min(1, Math.max(0, Math.abs(x(at) - numbers.x - numbers.w / 2) - numbers.w / 2 - 20) / 90));
      for (const [start, end, color] of [[played, 1, fade(colors.mutedOnPanel, 0.3)], [0, played, mix(colors.panel, tone, 0.75)]] as const) {
        traceWave(g, x, start * song.length, end * song.length, y, 36 * grown, (at) => together(song, at) * clear(at));
        g.fillStyle = color;
        g.fill();
      }
      const now = x(played * song.length);
      if (played > 0 && played < 1) plate(g, { x: now - 1.5, y: y - 42, w: 3, h: 84 }, 1.5, fade(colors.agent, clear(played * song.length)));
    }
    totals(g, shot);
  },
});

/** The song is pressed: its tracks wind up into the grooves of a record, a ring for every file, and it is played. */
export const pressing = defineAnimation<"end">({
  id: "mixdown/pressing",
  handles: "end",
  draw(g, shot) {
    const { data, p, scene, theme, frame } = shot;
    const { colors } = theme;
    const { metal, dark, cream } = paint(scene);
    const song = songOf(scene);
    const { t } = scene;
    const tape = tapeOf(scene);
    const wound = easeInOut(part(p, REWOUND, 0.52));
    const size = Math.min(tape.h * 0.53, tape.w * 0.42);
    const center = { x: frame.width / 2, y: tape.y - 10 + tape.h / 2 };
    const shown = part(wound, 0, 0.5);
    g.fillStyle = fade(colors.panel, 0.86 * shown);
    g.fillRect(0, 0, frame.width, song?.desk.deck ?? frame.height);
    const turn = -Math.PI / 2 - 1.9 * part(p, 0.4, 1);
    if (shown > 0) {
      disc(g, center, size * (0.9 + 0.1 * shown), fade(mix(colors.panel, dark, 0.5), shown));
      for (let ring = 0; ring < 22; ring++) {
        g.beginPath();
        g.arc(center.x, center.y, size * (0.34 + (0.64 * ring) / 22), 0, Math.PI * 2);
        g.lineWidth = 1;
        g.strokeStyle = fade(metal, 0.3 * shown);
        g.stroke();
      }
    }
    // Tracks with something on them share the grooves, the first one at the rim.
    const order = song ? song.folders.flatMap(({ tracks }) => tracks).filter(({ path }) => song.on(path).length > 0) : [];
    const groove = (size * 0.62) / Math.max(5, order.length);
    const wind = (from: Point, path: string, along: number): Point => {
      const ring = size * 0.96 - (order.findIndex((file) => file.path === path) + 0.5) * groove;
      const angle = turn + along * Math.PI * 1.94;
      const to = { x: center.x + Math.cos(angle) * ring, y: center.y + Math.sin(angle) * ring };
      return { x: from.x + (to.x - from.x) * wound, y: from.y + (to.y - from.y) * wound };
    };
    if (song && wound > 0) {
      for (const clip of song.clips) {
        const file = scene.file(clip.path);
        if (!file) continue;
        const lane = song.lane(clip.path, t);
        const [a, b] = [clip.from / song.length, Math.min(1, clip.to / song.length)];
        const steps = Math.max(3, Math.ceil((b - a) * 70));
        const points = Array.from({ length: steps + 1 }, (_, step) => {
          const along = a + ((b - a) * step) / steps;
          return wind({ x: song.x(along * song.length, t), y: lane.y + lane.h / 2 }, clip.path, along);
        });
        const wide = (lane.h * 0.8 + (groove * 0.8 - lane.h * 0.8) * wound) * (clip.kind === "listen" ? 0.5 : 1);
        g.beginPath();
        for (const [index, { x, y }] of points.entries()) index === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
        g.lineCap = "butt";
        g.lineJoin = "round";
        g.lineWidth = Math.max(2, wide);
        g.strokeStyle = fade(ownColor(scene, file.group), (clip.kind === "listen" ? 0.6 : 1) * part(wound, 0, 0.12));
        g.stroke();
      }
      for (const mark of song.marks) {
        if (mark.kind !== "fail" && mark.kind !== "pass" && mark.kind !== "commit") continue;
        const angle = turn + (mark.place / song.length) * Math.PI * 1.94;
        const on = (far: number) => ({ x: center.x + Math.cos(angle) * far, y: center.y + Math.sin(angle) * far });
        const ink = mark.kind === "fail" ? colors.bad : mark.kind === "pass" ? colors.good : colors.agent;
        line(g, [on(size * 0.35), on(size * 0.35 + size * 0.62 * part(wound, 0.6, 1))], 2, fade(ink, 0.55 * part(wound, 0.6, 0.8)));
      }
    }
    if (shown > 0) {
      const label = size * 0.29;
      disc(g, center, label * shown, fade(mix(data.ok ? colors.agent : colors.bad, colors.panel, 0.1), shown));
      const groups = [...new Set(order.map(({ group }) => group))].slice(0, 8);
      for (const [index, group] of groups.entries()) {
        g.beginPath();
        g.arc(center.x, center.y, label * 0.66 * shown, turn + (index / groups.length) * Math.PI * 2, turn + ((index + 1) / groups.length) * Math.PI * 2);
        g.lineWidth = label * 0.2;
        g.strokeStyle = fade(ownColor(scene, group), shown);
        g.stroke();
      }
      disc(g, center, label * 0.13, fade(dark, shown));
    }
    // The arm comes over when the record is there, and moves inwards as it plays.
    const over = easeOut(part(p, 0.46, 0.6));
    if (over > 0) {
      const base = { x: center.x + size * 1.22, y: center.y - size * 0.72 };
      const far = size * (0.93 - 0.3 * part(p, 0.6, 1));
      const needle = { x: center.x + Math.cos(0.12) * far, y: center.y + Math.sin(0.12) * far };
      const rest = { x: base.x + 20, y: base.y + size * 1.25 };
      const tip = { x: rest.x + (needle.x - rest.x) * over, y: rest.y + (needle.y - rest.y) * over };
      const elbow = { x: base.x + (tip.x - base.x) * 0.35 + 26, y: base.y + (tip.y - base.y) * 0.72 };
      g.save();
      g.globalAlpha *= over;
      line(g, [base, elbow, tip], 9, fade(dark, 0.9));
      line(g, [base, elbow, tip], 5, mix(metal, cream, 0.6));
      disc(g, base, 26, mix(dark, metal, 0.6));
      disc(g, base, 13, mix(metal, cream, 0.4));
      g.translate(tip.x, tip.y);
      g.rotate(Math.atan2(tip.y - elbow.y, tip.x - elbow.x));
      plate(g, { x: -18, y: -9, w: 32, h: 18 }, 4, colors.agent);
      g.restore();
    }
    totals(g, shot);
  },
});
