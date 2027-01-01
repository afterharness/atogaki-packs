import { clamp, defineAnimation, easeInOut, easeOut, measure, mix, part, pulse, write, type AgentState, type Brush, type FileState, type Point, type Scene } from "@atogaki/stage";
import { besideCode, colorOf, command, isCheck, onMap, pop, serviceOf, stationOf, stopOf, veil } from "./kit.js";
import { linesOf, rangeOf } from "./extent.js";
import { cross, disc, inksOf, lineColor, plate, stroke, textOn, tick } from "./print.js";
import { placeOf, stretchOf } from "./rails.js";
import { WIDTH } from "./shapes.js";
import { liveryOf, looseTrain } from "./trains.js";
import { drawSign } from "./world.js";

/** Commands: signals along the lines show whether traffic can go on. */

/** The files that a failure is about, or the one that the agent is at if it is about none. */
function suspects(scene: Scene, agent: AgentState): FileState[] {
  const bad = scene.files.filter((file) => file.bad > 0.02);
  if (bad.length > 0) return bad;
  const far = (file: FileState) => Math.hypot(stopOf(scene, file).x - agent.x, stopOf(scene, file).y - agent.y);
  const here = scene.files.filter((file) => file.born > 0.5).sort((a, b) => far(a) - far(b))[0];
  return here ? [here] : [];
}

/** All clear: a pulse runs along line after line from the interchanges to the terminals, and every station it has passed shows green. */
export const allClear = defineAnimation<"run">({
  id: "metro/all-clear",
  handles: "run",
  when: { ok: true },
  draw(g, shot) {
    const { p, out, scene, data, agent } = shot;
    const service = serviceOf(scene);
    const inks = inksOf(scene);
    const alpha = 1 - out;
    besideCode(g, scene);
    if (service) onMap(g, scene, () => {
      const all = linesOf(scene, service.map.lines);
      const trip = service.tripAt(agent.id, scene.t);
      // A command that checks nothing only concerns the line that the train is on.
      const own = isCheck(data.class) ? all : all.filter((line) => line === (trip?.goal.line ?? all[0]));
      for (const [index, line] of own.entries()) {
        const { track, closed, stations } = line;
        const from = service.middleOf(line);
        const start = 0.34 + (index / own.length) * 0.22;
        const k = easeInOut(part(p, start, start + 0.3));
        const color = lineColor(scene, line.group, inks);
        for (const { way, far } of rangeOf(scene, line, from)) {
          if (far < 2 || k <= 0) continue;
          const long = 130;
          const head = (far + long) * k;
          const [low, high] = [clamp(head - long, 0, far), clamp(head, 0, far)];
          if (high - low > 1) {
            stroke(g, stretchOf(line, from + way * low, from + way * high), (WIDTH + 8) * alpha, mix(color, inks.good, 0.85), { cap: "round" });
            stroke(g, stretchOf(line, from + way * low, from + way * high), 3.6 * alpha, mix(inks.paper, "#ffffff", 0.7), { cap: "round" });
          }
          for (const station of stations) {
            const off = closed ? Math.min(Math.abs(station.s - from), track.length - Math.abs(station.s - from)) : (station.s - from) * way;
            if (off < 0 || (closed && way < 0) || (scene.file(station.path)?.born ?? 0) < 0.5) continue;
            const hit = part(k, (off / far) * 0.84, (off / far) * 0.84 + 0.16);
            if (hit <= 0) continue;
            disc(g, station, 10.5 * pop(hit) * alpha, inks.paper);
            disc(g, station, 8.5 * pop(hit) * alpha, inks.good);
            if (isCheck(data.class)) tick(g, station, 8.5 * alpha, part(hit, 0.3, 1), mix(inks.paper, "#ffffff", 0.7), 2.4 * alpha);
          }
        }
      }
    });
    command(g, shot);
  },
});

/** The board that says how traffic runs: a row for every line, checked off one after another. */
export const goodService = defineAnimation<"run">({
  id: "metro/good-service",
  handles: "run",
  when: { ok: true, class: "test" },
  draw(g, shot) {
    const { p, out, scene, theme, frame, agent } = shot;
    const { colors, fonts } = theme;
    const service = serviceOf(scene);
    besideCode(g, scene);
    const inks = inksOf(scene);
    const isWide = frame.width > frame.height;
    const dirs = [...Map.groupBy(scene.files.filter((file) => file.born > 0.5), (file) => file.group).values()].map((files) => files[0] as FileState);
    const names = service
      ? linesOf(scene, service.map.lines).map((line) => ({ name: line.name, color: lineColor(scene, line.group, inks), seen: Math.max(...line.stations.map(({ path }) => scene.file(path)?.seen ?? 0)) }))
      : dirs.map((file) => ({ name: file.dir, color: colorOf(scene, file), seen: file.seen }));
    const most = isWide ? 9 : 7;
    const rows = names.filter(({ name }, index) => name && names.findIndex((other) => other.name === name) === index).sort((a, b) => b.seen - a.seen).slice(0, most);
    if (rows.length > 0) {
      const size = 30;
      const row = 62;
      const wide = Math.max(...rows.map(({ name }) => measure(g, scene, name, { size, weight: 800, font: fonts.display, color: colors.onPanel })));
      const [w, h] = [wide + 176, rows.length * row + 34];
      const show = easeOut(part(p, 0.02, 0.2));
      const right = agent.x < frame.width / 2;
      const box = { x: isWide ? (right ? frame.width - w - 90 : 90) : (frame.width - w) / 2, y: Math.max(scene.inset + 24, frame.safe.y + (frame.safe.h - 130 - h) / 2), w, h };
      g.save();
      g.globalAlpha *= show * (1 - out);
      g.translate(0, (1 - show) * 30);
      if (!isWide) veil(g, scene, 0.55);
      plate(g, { x: box.x - 7, y: box.y - 7, w: w + 14, h: h + 14 }, inks.paper, 20);
      plate(g, box, colors.panel, 14);
      for (const [index, { name, color }] of rows.entries()) {
        const y = box.y + 17 + (index + 0.5) * row;
        const k = part(p, 0.34 + (index / rows.length) * 0.36, 0.46 + (index / rows.length) * 0.36);
        if (index > 0) {
          g.fillStyle = mix(colors.panel, colors.onPanel, 0.14);
          g.fillRect(box.x + 24, y - row / 2 - 1, w - 48, 2);
        }
        plate(g, { x: box.x + 26, y: y - 20, w: wide + 34, h: 40 }, color, 7);
        write(g, scene, name, box.x + 43, y + 1, { size, weight: 800, font: fonts.display, color: textOn(color), line: index });
        const mark = { x: box.x + w - 50, y };
        disc(g, mark, 18, mix(colors.panel, colors.onPanel, 0.14));
        disc(g, mark, 18 * pop(k), colors.good);
        tick(g, mark, 18, part(k, 0.35, 1), colors.panel, 4.6);
      }
      g.restore();
    }
    command(g, shot);
  },
});

/** A goods train rolls over the command while it runs, with a load for every few of its letters. It is green once it is through. */
export const goodsTrain = defineAnimation<"run">({
  id: "metro/goods-train",
  handles: "run",
  when: { ok: true },
  draw(g, shot) {
    const { p, out, scene, data, theme } = shot;
    const { colors } = theme;
    const inks = inksOf(scene);
    besideCode(g, scene);
    const box = command(g, shot);
    const rail = box.y - 34;
    const [left, right] = [Math.min(box.x, scene.frame.width / 2 - 330), Math.max(box.x + box.w, scene.frame.width / 2 + 330)];
    const show = part(p, 0, 0.1) * clamp(1 - 3 * out);
    const done = part(p, 0.42, 0.5);
    g.globalAlpha *= show;
    stroke(g, [{ x: left, y: rail }, { x: right, y: rail }], 17, inks.paper, { cap: "round" });
    stroke(g, [{ x: left, y: rail }, { x: right, y: rail }], 10, mix(inks.pale, inks.good, done), { cap: "round" });
    g.beginPath();
    g.rect(left - 6, rail - 60, right - left + 12, 90);
    g.clip();
    const wagons = clamp(Math.round(data.command.length / 3), 4, 9);
    const pitch = 66;
    const long = 92 + wagons * pitch;
    const head = left + 40 + (right - left + long) * part(p, 0.02, 0.98);
    for (let nth = 0; nth < wagons; nth++) {
      const x = head - 92 - (nth + 1) * pitch;
      const own = lineColor(scene, nth, inks);
      plate(g, { x: x - 4, y: rail - 25, w: pitch + 2, h: 50 }, inks.paper, 9);
      plate(g, { x, y: rail - 8, w: pitch - 6, h: 16 }, colors.panel, 3);
      plate(g, { x: x + 3, y: rail - 20, w: pitch - 12, h: 40 }, own, 5);
      for (const line of [0.33, 0.66]) {
        g.fillStyle = mix(own, colors.panel, 0.35);
        g.fillRect(x + 3 + (pitch - 12) * line - 1.5, rail - 20, 3, 40);
      }
    }
    looseTrain(g, scene, { x: head - 56, y: rail }, 0, 2.5, { ...liveryOf(scene, { id: "main" }), cars: 1 });
  },
});

/** A signal on a post, with its foot at a point. `red` is how far it has turned from green. */
function mast(g: Brush, scene: Scene, foot: Point, red: number, size: number): void {
  const { colors } = scene.theme;
  const { paper } = inksOf(scene);
  const [w, h] = [46 * size, 96 * size];
  const top = foot.y - 46 * size - h;
  plate(g, { x: foot.x - 8 * size, y: foot.y - 54 * size, w: 16 * size, h: 54 * size }, paper, 0);
  plate(g, { x: foot.x - 4.5 * size, y: foot.y - 54 * size, w: 9 * size, h: 54 * size }, colors.panel, 0);
  plate(g, { x: foot.x - w / 2 - 5, y: top - 5, w: w + 10, h: h + 10 }, paper, 17 * size);
  plate(g, { x: foot.x - w / 2, y: top, w, h }, colors.panel, 14 * size);
  const dim = mix(colors.panel, colors.onPanel, 0.16);
  disc(g, { x: foot.x, y: top + h * 0.28 }, 15 * size, mix(dim, colors.bad, red));
  disc(g, { x: foot.x, y: top + h * 0.72 }, 15 * size, mix(dim, colors.good, 1 - red));
}

/** A failure: the signal at the station turns red, and then one after another along its line, until nothing moves any more. */
export const redSignals = defineAnimation<"run">({
  id: "metro/red-signals",
  handles: "run",
  when: { ok: false },
  draw(g, shot) {
    const { p, out, scene, agent, frame } = shot;
    const service = serviceOf(scene);
    const inks = inksOf(scene);
    const alpha = 1 - out;
    const files = suspects(scene, agent);
    const red = part(p, 0.42, 0.46);
    besideCode(g, scene);
    if (service) onMap(g, scene, () => {
      for (const file of files) {
        const station = stationOf(scene, file);
        if (!station) continue;
        const { line, s } = station;
        for (const { way, far } of rangeOf(scene, line, s)) {
          const end = Math.min(380, far);
          const first = 34;
          const pitch = 31;
          for (let off = first; off < end - 8; off += pitch) {
            const at = placeOf(line, s + way * off);
            const k = part(p, 0.44 + (off / 380) * 0.34, 0.5 + (off / 380) * 0.34);
            const r = 7.6 * pop(k) * alpha;
            if (r < 0.5) continue;
            disc(g, at, r + 2.2, inks.paper);
            disc(g, at, r, inks.ink);
            disc(g, at, r * 0.66, inks.bad);
          }
        }
      }
    });
    for (const file of files.slice(0, 3)) {
      const at = stopOf(scene, file);
      const show = pop(part(p, 0.06, 0.24)) * alpha;
      if (show <= 0) continue;
      const size = clamp(scene.camera.zoom * 0.72, 0.75, 1.15) * show;
      const high = 150 * size;
      // Above the station, or below it where there is no room.
      const isHigh = at.y - high < scene.inset + 20;
      const foot = { x: clamp(at.x - 46 * scene.camera.zoom, 40, frame.width - 40), y: isHigh ? at.y + high + 20 : at.y - 16 };
      g.save();
      g.globalAlpha *= clamp(show);
      mast(g, scene, foot, red, size);
      g.restore();
    }
    command(g, shot);
  },
  affect: ({ p }) => ({ shake: 6 * part(p, 0.42, 0.44) * (1 - part(p, 0.48, 0.7)) }),
});

/** A failure: two barriers come down across the line, the rest of the map steps back, and the station is signed as closed. */
export const barriers = defineAnimation<"run">({
  id: "metro/barriers",
  handles: "run",
  when: { ok: false },
  draw(g, shot) {
    const { p, out, scene, agent } = shot;
    const inks = inksOf(scene);
    const alpha = 1 - out;
    const files = suspects(scene, agent).slice(0, 4);
    besideCode(g, scene);
    veil(g, scene, 0.62 * part(p, 0.4, 0.5) * alpha);
    for (const file of files) {
      const at = stopOf(scene, file);
      const level = stationOf(scene, file)?.level ?? false;
      const size = clamp(scene.camera.zoom * 0.74, 0.7, 1.15);
      const down = easeOut(part(p, 0.38, 0.5)) + 0.09 * pulse(part(p, 0.5, 0.62));
      g.save();
      g.globalAlpha *= alpha * part(p, 0.04, 0.16);
      g.translate(at.x, at.y);
      if (level) g.rotate(Math.PI / 2);
      // The stretch in question, in its own color over the veil.
      const half = 52 * size;
      g.fillStyle = mix(inks.paper, inks.bad, 0.16);
      g.fillRect(-30 * size, -half, 44 * size, half * 2);
      plate(g, { x: -6 * size, y: -half, w: 12 * size, h: half * 2 }, mix(colorOf(scene, file), inks.paper, 0.55 * part(p, 0.42, 0.5)), 0);
      for (const side of [-1, 1] as const) {
        g.save();
        g.translate(-38 * size, side * half);
        g.rotate(side * (1 - down) * 1.4);
        const long = 62 * size;
        plate(g, { x: -5, y: -9.5 * size, w: long + 9, h: 19 * size }, inks.paper, 5);
        plate(g, { x: 0, y: -6 * size, w: long, h: 12 * size }, mix(inks.paper, "#ffffff", 0.7), 3);
        for (let band = 0; band < 4; band++) {
          g.fillStyle = inks.bad;
          g.fillRect((band + 0.06) * (long / 4), -6 * size, long / 8, 12 * size);
        }
        g.restore();
        disc(g, { x: -38 * size, y: side * half }, 11 * size, inks.paper);
        disc(g, { x: -38 * size, y: side * half }, 8 * size, inks.ink);
      }
      g.restore();
      const station = stationOf(scene, file);
      const name = part(p, 0.48, 0.58) * alpha;
      // It lies exactly on the one that the map has for the station in use.
      if (name > 0 && station) onMap(g, scene, () => drawSign(g, scene, station, file, name, inks, inks.bad));
      const shut = pop(part(p, 0.46, 0.6)) * alpha;
      if (shut > 0) {
        const r = 24 * size * shut;
        disc(g, at, r + 5, inks.paper);
        disc(g, at, r, inks.bad);
        cross(g, at, r * 0.4, r * 0.26, mix(inks.paper, "#ffffff", 0.7));
      }
    }
    command(g, shot);
  },
  affect: ({ p }) => ({ shake: 8 * part(p, 0.46, 0.48) * (1 - part(p, 0.52, 0.76)) }),
});
