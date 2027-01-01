import { clamp, easeInOut, fade, mix, part, type Brush, type Scene } from "@atogaki/stage";
import { dial, paint, plate, transport } from "./hardware.js";
import { ownColor } from "./kit.js";
import type { Song } from "./song.js";

/**
 * The song so far in the window of the deck: every track is a hairline, and
 * every clip a dash in its color. It always shows the whole tape, so it also
 * tells how much of the film is left.
 */
function overview(g: Brush, scene: Scene, song: Song): void {
  const { t, theme } = scene;
  const box = song.display(t);
  const shown = part(t, 0, 0.01) * easeInOut(part(song.tape(t), 0, 0.3)) * (1 - song.finale(t));
  if (shown <= 0) return;
  const inner = { x: box.x + 18, y: box.y + 14, w: box.w - 36, h: box.h - 28 };
  const order = song.folders.flatMap(({ tracks }) => tracks);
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

/** The machine along the bottom of the frame: reels, the window, and the meters. */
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
  g.save();
  g.translate(0, away);
  transport(g, scene, song.desk, song);
  g.restore();
  const box = song.display(t);
  plate(g, { x: box.x - 4, y: box.y - 4, w: box.w + 8, h: box.h + 8 }, 14, mix(color, metal, 0.3));
  plate(g, { x: box.x - 2, y: box.y - 2, w: box.w + 4, h: box.h + 4 }, 12, dark);
  plate(g, box, 10, theme.colors.panel);
  overview(g, scene, song);
  // Needles are slow, so each meter shows a slightly different moment.
  for (const [index, face] of dials.entries()) {
    let sum = 0;
    for (let back = 0; back < 4; back++) sum += song.master(Math.max(0, t - index * 0.03 - back * 0.035)) / 4;
    dial(g, scene, { ...face, y: face.y + away }, clamp(sum * (1 - 0.06 * index), 0, 1.06));
  }
}
