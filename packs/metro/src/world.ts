import { clamp, crewStrip, easeOut, measure, mix, part, rounded, stripRoom, write, type Box, type Brush, type Crew, type FileState, type Scene, type World } from "@atogaki/stage";
import type { Branch, Hub, Line, Station } from "./map.js";
import { LEADING, NAME, PLATE, TYPE } from "./names.js";
import { capsule, cross, disc, hatch, inksOf, lineColor, octagon, plate, stroke, textOn, type Inks } from "./print.js";
import { placeOf, stretchOf } from "./rails.js";
import { HALF, RADIUS, Service } from "./service.js";
import { platforms, TRACKS, WIDTH } from "./shapes.js";
import { agentTrain } from "./trains.js";

/** Width of all outlines. */
const OUTLINE = 3.2;

/** Everything that a moment of a line depends on. */
interface State {
  line: Line;
  color: string;
  pale: string;
  /** From 0 to 1, how far the corridor part of it has been opened. */
  open: number;
}

const files = (scene: Scene, stations: Station[]): { station: Station; file: FileState }[] => stations.flatMap((station) => {
  const file = scene.file(station.path);
  return file ? [{ station, file }] : [];
});

/** How far along a branch there are stations right now, and how far they are open, measured from a point on the line. */
function reachOf(scene: Scene, { stations }: Branch, from: number): { there: number; open: number } {
  let [there, open] = [0, 0];
  for (const { station, file } of files(scene, stations)) {
    const far = Math.abs(station.s - from);
    there = Math.max(there, far * file.born);
    open = Math.max(open, far * Math.min(file.born, Math.max(file.seen, file.created ? 1 : 0)));
  }
  return { there, open };
}

/**
 * The parts of a line that exist and that are open, as distances along it.
 * The trunk is open all along its corridor from the beginning. Any other line
 * opens from its interchange outwards, as that is where trains come from.
 */
function extentOf(scene: Scene, { branches, track, index, closed }: Line): { there: [number, number]; open: [number, number]; center: number } {
  const all: [number, number] = [0, track.length + (closed ? 6 : 0)];
  if (branches.length === 0) return { there: all, open: all, center: track.length / 2 };
  const first = branches.find(({ root, tip }) => tip < root);
  const last = branches.find(({ root, tip }) => tip > root);
  const [from, to] = [first?.root ?? 0, last?.root ?? track.length];
  const center = index === 0 || (first && last) ? (from + to) / 2 : first ? to : from;
  const ends = (kind: "there" | "open"): [number, number] => {
    const isWhole = index === 0 || kind === "there";
    return [
      first ? Math.min(isWhole ? from : center, (index === 0 ? from : center) - reachOf(scene, first, index === 0 ? from : center)[kind]) : isWhole ? 0 : center,
      last ? Math.max(isWhole ? to : center, (index === 0 ? to : center) + reachOf(scene, last, index === 0 ? to : center)[kind]) : isWhole ? track.length : center,
    ];
  };
  return { there: ends("there"), open: ends("open"), center };
}

/** Whether anything of a line exists at a moment, from 0 to 1. Nothing does if it only leads to files that are not there yet. */
const isThere = (scene: Scene, line: Line): number => (line.index === 0 ? 1 : Math.min(1, Math.max(0, ...files(scene, line.stations).map(({ file }) => file.born))));

/** One line. What is only planned is pale and dashed, and it gets solid as trains open its stations. */
function drawLine(g: Brush, scene: Scene, { line, color, pale }: State, inks: Inks, laid: number): void {
  const born = isThere(scene, line);
  if (born <= 0 || laid <= 0) return;
  const { there, open, center } = extentOf(scene, line);
  const k = laid * born;
  const [low, high] = [center + (there[0] - center) * k, center + (there[1] - center) * k];
  const plan = stretchOf(line, low, high);
  // A rim of paper keeps lines apart where one leaves from between others, and the river out of the gaps.
  stroke(g, plan, WIDTH + 6, inks.paper);
  const [from, to] = [Math.max(low, open[0]), Math.min(high, open[1])];
  if (from > low || to < high) stroke(g, plan, WIDTH, pale, { dash: [9, 5] });
  if (to - from > 0.5) stroke(g, stretchOf(line, from, to), WIDTH, color, { cap: line.closed && laid >= 1 ? "butt" : "round" });
}

/** The name of a line on a plate at each of its ends, which moves out as the line is extended. */
function drawPlates(g: Brush, scene: Scene, { line, color, open }: State, laid: number): void {
  if (!line.name) return;
  for (const [index, box] of line.plates.entries()) {
    const branch = line.branches[index];
    const known = branch ? files(scene, branch.stations).some(({ file }) => file.born > 0) : true;
    if (!known || laid < 0.7) continue;
    const reach = branch ? reachOf(scene, branch, branch.root).there : 0;
    const end = branch ? placeOf(line, branch.root + Math.sign(branch.tip - branch.root) * reach) : undefined;
    const shift = branch && end ? end.y - placeOf(line, branch.tip).y : 0;
    const own = mix(inksOf(scene).paper, color, 0.35 + 0.65 * open);
    g.save();
    g.globalAlpha *= part(laid, 0.7, 1);
    const style = { size: PLATE, weight: 800, font: scene.theme.fonts.display, color: textOn(own), scenery: true } as const;
    plate(g, { ...box, y: box.y + shift, w: measure(g, scene, line.name, style) + 16 }, own, 4);
    write(g, scene, line.name, box.x + 8, box.y + shift + box.h / 2 + 0.5, style);
    g.restore();
  }
}

/** An interchange over all lines that are there, with a signal for each, which shows how the last check went. */
export function drawHub(g: Brush, scene: Scene, { x, calls }: Hub, states: Map<Line, Pick<State, "color" | "open">>, inks: Inks, laid: number): void {
  const here = calls.filter(({ line }) => line.branches.length === 0 || files(scene, line.stations).some(({ file }) => file.born > 0.5));
  if (here.length === 0 || laid <= 0) return;
  const k = easeOut(part(laid, 0, 0.4));
  const [top, low] = [(here[0] as { y: number }).y, (here.at(-1) as { y: number }).y];
  const middle = (top + low) / 2;
  const high = ((low - top) / 2 + 11) * k;
  capsule(g, { x: x - 11 * k, y: middle - high, w: 22 * k, h: high * 2 }, mix(inks.paper, "#ffffff", 0.6), inks.ink, OUTLINE + 0.6);
  const { mood } = scene;
  const signal = mood < 0 ? inks.bad : inks.good;
  for (const { line, y } of here) disc(g, { x, y }, (3 + 1.6 * Math.abs(mood)) * k, mix(mix(inks.paper, states.get(line)?.color ?? inks.ink, 0.25 + 0.75 * (states.get(line)?.open ?? 0)), signal, Math.min(1, 1.4 * Math.abs(mood))));
}

/** The shape of a station with a number of platforms on top of its first. */
const body = ({ x, y, level }: Station, more: number, by = 0): Box => {
  const long = more * TRACKS;
  return level ? { x: x - RADIUS - by, y: y - RADIUS - long - by, w: (RADIUS + by) * 2, h: RADIUS * 2 + long + by * 2 } : { x: x - RADIUS - long - by, y: y - RADIUS - by, w: RADIUS * 2 + long + by * 2, h: (RADIUS + by) * 2 };
};

/** The track of a station that is closed: a gap in the line, with stripes in it and a bar at both ends. */
function closure(g: Brush, { line, s, level }: Station, bad: number, inks: Inks): void {
  const long = (HALF - 3) * bad;
  const [low, high] = [Math.max(line.closed ? -Infinity : 0, s - long), Math.min(line.closed ? Infinity : line.track.length, s + long)];
  const [a, b] = [placeOf(line, low), placeOf(line, high)];
  const half = WIDTH / 2 + 1.5;
  const box = level ? { x: a.x, y: a.y - half, w: b.x - a.x, h: half * 2 } : { x: a.x - half, y: Math.min(a.y, b.y), w: half * 2, h: Math.abs(b.y - a.y) };
  hatch(g, box, inks.paper, inks.bad, 7);
  for (const end of [a, b]) {
    g.fillStyle = inks.bad;
    if (level) g.fillRect(end.x - 1.6, end.y - half - 3, 3.2, half * 2 + 6);
    else g.fillRect(end.x - half - 3, end.y - 1.6, half * 2 + 6, 3.2);
  }
}

/**
 * One station. Before anybody was there it is a tick on a planned line. An
 * open one has a platform for every so many lines of code, and those that are
 * new are green for a while.
 */
function drawStation(g: Brush, scene: Scene, station: Station, file: FileState, { color, pale }: State, inks: Inks, laid: number): void {
  const there = Math.max(0, file.born) * part(laid, 0.5, 0.9);
  if (there <= 0) return;
  const known = Math.max(file.seen, file.created ? file.born : 0);
  const { x, y, level } = station;
  const shape = (1 - known) * there;
  if (shape > 0) {
    g.fillStyle = mix(pale, inks.paper, 1 - shape);
    if (level) g.fillRect(x - 3, y, 6, WIDTH / 2 + 7 * shape);
    else g.fillRect(x, y - 3, WIDTH / 2 + 7 * shape, 6);
  }
  if (known <= 0) return;
  const size = clamp(known * 1.15);
  const [now, before] = [platforms(file.lines), platforms(file.lines - file.fresh)];
  const white = mix(inks.paper, "#ffffff", 0.6);
  if (file.bad > 0.02) closure(g, station, file.bad, inks);
  const outline = mix(inks.ink, inks.bad, file.bad);
  g.save();
  g.translate(x, y);
  g.scale(size, size);
  g.translate(-x, -y);
  // Everybody can see from afar where a train is: the station gets a rim in the color of what happens there.
  if (file.heat > 0.02) capsule(g, body(station, now * known, 4.5 * file.heat), file.touch === "edit" ? inks.good : inks.look, file.touch === "edit" ? inks.good : inks.look, 1);
  capsule(g, body(station, now * known), white, outline, OUTLINE);
  const fresh = clamp(file.fresh / 3) * known;
  if (fresh > 0.02 && now > before) {
    const box = body(station, now * known, -OUTLINE - 0.8);
    const long = Math.max(5, (now - before) * TRACKS);
    g.save();
    rounded(g, box, Math.min(box.w, box.h) / 2);
    g.clip();
    g.fillStyle = mix(white, inks.good, fresh);
    if (level) g.fillRect(box.x, box.y, box.w, long);
    else g.fillRect(box.x, box.y, long, box.h);
    g.restore();
  }
  // A track for every platform that is complete.
  for (let nth = 1; nth <= Math.floor(now * known + 0.15); nth++) {
    const off = nth * TRACKS;
    g.fillStyle = mix(white, mix(color, inks.ink, 0.25), 0.9);
    if (level) g.fillRect(x - 3.2, y - off - 1.1, 6.4, 2.2);
    else g.fillRect(x - off - 1.1, y - 3.2, 2.2, 6.4);
  }
  if (file.bad > 0.05) cross(g, station, 3.6 * file.bad, 2.8, inks.bad);
  else disc(g, station, 2.6, mix(white, color, 0.9));
  g.restore();
}

/** The name of a station, in one row or two, with its left edge or its middle at the origin. */
function writeRows(g: Brush, scene: Scene, { rows, level }: Station, file: FileState, color: string, weight: 500 | 800): void {
  for (const [index, row] of rows.entries()) {
    const y = (level ? (rows.length * LEADING) / 2 : 0) + (index - (rows.length - 1) / 2) * LEADING;
    write(g, scene, row, 0, y, { size: TYPE, weight, font: scene.theme.fonts.display, color, align: level ? "center" : "left", line: file.index * 2 + index, scenery: true });
  }
}

/** The name of a station. That of the one in use is on a sign, large enough to read at a glance. */
function drawName(g: Brush, scene: Scene, station: Station, file: FileState, inks: Inks, laid: number): void {
  const there = Math.max(0, file.born) * part(laid, 0.6, 1);
  if (there <= 0) return;
  const known = Math.max(file.seen, file.created ? 1 : 0);
  // The sign goes up and comes down quickly, as nobody can read a name that is half on it.
  const sign = part(file.heat, 0.4, 0.62);
  const { x, y, level, rows } = station;
  g.save();
  g.globalAlpha *= there;
  g.translate(level ? x : x + NAME + 5 * sign, level ? y + 24 + 3 * sign : y);
  if (sign < 1) {
    g.save();
    g.globalAlpha *= (0.5 + 0.5 * known) * (1 - sign);
    writeRows(g, scene, station, file, mix(inks.ink, inks.bad, file.bad), file.touch === "edit" ? 800 : 500);
    g.restore();
  }
  if (sign > 0) {
    const grow = 1 + 0.38 * easeOut(sign);
    const wide = Math.max(...rows.map((row) => measure(g, scene, row, { size: TYPE, weight: 800, font: scene.theme.fonts.display, color: inks.ink })));
    const high = rows.length * LEADING;
    const box = { x: (level ? -wide / 2 : 0) - 7, y: (level ? 0 : -high / 2) - 3.5, w: wide + 14, h: high + 7 };
    g.globalAlpha *= sign;
    g.scale(grow, grow);
    plate(g, { x: box.x - 2, y: box.y - 2, w: box.w + 4, h: box.h + 4 }, inks.paper, 6);
    plate(g, box, file.bad > 0.5 ? inks.bad : inks.ink, 4.5);
    writeRows(g, scene, station, file, file.bad > 0.5 ? textOn(inks.bad) : inks.paper, 800);
  }
  g.restore();
}

/** Water and a park give the map its place. They are as flat as everything else. */
function land(g: Brush, scene: Scene, service: Service, inks: Inks): void {
  const { river, park } = service.land;
  if (river) stroke(g, river, 76, inks.water);
  if (park) octagon(g, park, Math.min(park.w, park.h) * 0.3, inks.park);
}

/** What lies under the stations: land, lines, interchanges, and the names of the lines. */
function ground(g: Brush, scene: Scene): void {
  const service = scene.course;
  if (!(service instanceof Service)) return;
  const inks = inksOf(scene);
  const laid = service.laid(scene.t);
  land(g, scene, service, inks);
  const states = new Map(service.map.lines.map((line): [Line, State] => {
    const color = lineColor(scene, line.group, inks);
    const open = line.index === 0 ? 1 : Math.max(0, ...files(scene, line.stations).map(({ file }) => Math.max(file.seen, file.created ? file.born : 0)));
    return [line, { line, color, pale: mix(inks.paper, color, 0.34), open }];
  }));
  for (const state of [...states.values()].reverse()) drawLine(g, scene, state, inks, laid);
  for (const state of states.values()) drawPlates(g, scene, state, laid);
  for (const hub of service.map.hubs) drawHub(g, scene, hub, states, inks, laid);
}

function stations(g: Brush, scene: Scene): void {
  const service = scene.course;
  if (!(service instanceof Service)) return;
  const inks = inksOf(scene);
  const laid = service.laid(scene.t);
  const order = [...scene.files].sort((a, b) => a.heat - b.heat);
  for (const [work] of [[drawStation], [drawName]] as const) {
    for (const file of order) {
      const station = service.map.stations.get(file.path);
      if (!station) continue;
      const color = lineColor(scene, station.line.group, inks);
      if (work === drawStation) drawStation(g, scene, station, file, { line: station.line, color, pale: mix(inks.paper, color, 0.5), open: 1 }, inks, laid);
      else drawName(g, scene, station, file, inks, laid);
    }
  }
}

/** The overview of a team: a stretch of line for everyone, in the color of their train. */
function team(g: Brush, scene: Scene, crew: Crew): void {
  const { colors } = scene.theme;
  crewStrip(g, scene, crew, (box: Box, { color, done }) => {
    plate(g, box, colors.panel, 8);
    const y = box.y;
    g.save();
    rounded(g, box, 8);
    g.clip();
    g.fillStyle = mix(color, colors.panel, 0.45 * done);
    g.fillRect(box.x, y, box.w, 6);
    g.restore();
  });
}

/**
 * The world of this pack: the repo as the map of a transit network. Its shape
 * is there from the beginning, but only as a plan. Lines open where trains
 * go, and stations grow with what is built in them.
 */
export const world: World = {
  // The course has the places, as only the whole map decides them.
  layout: (list) => list.map(() => ({ x: 0, y: 0, w: 66, h: 18 })),
  box({ x, y, w, h }, lines) {
    const long = RADIUS * 2 + platforms(lines) * TRACKS;
    return w >= h ? { x: x + w - long, y, w: long, h } : { x, y: y + h - long, w, h: long };
  },
  course: (plan) => new Service(plan),
  zoom: { near: 2, far: 0.3 },
  backdrop(g, scene) {
    g.fillStyle = inksOf(scene).paper;
    g.fillRect(0, 0, scene.frame.width, scene.frame.height);
  },
  ground,
  files: stations,
  agent: agentTrain,
  crew: { room: stripRoom, draw: team },
};
