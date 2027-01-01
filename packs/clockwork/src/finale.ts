import { clamp, defineAnimation, easeInOut, easeOut, fade, mix, part, ring, write, type Brush, type Point, type Scene, type Shot } from "@atogaki/stage";
import { around, hand, line, pop, totals } from "./kit.js";
import { bevel, button, cast, disc, groove, paintWheel, sheen, tones } from "./metal.js";
import { movementOf } from "./movement.js";
import { metals } from "./plate.js";

/** The end: the watch is closed, and shows what was done. */

const WHITE = "#ffffff";
const BLACK = "#000000";

const gilt = ({ theme }: Scene): string => mix(theme.colors.files[0] as string, WHITE, 0.12);

/** A small wheel that stands for files, next to their number. */
function sign(g: Brush, scene: Scene, at: Point, r: number): void {
  paintWheel(g, at, r, { teeth: 12, phase: 0.13, metal: gilt(scene), piercing: { kind: "solid", count: 0 }, pivot: { steel: metals(scene).steel } });
}

/** Middle and size of what closes the watch. It leaves the lower edge of the frame to the credit. */
const closing = ({ width, height }: Scene["frame"]): { at: Point; r: number } => ({ at: { x: width / 2, y: height * 0.418 }, r: Math.min(width, height) * 0.375 });

/** The dial is placed over the movement, and its hands go around until they come to rest. In small windows it has the numbers of the session. */
export const dial = defineAnimation<"end">({
  id: "clockwork/dial",
  handles: "end",
  draw(g, { data, p, age, scene, theme, frame }) {
    const { panel, onPanel, mutedOnPanel, good, bad } = theme.colors;
    const gold = gilt(scene);
    const { at: goal, r: size } = closing(frame);
    const down = easeInOut(part(p, 0.02, 0.24));
    if (down <= 0) return;
    const at = { x: goal.x, y: goal.y - 60 * (1 - down) };
    const r = size * (1 + 0.22 * (1 - down));
    g.fillStyle = fade(BLACK, 0.34 * down);
    g.fillRect(0, 0, frame.width, frame.height);
    g.save();
    g.globalAlpha *= part(down, 0, 0.3);
    const face = new Path2D();
    face.arc(at.x, at.y, r * 1.05, 0, Math.PI * 2);
    cast(g, face, 16 + 60 * (1 - down), 0.42);
    bevel(g, face, gold, 2.5);
    sheen(g, at, r, r * 1.05, 1);
    const enamel = mix(panel, scene.scenery.line, 0.05);
    disc(g, at, r, tones(panel).edge);
    disc(g, at, r * 0.99, enamel);
    // Fine rays around the middle, as if turned on a lathe.
    sheen(g, at, r * 0.02, r * 0.83, 0.16);
    ring(g, at, r * 0.86, 1.5, fade(gold, 0.7));
    for (let mark = 0; mark < 60; mark++) {
      const turn = -Math.PI / 2 + (mark / 60) * Math.PI * 2;
      const k = part(p, 0.14 + (mark / 60) * 0.16, 0.2 + (mark / 60) * 0.16);
      if (mark % 5) {
        line(g, around(at, r * 0.9, turn), around(at, r * (0.9 + 0.05 * k), turn), 2, fade(mutedOnPanel, 0.9 * k));
        continue;
      }
      if (k <= 0) continue;
      // Plain batons, and a wedge that says where the top is.
      const [a, b] = [around(at, r * 0.95, turn), around(at, r * (0.95 - 0.14 * k), turn)];
      const marker = new Path2D();
      const half = mark ? r * 0.0135 : r * 0.045;
      const end = mark ? half : r * 0.004;
      const [dx, dy] = [-Math.sin(turn), Math.cos(turn)];
      marker.moveTo(a.x + dx * half, a.y + dy * half);
      marker.lineTo(a.x - dx * half, a.y - dy * half);
      marker.lineTo(b.x - dx * end, b.y - dy * end);
      marker.lineTo(b.x + dx * end, b.y + dy * end);
      marker.closePath();
      cast(g, marker, 4, 0.5);
      bevel(g, marker, tones(gold).light, 1.2);
    }
    const show = part(p, 0.3, 0.42);
    const { files, lines } = totals(data);
    if (data.files > 0) {
      // A window for the files, and below it a field for the lines.
      const window = { w: r * 0.34 + files.length * 15, h: r * 0.17, y: at.y - r * 0.4 };
      g.save();
      g.globalAlpha *= show;
      const frameOf = new Path2D();
      frameOf.roundRect(at.x - window.w / 2 - 4, window.y - window.h / 2 - 4, window.w + 8, window.h + 8, 9);
      bevel(g, frameOf, gold, 1.5);
      g.fillStyle = mix(panel, BLACK, 0.4);
      g.beginPath();
      g.roundRect(at.x - window.w / 2, window.y - window.h / 2, window.w, window.h, 6);
      g.fill();
      sign(g, scene, { x: at.x - window.w / 2 + r * 0.1, y: window.y }, r * 0.05);
      write(g, scene, files, at.x + r * 0.07, window.y + 2, { size: 40, weight: 800, align: "center", color: onPanel });
      g.restore();
      const size = clamp((r * 1.2) / (lines.length * 0.62), 26, 46);
      const y = at.y + r * 0.42;
      const [plus, minus] = lines.split(" ");
      const char = size * 0.602;
      const from = at.x - (lines.length * char) / 2;
      write(g, scene, plus ?? "", from, y, { size, weight: 800, color: data.ok ? good : onPanel, alpha: show });
      if (minus) write(g, scene, minus, from + ((plus ?? "").length + 1) * char, y, { size, weight: 800, color: data.ok ? mutedOnPanel : bad, alpha: show });
      for (const side of [-1, 1]) line(g, { x: at.x + side * r * 0.06, y: y + size }, { x: at.x + side * r * 0.3, y: y + size }, 2, fade(gold, 0.7 * show));
    }
    // The hands go around and slow down, until they stand apart like open arms. If it ends badly, they stop short.
    const run = easeOut(part(p, 0.16, data.ok ? 0.8 : 0.56));
    const stuck = data.ok ? 0 : 0.02 * Math.sin(age * 21) * Math.exp(-3 * Math.max(0, p - 0.56) * 4) * part(p, 0.5, 0.56);
    const rest = data.ok ? { hour: Math.PI * 2 - 1.02, minute: Math.PI * 4 + 1.02, second: Math.PI * 7.5 } : { hour: Math.PI * 2 - 2.2, minute: Math.PI * 4 - 0.95, second: Math.PI * 6 + 2.2 };
    const rise = part(p, 0.1, 0.2);
    g.save();
    g.globalAlpha *= rise;
    hand(g, at, -Math.PI / 2 + rest.hour * run, r * 0.5, tones(gold).light, 8);
    hand(g, at, -Math.PI / 2 + rest.minute * run + stuck, r * 0.76, tones(gold).light, 11);
    const color = data.ok ? good : bad;
    const tip = -Math.PI / 2 + rest.second * run + stuck * 2;
    line(g, around(at, -r * 0.2, tip), around(at, r * 0.9, tip), 3.5, color);
    disc(g, around(at, -r * 0.2, tip), 7, color);
    button(g, at, r * 0.045, gold, 1.5);
    disc(g, at, r * 0.016, color);
    g.restore();
    // Glass, with one flat light on it.
    const glass = easeInOut(part(p, 0.24, 0.5));
    g.save();
    g.beginPath();
    g.arc(at.x, at.y, r * 0.995, 0, Math.PI * 2);
    g.clip();
    for (const [shift, wide, share] of [[-0.62, 0.34, 0.05], [-0.2, 0.1, 0.06]] as const) {
      const x = at.x + (shift - 2.2 * (1 - glass)) * r;
      g.beginPath();
      g.moveTo(x + r * 0.5, at.y - r);
      g.lineTo(x + r * (0.5 + wide), at.y - r);
      g.lineTo(x + r * (wide - 0.5), at.y + r);
      g.lineTo(x - r * 0.5, at.y + r);
      g.closePath();
      g.fillStyle = fade(WHITE, share);
      g.fill();
    }
    g.restore();
    g.restore();
  },
});

/**
 * The movement gets a case with a glass back, so that it can be seen running
 * on. Around it, the ring of minutes is the session itself: every step has as
 * much of it as it took time, in the color of what it did.
 */
export const casing = defineAnimation<"end">({
  id: "clockwork/casing",
  handles: "end",
  draw(g, { data, p, scene, theme, frame }) {
    const { panel, onPanel, good, bad, look, agent, mutedOnPanel } = theme.colors;
    const gold = gilt(scene);
    const { at, r: size } = closing(frame);
    const shut = easeInOut(part(p, 0.02, 0.3));
    const r = size * (1 + 1.5 * (1 - shut));
    const inner = r * 0.86;
    const bench = new Path2D();
    bench.rect(0, 0, frame.width, frame.height);
    bench.moveTo(at.x + inner, at.y);
    bench.arc(at.x, at.y, inner, 0, Math.PI * 2, true);
    g.fillStyle = fade(mix(scene.scenery.sky, BLACK, 0.35), 0.93 * part(shut, 0, 0.5));
    g.fill(bench);
    const body = new Path2D();
    body.arc(at.x, at.y, r * 1.06, 0, Math.PI * 2);
    body.moveTo(at.x + inner, at.y);
    body.arc(at.x, at.y, inner, 0, Math.PI * 2);
    cast(g, body, 14, 0.4, "evenodd");
    bevel(g, body, gold, 2.5, "evenodd");
    sheen(g, at, r * 1.005, r * 1.055, 1);
    const track = new Path2D();
    track.arc(at.x, at.y, r, 0, Math.PI * 2);
    track.moveTo(at.x + inner * 1.012, at.y);
    track.arc(at.x, at.y, inner * 1.012, 0, Math.PI * 2);
    g.fillStyle = panel;
    g.fill(track, "evenodd");
    const done = easeInOut(part(p, 0.26, 0.74));
    const whole = scene.steps.at(-1)?.start ?? scene.duration;
    const middle = (r + inner * 1.012) / 2;
    const thick = (r - inner) * 0.52;
    for (const { step, start, end } of scene.steps) {
      if (step.action === "end") continue;
      const [from, to] = [start / whole, Math.min(end / whole, done)];
      if (to <= from) continue;
      const color = step.action === "edit" || step.action === "commit" ? good : step.action === "run" ? (step.data.ok ? mix(good, WHITE, 0.55) : bad) : step.action === "read" || step.action === "search" || step.action === "web" ? look : agent;
      g.beginPath();
      // A hair of room between two steps, if they are long enough for it.
      const room = Math.min(0.006, (to - from) * Math.PI * 0.25);
      g.arc(at.x, at.y, middle, -Math.PI / 2 + from * Math.PI * 2 + room, -Math.PI / 2 + to * Math.PI * 2 - room);
      g.lineWidth = step.action === "run" || step.action === "commit" ? thick : thick * 0.55;
      g.strokeStyle = color;
      g.stroke();
    }
    for (let mark = 0; mark < 12; mark++) {
      const turn = -Math.PI / 2 + (mark / 12) * Math.PI * 2;
      line(g, around(at, r * 1.012, turn), around(at, r * 1.05, turn), mark ? 4 : 9, tones(gold).edge);
    }
    if (done > 0 && done < 1) {
      const turn = -Math.PI / 2 + done * Math.PI * 2;
      const [tip, a, b] = [around(at, inner * 1.0, turn), around(at, inner * 0.94, turn - 0.035), around(at, inner * 0.94, turn + 0.035)];
      g.beginPath();
      g.moveTo(tip.x, tip.y);
      g.lineTo(a.x, a.y);
      g.lineTo(b.x, b.y);
      g.closePath();
      g.fillStyle = onPanel;
      g.fill();
    }
    groove(g, at, inner * 0.995, 2, gold);
    // Light slides over the glass once, as the case is turned in the hand.
    const slide = part(p, 0.3, 0.9);
    g.save();
    g.beginPath();
    g.arc(at.x, at.y, inner * 0.99, 0, Math.PI * 2);
    g.clip();
    for (const [shift, wide, share] of [[0, 0.5, 0.06], [0.62, 0.14, 0.08]] as const) {
      const x = at.x + (-2.6 + shift + 1.9 * easeOut(slide)) * inner;
      g.beginPath();
      g.moveTo(x + inner * 0.5, at.y - inner);
      g.lineTo(x + inner * (0.5 + wide), at.y - inner);
      g.lineTo(x + inner * (wide - 0.5), at.y + inner);
      g.lineTo(x - inner * 0.5, at.y + inner);
      g.closePath();
      g.fillStyle = fade(WHITE, share);
      g.fill();
    }
    g.restore();
    if (data.files === 0) return;
    const { files, lines } = totals(data);
    const show = pop(part(p, 0.3, 0.42));
    if (show <= 0) return;
    const text = `${files}  ${lines}`;
    const char = 34 * 0.602;
    const w = text.length * char + 132;
    const y = frame.height - 78;
    g.save();
    g.globalAlpha *= clamp(show);
    const plate = new Path2D();
    plate.roundRect(frame.width / 2 - w / 2, y - 34, w, 68, 12);
    bevel(g, plate, gold, 2);
    g.fillStyle = panel;
    g.beginPath();
    g.roundRect(frame.width / 2 - w / 2 + 5, y - 29, w - 10, 58, 8);
    g.fill();
    const left = frame.width / 2 - w / 2 + 92;
    sign(g, scene, { x: left - 42, y }, 20);
    const [plus, minus] = lines.split(" ");
    write(g, scene, files, left, y + 2, { size: 34, weight: 800, color: onPanel });
    write(g, scene, plus ?? "", left + (files.length + 2) * char, y + 2, { size: 34, weight: 800, color: data.ok ? good : onPanel });
    if (minus) write(g, scene, minus, left + (files.length + 3 + (plus ?? "").length) * char, y + 2, { size: 34, weight: 800, color: data.ok ? mutedOnPanel : bad });
    g.restore();
    if (!data.ok && movementOf(scene)) ring(g, at, r * 1.06, 4, fade(bad, part(p, 0.4, 0.6)));
  },
});
