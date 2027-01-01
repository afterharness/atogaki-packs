import { clamp, codeBeside, defineAnimation, easeInOut, easeOut, fade, glyph, lineWeight, middle, part, pulse, shortName, tag, type Box, type Brush, type Shot } from "@atogaki/stage";
import { change, CHAR, shades } from "./grid.js";
import { onScreen, scriptOf } from "./kit.js";
import { rule } from "./signs.js";
import { TIMES, type Block, type Transcript } from "./transcript.js";

/** The lines of an edit: in the transcript, which prints them itself, or on a panel in the worlds of other packs. */
function codeOf(g: Brush, shot: Shot<"edit">): { box: Box; script?: Transcript; block?: Block } | undefined {
  const { scene, step, visits, data, p, out } = shot;
  const script = scriptOf(scene);
  const block = script?.blockOf(step);
  if (script && block) {
    const { grid } = script;
    const longest = Math.max(12, ...block.rows.map(({ text }) => text.length));
    const { x, y } = onScreen(scene, { x: grid.left, y: block.body });
    return { box: { x, y, w: longest * block.size * CHAR, h: block.window }, script, block };
  }
  const box = codeBeside(g, shot);
  if (box) return { box };
  const file = visits[0]?.file;
  // A job's line has the numbers already.
  if (file && !script) tag(g, scene, `${shortName(file.path)}  ${change(data.added, data.removed)}`, { x: middle(file.view).x, y: file.view.y - 24 }, { alpha: part(p, 0.05, 0.2) * (1 - out) });
  return undefined;
}

/** A rule moves down below the line that is being written, as paper is fed line by line, and gets longer with every one. */
export const feed = defineAnimation<"edit">({
  id: "plain-terminal/feed",
  handles: "edit",
  draw(g, shot) {
    const { p, out, agent, theme } = shot;
    const code = codeOf(g, shot);
    if (!code) return;
    const { box, script, block } = code;
    const k = part(p, ...TIMES.body);
    const color = fade(agent.color ?? theme.colors.agent, 0.9 * part(p, 0.06, 0.12) * (1 - Math.max(out, part(p, 0.9, 1))));
    if (!script || !block) {
      rule(g, box.x, box.x + box.w * k, box.y + box.h + 6, 3, color);
      return;
    }
    const wide = script.grid.right - script.grid.left;
    const low = box.y + box.h;
    const y = Math.min(low + 4, agent.y + block.size * 0.78);
    rule(g, box.x, box.x + wide * Math.max(0.02, k), y + (low + 4 - y) * part(k, 0.94, 1), 3, color);
  },
});

/** The turning point stands in brackets, while everything around it steps back. */
export const bracket = defineAnimation<"edit">({
  id: "plain-terminal/bracket",
  handles: "edit",
  spotlight: true,
  draw(g, shot) {
    const { p, out, theme, scene, frame, agent } = shot;
    const code = codeOf(g, shot);
    if (!code) return;
    const { box, script, block } = code;
    const size = block?.size ?? 28;
    const thick = Math.round(size * 0.11);
    const serif = size * 0.42;
    const open = easeInOut(part(p, 0.02, 0.18));
    const turn = easeOut(part(p, 0.15, 0.25));
    const near = size * 0.14 * pulse(part(p, 0.78, 0.98));
    // Right on the line of the bar that marks a failure, whose place it takes.
    const left = (script ? onScreen(scene, { x: script.grid.sign - script.grid.size * 0.9, y: 0 }).x : box.x - size * 0.5) + near;
    const right = Math.min(frame.width - 24, box.x + box.w + size * (script ? 1.1 : 0.5)) - near;
    // Around a few lines they are as high as all of them. Around many they grow with the writing, and stay below the name of the file.
    const long = script && block && block.rows.length > 8;
    const head = script && block ? onScreen(scene, { x: 0, y: script.headY(block, scene.t) + script.grid.row }).y : -Infinity;
    const top = Math.max(box.y, head);
    const low = long ? Math.max(top + size * 2, Math.min(box.y + box.h, agent.y + size * 0.85)) : box.y + box.h;
    const middleY = (top + low) / 2;
    const half = ((low - top) / 2 + size * 0.06) * open;
    if (half <= 0) return;
    g.fillStyle = fade(theme.colors.agent, 1 - out);
    for (const [x, way] of [[left, 1], [right, -1]] as const) {
      g.fillRect(x - thick / 2, middleY - half, thick, half * 2);
      for (const y of [middleY - half, middleY + half - thick]) g.fillRect(way > 0 ? x - thick / 2 : x + thick / 2 - serif * turn, y, serif * turn, thick);
    }
  },
});

/** Hidden code is set by hand: its signs come in from the right, one after another, and take their places in the lines. */
export const typeset = defineAnimation<"edit">({
  id: "plain-terminal/typeset",
  handles: "edit",
  abstract: true,
  draw(g, shot) {
    const { data, p, out, scene, frame, rng, visits } = shot;
    const code = codeOf(g, shot);
    const { text: color } = shades(scene);
    const many = Math.round(clamp(Math.sqrt(data.added) * 11, 16, 110));
    const k = part(p, ...TIMES.body);
    const rows = code?.block?.rows ?? [];
    const spots: { x: number; y: number; at: number; size: number }[] = [];
    if (code?.script && code.block) {
      const { block, script, box } = code;
      const total = rows.reduce((sum, row) => sum + lineWeight(row), 0) || 1;
      const above = script.passed(block, scene.t);
      let done = 0;
      for (const [index, row] of rows.entries()) {
        if (row.op === "+") for (const [col, letter] of [...row.text].entries()) if (letter !== " ") spots.push({ x: box.x + (col + 0.5) * block.size * CHAR, y: box.y + (index - above + 0.5) * block.line, at: (done + col + 1) / total, size: block.size });
        done += lineWeight(row);
      }
    } else {
      const file = visits[0]?.file;
      if (file) for (let index = 0; index < many; index++) spots.push({ ...middle(file.view), at: (index + 1) / many, size: 26 });
    }
    for (let index = 0; index < many; index++) {
      const [far, off, key] = [rng.between(0.35, 1), rng.between(-1, 1), Math.floor(rng() * 9999)];
      const spot = spots[Math.floor((index * spots.length) / many)];
      if (!spot) continue;
      const way = part(k, spot.at - 0.24, spot.at + 0.01);
      if (way <= 0 || way >= 1) continue;
      const left = 1 - easeOut(way);
      glyph(g, { x: spot.x + (frame.width - spot.x) * far * left, y: spot.y + off * spot.size * 2.4 * left }, spot.size, key, fade(color, Math.min(1, way * 4) * (0.35 + 0.65 * way) * (1 - out)));
    }
  },
});
