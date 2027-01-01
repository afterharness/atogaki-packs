import { clamp, defineAnimation, easeInOut, easeOut, mix, panel, part, pulse, scrolled, shortName, streamLines, type Brush, type Point, type Scene, type Shot } from "@atogaki/stage";
import { rounded, Track } from "./geometry.js";
import { colorOf, display, displayOf, noise, onMap, pop, route, serviceOf, sign, stationOf, stopOf } from "./kit.js";
import { capsule, cross, disc, inksOf, plate, stroke, tick } from "./print.js";
import { placeOf, stretchOf } from "./rails.js";
import { HALF, RADIUS } from "./service.js";
import { platforms, TRACKS, WIDTH } from "./shapes.js";
import { liveryOf, looseTrain, scaleOf, train } from "./trains.js";

/** Edits: works on the network, next to a display with the code. */

/** How far the code of an edit has been written, in step with its display. */
const written = (p: number): number => part(p, 0.1, 0.8);

/** A way from a station to a place beside the code, which leaves it between two rows of names. */
function link(from: Point, to: Point, step: number): Point[] {
  const way = Math.sign(to.x - from.x) || 1;
  const down = to.y >= from.y ? 1 : -1;
  const level = from.y + down * step;
  const drop = to.y - level;
  const slope = Math.min(Math.abs(drop), Math.abs(to.x - from.x) - step);
  // It begins where the train that stands at the station ends.
  return [{ x: from.x + way * step * 0.66, y: from.y + down * step * 0.66 }, { x: from.x + way * step, y: level }, { x: to.x - way * Math.max(0, slope), y: level }, { x: to.x, y: level + Math.sign(drop) * Math.max(0, slope) }, to];
}

/** The code is a line of its own. Every new row is a stop on it, every removed one is closed, and a train calls at them as they are written. */
export const newStops = defineAnimation<"edit">({
  id: "metro/new-stops",
  handles: "edit",
  abstract: false,
  needs: ["lines"],
  draw(g, shot) {
    const { visits, data, p, out, scene, theme, frame } = shot;
    const file = visits[0]?.file;
    const place = displayOf(shot);
    if (!file || !place) return void display(g, shot);
    const { box, style, color } = place;
    const inks = inksOf(scene);
    const at = stopOf(scene, file);
    const isWide = frame.width > frame.height;
    const side = at.x < box.x + box.w / 2 || !isWide ? -1 : 1;
    const x = side < 0 ? Math.max(28, box.x - 34) : Math.min(frame.width - 28, box.x + box.w + 34);
    const [top, low] = [box.y - 4, box.y + box.h];
    const show = part(p, 0.02, 0.14);
    g.save();
    g.globalAlpha *= 1 - out;
    if (isWide) {
      const end = { x, y: clamp(at.y, top + 40, low - 30) };
      route(g, scene, rounded(link(at, end, 36).map((point) => ({ ...point, r: 26 }))), easeInOut(part(p, 0.02, 0.18)), color, 11);
    }
    const { size, rows, visible, head } = panel(scene, data.lines, style);
    const row = size * 1.45;
    const typed = written(p);
    const progress = streamLines(rows, typed);
    const above = scrolled(rows, visible, typed);
    const rowY = (index: number) => box.y + size * 0.45 + head + (index - above + 0.5) * row;
    const now = progress.findIndex((done) => done < 1);
    const reached = clamp(now < 0 ? rowY(rows.length - 1) : rowY(now), top + 20, low - 10);
    const planned = [{ x, y: top }, { x, y: low }];
    stroke(g, planned, 19, inks.paper, { cap: "round" });
    stroke(g, [{ x, y: top }, { x, y: top + (low - top) * show }], 12, mix(inks.paper, color, 0.34), { dash: [10, 6] });
    if (p > 0.1) stroke(g, [{ x, y: top }, { x, y: reached }], 12, color, { cap: "round" });
    for (const [index, line] of rows.entries()) {
      const y = rowY(index);
      const done = progress[index] as number;
      if (line.more || line.op === " " || y < top + 12 || y > low - 4) continue;
      const k = pop(part(done, 0, 0.5)) * clamp((y - top - 12) / 12) * (typed > 0 ? 1 : 0);
      const r = 10.5 * k;
      if (line.op === "+") capsule(g, { x: x - r, y: y - r, w: r * 2, h: r * 2 }, mix(inks.paper, "#ffffff", 0.6), inks.ink, 3.4);
      else if (k > 0) {
        disc(g, { x, y }, 11.5 * k, inks.paper);
        cross(g, { x, y }, 6 * k, 4, inks.bad);
      }
    }
    if (show > 0.5 && typed < 1) looseTrain(g, scene, { x, y: reached }, Math.PI / 2, 1.35, { ...liveryOf(scene, { id: "main" }), cars: 1, stripe: theme.colors.agent });
    g.restore();
    display(g, shot);
  },
});

/** Strip of a display in which the ground is seen from the side. */
const STRIP = 124;

/** A tunnel is bored above the code: the machine advances as fast as the code is written, and leaves a lined tube behind. */
export const tunnel = defineAnimation<"edit">({
  id: "metro/tunnel",
  handles: "edit",
  abstract: false,
  needs: ["lines"],
  draw(g, shot) {
    const { p, scene, theme } = shot;
    display(g, shot, STRIP, (strip, { color }) => {
      const { colors } = theme;
      const earth = mix(colors.panel, colors.mutedOnPanel, 0.26);
      g.fillStyle = earth;
      g.fillRect(strip.x, strip.y, strip.w, strip.h);
      const middle = strip.y + strip.h * 0.52;
      const half = 33;
      for (let stone = 0; stone < 70; stone++) {
        const [x, y] = [strip.x + noise(stone, 3) * strip.w, strip.y + noise(stone, 11) * strip.h];
        const size = 3 + noise(stone, 17) * 6;
        plate(g, { x, y, w: size * 1.5, h: size }, mix(earth, stone % 3 ? colors.panel : colors.mutedOnPanel, 0.3), size * 0.3);
      }
      const head = strip.x + 70 + (strip.w - 84) * easeInOut(part(p, 0.06, 0.82));
      // The tube with a ring of lining for every few pixels, and a track on its floor.
      g.fillStyle = mix(colors.panel, "#000000", 0.25);
      g.fillRect(strip.x, middle - half, head - strip.x - 44, half * 2);
      for (const y of [middle - half - 7, middle + half]) {
        for (let x = strip.x; x < head - 50; x += 30) plate(g, { x: x + 1.5, y, w: 27, h: 7 }, colors.onPanel, 1.5);
      }
      stroke(g, [{ x: strip.x, y: middle }, { x: head - 50, y: middle }], 9, color);
      const livery = { ...liveryOf(scene, { id: "main" }), cars: 2 };
      looseTrain(g, scene, { x: Math.min(head - 150, strip.x - 50 + (head - strip.x) * 0.72), y: middle }, 0, 1.8, livery, mix(colors.panel, "#000000", 0.25));
      // The machine: a shield with a face of teeth that turn past.
      plate(g, { x: head - 62, y: middle - half - 9, w: 54, h: (half + 9) * 2 }, colors.onPanel, 7);
      for (const off of [-46, -32]) {
        g.fillStyle = mix(colors.onPanel, colors.panel, 0.25);
        g.fillRect(head + off, middle - half - 3, 6, half * 2 + 6);
      }
      plate(g, { x: head - 12, y: middle - half - 11, w: 15, h: (half + 11) * 2 }, colors.good, 5);
      for (let tooth = 0; tooth < 7; tooth++) {
        const share = (tooth / 7 + (p < 0.84 ? scene.t * 0.9 : 0)) % 1;
        const y = middle - half - 7 + share * (half + 7) * 2;
        g.beginPath();
        g.moveTo(head + 3, y - 6);
        g.lineTo(head + 13, y);
        g.lineTo(head + 3, y + 6);
        g.closePath();
        g.fillStyle = colors.good;
        g.fill();
      }
      for (let chip = 0; chip < 6; chip++) {
        const fly = (scene.t * 1.6 + chip / 6) % 1;
        if (p < 0.82) plate(g, { x: head + 10 + fly * 32, y: middle + (noise(chip, 5) - 0.5) * 74 * (0.4 + fly), w: 7 * (1 - fly), h: 7 * (1 - fly) }, colors.onPanel, 1);
      }
    });
  },
});

/** The line to the station is laid anew on the map: sleepers, then rails. */
export const trackLaying = defineAnimation<"edit">({
  id: "metro/track-laying",
  handles: "edit",
  draw(g, shot) {
    const { visits, data, p, out, scene } = shot;
    const file = visits[0]?.file;
    const station = file && stationOf(scene, file);
    if (file && station) {
      const { line, s } = station;
      const inks = inksOf(scene);
      const color = colorOf(scene, file);
      const branch = line.branches.find(({ stations }) => stations.includes(station));
      const inward = branch ? Math.sign(branch.root - branch.tip) : 1;
      // More lines are more track, but never so much that it leaves the picture.
      const long = clamp(90 + Math.sqrt(data.added + data.removed) * 22, 110, 250);
      const k = written(p);
      const pitch = 7.5;
      const count = Math.floor(long / pitch);
      onMap(g, scene, () => {
        g.globalAlpha *= 1 - out;
        const start = s + inward * long;
        const laid = stretchOf(line, start, start - inward * long * Math.min(1, k * 1.02));
        stroke(g, laid, 27, inks.paper);
        for (let index = 0; index <= count; index++) {
          const at = part(k, (index / count) * 0.92, (index / count) * 0.92 + 0.06);
          if (at <= 0) continue;
          const spot = start - inward * index * pitch;
          const [a, b] = [placeOf(line, spot - 1), placeOf(line, spot + 1)];
          const turn = Math.atan2(b.y - a.y, b.x - a.x) + Math.PI / 2;
          const half = 10.5 * pop(at);
          const middle = placeOf(line, spot);
          const fresh = 1 - part(k, (index / count) * 0.92 + 0.06, (index / count) * 0.92 + 0.22);
          stroke(g, [{ x: middle.x - Math.cos(turn) * half, y: middle.y - Math.sin(turn) * half }, { x: middle.x + Math.cos(turn) * half, y: middle.y + Math.sin(turn) * half }], 3.3, mix(inks.ink, inks.good, fresh));
        }
        const rails = stretchOf(line, start, start - inward * long * part(k, 0.1, 1));
        if (k > 0.1) {
          stroke(g, rails, 11.5, color);
          stroke(g, rails, 6.5, inks.paper);
          stroke(g, rails, 3.5, mix(inks.paper, color, 0.35));
        }
        if (k < 1) return;
        stroke(g, rails, 11.5 * easeOut(part(p, 0.8, 0.92)), color);
      });
      // The station and the train stand on top of the new track.
      onMap(g, scene, () => {
        g.globalAlpha *= 1 - out;
        const grown = platforms(file.lines) * TRACKS;
        capsule(g, station.level ? { x: station.x - RADIUS, y: station.y - RADIUS - grown, w: RADIUS * 2, h: RADIUS * 2 + grown } : { x: station.x - RADIUS - grown, y: station.y - RADIUS, w: RADIUS * 2 + grown, h: RADIUS * 2 }, mix(inks.paper, "#ffffff", 0.6), inks.ink, 3.2);
        const at = serviceOf(scene)?.position(shot.agent.id, scene.t);
        if (at) train(g, at, liveryOf(scene, shot.agent), scaleOf(scene), inks.paper);
      });
    }
    display(g, shot);
  },
});

/** Points are switched: the old way is closed and taken up, and the train takes the new one. */
export const points = defineAnimation<"edit">({
  id: "metro/points",
  handles: "edit",
  abstract: false,
  needs: ["lines"],
  draw(g, shot) {
    const { p, scene, theme } = shot;
    display(g, shot, STRIP, (strip, { color }) => {
      const { colors } = theme;
      const [high, low] = [strip.y + 34, strip.y + strip.h - 26];
      const fork = strip.x + strip.w * 0.34;
      const rise = low - high;
      const end = strip.x + strip.w + 30;
      const [old, fresh] = [
        rounded([{ x: strip.x - 20, y: low, r: 0 }, { x: end, y: low, r: 0 }]),
        rounded([{ x: strip.x - 20, y: low, r: 0 }, { x: fork, y: low, r: 46 }, { x: fork + rise, y: high, r: 46 }, { x: end, y: high, r: 0 }]),
      ];
      const width = 14;
      const turned = easeInOut(part(p, 0.3, 0.42));
      const gone = part(p, 0.2, 0.7);
      const grown = easeInOut(part(p, 0.08, 0.34));
      const [before, after] = [new Track(old), new Track(fresh)];
      stroke(g, before.slice(fork - strip.x + 50, before.length), width, mix(colors.panel, colors.bad, 0.9 - 0.45 * gone), { dash: [width * (1.4 - 0.7 * gone), width * (0.05 + 0.95 * gone)] });
      stroke(g, after.slice(0, after.length * grown), width, color);
      stroke(g, before.slice(0, fork - strip.x + 24), width, color);
      // The blade of the switch swings from the old way to the new one.
      const blade = { x: fork + 56, y: low - 32 * turned };
      stroke(g, [{ x: fork - 4, y: low }, blade], 6, colors.onPanel, { cap: "round" });
      disc(g, { x: fork - 4, y: low }, 8, colors.onPanel);
      disc(g, { x: fork - 4, y: low }, 3.6, colors.panel);
      const stop = { x: strip.x + strip.w * 0.64, y: low };
      const shut = pop(part(p, 0.34, 0.46));
      disc(g, stop, 20 * shut, colors.panel);
      cross(g, stop, 9 * shut, 6, colors.bad);
      const way = easeInOut(part(p, 0.44, 0.84));
      looseTrainOn(g, scene, after, 46 + (after.length + 60) * way, 1.85, colors.panel);
    });
  },
});

/** The main train somewhere on a track of an animation. */
function looseTrainOn(g: Brush, scene: Scene, track: Track, s: number, size: number, ground: string): void {
  train(g, { track, s }, { ...liveryOf(scene, { id: "main" }), cars: 2 }, size, ground);
}

/** A new station is opened: the train waits at a ribbon until the code stands, and is the first to run through it. */
export const opening = defineAnimation<"edit">({
  id: "metro/opening",
  handles: "edit",
  abstract: false,
  when: { created: true },
  needs: ["lines"],
  draw(g, shot) {
    const { p, scene, theme } = shot;
    display(g, shot, STRIP, (strip, { color }) => {
      const { colors } = theme;
      const rail = strip.y + strip.h * 0.5;
      const ribbon = strip.x + strip.w * 0.52;
      const laid = easeInOut(part(p, 0.04, 0.5));
      stroke(g, [{ x: strip.x, y: rail }, { x: strip.x + strip.w, y: rail }], 14, mix(colors.panel, color, 0.4), { dash: [13, 8] });
      stroke(g, [{ x: strip.x, y: rail }, { x: ribbon + (strip.x + strip.w + 20 - ribbon) * laid, y: rail }], 14, color);
      // The platforms grow behind the ribbon, tile by tile.
      const tiles = Math.floor((strip.w * 0.36) / 30);
      for (const y of [rail - 42, rail + 20]) {
        for (let tile = 0; tile < tiles; tile++) {
          const k = pop(part(p, 0.1 + (tile / tiles) * 0.5, 0.18 + (tile / tiles) * 0.5));
          if (k > 0) plate(g, { x: ribbon + 40 + tile * 30 + 13 * (1 - k), y: y + 11 * (1 - k), w: 26 * k, h: 22 * k }, mix(colors.good, colors.onPanel, tile % 2 ? 0 : 0.35), 3);
        }
      }
      const cut = easeOut(part(p, 0.82, 0.92));
      const way = easeInOut(part(p, 0.84, 1));
      const come = easeOut(part(p, 0.06, 0.26));
      looseTrain(g, scene, { x: strip.x - 60 + (ribbon - strip.x - 20) * come + (strip.w * 0.3) * way, y: rail }, 0, 1.85, { ...liveryOf(scene, { id: "main" }), cars: 2 }, colors.panel);
      for (const side of [-1, 1] as const) {
        const post = { x: ribbon, y: rail + side * 50 };
        g.save();
        g.translate(post.x, post.y);
        g.rotate(side * cut * 1.25);
        plate(g, { x: -5, y: side > 0 ? -52 * (1 - 0.25 * cut) : 0, w: 10, h: 52 * (1 - 0.25 * cut) }, colors.good, 2);
        g.restore();
        disc(g, post, 8, colors.onPanel);
      }
      const bow = 1 - part(p, 0.8, 0.84);
      if (bow > 0) {
        for (const side of [-1, 1] as const) {
          g.beginPath();
          g.moveTo(ribbon, rail);
          g.lineTo(ribbon + side * 21 * bow, rail - 12 * bow);
          g.lineTo(ribbon + side * 21 * bow, rail + 12 * bow);
          g.closePath();
          g.fillStyle = colors.good;
          g.fill();
        }
        disc(g, { x: ribbon, y: rail }, 6 * bow, colors.onPanel);
      }
    });
  },
});

/** The turning point: everything but the broken line steps back. New track comes from both sides, the gap closes, and the train is the first to cross it. */
export const relaid = defineAnimation<"edit">({
  id: "metro/relaid",
  handles: "edit",
  spotlight: true,
  draw(g, shot) {
    const { visits, p, out, scene, theme, frame, agent } = shot;
    const file = visits[0]?.file;
    const station = file && stationOf(scene, file);
    if (!file || !station) return void display(g, shot);
    const inks = inksOf(scene);
    const { line, s, level } = station;
    const alpha = 1 - out;
    g.save();
    g.globalAlpha *= 0.84 * easeOut(part(p, 0, 0.12)) * alpha;
    g.fillStyle = inks.paper;
    g.fillRect(0, 0, frame.width, frame.height);
    g.restore();
    const color = colorOf(scene, file);
    const gap = HALF * 2.1;
    const closed = easeInOut(part(p, 0.36, 0.62));
    const show = part(p, 0, 0.12) * alpha;
    const [first, last] = line.closed ? [s - line.track.length / 2, s + line.track.length / 2] : [0, line.track.length];
    // Its name steps back with the others, so it gets a sign of its own.
    const at = stopOf(scene, file);
    const size = 26 * clamp(scene.camera.zoom / 1.5, 0.9, 1.3);
    sign(g, scene, shortName(file.path), level ? { x: at.x, y: at.y + 62 } : { x: at.x + 30 * scene.camera.zoom / 1.5, y: at.y }, { size, anchor: level ? "center" : "left", alpha: show, color: mix(inks.bad, theme.colors.panel, closed) });
    onMap(g, scene, () => {
      g.globalAlpha *= show;
      stroke(g, stretchOf(line, first, last), WIDTH + 12, inks.paper, { cap: "round" });
      stroke(g, stretchOf(line, first, last), WIDTH + 3, color, { cap: "round" });
      const [low, high] = [Math.max(first, s - gap), Math.min(last, s + gap)];
      // Around a bend, the gap follows the track, so it is cut out of the line and not painted over it.
      stroke(g, stretchOf(line, low, high), WIDTH + 13, inks.paper);
      if (closed < 1) stroke(g, stretchOf(line, low, high), WIDTH + 3, inks.bad, { dash: [4.5, 5] });
      for (const [from, way] of [[low, 1], [high, -1]] as const) {
        const long = Math.abs(s - from) * closed;
        if (long <= 0.5) continue;
        stroke(g, stretchOf(line, from, from + way * long), WIDTH + 8, inks.paper);
        stroke(g, stretchOf(line, from, from + way * long), WIDTH + 3, color);
        // The end of the new track is green until both ends meet.
        if (closed < 1) stroke(g, stretchOf(line, from + way * Math.max(0, long - 7), from + way * long), WIDTH + 3, inks.good);
      }
      const done = part(p, 0.6, 0.86);
      if (done > 0 && done < 1) {
        const r = RADIUS + 40 * easeOut(done);
        g.beginPath();
        g.arc(station.x, station.y, r, 0, Math.PI * 2);
        g.lineWidth = 7 * (1 - done);
        g.strokeStyle = inks.good;
        g.stroke();
      }
      const grown = platforms(file.lines) * TRACKS;
      const r = RADIUS * (1.25 + 0.18 * pulse(part(p, 0.58, 0.74)));
      const body = level ? { x: station.x - r, y: station.y - r - grown, w: r * 2, h: r * 2 + grown } : { x: station.x - r - grown, y: station.y - r, w: r * 2 + grown, h: r * 2 };
      capsule(g, body, mix(inks.paper, "#ffffff", 0.6), mix(inks.bad, inks.ink, closed), 4);
      if (closed < 1) cross(g, station, 5 * (1 - closed), 3.6, inks.bad);
      // The train has to wait outside the gap until the track is whole.
      const stand = serviceOf(scene)?.position(agent.id, scene.t);
      if (!stand) return;
      const grow = scaleOf(scene) * 1.12;
      const wait = { track: stand.track, s: stand.s - (gap + 40 * grow) * (1 - easeInOut(part(p, 0.68, 0.92))) };
      train(g, wait, liveryOf(scene, agent), grow, inks.paper);
      const clear = part(p, 0.9, 0.98);
      if (clear > 0) {
        const mark = level ? { x: station.x + 24, y: station.y - 20 } : { x: station.x - 24 - grown, y: station.y - 20 };
        disc(g, mark, 11 * pop(clear), inks.paper);
        disc(g, mark, 9 * pop(clear), inks.good);
        tick(g, mark, 9, clear, inks.paper);
      }
    });
    display(g, shot);
  },
});
