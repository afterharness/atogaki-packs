import { clamp, defineAnimation, easeInOut, easeOut, fade, part, type Brush, type Point } from "@atogaki/stage";
import { change, CHAR, count, shades } from "./grid.js";
import { groundOf, inverse, lineOf, nameOf, onScreen } from "./kit.js";
import { pending } from "./print.js";
import { rule, sign } from "./signs.js";
import { TIMES } from "./transcript.js";

/** A file is selected while it is read: its name stands in inverse video, from the first letter to the last, and then lets go again. */
export const select = defineAnimation<"read">({
  id: "plain-terminal/select",
  handles: "read",
  draw(g, { visits, scene }) {
    const { text: color } = shades(scene);
    for (const { file, p } of visits) {
      if (p <= 0 || p >= 1.15) continue;
      const { text, x, y, w, size } = nameOf(g, scene, file);
      const pad = size * 0.16;
      const wide = w + pad * 2;
      inverse(g, scene, text, { x, y }, size, { from: x - pad + wide * easeInOut(part(p, 0.65, 1.15)), to: x - pad + wide * easeOut(part(p, 0, 0.4)), color });
    }
  },
});

/** Draws tally marks: every fifth one crosses out the four before it. Returns the width that they take. */
function tallies(g: Brush, { x, y }: Point, size: number, many: number, shown: number, color: string): void {
  const [step, high] = [size * 0.3, size * 0.62];
  g.beginPath();
  for (let index = 0; index < many; index++) {
    const k = easeOut(clamp(shown - index));
    if (k <= 0) break;
    const group = Math.floor(index / 5) * step * 5.6;
    if (index % 5 < 4) {
      const at = x + group + (index % 5) * step;
      g.moveTo(at, y - high / 2);
      g.lineTo(at, y - high / 2 + high * k);
    } else {
      const [from, to] = [x + group - step * 0.5, x + group + step * 3.5];
      g.moveTo(from, y + high * 0.36);
      g.lineTo(from + (to - from) * k, y + high * 0.36 - high * 0.72 * k);
    }
  }
  g.lineWidth = size * 0.085;
  g.strokeStyle = color;
  g.stroke();
}

/** Matches are counted by hand: a mark for each, on the line between the question and its answer. */
export const tally = defineAnimation<"search">({
  id: "plain-terminal/tally",
  handles: "search",
  draw(g, shot) {
    const { data, p, out, scene } = shot;
    const many = data.hits ?? data.paths.length;
    const number = count(many);
    // In other worlds the marks go next to the number, on the line below. Spaces keep the panel wide enough for them.
    const few = Math.min(many, 25);
    const line = lineOf(g, shot, data.query, TIMES.typed.search[1], "/", many > 0 && p > TIMES.answer.search ? { lines: [{ text: number.padEnd(number.length + 2 + Math.ceil((few / 5) * 3)), color: scene.theme.colors.look }] } : {});
    const { script, size } = line;
    const left = script ? line.end + size * CHAR * 2 : line.left - 38 + (number.length + 1) * 26 * CHAR;
    const y = script ? line.y : line.y + 55;
    const room = line.right - size * CHAR * (number.length + 1.5) - left;
    const most = script ? Math.min(many, Math.floor(room / (size * 1.68)) * 5) : few;
    const { text } = shades(scene);
    const k = part(p, TIMES.answer.search - 0.04, 0.76);
    if (most <= 0 || k <= 0) return;
    const wide = Math.ceil(most / 5) * size * 1.68;
    g.globalAlpha *= 1 - out;
    g.fillStyle = groundOf(scene);
    if (script) g.fillRect(left - size * 0.5, y - size * 0.4, (wide + size * 0.2) * Math.min(1, k * 1.3), size * 0.8);
    tallies(g, { x: left, y }, script ? size : 26, most, k * most, text);
  },
});

/** A request goes out along the line and leaves the frame, and comes back with the answer. */
export const roundtrip = defineAnimation<"web">({
  id: "plain-terminal/roundtrip",
  handles: "web",
  draw(g, shot) {
    const { data, p, out, scene, theme, frame } = shot;
    const status = data.status === null ? "" : String(data.status);
    const { end, right, y, size } = lineOf(g, shot, `${data.method} ${data.host}`, TIMES.typed.web[1], ">", p > TIMES.answer.web && status ? { lines: [{ text: status, color: theme.colors.look }] } : {});
    const start = end + size * CHAR;
    const away = frame.width + size * 7;
    const going = easeInOut(part(p, TIMES.typed.web[1], 0.44));
    const coming = easeOut(part(p, 0.42, TIMES.answer.web + 0.04));
    const gap = size * 0.95;
    for (let index = 0; index < 7; index++) {
      const long = size * (0.7 - index * 0.08);
      const head = coming > 0 ? away + (right - size * 7 - away) * coming + index * gap : start + (away - start) * going - index * gap;
      const alpha = (1 - index * 0.11) * (coming > 0 ? 1 - part(p, 0.66, 0.86) : part(going, 0, 0.04)) * (1 - out);
      const from = coming > 0 ? head : head - long;
      // On the way back they end where the answer begins to stand.
      if (alpha <= 0 || from < (coming > 0 ? Math.min(right, frame.width) + size * 0.3 : start)) continue;
      g.fillStyle = fade(theme.colors.agent, alpha);
      g.fillRect(from, y - size * 0.08, long, size * 0.16);
    }
  },
});

/** A commit is set between two rules. From here on it is part of the record. */
export const ruled = defineAnimation<"commit">({
  id: "plain-terminal/ruled",
  handles: "commit",
  draw(g, shot) {
    const { data, p, out, scene, theme, step } = shot;
    const index = scene.steps.findIndex((item) => item.step === step);
    const { added, removed } = pending(scene, index);
    const sum = change(added, removed);
    const { left, right, y, size, row, block, script } = lineOf(g, shot, data.subject, TIMES.typed.commit[1], "•", p > TIMES.answer.commit && sum ? { lines: [{ text: sum, color: theme.colors.good }] } : {});
    const from = script ? onScreen(scene, { x: script.grid.sign, y: 0 }).x - size * 0.5 : left;
    const wide = (script ? onScreen(scene, { x: script.grid.right, y: 0 }).x : right) - from;
    const high = (block?.head.length ?? 1) * row;
    const color = fade(shades(scene).text, 0.9 * (1 - out));
    const k = easeInOut(part(p, 0.3, 0.62));
    rule(g, from, from + wide * k, y + row / 2 - high - 1, 3, color);
    rule(g, from + wide * (1 - k), from + wide, y + row / 2 + 1, 3, color);
  },
});

/** A command that worked: the line to its answer runs on and becomes the check mark, which then shrinks to its place at the edge. */
export const signed = defineAnimation<"run">({
  id: "plain-terminal/signed",
  handles: "run",
  when: { ok: true },
  draw(g, shot) {
    const { data, p, out, scene, theme } = shot;
    const { good } = theme.colors;
    const known = p > TIMES.answer.run;
    const lines = data.output.map((text) => ({ text, color: good }));
    const line = lineOf(g, shot, data.command, TIMES.typed.run[1], "$", known ? { mark: good, lines } : {});
    const { y, size, row, script, block } = line;
    // In the line of a job there is no answer at the edge, so it comes right after what the job says. In other worlds it is next to the panel.
    const right = block ? line.right : script ? line.end + size * CHAR * 5 : line.right + size * 2.2;
    const check = ["test", "build", "lint"].includes(data.class);
    const k = easeInOut(part(p, TIMES.answer.run - 0.03, 0.62));
    if (k <= 0) return;
    const small = easeInOut(part(p, 0.74, 0.96));
    const most = block ? (check ? 3.4 : 1.9) : script ? 1.4 : 2.4;
    const grown = most + (1 - most) * small;
    const at = { x: right - size * 0.34 * grown, y: y - size * 0.3 * (grown - 1) };
    g.globalAlpha *= 1 - out;
    if (block && small < 1) {
      g.fillStyle = groundOf(scene);
      g.fillRect(right - size * 0.72 * grown, y - row * 0.48, size * 0.9 * grown, row * 0.96);
    }
    sign(g, "pass", at, size * grown, good, k);
  },
});

/** A command that failed: it turns into one solid block, which draws back into the margin and stays there as the bar. */
export const recoil = defineAnimation<"run">({
  id: "plain-terminal/recoil",
  handles: "run",
  when: { ok: false },
  draw(g, shot) {
    const { data, p, out, scene, theme } = shot;
    const { bad } = theme.colors;
    const said = data.output.length > 0 ? data.output : data.exit === null ? [] : [String(data.exit)];
    const { left, right, y, size, row, block, script } = lineOf(g, shot, data.command, TIMES.typed.run[1], "$", p > TIMES.answer.run ? { mark: bad, lines: said.map((text) => ({ text, color: bad })) } : {});
    const from = script && block ? onScreen(scene, { x: script.grid.sign, y: 0 }).x - size * 0.98 : left - size * 0.2;
    const wide = right + size * 0.24 - from;
    const grown = easeOut(part(p, TIMES.answer.run - 0.03, TIMES.answer.run + 0.06));
    const back = easeInOut(part(p, 0.55, 0.84));
    const to = from + wide * grown * (1 - back);
    if (to - from < size * 0.16 || out > 0) return;
    const rows = block?.head ?? [data.command];
    const first = y - (rows.length - 1) * row;
    for (const [index, text] of rows.entries()) inverse(g, scene, text, { x: left, y: first + index * row }, size, { from, to, color: bad, high: rows.length > 1 ? row + 1 : row * 0.94 });
  },
  affect: ({ p }) => ({ shake: 6 * part(p, TIMES.answer.run, TIMES.answer.run + 0.02) * (1 - part(p, TIMES.answer.run + 0.03, TIMES.answer.run + 0.2)) }),
});
