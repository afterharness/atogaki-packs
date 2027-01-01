import { clamp, defineAnimation, easeInOut, easeOut, measure, mix, part, pulse, safeBottom, shortName, write, type Brush, type FileState, type Point, type Scene, type Shot } from "@atogaki/stage";
import { linesOf, rangeOf } from "./extent.js";
import { rounded, Track } from "./geometry.js";
import { besideCode, colorOf, isShared, line, onMap, onScreen, pop, route, serviceOf, sign, stationOf, stopOf } from "./kit.js";
import type { Line } from "./map.js";
import { capsule, disc, inksOf, plate, stroke } from "./print.js";
import { legsOf, placeOf, routeOf, SPARE, stretchOf } from "./rails.js";
import { RADIUS } from "./service.js";
import { liveryOf, looseTrain, scaleOf } from "./trains.js";

/** Reading, searching, and the web: where the agent goes to find something out. */

type Visit = Shot<"read">["visits"][number];

/** A name without its folder, cut to a width. */
function cropped(g: Brush, scene: Scene, text: string, width: number, style: { size: number; weight: 800; font: string; color: string }): string {
  let shown = text;
  while (shown.length > 2 && measure(g, scene, shown, style) > width) shown = `${shown.replace(/…$/, "").slice(0, -1)}…`;
  return shown;
}

/** Opens the doors of a car at every station that is visited. Behind them is a page with more lines the longer the file is. */
function openDoors(g: Brush, { visits, out, scene, theme, seconds }: Shot<"read">): void {
  const { colors } = theme;
  const inks = inksOf(scene);
  const each = seconds / Math.max(1, visits.length);
  for (const { file, p } of visits) {
    // A short visit leaves its doors open a little longer, or nobody would see them.
    const over = p <= 1 ? 0 : part((p - 1) * each, 0, 0.2);
    if (p <= 0 || over >= 1) continue;
    const at = stopOf(scene, file);
    const size = scene.frame.width > scene.frame.height ? 1 : 0.9;
    const [w, h] = [196 * size, 124 * size];
    const isLevel = stationOf(scene, file)?.level ?? false;
    const low = isLevel ? at.y - 42 : at.y - 32 * Math.max(1, scene.camera.zoom * 0.8);
    const box = { x: clamp(isLevel ? at.x - w / 2 : at.x + 26, 24, scene.frame.width - w - 24), y: low - h, w, h };
    // At the top of the frame there is only room below the name.
    if (box.y < scene.inset + 16) box.y = at.y * 2 - low;
    // A plate with the name of a line is hidden as a whole, or not at all.
    for (const line of serviceOf(scene)?.map.lines ?? []) {
      for (const own of line.plates) {
        const corner = onScreen(scene, own);
        const wide = own.w * scene.camera.zoom;
        if (corner.y < box.y + h && corner.y + own.h * scene.camera.zoom > box.y && corner.x < box.x && corner.x + wide > box.x - 8) box.x = Math.max(24, corner.x - 10);
      }
    }
    const show = easeOut(part(p * each, 0, 0.1)) * (1 - over) * (1 - out);
    const open = easeInOut(part(p * each, 0.05, Math.min(0.34, each * 0.7 + 0.08)));
    const own = colorOf(scene, file);
    g.save();
    g.globalAlpha *= show;
    g.translate(0, (1 - show) * 14);
    plate(g, { x: box.x - 5, y: box.y - 5, w: w + 10, h: h + 10 }, inks.paper, 16);
    plate(g, box, colors.panel, 12);
    g.save();
    g.beginPath();
    g.roundRect(box.x, box.y, w, h, 12);
    g.clip();
    // The file as a page of lines. Long ones have more of them.
    const rows = clamp(Math.round(2 + Math.log2(1 + file.lines / 20) * 1.1), 3, 7);
    const pitch = (h - 34) / rows;
    for (let row = 0; row < rows; row++) {
      const wide = (0.34 + 0.52 * (((file.index * 7 + row * 5) % 11) / 11)) * (w - 52);
      const indent = ((file.index + row * 3) % 3) * 13;
      plate(g, { x: box.x + 22 + indent, y: box.y + 17 + (row + 0.28) * pitch, w: wide * part(open, 0.2 + row * 0.08, 0.5 + row * 0.08), h: Math.max(4, pitch * 0.4) }, row % 4 === 1 ? colors.look : mix(colors.panel, colors.onPanel, 0.62), 3);
    }
    for (const side of [-1, 1] as const) {
      const leaf = { x: side < 0 ? box.x - (w / 2 - 16) * open : box.x + w / 2 + (w / 2 - 16) * open, y: box.y, w: w / 2, h };
      g.fillStyle = own;
      g.fillRect(leaf.x, leaf.y, leaf.w, leaf.h);
      plate(g, { x: leaf.x + 17, y: leaf.y + 17, w: leaf.w - 34, h: h * 0.46 }, colors.panel, 9);
      plate(g, { x: leaf.x + 22, y: leaf.y + 22, w: leaf.w - 44, h: h * 0.46 - 10 }, mix(own, "#ffffff", 0.72), 6);
      g.fillStyle = colors.panel;
      g.fillRect(side < 0 ? leaf.x + leaf.w - 4 : leaf.x, leaf.y, 4, leaf.h);
    }
    g.restore();
    g.restore();
  }
}

/** The doors of a car open at each station, and behind them is what the file is like. */
export const doors = defineAnimation<"read">({
  id: "metro/doors",
  handles: "read",
  draw(g, shot) {
    besideCode(g, shot.scene);
    openDoors(g, shot);
  },
});

/** How far a row of things has moved on, when there is only room for some of them: the latest ones stay in view. */
const movedOn = (visits: Visit[], room: number): number => visits.slice(room).reduce((sum, { p }) => sum + easeInOut(part(p, 0, 0.3)), 0);

/** The strip above the doors of a car: every file that is read is a stop on it, and a small train shows how far the agent has come. */
export const stripMap = defineAnimation<"read">({
  id: "metro/strip-map",
  handles: "read",
  draw(g, shot) {
    const { visits, p, out, scene, theme, frame } = shot;
    const { colors, fonts } = theme;
    if (visits.length === 0) return;
    // The foot of the frame belongs to all agents, so each one is shown at its station.
    if (isShared(scene)) return void openDoors(g, shot);
    const isWide = frame.width > frame.height;
    const show = easeOut(part(p, 0, 0.1)) * (1 - out);
    const room = Math.min(visits.length, isWide ? 6 : 4);
    const gap = Math.min(isWide ? 260 : 244, Math.min(frame.width - 80, frame.safe.w) / room);
    const [w, h] = [Math.max(room * gap, 420), 148];
    const box = { x: (frame.width - w) / 2, y: safeBottom(frame, 46) - h + (1 - show) * 60, w, h };
    const moved = movedOn(visits, room);
    const spot = (nth: number) => box.x + w / 2 + (nth + 0.5 - moved - room / 2) * gap;
    const rail = box.y + 52;
    g.globalAlpha *= show;
    plate(g, { x: box.x - 6, y: box.y - 6, w: w + 12, h: h + 12 }, inksOf(scene).paper, 18);
    plate(g, box, colors.panel, 13);
    g.beginPath();
    g.roundRect(box.x, box.y, w, h, 13);
    g.clip();
    for (const [index, { file }] of visits.entries()) {
      const [from, to] = [index === 0 ? box.x - 20 : spot(index) - gap / 2, index === visits.length - 1 ? box.x + w + 20 : spot(index) + gap / 2];
      stroke(g, [{ x: from, y: rail }, { x: to, y: rail }], 15, colorOf(scene, file));
    }
    for (const [index, { file, p: own }] of visits.entries()) {
      const there = part(own, 0, 0.3);
      const x = spot(index);
      const style = { size: 29, weight: 800, font: fonts.display, color: mix(colors.mutedOnPanel, colors.onPanel, there), align: "center", line: index } as const;
      capsule(g, { x: x - 15, y: rail - 15, w: 30, h: 30 }, mix(mix(colors.panel, colors.onPanel, 0.35), colors.onPanel, there), colors.panel, 5);
      write(g, scene, cropped(g, scene, shortName(file.path), gap - 22, style), x, box.y + 108, style);
    }
    // It runs along the strip at the same pace as the large one on the map.
    const at = visits.reduce((sum, { p: own }, index) => sum + (index === 0 ? 0 : easeInOut(part(own, 0, 0.5))), 0);
    const come = easeOut(part(visits[0]?.p ?? 1, 0, 0.5));
    looseTrain(g, scene, { x: box.x - 60 + (spot(at) - box.x + 60) * come, y: rail }, 0, 1.9, { ...liveryOf(scene, { id: "main" }), cars: 2 }, colors.panel);
  },
});

/** A ticket for every file, punched when the train calls there. They collect at the foot of the frame. */
export const punch = defineAnimation<"read">({
  id: "metro/punch",
  handles: "read",
  draw(g, shot) {
    const { visits, out, scene, theme, frame } = shot;
    // The foot of the frame belongs to all agents, so each one is shown at its station.
    if (isShared(scene)) return void openDoors(g, shot);
    const { colors, fonts } = theme;
    const inks = inksOf(scene);
    const isWide = frame.width > frame.height;
    const room = isWide ? 6 : 3;
    const [w, h] = [Math.min(286, (Math.min(frame.width - 70, frame.safe.w) - (room - 1) * 16) / room), 112];
    const shown = Math.min(room, visits.length);
    const moved = movedOn(visits, room);
    const left = (frame.width - shown * w - (shown - 1) * 16) / 2;
    for (const [index, { file, p }] of visits.entries()) {
      const k = pop(part(p, 0, 0.35));
      const place = index - moved;
      const alpha = clamp(k) * (1 - out) * clamp(place + 1);
      if (alpha <= 0) continue;
      const box = { x: left + place * (w + 16), y: safeBottom(frame, 54) - h + (1 - k) * 90, w, h };
      const own = colorOf(scene, file);
      const style = { size: 27, weight: 800, font: fonts.display, color: colors.panel } as const;
      g.save();
      g.globalAlpha *= alpha;
      plate(g, { x: box.x - 5, y: box.y - 5, w: w + 10, h: h + 10 }, inks.paper, 15);
      plate(g, box, colors.agent, 11);
      g.fillStyle = own;
      g.fillRect(box.x, box.y + h * 0.52, w, h * 0.17);
      write(g, scene, cropped(g, scene, shortName(file.path), w - 34, style), box.x + 17, box.y + h * 0.28, style);
      for (let bar = 0; bar < 7; bar++) {
        g.fillStyle = colors.panel;
        g.fillRect(box.x + 17 + bar * 11, box.y + h * 0.78, 3 + ((file.index + bar * 3) % 4) * 1.6, h * 0.13);
      }
      const hole = { x: box.x + w - 30, y: box.y + h * 0.82 };
      const hit = part(p, 0.4, 0.5);
      disc(g, hole, 11 * hit, inks.paper);
      const fall = part(p, 0.45, 1.3);
      if (fall > 0 && fall < 1) disc(g, { x: hole.x + 26 * fall, y: hole.y + 120 * fall * fall }, 10, mix(colors.agent, colors.panel, 0.12));
      g.restore();
    }
  },
});

/** The line that a search is typed on, with the number of matches below. */
function query(g: Brush, { data, p, out, scene, theme }: Shot<"search">): void {
  const { look, mutedOnPanel } = theme.colors;
  const lines = data.hits === null || p < 0.42 ? [] : [{ text: data.hits.toLocaleString("en-US"), color: data.hits === 0 ? mutedOnPanel : look }];
  line(g, scene, data.query, part(p, 0, 0.3), out, { from: "/", mark: look, lines });
}

/** A match: its station is ringed, and a pin comes down on it. */
function pin(g: Brush, scene: Scene, file: FileState, k: number, color: string): void {
  if (k <= 0) return;
  const at = stopOf(scene, file);
  const inks = inksOf(scene);
  const size = 15 * clamp(scene.camera.zoom, 1, 1.5);
  const tip = { x: at.x, y: at.y - RADIUS * scene.camera.zoom - 5 - (1 - pop(k)) * 46 };
  for (const [grow, paint] of [[5, inks.paper], [0, color]] as const) {
    g.beginPath();
    g.arc(tip.x, tip.y - size * 1.7, size + grow, Math.PI * 0.82, Math.PI * 2.18);
    g.lineTo(tip.x, tip.y + grow * 1.3);
    g.closePath();
    g.fillStyle = paint;
    g.fill();
  }
  disc(g, { x: tip.x, y: tip.y - size * 1.7 }, size * 0.42, inks.paper);
}

/** A stripe that runs inside a line, for a way that is looked up. */
function stripe(g: Brush, scene: Scene, points: Point[], color: string, alpha: number): void {
  const { paper } = inksOf(scene);
  g.save();
  g.globalAlpha *= alpha;
  stroke(g, points, 7.4, paper, { cap: "round" });
  stroke(g, points, 4.4, color, { cap: "round" });
  g.restore();
}

/** The bar at the end of a track, where nothing was found. */
function bufferStop(g: Brush, scene: Scene, { track, s, way }: { track: Track; s: number; way: number }, k: number): void {
  const inks = inksOf(scene);
  const [at, before] = [track.spot(s), track.spot(s - way * 4)];
  const turn = Math.atan2(at.y - before.y, at.x - before.x);
  g.save();
  g.translate(at.x, at.y);
  g.rotate(turn);
  g.scale(k, k);
  plate(g, { x: 11, y: -17, w: 11, h: 34 }, inks.paper, 4);
  plate(g, { x: 13, y: -15, w: 7, h: 30 }, inks.ink, 2.5);
  for (const y of [-9, 9]) disc(g, { x: 10, y }, 3.2, inks.ink);
  g.restore();
}

/** Looks up the way from the train to every match, like a passenger would, and puts a pin on each. Without a match, it ends at a buffer stop. */
export const journeyPlanner = defineAnimation<"search">({
  id: "metro/journey-planner",
  handles: "search",
  draw(g, shot) {
    const { data, visits, p, out, scene, theme, step } = shot;
    const service = serviceOf(scene);
    const { look } = inksOf(scene);
    const alpha = 1 - out;
    besideCode(g, scene);
    if (service) {
      const trip = service.tripAt(step.agent, scene.t);
      const trunk = service.map.lines[0] as Line;
      const here = trip?.goal ?? { line: trunk, s: service.depot?.calls.find((call) => call.line === trunk)?.s ?? 0 };
      // Everything begins in front of the train, and not on top of it.
      const clear = 38 * scaleOf(scene);
      onMap(g, scene, () => {
        for (const [index, { file }] of visits.entries()) {
          const station = stationOf(scene, file);
          if (!station) continue;
          const k = easeInOut(part(p, 0.1 + index * 0.05, 0.42 + index * 0.05));
          const legs = legsOf(routeOf(service.map, here, station));
          let left = k * legs.reduce((sum, { long }) => sum + long, 0);
          for (const { track, long } of legs) {
            const from = track === legs[0]?.track ? clear : 0;
            if (left <= from) break;
            if (long > from) stripe(g, scene, track.slice(SPARE + from, SPARE + Math.min(left, long)), look, alpha);
            left -= long;
          }
        }
        if (visits.length > 0) return;
        // Without any places to go to, it follows lines to both of their ends: all of them if there are matches, and its own if there are none.
        for (const [index, own] of (data.hits === 0 ? [here.line] : linesOf(scene, service.map.lines)).entries()) {
          const from = own === here.line ? here.s : service.middleOf(own);
          const k = easeInOut(part(p, 0.08 + index * 0.02, 0.5 + index * 0.02));
          for (const { way, far } of rangeOf(scene, own, from)) {
            const near = own === here.line ? clear : 0;
            if (far * k > near) stripe(g, scene, stretchOf(own, from + way * near, from + way * far * k), look, alpha * (data.hits === 0 ? 1 : 1 - part(p, 0.72, 0.95)));
            if (data.hits === 0 && !own.closed && far > 30) bufferStop(g, scene, { track: own.track, s: from + way * far, way }, pop(part(p, 0.48, 0.62)) * alpha);
          }
        }
      });
    }
    for (const [index, { file }] of visits.entries()) {
      g.save();
      g.globalAlpha *= alpha;
      pin(g, scene, file, part(p, 0.4 + index * 0.05, 0.56 + index * 0.05), service ? look : theme.colors.look);
      g.restore();
    }
    query(g, shot);
  },
});

/** Inspectors set out from the interchanges along all lines at once. Those that find a match stay there. */
export const inspectors = defineAnimation<"search">({
  id: "metro/inspectors",
  handles: "search",
  draw(g, shot) {
    const { data, visits, p, out, scene } = shot;
    const service = serviceOf(scene);
    const inks = inksOf(scene);
    const alpha = 1 - out;
    besideCode(g, scene);
    const found = new Map(visits.map(({ file }) => [file.path, file]));
    if (service) onMap(g, scene, () => {
      const k = easeInOut(part(p, 0.06, 0.7));
      for (const own of linesOf(scene, service.map.lines)) {
        const { track, closed, stations } = own;
        const from = service.middleOf(own);
        const ranges = rangeOf(scene, own, from);
        for (const { way, far } of ranges) {
          if (far < 20) continue;
          const s = from + way * far * k;
          const gone = part(p, 0.7, 0.8);
          if (data.hits === 0) bufferStop(g, scene, { track, s: closed ? (s + track.length) % track.length : s, way }, pop(part(p, 0.64, 0.76)) * alpha * (closed ? 0 : 1));
          const at = placeOf(own, s);
          const r = 7.5 * scaleOf(scene) * (1 - gone) * part(p, 0.04, 0.1) * alpha;
          if (r < 0.5) continue;
          disc(g, at, r + 2.4, inks.paper);
          disc(g, at, r, inks.look);
        }
        for (const station of stations) {
          const file = found.get(station.path);
          const round = closed ? Math.min(Math.abs(station.s - from), track.length - Math.abs(station.s - from)) : Math.abs(station.s - from);
          const total = ranges[station.s < from ? 0 : 1]?.far ?? 1;
          const hit = part(k, round / total - 0.01, round / total + 0.14);
          if (!file || hit <= 0) continue;
          // The one that stays stands on the platform for the rest of the search.
          const r = (RADIUS + 1 + 5 * pulse(hit)) * alpha;
          disc(g, station, r + 2.5, inks.paper);
          disc(g, station, r, inks.look);
          disc(g, station, r * 0.42, inks.paper);
        }
      }
    });
    else for (const { file } of visits) pin(g, scene, file, part(p, 0.4, 0.6) * alpha, inks.look);
    query(g, shot);
  },
});

/** A globe out of a few even lines. */
function globe(g: Brush, { x, y }: Point, r: number, color: string, width: number): void {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.moveTo(x - r, y);
  g.lineTo(x + r, y);
  g.moveTo(x + r * 0.45, y);
  g.ellipse(x, y, r * 0.45, r, 0, 0, Math.PI * 2);
  g.moveTo(x, y - r);
  g.lineTo(x, y + r);
  g.lineWidth = width;
  g.strokeStyle = color;
  g.stroke();
}

/** A line is laid out of the map to a terminal at the edge of the frame. A train goes there and brings something back. */
export const farTerminal = defineAnimation<"web">({
  id: "metro/far-terminal",
  handles: "web",
  // The line to it is only there for a while, so no station or name disappears behind it.
  under: true,
  draw(g, { data, p, out, scene, theme, agent, frame }) {
    const { colors } = theme;
    const inks = inksOf(scene);
    const isWide = frame.width > frame.height;
    const side = agent.x > frame.width / 2 ? -1 : 1;
    // The foot of the frame is free of names, unless it is needed for what other agents do.
    const isLow = !isShared(scene);
    const end = isLow ? { x: frame.width / 2 + side * frame.width * (isWide ? 0.1 : 0.03), y: safeBottom(frame, 0) - 92 } : { x: frame.width / 2 + side * frame.width * (isWide ? 0.36 : 0.3), y: Math.max(scene.inset + 84, frame.height * 0.14) };
    const rise = Math.abs(agent.y - end.y);
    const turn = { x: agent.x + side * rise, y: end.y };
    // Diagonally to the height of the terminal and then straight on, or the other way around where there is no room for that.
    const isShort = side * (end.x - turn.x) < 40;
    const bend = isShort ? { x: end.x, y: agent.y + Math.sign(end.y - agent.y) * Math.abs(end.x - agent.x) } : turn;
    const track = new Track(rounded([{ x: agent.x, y: agent.y, r: 0 }, { ...bend, r: 90 }, { ...end, r: 0 }]));
    const laid = easeInOut(part(p, 0.02, 0.32));
    const width = 13;
    besideCode(g, scene);
    g.globalAlpha = 1 - out;
    // It begins in front of the agent's train, and the train that runs on it stops in front of the terminal.
    const [from, to] = [Math.min(84, track.length / 4), track.length - 78];
    if (track.length * laid > from) route(g, scene, track.slice(Math.min(34, from), track.length * laid), 1, inks.look, width);
    const k = pop(part(p, 0.2, 0.4));
    const r = 40 * k;
    disc(g, end, r + 6, inks.paper);
    disc(g, end, r, colors.panel);
    if (k > 0.2) globe(g, end, r * 0.62, data.status !== null && data.status >= 400 ? colors.bad : colors.onPanel, 3.4);
    sign(g, scene, data.host, isLow ? { x: end.x + side * 62, y: end.y } : { x: end.x, y: end.y + 72 }, { size: 32, alpha: part(p, 0.16, 0.3), anchor: !isLow ? "center" : side > 0 ? "left" : "right" });
    const way = p < 0.56 ? easeInOut(part(p, 0.2, 0.5)) : 1 - easeInOut(part(p, 0.6, 0.94));
    if (p > 0.18 && p < 0.96) {
      const s = from + (to - from) * way;
      const [a, b] = [track.spot(s - 6), track.spot(s + 6)];
      const livery = { ...liveryOf(scene, { id: "main" }), body: colors.onPanel, stripe: colors.look, cars: 2 };
      looseTrain(g, scene, track.spot(s), Math.atan2(b.y - a.y, b.x - a.x), 1.7, livery);
    }
  },
});
