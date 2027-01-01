import { besideFile, clamp, diff, easeBack, easeInOut, easeOut, fade, measure, mix, panel, part, safeArea, safeBottom, shortName, tag, write, type AgentState, type Box, type Brush, type FileState, type Point, type Scene, type Shot } from "@atogaki/stage";
import { boardOf } from "./desk.js";
import { disc, line, paint, plate } from "./hardware.js";
import { Song } from "./song.js";

/** What the animations of this pack have in common: where things are, the window in the deck, and the place for code. */

/** `easeBack` for sizes: rounding can put its start a hair below zero, which no circle can have. */
export const pop = (k: number): number => Math.max(0, easeBack(k));

/**
 * How much is left of a picture after its step. It is gone in half the time
 * there is, as the next one often comes up in the same place.
 */
export const left = (out: number): number => clamp(1 - 2 * out);

/** The song, if this film happens in this pack's world. Animations can also join the worlds of other packs, which have none. */
export const songOf = (scene: Scene): Song | undefined => (scene.course instanceof Song ? scene.course : undefined);

/** The color of a file's folder. */
export const ownColor = ({ theme }: Scene, group: number): string => theme.colors.files[group % theme.colors.files.length] as string;

export const changes = ({ added, removed }: { added: number; removed: number }): string =>
  `+${Math.ceil(added).toLocaleString("en-US")}${removed ? ` −${Math.ceil(removed).toLocaleString("en-US")}` : ""}`;

export const summary = (path: string, change: { added: number; removed: number }): string => `${shortName(path)}  ${changes(change)}`;

export const isCheck = (kind: string): boolean => ["test", "build", "lint"].includes(kind);

/** The part of the frame that the tape takes up. In another world it is the frame without its edges. */
export function tapeOf(scene: Scene): Box {
  const { width } = scene.frame;
  const song = songOf(scene);
  if (!song) return { x: 60, y: scene.inset + 60, w: width - 120, h: safeBottom(scene.frame, 0) - scene.inset - 220 };
  const { top, bottom } = song.area(scene.t);
  return { x: song.desk.names, y: top, w: width - song.desk.names, h: bottom - top };
}

/** The track of a file, without the column of names, or the file itself in another world. */
export function trackOf(scene: Scene, file: FileState): Box {
  const song = songOf(scene);
  if (!song) return file.view;
  const { y, h } = song.lane(file.path, scene.t);
  return { x: song.desk.names, y, w: scene.frame.width - song.desk.names, h };
}

/** Where an agent's work goes on the tape. */
export const headOf = (scene: Scene, agent: AgentState): Point => ({ x: songOf(scene)?.headX(scene.t) ?? agent.x, y: agent.y });

/** What tells an animation that is not about an edit where it may draw. */
type Moment = Pick<Shot, "scene" | "age" | "seconds">;

/** Whether an edit of somebody else is in the frame at some point of a step. Its code then takes the empty tape. */
export function shared({ scene, age, seconds }: Moment): boolean {
  const from = scene.t - age;
  return scene.steps.some(({ step, start, end }) => step.action === "edit" && start < from + seconds - 0.05 && end > from + 0.05);
}

/** Where the playhead was when a step began, for what must not change its mind halfway. */
const began = ({ scene, age }: Moment, head: number): number => songOf(scene)?.headX(Math.max(0, scene.t - age)) ?? head;

/** Whether the lower half of a square frame stays free for the whole of a step, as it does between two edits. */
export function below(shot: Moment): boolean {
  const song = songOf(shot.scene);
  const from = shot.scene.t - shot.age;
  return song !== undefined && !shared(shot) && [0.02, shot.seconds / 2, shot.seconds].every((after) => song.raised(from + after) > 0.9);
}

/**
 * The room for a picture: the tape that is still empty, next to the playhead.
 * While somebody else's code is there, it is the tape on the other side. A
 * square frame has hardly any that is empty, so there it is the lower half if
 * that is free, and most of the tape if it is not.
 */
export function ahead(shot: Moment): Box {
  const { scene } = shot;
  const tape = tapeOf(scene);
  const song = songOf(scene);
  if (below(shot)) return boardOf(scene.frame, scene.inset);
  if (!song?.desk.wide) return { x: tape.x + 24, y: tape.y, w: Math.min(tape.x + tape.w - 24, scene.frame.safe.x + scene.frame.safe.w) - tape.x - 24, h: tape.h };
  // In the beginning the playhead is still on its way, and the room begins where it will be.
  const from = Math.min(song.desk.rest, song.headX(scene.t - shot.age + shot.seconds)) + 66;
  const before = began(shot, 0) - 60 - tape.x - 20;
  if (shared(shot) && before > 420) return { x: tape.x + 20, y: tape.y, w: before, h: tape.h };
  return { x: from, y: tape.y, w: scene.frame.width - 36 - from, h: tape.h };
}

/** On which side of the playhead there is room for something, 1 for right and −1 for left. */
export function sideOf(shot: Moment, head: Point): 1 | -1 {
  const { scene } = shot;
  const song = songOf(scene);
  const tape = tapeOf(scene);
  if (song?.desk.wide) return ahead(shot).x < tape.x + 21 ? -1 : 1;
  return began(shot, head.x) > tape.x + tape.w * 0.46 ? -1 : 1;
}

/** Turns everything down but some of the tracks. `on` tells how much each of them is lit, from 0 to 1. */
export function solos(g: Brush, scene: Scene, files: { file: FileState; on: number }[], alpha: number): void {
  const song = songOf(scene);
  if (!song) return;
  const { top, bottom } = song.area(scene.t);
  const open = files.map(({ file, on }) => ({ ...song.lane(file.path, scene.t), on })).sort((a, b) => a.y - b.y);
  const shade = (from: number, to: number, strength: number) => {
    if (to - from < 0.5 || strength <= 0) return;
    g.fillStyle = fade(scene.theme.colors.panel, 0.62 * alpha * strength);
    g.fillRect(0, from, scene.frame.width, to - from);
  };
  let y = top;
  for (const lane of open) {
    shade(y, lane.y, 1);
    shade(Math.max(y, lane.y), lane.y + lane.h, 1 - lane.on);
    y = Math.max(y, lane.y + lane.h);
  }
  shade(y, bottom, 1);
}

/** What the window in the deck is to show. */
export interface Words {
  text: string;
  /** Share of the text that is there already. */
  typed?: number;
  /** Draws the sign in front of it, in a square of this size. */
  sign?: (at: Point, size: number) => void;
  color?: string;
  lines?: { text: string; color: string }[];
  /** A few words at the right, such as a count. */
  aside?: { text: string; color: string };
  alpha: number;
}

/** Cuts a text to the room there is for it. */
export const crop = (text: string, room: number): string => (text.length <= room ? text : `${text.slice(0, Math.max(1, room - 1))}…`);

/**
 * Shows a text in the window of the deck. That is where every command,
 * search, and commit is, so that nobody has to look for them. The window
 * opens upwards when there is more to show, and the song goes on behind it.
 */
export function readout(g: Brush, scene: Scene, { text, typed = 1, sign, color, lines = [], aside, alpha }: Words): Box {
  const { colors } = scene.theme;
  const song = songOf(scene);
  const { width, height } = scene.frame;
  const wide = width > height;
  const base = song?.display(scene.t) ?? (width < height ? { ...safeArea(scene.frame), y: safeBottom(scene.frame, 150), h: 110 } : { x: width * (wide ? 0.2 : 0.05), y: height - 150, w: width * (wide ? 0.6 : 0.9), h: 110 });
  const size = wide ? 30 : 25;
  const small = wide ? 24 : 22;
  const more = Math.max(0, lines.length * small * 1.45 + size * 1.5 + 30 - base.h);
  const box = { ...base, y: base.y - more, h: base.h + more };
  g.save();
  g.globalAlpha *= clamp(alpha);
  if (more > 0 || !song) {
    const { deck, metal, dark } = paint(scene);
    plate(g, { x: box.x - 4, y: box.y - 4, w: box.w + 8, h: box.h + 8 }, 14, mix(deck, metal, 0.3));
    plate(g, { x: box.x - 2, y: box.y - 2, w: box.w + 4, h: box.h + 4 }, 12, dark);
  }
  plate(g, box, 10, colors.panel);
  const tall = size * 1.3 + lines.length * small * 1.45;
  const first = box.y + (box.h - tall) / 2 + size * 0.68;
  const left = box.x + 28;
  const indent = sign ? size * 1.5 : 0;
  sign?.({ x: left + size * 0.45, y: first }, size);
  const beside = aside ? measure(g, scene, aside.text, { size, weight: 800, color: aside.color }) + size : 0;
  const shown = crop(text, Math.floor((box.w - 56 - indent - beside) / (size * 0.602)));
  const letters = Math.round(clamp(typed) * shown.length);
  write(g, scene, shown.slice(0, letters), left + indent, first, { size, color: color ?? colors.onPanel });
  if (typed < 1) plate(g, { x: left + indent + letters * size * 0.6 + 3, y: first - size * 0.56, w: size * 0.5, h: size * 1.08 }, 2, colors.agent);
  if (aside) write(g, scene, aside.text, box.x + box.w - 28, first, { size, weight: 800, color: aside.color, align: "right" });
  for (const [index, item] of lines.entries()) write(g, scene, crop(item.text, Math.floor((box.w - 56 - indent) / (small * 0.602))), left + indent, first + size * 0.72 + (index + 0.62) * small * 1.45, { size: small, color: item.color, line: index + 1 });
  g.restore();
  return box;
}

/** A command in the window of the deck: a triangle while it runs, and then a lamp in the color of how it went, with what it said. */
export function command(g: Brush, { data, p, out, scene, theme }: Pick<Shot<"run">, "data" | "p" | "out" | "scene" | "theme">): Box {
  const { colors } = theme;
  const known = part(p, 0.42, 0.46);
  const color = data.ok ? colors.good : colors.bad;
  const said = data.output.length > 0 ? data.output : data.ok || data.exit === null ? [] : [String(data.exit)];
  return readout(g, scene, {
    text: data.command, typed: part(p, 0, 0.3), alpha: 1 - 2.5 * out,
    lines: p > 0.42 ? said.map((text) => ({ text, color })) : [],
    sign: ({ x, y }, size) => {
      const ink = mix(colors.agent, color, known);
      if (known > 0.5) return plate(g, { x: x - size * 0.3, y: y - size * 0.3, w: size * 0.6, h: size * 0.6 }, size * (data.ok ? 0.3 : 0.06), ink);
      g.beginPath();
      g.moveTo(x - size * 0.26, y - size * 0.36);
      g.lineTo(x + size * 0.38, y);
      g.lineTo(x - size * 0.26, y + size * 0.36);
      g.closePath();
      g.fillStyle = ink;
      g.fill();
    },
  });
}

/** Names something at a place, without leaving the frame. */
export function label(g: Brush, scene: Scene, text: string, at: Point, alpha: number, options: { size?: number; color?: string; anchor?: "bottom" | "top" | "center" } = {}): void {
  if (alpha > 0) tag(g, scene, text, at, { size: 24, ...options, alpha });
}

/** What `bench` has worked out for an edit. */
export interface Bench {
  /** The room for what an animation shows, or null when there is none. */
  picture: Box | null;
  /** How far all of it has come up, and then faded out, from 0 to 1. */
  show: number;
  /** How much of the code is there. */
  typed: number;
}

/**
 * The place where an edit is worked on: the code, and above it a picture of
 * the same width, as the code is what the picture is about. Both keep to the
 * tape that is still empty, at the height of the track, and a cable runs there
 * from the handle of the agent.
 *
 * @param tallest height of the picture. Without code it gets more, and in a square frame less.
 * @param most largest size of the code.
 */
export function bench(g: Brush, shot: Shot<"edit">, tallest: number, most = 32): Bench {
  const { visits, data, p, out, age, scene, theme, agent, frame } = shot;
  const file = visits[0]?.file;
  const show = easeOut(p / 0.1) * left(out);
  const typed = (p - 0.1) / 0.68;
  if (!file || show <= 0) return { picture: null, show: 0, typed };
  const song = songOf(scene);
  const wide = frame.width > frame.height;
  const high = wide ? tallest : tallest * 0.7;
  const board = scene.board ?? (frame.width < frame.height ? { ...safeArea(frame), y: frame.safe.y + frame.safe.h * 0.52, h: frame.safe.h * 0.4 } : { x: wide ? frame.width * 0.56 : 36, y: wide ? 120 : frame.height * 0.52, w: wide ? frame.width * 0.41 : frame.width - 72, h: frame.height * (wide ? 0.7 : 0.4) });
  const hasCode = !scene.abstract && data.lines.length > 0;
  const gap = 12;
  // Two edits at a time leave a square frame no room for more than their code.
  const pictured = !hasCode || board.h > high + 190;
  const within = { ...scene, board: { ...board, h: board.h - (pictured ? high + gap : 0) } };
  const plain = summary(file.path, data);
  const least = Math.min(board.w, 640);
  // The panel is as wide as its longest line. Spaces behind the title make a short one as wide as the picture.
  const first = hasCode ? panel(within, data.lines, { title: plain, most }).size : most;
  const title = plain.padEnd(Math.floor((least / first - 2.6) / 0.6));
  const style = { title, most };
  const size = hasCode ? panel(within, data.lines, style) : { w: Math.min(board.w, wide ? 760 : board.w), h: 0 };
  const w = pictured && !hasCode ? size.w : Math.max(size.w, least);
  const tall = hasCode ? high : Math.min(board.h - 60, wide ? 400 : 300);
  // Without code, the name of the file goes below the picture.
  const all = hasCode ? size.h + (pictured ? high + gap : 0) : tall + 58;
  // Goes by where the track will have come to, so that nothing moves while the code is read.
  const settled = song ? song.lane(file.path, scene.t - age + Math.min(0.5, shot.seconds * 0.4)) : file.view;
  const y = wide ? clamp(settled.y + settled.h / 2 - Math.min(tall * 0.5, high), board.y, Math.max(board.y, board.y + board.h - all)) : board.y + Math.max(0, board.h - all) * 0.3;
  const x = song || !wide ? (wide ? board.x : board.x + (board.w - w) / 2) : besideFile({ ...scene, inset: scene.inset }, file, { w, h: all }).x;
  const picture = pictured ? { x, y, w, h: tall } : null;
  if (song) {
    const from = headOf(scene, agent);
    const own = mix(theme.colors.agent, ownColor(scene, file.group), 0.35);
    const reach = easeInOut(part(p, 0, 0.12));
    const cable = (points: Point[], end: Point) => {
      line(g, points, 2.5, fade(own, 0.75 * show));
      disc(g, end, 5 * reach, fade(own, show));
    };
    if (wide) {
      const level = clamp(from.y, y + 16, y + (hasCode ? all : tall) - 16);
      const end = { x: from.x + 24 + (x - from.x - 24) * reach, y: from.y + (level - from.y) * reach };
      cable([{ x: from.x + 24, y: from.y }, { x: x - 30, y: from.y }, { x: x - 30, y: level }].filter((point) => point.x <= end.x + 0.1).concat(end), end);
    } else {
      const { bottom } = song.area(scene.t);
      const end = { x: clamp(from.x, x + 24, x + w - 24), y: bottom + (y - bottom) * reach };
      const bend = (bottom + y) / 2;
      if (y > bottom) cable([{ x: from.x, y: bottom }, { x: from.x, y: Math.min(bend, end.y) }, ...(end.y > bend ? [{ x: end.x, y: bend }, end] : [])], end.y > bend ? end : { x: from.x, y: end.y });
    }
  }
  if (hasCode) {
    const at = { x: x + (w - size.w) * (wide ? 0 : 0.5), y: y + (pictured ? high + gap : 0) };
    // In a square frame the panel lets through what is behind it, which would be in the way of reading.
    plate(g, { ...at, w: size.w, h: size.h }, 10, fade(theme.colors.panel, 0.9 * show));
    diff(g, within, data.lines, at, typed, { ...style, alpha: show });
  } else if (picture) label(g, scene, plain, { x: x + w / 2, y: y + tall + 12 }, show * part(p, 0.05, 0.15), { anchor: "top", size: 26 });
  return { picture, show, typed };
}

