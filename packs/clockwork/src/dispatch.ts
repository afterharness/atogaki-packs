import { clamp, defineAnimation, easeInOut, easeOut, fade, measure, mix, part, pulse, ring, safeBottom, tag, type Brush, type Point, type Scene, type Shot, type TextStyle } from "@atogaki/stage";
import { around, changedFiles, clearOfNames, engrave, hand, line, onScreen, pop, wheelOn, type Shown } from "./kit.js";
import { bevel, button, cast, disc, jewel, ruby, screw, tones } from "./metal.js";
import { movementOf } from "./movement.js";
import { metals } from "./plate.js";

/** What goes beyond the work on single wheels: requests, commits, and the start of subagents. */

const WHITE = "#ffffff";
const BLACK = "#000000";

/** The gold of everything that is laid over the movement. It stays the same while the plate gets warmer. */
const gilt = ({ theme }: Scene): string => mix(theme.colors.files[0] as string, WHITE, 0.12);

/** Where a request starts: at the barrel, or at the agent in the world of another pack. */
const origin = (scene: Scene, agent: Point): Point => {
  const movement = movementOf(scene);
  return movement ? onScreen(scene, movement.train.barrel) : { x: agent.x, y: agent.y };
};

/** A thin rod leaves the movement at the side, with the crown at its end. A request runs out along it, and the answer runs back in. */
export const stem = defineAnimation<"web">({
  id: "clockwork/stem",
  handles: "web",
  draw(g, { data, p, out, scene, theme, frame, agent }) {
    const { look, good } = theme.colors;
    const { steel } = metals(scene);
    const gold = gilt(scene);
    const from = origin(scene, agent);
    const way = from.x > frame.width / 2 ? 1 : -1;
    const slide = easeInOut(part(p, 0, 0.24)) * (1 - easeInOut(out));
    const edge = way > 0 ? frame.width : 0;
    // The crown stays in view, with its name on the inner side of it.
    const end = from.x + (edge - way * 92 - from.x) * slide;
    const y = clamp(from.y, Math.max(scene.inset, 40) + 110, safeBottom(frame, 0) - 190);
    const bright = mix(steel, WHITE, 0.45);
    const turn = (part(p, 0.34, 0.5) - part(p, 0.5, 0.62) * 0.5) * 5;
    const rod = new Path2D();
    rod.rect(Math.min(from.x, end), y - 5, Math.abs(end - from.x), 10);
    const collars = new Path2D();
    for (const share of [0.16, 0.3, 0.86]) collars.roundRect(from.x + (end - from.x) * share - 9, y - 10, 18, 20, 3);
    const crown = new Path2D();
    crown.roundRect(way > 0 ? end - 6 : end - 58, y - 62, 64, 124, 12);
    const neck = new Path2D();
    neck.roundRect(way > 0 ? end - 24 : end + 2, y - 26, 22, 52, 4);
    for (const path of [rod, collars, neck, crown]) cast(g, path, 12, 0.36);
    bevel(g, rod, bright, 1.2);
    g.fillStyle = fade(tones(bright).edge, 0.5);
    g.fillRect(Math.min(from.x, end), y + 1.5, Math.abs(end - from.x), 2);
    bevel(g, collars, bright, 1.2);
    bevel(g, neck, mix(gold, BLACK, 0.15), 1.5);
    bevel(g, crown, gold, 2);
    // Its ridges run on as it turns.
    g.save();
    g.clip(crown);
    for (let ridge = 0; ridge < 13; ridge++) {
      const angle = ((ridge / 13 + turn / 13) % 1) * Math.PI;
      const at = y - 62 * Math.cos(angle);
      g.fillStyle = fade(tones(gold).edge, 0.25 + 0.55 * Math.sin(angle));
      g.fillRect(way > 0 ? end + 2 : end - 58, at - 1.5 - 1.5 * Math.sin(angle), 48, 1.5 + 3 * Math.sin(angle));
    }
    g.restore();
    button(g, { x: from.x, y }, 17 * pop(part(p, 0.02, 0.14)) * (1 - out), bright, 1.5);
    for (const [start, back] of [[0.24, false], [0.58, true], [0.66, true]] as const) {
      const k = easeInOut(part(p, start, start + 0.24));
      if (k <= 0 || k >= 1) continue;
      const x = from.x + (end - from.x) * (back ? 1 - k : k);
      const color = back ? good : look;
      // A sleeve of light that slides along, with a tail behind it.
      for (let tail = 5; tail >= 0; tail--) {
        g.beginPath();
        g.roundRect(x - 11 + (back ? 1 : -1) * way * tail * 15, y - 11 + tail, 22, 22 - tail * 2, 5);
        g.fillStyle = fade(tail ? color : mix(color, WHITE, 0.45), tail ? 0.5 - tail * 0.08 : 1);
        g.fill();
      }
    }
    for (const [at, color] of [[0.47, look], [0.82, good]] as const) {
      const k = part(p, at, at + 0.16);
      const spot = at < 0.5 ? { x: end + way * 26, y } : { x: from.x, y };
      if (k > 0 && k < 1) ring(g, spot, (at < 0.5 ? 74 : 20) + 44 * easeOut(k), 4 * (1 - k), fade(color, 1 - out));
    }
    tag(g, scene, data.host, { x: end - way * 24, y: y - 84 }, { size: 26, alpha: part(p, 0.14, 0.28) * (1 - out) });
  },
});

/** A hammer strikes a gong, a wire that is bent around the movement. The sound goes out through the corner, and an echo comes back. */
export const gong = defineAnimation<"web">({
  id: "clockwork/gong",
  handles: "web",
  draw(g, { data, p, out, age, seconds, scene, theme, frame, agent }) {
    const { look, good } = theme.colors;
    const { blue, steel } = metals(scene);
    const gold = gilt(scene);
    const at = origin(scene, agent);
    const alpha = 1 - out;
    const side = at.x > frame.width / 2 ? -1 : 1;
    const r = clamp(Math.min(frame.width, frame.height) * 0.28, 170, 320);
    const show = easeInOut(part(p, 0.02, 0.24)) * alpha;
    // The corner that the sound goes to has the name of the host.
    const goal = { x: frame.width / 2 + side * frame.width * 0.3, y: Math.max(scene.inset + 90, frame.height * 0.17) };
    const aim = Math.atan2(goal.y - at.y, goal.x - at.x);
    const strikes = [0.28, 0.68];
    const ringing = (share: number): number => strikes.reduce((sum, hit, index) => {
      const since = age - seconds * hit;
      return since < 0 ? sum : sum + (index ? 5 : 8) * Math.exp(-since * 4) * Math.sin(since * 74) * Math.sin(share * Math.PI * 3);
    }, 0);
    const wire = new Path2D();
    const steps = 90;
    const arc = Math.PI * 1.55 * show;
    for (let step = 0; step <= steps; step++) {
      const k = step / steps;
      const spot = around(at, r + 26 * k + ringing(k), aim + Math.PI - 0.5 + k * arc);
      step === 0 ? wire.moveTo(spot.x, spot.y) : wire.lineTo(spot.x, spot.y);
    }
    g.lineCap = "round";
    g.lineJoin = "round";
    if (show > 0) {
      for (const [shift, width, color] of [[9, 9, fade(BLACK, 0.34)], [0.8, 9, tones(blue).edge], [0, 7, mix(blue, WHITE, 0.22)], [-1.4, 2, fade(WHITE, 0.55)]] as const) {
        g.save();
        g.translate(shift * 0.66, shift * 0.75);
        g.lineWidth = width;
        g.strokeStyle = color;
        g.stroke(wire);
        g.restore();
      }
      const foot = around(at, r, aim + Math.PI - 0.5);
      button(g, foot, 19 * show, gold, 2);
      screw(g, foot, 10 * show, blue, 0.8);
      // The hammer comes from inside, and falls back after each stroke.
      const blow = Math.max(...strikes.map((hit) => easeInOut(part(p, hit - 0.07, hit)) * (1 - easeOut(part(p, hit + 0.01, hit + 0.14)))));
      const where = aim + Math.PI - 0.06;
      const pivot = around(at, r * 0.5, where + 0.55);
      const head = around(at, r - 26 - 54 * (1 - blow), where);
      const arm = new Path2D();
      arm.moveTo(pivot.x, pivot.y);
      arm.lineTo(head.x, head.y);
      g.save();
      g.globalAlpha *= show;
      for (const [shift, width, color] of [[9, 12, fade(BLACK, 0.34)], [0, 12, tones(steel).edge], [-0.6, 9, mix(steel, WHITE, 0.35)]] as const) {
        g.save();
        g.translate(shift * 0.66, shift * 0.75);
        g.lineWidth = width;
        g.strokeStyle = color;
        g.stroke(arm);
        g.restore();
      }
      button(g, head, 20, mix(steel, WHITE, 0.4), 2);
      button(g, pivot, 13, gold, 1.5);
      g.restore();
    }
    g.lineCap = "butt";
    const origins = around(at, r, aim);
    const far = Math.hypot(goal.x - origins.x, goal.y - origins.y);
    for (const [index, hit] of strikes.entries()) {
      for (let front = 0; front < 4; front++) {
        const k = part(p, hit + front * 0.035, hit + 0.3 + front * 0.035);
        if (k <= 0 || k >= 1) continue;
        // The first goes out to the corner. The echo comes in from there.
        const center = index ? goal : origins;
        const turn = index ? aim + Math.PI : aim;
        g.beginPath();
        g.arc(center.x, center.y, 24 + far * easeOut(k), turn - 0.42, turn + 0.42);
        g.lineWidth = 5 * (1 - k) + 1;
        g.strokeStyle = fade(index ? good : look, pulse(k) ** 0.6 * alpha);
        g.stroke();
      }
    }
    tag(g, scene, data.host, goal, { size: 26, anchor: "center", alpha: part(p, 0.14, 0.28) * alpha });
  },
});

/** What a commit says, engraved on a gold plate at the bottom of the frame. */
function inscription(g: Brush, { data, p, out, scene, frame, theme }: Shot<"commit">): void {
  const gold = gilt(scene);
  const show = easeOut(part(p, 0, 0.14)) * (1 - easeInOut(out));
  if (show <= 0) return;
  const room = Math.min(frame.width - 260, frame.safe.w - 124);
  let size = 46;
  const style = (): Omit<TextStyle, "color"> => ({ size, weight: 800, font: theme.fonts.display });
  const wide = () => measure(g, scene, data.subject, { ...style(), color: gold });
  while (size > 26 && wide() > room) size -= 2;
  let text = data.subject;
  while (text.length > 8 && measure(g, scene, `${text}…`, { ...style(), color: gold }) > room) text = text.slice(0, -1);
  if (text !== data.subject) text = `${text.trimEnd()}…`;
  const w = measure(g, scene, text, { ...style(), color: gold }) + 124;
  const box = { x: (frame.width - w) / 2, y: safeBottom(frame, 46) - 78 + 130 * (1 - show), w, h: 78 };
  const path = new Path2D();
  path.roundRect(box.x, box.y, box.w, box.h, 12);
  cast(g, path, 11, 0.4);
  bevel(g, path, gold, 2);
  const rim = new Path2D();
  rim.roundRect(box.x + 8, box.y + 8, box.w - 16, box.h - 16, 7);
  g.lineWidth = 1.5;
  g.strokeStyle = fade(tones(gold).edge, 0.6);
  g.stroke(rim);
  for (const side of [0, 1]) screw(g, { x: box.x + 30 + side * (box.w - 60), y: box.y + 39 }, 9, metals(scene).blue, 0.6 + side * 1.4);
  engrave(g, scene, text.slice(0, Math.ceil(text.length * part(p, 0.02, 0.38))), box.x + 62, box.y + 41, style(), gold);
}

/** The wheels that a commit is about, largest first, and no more than can be seen to belong together. */
function covered(scene: Scene, most: number): Shown[] {
  const files = changedFiles(scene);
  return (files.length > 0 ? files : scene.files.filter((file) => file.born > 0.5)).map((file) => wheelOn(scene, file)).sort((a, b) => b.r - a.r).slice(0, most);
}

/** A bridge is laid over the changed wheels, holds each of them at its bearing, and is screwed down. */
export const bridge = defineAnimation<"commit">({
  id: "clockwork/bridge",
  handles: "commit",
  draw(g, shot) {
    const { p, out, scene, theme, frame } = shot;
    const { good } = theme.colors;
    const gold = gilt(scene);
    const { blue } = metals(scene);
    const wheels = covered(scene, 7);
    const down = easeInOut(part(p, 0.08, 0.42));
    const gone = easeInOut(out);
    if (wheels.length > 0 && down > 0 && gone < 1) {
      const center = { x: wheels.reduce((sum, { at }) => sum + at.x, 0) / wheels.length, y: wheels.reduce((sum, { at }) => sum + at.y, 0) / wheels.length };
      const height = 70 * (1 - down) + 9;
      const size = 1 + 0.16 * (1 - down);
      const put = ({ x, y }: Point): Point => ({ x: center.x + (x - center.x) * size, y: center.y + (y - center.y) * size - 40 * (1 - down) });
      const arms = new Path2D();
      for (const { at } of wheels) {
        const [from, to] = [put(center), put(at)];
        // Each arm bends a little, all of them to the same side, as if they had been drawn with a template.
        const bend = { x: (from.x + to.x) / 2 - (to.y - from.y) * 0.13, y: (from.y + to.y) / 2 + (to.x - from.x) * 0.13 };
        arms.moveTo(from.x, from.y);
        arms.quadraticCurveTo(bend.x, bend.y, to.x, to.y);
      }
      const [hub, wide] = [clamp(frame.height * 0.045, 40, 52), 30];
      g.save();
      // Names stay on top, as the bridge is only there for a moment.
      clearOfNames(g, scene);
      g.globalAlpha *= part(down, 0, 0.25) * (1 - gone);
      g.lineCap = "round";
      /** All parts as one shape in one tone: arms, the rings at their ends, and the hub. */
      const layer = (color: string, grow: number, shift: number) => {
        g.save();
        g.translate(shift * 0.66, shift * 0.75);
        g.lineWidth = wide + grow * 2;
        g.strokeStyle = color;
        g.stroke(arms);
        g.fillStyle = color;
        g.beginPath();
        for (const [spot, r] of [[put(center), hub] as const, ...wheels.map(({ at }) => [put(at), wide * 0.92] as const)]) {
          g.moveTo(spot.x + r + grow, spot.y);
          g.arc(spot.x, spot.y, r + grow, 0, Math.PI * 2);
        }
        g.fill();
        g.restore();
      };
      const body = mix(gold, scene.scenery.ground, 0.12);
      // One flat shadow, as a see-through one would show where the arms overlap.
      g.save();
      g.globalAlpha *= 0.999;
      layer(mix(metals(scene).pocket, BLACK, 0.45), 0, height);
      g.restore();
      layer(tones(body).edge, 0.6, 1.6);
      layer(tones(body).shine, 0.6, -1.6);
      layer(body, 0, 0);
      g.lineWidth = 2;
      g.strokeStyle = fade(tones(body).edge, 0.4);
      g.lineCap = "butt";
      g.stroke(arms);
      g.restore();
      g.save();
      g.globalAlpha *= 1 - gone;
      const set = part(p, 0.44, 0.52);
      for (const { at } of wheels) {
        const spot = put(at);
        jewel(g, spot, 19 * part(down, 0.5, 1), gold, ruby(theme.colors));
        if (set > 0 && set < 1) ring(g, spot, 24 + 34 * easeOut(set), 4 * (1 - set), good);
      }
      // One screw turns home, and holds it all.
      const home = easeInOut(part(p, 0.44, 0.8));
      const middle = put(center);
      const head = 31 * (1 + 0.4 * (1 - home)) * part(p, 0.36, 0.46);
      disc(g, middle, hub * 0.74, tones(body).edge);
      disc(g, { x: middle.x + 1, y: middle.y + 1 }, hub * 0.7, tones(body).dark);
      if (head > 1) {
        disc(g, { x: middle.x + 12 * (1 - home), y: middle.y + 14 * (1 - home) }, head, fade(BLACK, 0.3));
        screw(g, middle, head, blue, 0.5 + home * 13);
      }
      const firm = part(p, 0.8, 0.96);
      if (firm > 0 && firm < 1) ring(g, middle, hub + 70 * easeOut(firm), 5 * (1 - firm), good);
      g.restore();
    }
    inscription(g, shot);
  },
});

/** A ruby for each changed wheel: they come out of a tray in a row, and a press sets them all at once. */
export const rubies = defineAnimation<"commit">({
  id: "clockwork/rubies",
  handles: "commit",
  draw(g, shot) {
    const { p, out, scene, theme, frame } = shot;
    const { good, panel } = theme.colors;
    const gold = gilt(scene);
    const stone = ruby(theme.colors);
    const wheels = covered(scene, 14).sort((a, b) => a.at.x - b.at.x);
    const show = easeOut(part(p, 0.02, 0.14)) * (1 - easeInOut(part(p, 0.42, 0.56)));
    const gap = Math.min(70, (frame.width - 220) / Math.max(1, wheels.length));
    const top = Math.max(38, scene.inset) + 46;
    const spot = (index: number): Point => ({ x: frame.width / 2 + (index - (wheels.length - 1) / 2) * gap, y: top - 130 * (1 - show) });
    if (show > 0) {
      const tray = new Path2D();
      const wide = wheels.length * gap + 44;
      tray.roundRect(frame.width / 2 - wide / 2, spot(0).y - 42, wide, 84, 16);
      cast(g, tray, 12, 0.38);
      bevel(g, tray, mix(gold, BLACK, 0.25), 2);
      const bed = new Path2D();
      bed.roundRect(frame.width / 2 - wide / 2 + 9, spot(0).y - 33, wide - 18, 66, 10);
      g.fillStyle = panel;
      g.fill(bed);
      for (const index of wheels.keys()) disc(g, spot(index), 20, mix(panel, BLACK, 0.5));
    }
    for (const [index, { at, r }] of wheels.entries()) {
      const late = (index / wheels.length) * 0.14;
      const k = easeInOut(part(p, 0.14 + late, 0.36 + late));
      const from = spot(index);
      const sink = part(p, 0.52, 0.6);
      const here = { x: from.x + (at.x - from.x) * k, y: from.y + (at.y - from.y) * k - Math.sin(k * Math.PI) * 50 };
      const size = (18 + 15 * Math.sin(k * Math.PI)) * (1 - 0.25 * easeInOut(sink));
      if (out < 1 && part(p, 0.03, 0.1) > 0) {
        g.save();
        g.globalAlpha *= part(p, 0.03, 0.1) * (1 - part(p, 0.84, 0.95)) * (1 - out);
        disc(g, { x: here.x + 4 + 24 * Math.sin(k * Math.PI), y: here.y + 5 + 28 * Math.sin(k * Math.PI) }, size, fade(BLACK, 0.34));
        jewel(g, here, size, gold, stone);
        g.restore();
      }
      // The press: a ring that closes around the stone and lets go.
      const close = part(p, 0.38, 0.52);
      const left = 1 - part(p, 0.6, 0.8);
      if (close > 0 && left > 0) {
        ring(g, at, 27 + (r * 0.75 - 10) * (1 - easeInOut(close)), 4, fade(mix(gold, WHITE, 0.3), Math.min(1, close * 3) * left * (1 - out)));
        const flash = part(p, 0.52, 0.74);
        if (flash > 0) {
          ring(g, at, 27 + r * 0.8 * easeOut(flash), 5 * (1 - flash), fade(good, 1 - out));
          for (let ray = 0; ray < 8; ray++) line(g, around(at, 30 + 16 * flash, (ray * Math.PI) / 4 + 0.39), around(at, 38 + 26 * flash, (ray * Math.PI) / 4 + 0.39), 3 * (1 - flash), fade(mix(good, WHITE, 0.4), 1 - out));
        }
      }
    }
    inscription(g, shot);
  },
});

/** Where the names of new subagents go: around the axis, in two columns if there are many. */
function posts(scene: Scene, axis: Point, count: number): Point[] {
  const { width, height, safe } = scene.frame;
  const isWide = width > height;
  const top = Math.max(scene.inset, 40) + 60;
  const bottom = safeBottom(scene.frame, 0) - 110;
  if (count <= 3) {
    const reach = { x: width * (isWide ? 0.25 : 0.27), y: safe.h * 0.27 };
    const angles = count === 1 ? [-0.6] : count === 2 ? [Math.PI, 0] : [Math.PI + 0.25, -Math.PI / 2 + 0.01, -0.25];
    return angles.map((angle) => ({ x: clamp(axis.x + Math.cos(angle) * reach.x, 210, width - 210), y: clamp(axis.y + Math.sin(angle) * reach.y, top, bottom) }));
  }
  const left = Math.ceil(count / 2);
  return Array.from({ length: count }, (_, index) => {
    const isLeft = index < left;
    const [nth, of] = isLeft ? [index, left] : [index - left, count - left];
    const gap = Math.min(130, (bottom - top) / Math.max(1, left - 1));
    const middle = clamp(axis.y, top + ((of - 1) / 2) * gap, bottom - ((of - 1) / 2) * gap);
    const x = clamp(axis.x + (isLeft ? -1 : 1) * width * (isWide ? 0.24 : 0.26), 220, width - 220);
    return { x, y: middle + (nth - (of - 1) / 2) * gap };
  });
}

/** Hands unfold from one axis like a fan, one for each new subagent and in its color, and each points to a name. */
export const hands = defineAnimation<"spawn">({
  id: "clockwork/hands",
  handles: "spawn",
  draw(g, { data, p, out, scene, theme, agent }) {
    const { colors } = theme;
    const gold = gilt(scene);
    const axis = origin(scene, agent);
    const places = posts(scene, axis, data.agents.length);
    const alpha = 1 - out;
    const show = part(p, 0.02, 0.12) * alpha;
    const all = data.agents.map((item, index) => {
      const goal = places[index] as Point;
      const late = (index / data.agents.length) * 0.16;
      const k = easeInOut(part(p, 0.12 + late, 0.46 + late));
      const aim = Math.atan2(goal.y - axis.y, goal.x - axis.x);
      // From the top, where they all lie on each other, each takes the shorter way.
      const turn = Math.atan2(Math.sin(aim + Math.PI / 2), Math.cos(aim + Math.PI / 2));
      const long = Math.max(70, Math.hypot(goal.x - axis.x, goal.y - axis.y) - 12);
      return { item, goal, k, angle: -Math.PI / 2 + turn * k, long: 190 + (long - 190) * k, color: scene.agents.find(({ id }) => id === item.id)?.color ?? colors.look };
    });
    g.save();
    g.globalAlpha *= show;
    for (const { angle, long, color } of all) hand(g, axis, angle, long, color, 10);
    button(g, axis, 27, gold, 2);
    jewel(g, axis, 17, gold, ruby(colors));
    g.restore();
    for (const { item, goal, k, color } of all) {
      const there = part(k, 0.86, 1);
      if (there <= 0) continue;
      ring(g, goal, 20 + 60 * easeOut(part(p, 0.5, 0.85)), 4 * (1 - part(p, 0.5, 0.85)) * there, fade(color, alpha));
      const box = tag(g, scene, item.name || "", goal, { size: 24, anchor: "center", alpha: item.name ? there * alpha : 0 });
      if (item.name) {
        g.fillStyle = fade(color, there * alpha);
        g.fillRect(box.x, box.y + box.h - 4, box.w, 4);
      }
    }
  },
});
