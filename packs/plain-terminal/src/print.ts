import { clamp, crewLines, easeInOut, easeOut, fade, mix, part, streamLines, write, type Brush, type FileState, type Point, type Scene } from "@atogaki/stage";
import { change, CHAR, count, crop, shades, type Step } from "./grid.js";
import { starting } from "./jobs.js";
import { block as fileSign, rule, sign, type Sign } from "./signs.js";
import { said, sums, tally, TIMES, typed, type Block, type Entry, type Transcript } from "./transcript.js";

/** What every painter needs: where to draw, what is known, and the shades to draw with. */
interface Pen {
  g: Brush;
  scene: Scene;
  script: Transcript;
  tone: ReturnType<typeof shades>;
  /** How present the block is: 1 while it is at work, less once it is over. */
  ink: number;
}

/** How clearly a block stays readable when it is over. */
const PAST = 0.5;

/**
 * A line from the end of a text to where its answer will be. It runs across
 * while the answer is on its way, and nearly fades away once it is there.
 */
function wait({ g, script, tone }: Pen, from: number, to: number, y: number, k: number, alpha: number): void {
  const { size } = script.grid;
  const [left, right] = [from + size * CHAR, to - size * CHAR];
  if (k <= 0 || right - left < size) return;
  const thick = 2;
  rule(g, left, left + (right - left) * easeInOut(k), y, thick, fade(tone.text, (0.13 + 0.3 * (1 - part(k, 0.8, 1))) * alpha));
}

/** An answer at the right edge. Returns where it begins. */
function answer({ g, scene, script }: Pen, text: string, right: number, y: number, color: string, alpha: number, line = 0): number {
  const { size } = script.grid;
  if (text) write(g, scene, text, right, y, { size, color, align: "right", alpha, line });
  return right - text.length * size * CHAR;
}

/** A change as an answer: what was added in one color, what was removed in the other. */
function numbers(pen: Pen, added: number, removed: number, right: number, y: number, alpha: number): number {
  const { good, bad } = pen.scene.theme.colors;
  const [plus, minus] = [change(added, 0), change(0, removed)];
  const middle = minus ? answer(pen, minus, right, y, bad, alpha) - (plus ? pen.script.grid.size * CHAR : 0) : right;
  return plus ? answer(pen, plus, middle, y, good, alpha) : middle;
}

/**
 * The name of a file, with its folder in a quieter shade. While a failed
 * check points at the file, its latest line says so.
 *
 * @param shown how many of its letters are there.
 */
function name({ g, scene, script, tone, ink }: Pen, entry: Entry, file: FileState | undefined, y: number, shown: number, line: number): void {
  const { size, sign: margin } = script.grid;
  const latest = script.latest(entry.path, scene.t)?.entry === entry;
  const bad = latest ? (file?.bad ?? 0) : 0;
  const warm = latest && file ? file.heat : 0;
  const alpha = Math.max(ink, 0.9 * bad, PAST + (1 - PAST) * warm);
  const text = entry.text.slice(0, Math.round(shown * entry.text.length));
  const cut = Math.min(text.length, entry.text.lastIndexOf("/") + 1);
  const { bad: red } = scene.theme.colors;
  if (cut > 0) write(g, scene, text.slice(0, cut), entry.x, y, { size, color: mix(tone.quiet, red, bad * 0.7), alpha, line });
  if (text.length > cut) write(g, scene, text.slice(cut), entry.x + cut * size * CHAR, y, { size, color: bad > 0 ? mix(tone.text, red, bad) : tone.text, alpha, line: line + 1 });
  if (bad > 0.02 && entry.x === script.grid.left) bar(g, scene, script, margin, y - entry.h / 2, entry.h, bad);
}

/** The mark of a failure: a plain bar in the margin, in front of everything that belongs to it. */
function bar(g: Brush, scene: Scene, { grid }: Transcript, x: number, y: number, h: number, alpha: number): void {
  g.fillStyle = fade(scene.theme.colors.bad, alpha);
  g.fillRect(Math.round(x - grid.size * 0.98), y, Math.round(grid.size * 0.16), h);
}

/** The first line of a step, as far as it has been typed. Returns where it ends. */
function typing({ g, scene, script, tone, ink }: Pen, { head, y }: Block, k: number, weight: 500 | 800 = 500): Point {
  const { left, row, size } = script.grid;
  let rest = Math.round(k * head.reduce((sum, line) => sum + line.length, 0));
  for (const [index, line] of head.entries()) {
    if (rest <= 0) break;
    write(g, scene, line.slice(0, rest), left, y + (index + 0.5) * row, { size, color: tone.text, alpha: ink, weight, line: index });
    rest -= line.length;
  }
  return { x: left + (head.at(-1)?.length ?? 0) * size * CHAR, y: y + (head.length - 0.5) * row };
}

/** A sign in the margin, next to a line. */
function mark({ g, script, tone, ink }: Pen, kind: Sign, y: number, color = tone.quiet, alpha = ink, k = 1): void {
  g.save();
  g.globalAlpha *= alpha;
  sign(g, kind, { x: script.grid.sign, y }, script.grid.size, color, k);
  g.restore();
}

/** The prompt: the words of a person, in bold. Everything else in the transcript is set lighter. */
function prompt(pen: Pen, block: Block, step: Extract<Step, { action: "prompt" }>, p: number): void {
  const { scene, script } = pen;
  mark(pen, step.data.commit ? "commit" : "prompt", block.y + script.grid.row / 2, scene.theme.colors.agent, 0.35 + 0.65 * pen.ink);
  typing({ ...pen, ink: 0.3 + 0.7 * pen.ink }, block, typed("prompt", p), 800);
}

/** A line for every file that is read: its sign fills up, a line runs across, and its length arrives at the end. */
function read(pen: Pen, block: Block, step: Extract<Step, { action: "read" }>): void {
  const { g, scene, script, tone, ink } = pen;
  const { grid } = script;
  for (const [index, entry] of block.entries.entries()) {
    if (scene.t < entry.start) continue;
    const k = part(scene.t, entry.start, entry.end);
    const y = entry.y + grid.row / 2;
    const own = { ...pen, ink: Math.max(ink * (k < 1 ? 1 : 0.8), PAST) };
    g.save();
    g.globalAlpha *= own.ink;
    fileSign(g, { x: grid.sign, y }, grid.size, k < 1 ? tone.text : tone.quiet, entry.lines > 0 ? easeOut(k / 0.8) : 0);
    g.restore();
    name(own, entry, scene.file(entry.path), y, easeOut(k / 0.3), index * 2);
    const text = entry.lines > 0 ? count(entry.lines * easeOut((k - 0.3) / 0.5)) : "";
    const from = k > 0.3 ? answer(own, text, entry.right, y, tone.text, own.ink * part(k, 0.3, 0.45) * 0.85) : entry.right;
    wait(own, entry.x + entry.text.length * grid.size * CHAR, k > 0.3 ? from : entry.right, y, k / 0.7, own.ink);
  }
  const rest = step.data.total - block.entries.length;
  const last = block.entries.at(-1);
  if (rest > 0 && last && scene.t >= last.start) {
    mark(pen, "more", last.y + grid.row * 1.5);
    write(g, scene, `+${count(rest)}`, grid.left, last.y + grid.row * 1.5, { size: grid.size, color: tone.quiet, alpha: ink });
  }
}

/** Files in a list below a line: the matches of a search, or others that changed with an edit. */
function list(pen: Pen, entries: Entry[]): void {
  const { g, scene, script, tone, ink } = pen;
  const { grid } = script;
  for (const [index, entry] of entries.entries()) {
    const k = part(scene.t, entry.start, entry.start + Math.min(0.22, entry.end - entry.start));
    if (scene.t < entry.start) continue;
    const y = entry.y + grid.row / 2;
    if (entry.x === grid.left) {
      if (entry.change) mark(pen, entry.change.created ? "added" : "edit", y, tone.quiet, ink * k);
      else {
        g.save();
        g.globalAlpha *= ink * k;
        fileSign(g, { x: grid.sign, y }, grid.size, tone.quiet, 1);
        g.restore();
      }
    }
    name(pen, entry, scene.file(entry.path), y, easeOut(k), 40 + index * 2);
    if (!entry.change) continue;
    const from = numbers(pen, entry.change.added * k, entry.change.removed * k, entry.right, y, ink * k);
    wait(pen, entry.x + entry.text.length * grid.size * CHAR, from, y, k, ink);
  }
}

/** A search: what is looked for, how often it is there, and where. */
function search(pen: Pen, block: Block, step: Extract<Step, { action: "search" }>, p: number): void {
  const { script, tone, ink } = pen;
  mark(pen, "search", block.y + script.grid.row / 2, tone.text);
  const end = typing(pen, block, typed("search", p));
  const known = part(p, TIMES.answer.search, TIMES.answer.search + 0.1);
  const { hits } = step.data;
  const from = hits !== null && known > 0 ? answer(pen, count(hits * easeOut(known)), script.grid.right, end.y, tone.text, ink * known) : script.grid.right;
  wait(pen, end.x, from, end.y, part(p, TIMES.typed.search[1] - 0.06, TIMES.answer.search), ink * (hits === null ? 1 - known : 1));
  list(pen, block.entries);
}

/**
 * The lines of an edit. New ones are as bright as the text of the shell, old
 * ones are struck out, and only their signs have a color, so that the code
 * stays the code.
 */
function code(pen: Pen, block: Block): void {
  const { g, scene, script, tone, ink } = pen;
  const { left, sign: margin } = script.grid;
  const { rows, size, line, window } = block;
  const { good, bad } = scene.theme.colors;
  const visible = Math.round(window / line);
  const above = script.passed(block, scene.t);
  const written = script.written(block, scene.t);
  const progress = streamLines(rows, written);
  // Lines are printed in order, also those that are only there for the eye to find its place.
  const now = progress.findIndex((done) => done < 1);
  const front = now < 0 ? rows.length : written > 0 ? now : -1;
  const ceiling = script.headY(block, scene.t) + (script.headY(block, scene.t) > block.y ? script.grid.row : 0);
  g.save();
  if (rows.length > visible || ceiling > block.y) {
    const top = Math.max(block.body, ceiling);
    g.beginPath();
    g.rect(0, top, script.grid.width, Math.max(0, block.body + window - top));
    g.clip();
  }
  for (const [index, { op, text, more }] of rows.entries()) {
    const y = block.body + (index - above + 0.5) * line;
    if (y < ceiling - line || y < script.above(scene.t) - line || y > script.above(scene.t) + scene.frame.height + line || index > above + visible) continue;
    const done = progress[index] as number;
    if (index > front || (op === "+" && done <= 0)) continue;
    if (op !== " " && !more) {
      g.save();
      g.globalAlpha *= 0.3 + 0.7 * ink;
      sign(g, op === "+" ? "added" : "removed", { x: margin, y }, size, op === "+" ? good : bad);
      g.restore();
    }
    const shown = op === "+" ? text.slice(0, Math.ceil(done * text.length)) : text;
    write(g, scene, shown, left, y, { size, color: op === "+" ? tone.text : tone.quiet, alpha: ink * (op === "-" ? 1 - 0.35 * done : 1), line: index });
    const indent = Math.max(0, text.search(/\S/)) * size * CHAR;
    if (op === "-") rule(g, left + indent, left + Math.max(indent, text.length * size * CHAR * done), y + 1, 2, fade(bad, 0.75 * ink));
  }
  g.restore();
}

/** The first line of an edit: its file, and what that gains and loses. */
function headline(pen: Pen, block: Block, step: Extract<Step, { action: "edit" }>, p: number): void {
  const { scene, script, tone, ink } = pen;
  const { grid } = script;
  const entry = block.entries[0] as Entry;
  const { added, removed } = step.data;
  const k = easeInOut(script.written(block, scene.t));
  const y = script.headY(block, scene.t) + grid.row / 2;
  mark(pen, entry.change?.created ? "added" : "edit", y, tone.text);
  name(pen, entry, scene.file(entry.path), y, typed("edit", p), 0);
  const from = k > 0 ? numbers(pen, Math.max(1, added * k) * (added ? 1 : 0), Math.max(1, removed * k) * (removed ? 1 : 0), grid.right, y, ink) : grid.right;
  wait(pen, entry.x + entry.text.length * grid.size * CHAR, from, y, part(p, 0.04, 0.18), ink);
}

/** What comes below the first line of an edit: its lines, and other files that changed with it. */
function edit(pen: Pen, block: Block, step: Extract<Step, { action: "edit" }>): void {
  const { g, scene, script, ink } = pen;
  const { grid } = script;
  if (block.rows.length > 0) code(pen, block);
  else if (block.window > 0) {
    const { plus, minus } = tally(step.data.added, step.data.removed, grid.cols - 2);
    const shown = (plus + minus) * script.written(block, scene.t);
    const { good, bad } = scene.theme.colors;
    for (let index = 0; index < shown; index++) sign(g, index < plus ? "added" : "removed", { x: grid.left + (index + 0.5) * grid.size * CHAR, y: block.body + grid.row / 2 }, grid.size * 0.72, fade(index < plus ? good : bad, ink));
  }
  list(pen, block.entries.slice(1));
}

/** A command, how it went, and what it said. A failure keeps its color until a check passes. */
function run(pen: Pen, block: Block, step: Extract<Step, { action: "run" }>, p: number): void {
  const { g, scene, script, tone, ink } = pen;
  const { grid } = script;
  const { good, bad } = scene.theme.colors;
  const { ok, exit } = step.data;
  const known = part(p, TIMES.answer.run, TIMES.answer.run + 0.08);
  const sore = ok ? 0 : known * (scene.t < block.healed ? 1 : 1 - 0.75 * easeInOut((scene.t - block.healed) / 0.5));
  const end = typing(pen, block, typed("run", p));
  const color = ok ? mix(tone.text, good, known) : mix(tone.text, bad, sore);
  mark(pen, "run", block.y + grid.row / 2, ok ? tone.text : color, Math.max(ink, 0.9 * sore));
  const clear = Math.max(ink, ok ? 0.75 * known : sore);
  const at = { x: grid.right - grid.size * 0.34, y: end.y };
  let from = at.x - grid.size * 0.34;
  if (known > 0) {
    g.save();
    g.globalAlpha *= clear;
    sign(g, ok ? "pass" : "fail", at, grid.size, color, easeOut(known));
    g.restore();
    if (!ok && exit !== null) from = answer(pen, String(exit), from - grid.size * 0.5, end.y, color, clear * known);
  }
  wait(pen, end.x, from, end.y, part(p, TIMES.typed.run[1], TIMES.answer.run), ink);
  const lines = block.rows.length;
  for (const [index, { text }] of block.rows.entries()) {
    const k = part(p, said(index, lines), said(index, lines) + 0.05);
    if (k > 0) write(g, scene, text, grid.left, block.body + (index + 0.5) * block.line, { size: grid.size, color: ok ? tone.quiet : mix(tone.quiet, bad, sore), alpha: Math.max(ink, sore) * k, line: index + 1 });
  }
  if (sore > 0) bar(g, scene, script, grid.sign, block.y, block.h * easeOut(part(p, TIMES.answer.run, TIMES.answer.run + 0.16)), sore);
}

/** A request, and the status that comes back. */
function web(pen: Pen, block: Block, step: Extract<Step, { action: "web" }>, p: number): void {
  const { scene, script, tone, ink } = pen;
  const { right } = script.grid;
  mark(pen, "web", block.y + script.grid.row / 2, tone.text);
  const end = typing(pen, block, typed("web", p));
  const known = part(p, TIMES.answer.web, TIMES.answer.web + 0.08);
  const { status } = step.data;
  const from = status !== null && known > 0 ? answer(pen, String(status), right, end.y, status >= 400 ? scene.theme.colors.bad : tone.text, ink * known) : right;
  wait(pen, end.x, from, end.y, part(p, TIMES.typed.web[1], TIMES.answer.web), ink * (status === null ? 1 - known : 1));
}

/** What has changed since the last commit, or since the beginning. */
export function pending(scene: Scene, index: number): { added: number; removed: number } {
  const last = scene.steps.findLastIndex(({ step }, at) => at < index && step.action === "commit");
  const sum = { added: 0, removed: 0 };
  for (const { step } of scene.steps.slice(last + 1, index)) {
    for (const { added, removed } of [...(step.action === "edit" ? [step.data] : []), ...(step.also ?? [])]) {
      sum.added += added;
      sum.removed += removed;
    }
  }
  return sum;
}

/** A commit: its subject, and everything that goes into it. */
function commit(pen: Pen, block: Block, p: number): void {
  const { script, tone, ink, scene } = pen;
  mark(pen, "commit", block.y + script.grid.row / 2, tone.text);
  const end = typing(pen, block, typed("commit", p));
  const known = easeOut(part(p, TIMES.answer.commit, TIMES.answer.commit + 0.2));
  const { added, removed } = pending(scene, block.index);
  const from = known > 0 ? numbers(pen, added * known, removed * known, script.grid.right, end.y, ink * known) : script.grid.right;
  wait(pen, end.x, from, end.y, part(p, TIMES.typed.commit[1], TIMES.answer.commit), ink);
}

/** A subagent that works on its own. It gets a line when it starts, and what it does is then printed like everything else. */
function spawn(pen: Pen, block: Block, step: Extract<Step, { action: "spawn" }>): void {
  const { g, scene, script, tone, ink } = pen;
  const { grid } = script;
  for (const [nth, { id, name: called }] of step.data.agents.entries()) {
    const k = part(scene.t, starting(block.start, block.end, nth, step.data.agents.length), block.end);
    if (script.jobs.has(id) || k <= 0) continue;
    const y = block.y + (nth + 0.5) * grid.row;
    fileSign(g, { x: grid.sign, y }, grid.size, fade(tone.quiet, ink), 0);
    write(g, scene, crop(called, grid.cols), grid.left, y, { size: grid.size, color: tone.text, weight: 800, alpha: ink * part(k, 0, 0.2), line: nth });
  }
}

/** The numbers of the session, as large and as plain as they can be. */
function end({ g, scene, script, tone }: Pen, block: Block, step: Extract<Step, { action: "end" }>, p: number): void {
  const { grid } = script;
  const { good, bad } = scene.theme.colors;
  const { size, row, items } = sums(step, grid);
  for (const [index, { sign: kind, value }] of items.entries()) {
    const from = 0.04 + (0.3 * index) / items.length;
    const k = part(p, from, from + 0.07);
    if (k <= 0) continue;
    const at = { x: grid.left + size * 0.24, y: block.y + (index + 0.5) * row };
    g.save();
    g.globalAlpha *= k;
    if (kind === "file") fileSign(g, at, size * 0.9, tone.text, 1);
    else sign(g, kind, at, size * 0.72, kind === "added" ? good : bad);
    g.restore();
    write(g, scene, count(value * easeOut(part(p, from, from + 0.16))), grid.left + size * 0.86, at.y + size * 0.04, { size, color: tone.text, weight: 800, alpha: k });
  }
  if (!step.data.ok) bar(g, scene, script, grid.sign, block.y, block.h * easeOut(part(p, 0.1, 0.3)), 1);
}

/** The repo as it was at the start. Files light up once somebody has been at them. */
function listing(pen: Pen): void {
  const { g, scene, script, tone } = pen;
  const { listing: all, grid } = script;
  if (!all || scene.t < all.start || all.y + all.h < script.above(scene.t)) return;
  const shown = part(scene.t, all.start, all.end) * all.rows;
  const line = (y: number) => part(shown, y / all.row, y / all.row + 1);
  const { size, row } = all;
  for (const { name: text, y } of all.folders) write(g, scene, text, grid.left, all.y + y + row / 2, { size, color: tone.faint, alpha: line(y) * pen.ink, scenery: true });
  for (const { path, name: text, x, y, w } of all.files) {
    const file = scene.file(path);
    if (!file || line(y) <= 0) continue;
    const middle = all.y + y + row / 2;
    const color = mix(mix(tone.quiet, tone.text, file.seen), scene.theme.colors.bad, file.bad);
    write(g, scene, text, x, middle, { size, color, alpha: line(y) * Math.max(pen.ink, file.heat, file.bad), line: file.index });
    if (file.heat > 0.02) rule(g, x, x + w, middle + size * 0.62, 2, fade(tone.text, 0.8 * file.heat));
  }
}

/**
 * The lines of background jobs. Each says what its job is doing right now,
 * and is written over when that changes. They stay at the top of the frame
 * when the page moves on, with a thin line below.
 */
function jobs(pen: Pen): void {
  const { g, scene, script, tone, ink: light } = pen;
  const { grid } = script;
  const { t, theme } = scene;
  for (const team of script.teams) {
    if (t < team.start) continue;
    const held = script.held(team, t);
    const lowest = team.jobs.at(-1);
    if (!lowest || script.jobY(lowest, t) + team.row < script.above(t)) continue;
    const ceiling = script.ceiling(t);
    if (ceiling > script.above(t) + 1) rule(g, grid.left, grid.right, ceiling - 4, 2, fade(tone.text, 0.2 * held));
    const { name: most, from } = script.columns(team);
    for (const job of team.jobs) {
      if (t < job.from) continue;
      const y = script.jobY(job, t) + team.row / 2;
      const act = script.act(job, t);
      const last = job.acts.at(-1);
      const done = last && t >= last.end ? easeOut((t - last.end) / 0.25) : 0;
      const member = scene.crew?.members.find(({ id }) => id === job.id);
      const ink = 1 - 0.45 * done;
      const failed = member?.now?.ok === false && act !== undefined;
      const color = failed ? theme.colors.bad : tone.text;
      g.save();
      // On its way out of the frame it fades, like all other lines.
      g.globalAlpha *= light * part(t, job.from, job.from + 0.08) * part(y - script.above(t), team.row * 0.3, team.row * 0.95);
      g.save();
      g.globalAlpha *= act ? 0.5 + 0.5 * easeOut((t - act.start) / 0.15) : 1;
      if (done > 0.5) sign(g, failed ? "fail" : "pass", { x: grid.sign, y }, team.size * 0.9, failed ? color : tone.quiet);
      else if (!act) fileSign(g, { x: grid.sign, y }, team.size, tone.quiet, 0);
      else if (act.action === "read") fileSign(g, { x: grid.sign, y }, team.size, tone.text, easeOut((t - act.start) / (act.end - act.start)));
      else sign(g, act.action, { x: grid.sign, y }, team.size, color);
      g.restore();
      write(g, scene, crop(job.name, most), grid.left, y, { size: team.size, color: tone.text, weight: 800, alpha: ink, line: job.slot });
      if (act) write(g, scene, script.said(team, act), from, y, { size: team.size, color: failed ? color : tone.quiet, alpha: ink * (0.3 + 0.7 * easeOut((t - act.start) / 0.12)), line: job.slot * 7 + 3 });
      const sum = job.acts.reduce((total, { start, end, added, removed }) => {
        const k = easeInOut(part(t, start, end));
        return { added: total.added + added * k, removed: total.removed + removed * k };
      }, { added: 0, removed: 0 });
      if (sum.added + sum.removed >= 1) {
        const text = crewLines(sum);
        write(g, scene, text, grid.right, y, { size: team.size, color: theme.colors.good, align: "right", alpha: ink });
      }
      g.restore();
    }
  }
}

/** How much everything else steps back while the turning point of the film is on. */
export function hush(scene: Scene): number {
  return scene.steps.reduce((most, { step, start, end }) => (step.spotlight ? Math.max(most, Math.min(easeInOut(part(scene.t, start, start + 0.35)), 1 - easeInOut(part(scene.t, end, end + 0.35)))) : most), 0);
}

/** Lets the lines fade into the ground before they get to an edge, so that no letter is ever cut in half. */
function dissolve({ g, script, tone }: Pen, from: number, to: number): void {
  const high = script.grid.row * 0.6;
  g.fillStyle = tone.ground;
  if (to > from) g.fillRect(0, from, script.grid.width, to - from);
  const edge = g.createLinearGradient(0, to, 0, to + high);
  edge.addColorStop(0, tone.ground);
  edge.addColorStop(1, fade(tone.ground, 0));
  g.fillStyle = edge;
  g.fillRect(0, to, script.grid.width, high);
}

/** Prints everything up to this moment, as far as it is in view. */
export function transcript(g: Brush, scene: Scene, script: Transcript): void {
  const { t, frame } = scene;
  const tone = shades(scene);
  const top = script.above(t);
  const quiet = 1 - 0.72 * hush(scene);
  const ending = scene.steps.at(-1);
  const closing = ending?.step.action === "end" ? 1 - 0.55 * easeInOut(part(t, ending.start, ending.start + 0.5)) : 1;
  const pen = { g, scene, script, tone, ink: 1 };
  listing({ ...pen, ink: quiet * closing * (script.listing ? 0.65 + 0.35 * Math.exp(-Math.max(0, t - script.listing.end) / 1.2) : 1) });
  const shown = script.blocks.filter((block) => t >= block.start && block.y <= top + frame.height && block.y + block.h >= top).map((block) => {
    const active = t < block.end;
    return { block, step: block.step, p: part(t, block.start, block.end), own: { ...pen, ink: active ? 1 : PAST + (1 - PAST) * Math.exp(-(t - block.end) / 0.7) }, alpha: (block.step.spotlight && active) || block.step.action === "end" ? 1 : quiet * closing };
  });
  const print = (alpha: number, draw: () => void) => {
    g.save();
    g.globalAlpha *= alpha;
    draw();
    g.restore();
  };
  for (const { block, step, p, own, alpha } of shown) {
    print(alpha, () => {
      if (step.action === "prompt") prompt(own, block, step, p);
      else if (step.action === "read") read(own, block, step);
      else if (step.action === "search") search(own, block, step, p);
      else if (step.action === "edit") edit(own, block, step);
      else if (step.action === "run") run(own, block, step, p);
      else if (step.action === "web") web(own, block, step, p);
      else if (step.action === "commit") commit(own, block, p);
      else if (step.action === "spawn") spawn(own, block, step);
      else if (step.action === "end") end(own, block, step, p);
    });
  }
  // First lines of edits stay in view above their code, and so do the lines of jobs above everything.
  const ceiling = script.ceiling(t);
  const stuck = shown.find(({ block }) => script.headY(block, t) > block.y);
  dissolve(pen, top, stuck ? Math.max(ceiling, script.headY(stuck.block, t) + script.grid.row) : ceiling);
  for (const { block, step, p, own, alpha } of shown) if (step.action === "edit") print(alpha, () => headline(own, block, step, p));
  jobs({ ...pen, ink: quiet * closing });
}
