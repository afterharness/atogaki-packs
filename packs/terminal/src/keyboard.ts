import { clamp, glow, middle, part, rounded, streamed, streamLines, type Box, type Brush, type Shot } from "@atogaki/stage";
import { written } from "./screen.js";
import { atHome, float, hash, panes, pop, shades } from "./ui.js";

/** Rows of a keyboard, each with how far it is shifted, in keys. */
const KEYBOARD: [string, number][] = [["`1234567890-=", 0], ["qwertyuiop[]\\", 0.5], ["asdfghjkl;'", 0.8], ["zxcvbnm,./", 1.3]];

/** The key that types a sign with shift held. */
const SHIFTED = new Map([..."~!@#$%^&*()_+{}|:\"<>?"].map((char, index) => [char, "`1234567890-=[]\\;',./"[index] as string]));

const LETTERS = "etaoinshrdlucmfwypvbgk";

/** Characters that stand for an edit whose text the transcript does not have. */
const UNKNOWN = 90;

/** The key for a character. Hidden text presses keys too, but not the ones that would give it away. */
function keyFor(char: string, at: number): string {
  if (char === "█") return LETTERS[hash(`${at}`) % LETTERS.length] as string;
  const lower = char.toLowerCase();
  return SHIFTED.get(lower) ?? lower;
}

/** How large the keyboard is in a frame. */
export function keyboardSize(wide: boolean): { cap: number; w: number; h: number } {
  const cap = wide ? 38 : 30;
  return { cap, w: cap * 13.5 + 32, h: cap * 5 + 32 };
}

/**
 * A keyboard whose keys light up as the code of an edit is typed. It is there
 * in every edit: in a corner of the editor, or over the shell while several
 * agents share the editor.
 *
 * @param at where its top left corner goes, if not there.
 */
export function keyboard(g: Brush, { data, p, out, scene, theme, frame, seconds, step }: Shot<"edit">, at?: { x: number; y: number }): void {
  const { colors } = theme;
  const tone = shades(theme);
  const wide = frame.width > frame.height;
  const { cap, w, h } = keyboardSize(wide);
  const own = scene.steps.find((item) => item.step.id === step.id);
  const others = scene.steps.filter((item) => own && item.step.agent !== step.agent && item.start < own.end && item.end > own.start);
  // Two agents that edit at once share the keyboard: it follows the one that started last.
  const later = own ? scene.steps.slice(scene.steps.indexOf(own) + 1) : [];
  if (later.some((item) => item.step.action === "edit" && item.step.agent !== step.agent && item.start <= scene.t && scene.t < item.end)) return;
  const pane = !atHome(scene) ? { x: 0, y: 0, w: frame.width, h: frame.height } : others.length > 0 ? panes(frame, scene.crew).shell : panes(frame, scene.crew).editor;
  const inset = atHome(scene) && wide && others.length === 0 ? 142 : 24;
  const box = { ...(at ?? { x: pane.x + pane.w - w - inset, y: pane.y + pane.h - h - 24 }), w, h };

  const typed = (moment: number) => {
    const k = written(moment);
    if (data.lines.length === 0) return "█".repeat(Math.round(clamp(k) * UNKNOWN));
    const progress = streamLines(data.lines, k);
    return data.lines.map((line, index) => (line.op === "+" ? streamed(line.text, progress[index] as number) : "")).join("");
  };
  // A key stays lit for a moment, which is what makes fast typing visible.
  const lit = new Map<string, number>();
  const all = typed(p);
  const steps = 6;
  let until = all.length;
  for (let back = 1; back <= steps; back++) {
    const from = typed(p - (back * 0.03) / seconds).length;
    for (let index = Math.max(from, until - 3); index < until; index++) {
      const key = keyFor(all[index] as string, index);
      lit.set(key, Math.max(lit.get(key) ?? 0, 1 - (back - 1) / steps));
    }
    until = from;
  }

  pop(g, box, (p * seconds) / 1.2, Math.max(out, part(p, 0.92, 1)), () => {
    float(g, scene, box, tone.line);
    const key = (area: Box, heat: number) => {
      rounded(g, { ...area, y: area.y + 3 * heat }, 6);
      g.fillStyle = tone.bar;
      g.fill();
      if (heat <= 0) return;
      g.globalAlpha *= heat;
      g.fillStyle = colors.agent;
      g.fill();
      g.globalAlpha /= heat;
      glow(g, middle(area), cap * 1.5, colors.agent, 0.35 * heat);
    };
    for (const [row, [chars, shift]] of KEYBOARD.entries()) {
      for (const [index, char] of [...chars].entries()) key({ x: box.x + 16 + (index + shift) * cap, y: box.y + 16 + row * cap, w: cap - 6, h: cap - 6 }, lit.get(char) ?? 0);
    }
    key({ x: box.x + 16 + cap * 3.3, y: box.y + 16 + 4 * cap, w: cap * 5.6, h: cap - 6 }, lit.get(" ") ?? 0);
  });
}
