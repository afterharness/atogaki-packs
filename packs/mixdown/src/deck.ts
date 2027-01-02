import { clamp, easeInOut, fade, mix, part, phaseShares, type Brush, type Scene } from "@atogaki/stage";
import { dial, disc, paint, plate, transport } from "./hardware.js";
import { ownColor } from "./kit.js";
import type { Song } from "./song.js";

/** What the agent is busy with. Lamps are small and quick, so they also tell of a check or a commit that is over in less than a second. */
const busy = (scene: Scene) => phaseShares(scene, { fade: 0.2 });

/**
 * The song so far in the window of the deck: every clip is a dash in the color
 * of its track, and tracks that stay empty are left out. It always shows the whole tape, so it also
 * tells how much of the film is left.
 */
function overview(g: Brush, scene: Scene, song: Song): void {
  const { t, theme } = scene;
  const box = song.display(t);
  const shown = part(t, 0, 0.01) * easeInOut(part(song.tape(t), 0, 0.3)) * (1 - song.finale(t));
  if (shown <= 0) return;
  const inner = { x: box.x + 18, y: box.y + 14, w: box.w - 36, h: box.h - 28 };
  const order = song.folders.flatMap(({ tracks }) => tracks).filter(({ path }) => song.on(path).length > 0);
  const each = Math.min(9, inner.h / Math.max(1, order.length));
  const top = inner.y + (inner.h - each * order.length) / 2;
  const x = (place: number) => inner.x + (place / song.length) * inner.w;
  const row = new Map(order.map(({ path }, index) => [path, top + (index + 0.5) * each]));
  const head = song.tape(t);
  g.save();
  g.globalAlpha *= shown;
  for (const { kind, place, at } of song.marks) {
    if (t < at || (kind !== "fail" && kind !== "pass" && kind !== "commit")) continue;
    g.fillStyle = fade(kind === "fail" ? theme.colors.bad : kind === "pass" ? theme.colors.good : theme.colors.agent, 0.5);
    g.fillRect(x(place) - 1, inner.y, 2, inner.h);
  }
  for (const clip of song.clips) {
    if (t < clip.start) continue;
    const file = scene.file(clip.path);
    if (!file) continue;
    const high = Math.max(1.5, (clip.kind === "listen" ? 0.34 : 0.8) * each);
    const wrong = clip.faulty !== undefined && t > clip.faulty && (clip.cleared === undefined || t < clip.cleared);
    g.fillStyle = wrong ? theme.colors.bad : fade(ownColor(scene, file.group), clip.kind === "listen" ? 0.6 : 1);
    g.fillRect(x(clip.from), (row.get(clip.path) as number) - high / 2, Math.max(2, x(Math.min(clip.to, head)) - x(clip.from) - 1), high);
  }
  g.fillStyle = fade(theme.colors.mutedOnPanel, 0.07);
  g.fillRect(x(head), inner.y, inner.x + inner.w - x(head), inner.h);
  plate(g, { x: x(head) - 1, y: inner.y - 5, w: 2, h: inner.h + 10 }, 1, theme.colors.agent);
  g.restore();
}

/**
 * The keys of the machine, in the corner above the names: back, stop, play,
 * and record. They show what the tape is doing, so a failure is told here too.
 * Only play is lit while the agent looks around. As long as it changes
 * things, record is armed, and lights up fully with each take.
 */
export function keys(g: Brush, scene: Scene, song: Song): void {
  const { t, theme: { colors } } = scene;
  const { column, metal, dark } = paint(scene);
  const { names } = song.desk;
  const y = song.area(t).top - 8 - 46;
  const gap = 8;
  const w = (names - 18 - 14 - 3 * gap) / 4;
  const speed = (song.head(t + 0.03) - song.head(Math.max(0, t - 0.03))) / 0.04;
  const taking = Math.max(0, ...song.clips.map(({ kind, start, end }) => (kind === "take" ? part(t, start, start + 0.12) * (1 - part(t, end, end + 0.2)) : 0)));
  const { change, verify, ship } = busy(scene);
  const playing = clamp(speed);
  // How far each key is down, and how much of its light is on.
  const states = [
    [clamp(-speed), clamp(-speed), colors.agent], [song.halted(t), song.halted(t), colors.bad],
    [playing, playing * (1 - 0.65 * (change + verify + ship)), colors.agent], [Math.max(taking, change), Math.max(taking, 0.6 * change), colors.agent],
  ] as const;
  for (const [index, [down, on, color]] of states.entries()) {
    const box = { x: 18 + index * (w + gap), y: y + 2 * down, w, h: 34 };
    plate(g, { ...box, y: y + 3 }, 7, dark);
    plate(g, box, 7, mix(mix(column, metal, 0.24), color, 0.16 * on));
    const [x, middle, r] = [box.x + w / 2, box.y + 17, 8];
    const ink = mix(mix(column, metal, 0.85), color, on);
    const arrow = (from: number, to: number) => {
      g.beginPath();
      g.moveTo(from, middle - r);
      g.lineTo(to, middle);
      g.lineTo(from, middle + r);
      g.closePath();
      g.fillStyle = ink;
      g.fill();
    };
    if (index === 0) for (const side of [0, 11]) arrow(x + side, x + side - 11);
    if (index === 1) plate(g, { x: x - 7, y: middle - 7, w: 14, h: 14 }, 2, ink);
    if (index === 2) arrow(x - 6, x + 8);
    if (index === 3) disc(g, { x, y: middle }, r, ink);
  }
}

/**
 * The machine along the bottom of the frame: reels, the window, and the
 * meters. The meters are lit while the agent checks its work, as somebody
 * listens to what was recorded, and the window while it commits.
 */
export function deck(g: Brush, scene: Scene, song: Song): void {
  const { frame, theme, t } = scene;
  const { deck: top, dials } = song.desk;
  const { deck: color, edge, dark, metal } = paint(scene);
  g.fillStyle = color;
  g.fillRect(0, top, frame.width, frame.height - top);
  g.fillStyle = edge;
  g.fillRect(0, top, frame.width, 2);
  // Where the window needs the whole deck, the rest of it sinks out of sight.
  const away = 170 * song.credited(t);
  const { verify, ship } = busy(scene);
  g.save();
  g.translate(0, away);
  transport(g, scene, song.desk, song);
  g.restore();
  // Needles are slow, so each meter shows a slightly different moment.
  for (const [index, face] of dials.entries()) {
    let sum = 0;
    for (let back = 0; back < 4; back++) sum += song.master(Math.max(0, t - index * 0.03 - back * 0.035)) / 4;
    dial(g, scene, { ...face, y: face.y + away }, clamp(sum * (1 - 0.06 * index), 0, 1.06), verify);
  }
  const box = song.display(t);
  plate(g, { x: box.x - 4, y: box.y - 4, w: box.w + 8, h: box.h + 8 }, 14, mix(mix(color, metal, 0.3), theme.colors.agent, 0.85 * ship));
  plate(g, { x: box.x - 2, y: box.y - 2, w: box.w + 4, h: box.h + 4 }, 12, dark);
  plate(g, box, 10, theme.colors.panel);
  overview(g, scene, song);
}
