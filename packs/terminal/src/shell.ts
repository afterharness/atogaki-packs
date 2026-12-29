import { clamp, crewEntry, crewLines, crewNames, crewSign, crewTrack, deedColor, deedText, easeOut, part, write, type Box, type Brush, type Crew, type Scene } from "@atogaki/stage";
import { crop, fill, shades, sign, type Sign } from "./ui.js";

interface Line {
  /** When it appears, in seconds. */
  at: number;
  text: string;
  color: string;
  /** Sign in front. Lines without one are output. */
  sign?: Sign;
  signColor?: string;
  /** Share of the text that has been typed. */
  typed?: number;
  /** Verdict at the end of the line. */
  verdict?: "check" | "cross" | undefined;
}

/** Share of a command's time after which its result is known. */
const DONE = 0.45;

/** Everything the shell has printed until now. */
function printed(scene: Scene): Line[] {
  const { colors } = scene.theme;
  const lines: Line[] = [];
  let free = 0;
  for (const { step, start, end } of scene.steps) {
    if (start > scene.t) continue;
    const p = part(scene.t, start, end);
    const done = p >= DONE;
    const known = start + (end - start) * DONE;
    if (step.action === "run") {
      const { command, ok, output, exit } = step.data;
      const color = ok ? colors.good : colors.bad;
      lines.push({ at: start, text: command, color: colors.onPanel, sign: "prompt", signColor: done ? color : colors.agent, typed: part(p, 0, 0.28), verdict: done ? (ok ? "check" : "cross") : undefined });
      const said = output.length > 0 ? output : ok || exit === null ? [] : [`exit ${exit}`];
      if (done) lines.push(...said.map((text) => ({ at: known, text, color })));
    } else if (step.action === "commit") {
      lines.push({ at: start, text: `git commit -m "${step.data.subject}"`, color: colors.onPanel, sign: "prompt", signColor: done ? colors.good : colors.agent, typed: part(p, 0, 0.35), verdict: done ? "check" : undefined });
    } else if (step.action === "web") {
      const { method, host, status } = step.data;
      lines.push({ at: start, text: `${method} ${host}${done && status !== null ? `  ${status}` : ""}`, color: colors.look, sign: "out", signColor: colors.look });
    } else continue;
    free = Math.max(free, end);
  }
  if (scene.t >= free) lines.push({ at: free, text: "", color: colors.onPanel, sign: "prompt", signColor: colors.agent, typed: 0 });
  return lines;
}

/** The shell: every command so far, scrolling up as new ones arrive. */
export function shell(g: Brush, scene: Scene, pane: Box): void {
  const { colors } = scene.theme;
  const size = 22 + 4 * part(pane.w, 850, 1400);
  const row = size * 1.55;
  const inner = { x: pane.x + 24, y: pane.y + 14, w: pane.w - 48, h: pane.h - 22 };
  const lines = printed(scene);
  const heights = lines.map((line) => row * easeOut((scene.t - line.at) / 0.14));
  const total = heights.reduce((sum, height) => sum + height, 0);
  let y = inner.y + Math.min(0, inner.h - total);
  g.save();
  g.beginPath();
  g.rect(pane.x, pane.y + 4, pane.w, pane.h - 4);
  g.clip();
  for (const [index, line] of lines.entries()) {
    const middle = y + row / 2;
    y += heights[index] as number;
    if (middle < pane.y - row) continue;
    const x = inner.x + size * 1.3;
    if (line.sign) sign(g, line.sign, inner.x + size * 0.4, middle, size * 0.62, line.signColor ?? line.color);
    const room = Math.floor((inner.w - size * 3) / (size * 0.6));
    const full = crop(line.text, room);
    const text = full.slice(0, Math.round(clamp(line.typed ?? 1) * full.length));
    write(g, scene, text, x, middle, { size, color: line.color });
    const after = x + text.length * size * 0.6;
    if (line.verdict) sign(g, line.verdict, after + size, middle, size * 0.75, line.verdict === "check" ? colors.good : colors.bad);
    if (line.typed !== undefined && line.typed < 1) {
      g.globalAlpha = line.text || scene.t % 1 < 0.55 ? 1 : 0.2;
      fill(g, { x: after + 2, y: middle - size * 0.6, w: size * 0.6, h: size * 1.2 }, colors.agent);
      g.globalAlpha = 1;
    }
  }
  g.restore();
}

/**
 * The pane that lists all subagents, like a process monitor: who is at work,
 * on what, and how many lines each has changed. A small team gets two lines
 * and a track for each. A large one gets a line each, so that nobody is left out.
 */
export function monitor(g: Brush, scene: Scene, crew: Crew, pane: Box): void {
  const { colors } = scene.theme;
  const tone = shades(scene.theme);
  const { members } = crew;
  const inner = { x: pane.x + 14, y: pane.y + 8, w: pane.w - 28, h: pane.h - 16 };
  const row = inner.h / members.length;
  const tall = row >= 60;
  const size = 22;
  const char = size * 0.6;
  fill(g, pane, tone.side);
  const wide = pane.w > 700;
  const most = tall ? Math.floor((inner.w - size * 2.6) / char) : wide ? 20 : 17;
  const names = crewNames(members.map(({ name }) => name), most);
  const column = Math.max(...names.map((name) => name.length)) * char;
  for (const [index, member] of members.entries()) {
    const y = inner.y + index * row;
    const middle = y + row / 2;
    g.save();
    g.globalAlpha *= clamp(member.presence);
    fill(g, { x: pane.x, y: y + 3, w: 5, h: row - 6 }, member.color);
    if (index > 0) fill(g, { x: inner.x, y, w: inner.w, h: 1.5 }, tone.bar);
    if (tall) crewEntry(g, scene, crew, member, names[index] as string, { ...inner, y, h: row });
    else {
      const left = inner.x + size * 1.6;
      const lines = crewLines(member);
      crewSign(g, scene, member, inner.x + size * 0.7, middle, size * 0.85);
      write(g, scene, names[index] as string, left, middle - 2, { size, color: colors.onPanel, weight: 800 });
      if (lines) write(g, scene, lines, inner.x + inner.w, middle - 2, { size, color: colors.good, align: "right" });
      const from = left + column + size;
      const room = Math.floor((inner.x + inner.w - from - lines.length * char - size) / char);
      if (member.now && room > 3) write(g, scene, crop(deedText(member.now), room), from, middle - 2, { size, color: member.done > 0.5 ? colors.mutedOnPanel : deedColor(scene.theme, member.now.action, member.now.ok), alpha: 0.35 + 0.65 * easeOut(member.now.age / 0.15) });
      crewTrack(g, scene, crew, member, { x: left, y: y + row - 6, w: inner.x + inner.w - left, h: 3 });
    }
    g.restore();
  }
}
