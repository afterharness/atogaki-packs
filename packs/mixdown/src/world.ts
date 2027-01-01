import { clamp, contrast, crewCells, crewLines, crewNames, deedColor, deedText, easeOut, fade, measure, mix, part, safeArea, write, type AgentState, type Box, type Brush, type Crew, type CrewMember, type Frame, type Scene, type World } from "@atogaki/stage";
import { deck, keys } from "./deck.js";
import { boardOf } from "./desk.js";
import { cap, paint, plate } from "./hardware.js";
import { songOf } from "./kit.js";
import { Song } from "./song.js";
import { bands, clips, grid, names, playhead, ruler } from "./tracks.js";

/** Height of a strip in the overview of a team, and how many of them are side by side. */
const STRIP = 70;
const columnsOf = ({ width, height }: Frame, count: number): number => (width > height ? (count <= 5 ? count : Math.ceil(count / 2)) : count === 4 || width < height ? Math.min(2, count) : Math.min(3, count));
const roomOf = (frame: Frame, count: number): number => frame.safe.y + 20 + Math.ceil(count / columnsOf(frame, count)) * (STRIP + 10);

/** What one helper is doing: its cap, which slides along with its work, its name, and the clips it has recorded. */
function strip(g: Brush, scene: Scene, crew: Crew, member: CrewMember, name: string, box: Box): void {
  const { colors } = scene.theme;
  const { metal, dark, deck: body } = paint(scene);
  const size = 20;
  plate(g, box, 8, mix(body, member.color, 0.1));
  const track = { x: box.x + 15, y: box.y + 9, w: 4, h: box.h - 18 };
  plate(g, track, 2, dark);
  const k = member.now ? (member.done > 0.5 ? 1 : 0.15 + 0.7 * easeOut(member.now.p)) : 0;
  cap(g, scene, { x: track.x + 2, y: track.y + track.h - 5 - (track.h - 10) * k }, mix(member.color, metal, 0.5 * member.done), 0.46);
  const left = box.x + 36;
  const right = box.x + box.w - 12;
  write(g, scene, name, left, box.y + 19, { size, weight: 800, color: colors.onPanel });
  const lines = crewLines(member);
  const wide = lines ? measure(g, scene, lines, { size, color: colors.good }) + size : 0;
  if (lines) write(g, scene, lines, right, box.y + 42, { size, color: colors.good, align: "right" });
  if (member.now) {
    const room = Math.max(1, Math.floor((right - left - wide) / (size * 0.602)));
    const text = deedText(member.now);
    write(g, scene, text.length <= room ? text : `${text.slice(0, Math.max(1, room - 1))}…`, left, box.y + 42, { size, color: member.done > 0.5 ? colors.mutedOnPanel : deedColor(scene.theme, member.now.action, member.now.ok), alpha: 0.35 + 0.65 * easeOut(member.now.age / 0.15) });
  }
  const at = (t: number) => left + (right - left) * part(t, crew.start, crew.end);
  plate(g, { x: left, y: box.y + 57, w: right - left, h: 5 }, 2.5, fade(dark, 0.8));
  for (const { start, end, action, ok } of member.past) plate(g, { x: at(start), y: box.y + 57, w: Math.max(3, at(end) - at(start) - 1.5), h: 5 }, 2.5, deedColor(scene.theme, action, ok));
}

/** The overview of a team: a strip of the mixer for everyone. */
function team(g: Brush, scene: Scene, crew: Crew): void {
  const { frame } = scene;
  const count = crew.members.length;
  const columns = columnsOf(frame, count);
  const rows = Math.ceil(count / columns);
  const high = rows * STRIP + (rows - 1) * 10;
  const cells = crewCells({ ...safeArea(frame, 24), y: frame.safe.y + 18 - (1 - crew.presence) * (frame.safe.y + high + 40), h: high }, count, columns, 10);
  const short = crewNames(crew.members.map(({ name }) => name), Math.floor(((cells[0] as Box).w - 48) / (20 * 0.602)));
  for (const [index, member] of crew.members.entries()) {
    g.save();
    g.globalAlpha *= clamp(member.presence);
    strip(g, scene, crew, member, short[index] as string, cells[index] as Box);
    g.restore();
  }
}

/** An agent: the cap on the playhead. Helpers have smaller ones in their own colors. */
function handle(g: Brush, agent: AgentState, scene: Scene): void {
  const { colors } = scene.theme;
  const main = agent.id === "main";
  const color = main ? colors.agent : (agent.color ?? colors.look);
  cap(g, scene, agent, main && contrast(color, scene.scenery.sky) < 1.5 ? colors.panel : color, (main ? 1 : 0.8) * agent.presence);
}

/**
 * The world of this pack: a tape machine with a track for every file. What
 * the agents do is recorded while the tape runs, and the picture that is
 * there in the end is the session itself.
 */
export const world: World = {
  // The course has the places, as they change with the tracks in use.
  layout: (files) => files.map(() => ({ x: 0, y: 0, w: 100, h: 40 })),
  box: (place) => place,
  course: (plan) => new Song(plan, (count) => roomOf(plan.frame, count)),
  board: boardOf,
  zoom: { near: 1, far: 1 },
  backdrop(g, scene) {
    g.fillStyle = scene.scenery.sky;
    g.fillRect(0, 0, scene.frame.width, scene.frame.height);
  },
  ground(g, scene) {
    const song = songOf(scene);
    if (!song) return;
    grid(g, scene, song);
    bands(g, scene, song);
  },
  files(g, scene) {
    const song = songOf(scene);
    if (!song) return;
    clips(g, scene, song);
    ruler(g, scene, song);
    playhead(g, scene, song);
    names(g, scene, song);
    keys(g, scene, song);
    deck(g, scene, song);
  },
  agent: handle,
  crew: { room: roomOf, draw: team },
};
