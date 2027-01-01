import { clamp, createRng, easeInOut, part, safeBottom, stripRoom, type Box, type Course, type CoursePlan, type FileInfo, type Point } from "@atogaki/stage";
import { landOf, type Land } from "./land.js";
import { layOut, room, type Hub, type Line, type Station, type TransitMap } from "./map.js";
import { legsOf, pace, routeOf, SPARE, type Berth, type Leg, type Ride } from "./rails.js";
import { STEP, TRACKS } from "./shapes.js";

/** Share of the opening prompt after which it has been read, and makes way for the map. */
export const ASKED = 0.72;

/** Most platforms that a station can have on top of its first, in world units. */
const GROWN = TRACKS * 4;

/** Half of a station with one platform. */
export const RADIUS = 9;

/** How long before it is needed a train may leave, if it has nothing else to do. */
const EARLY = 0.35;

/** The camera's path is worked out this many times a second, and it follows what goes on this fast. */
const RATE = 60;
const CHASE = 5;

/** How far before the end of a line a train stops at a terminal, so that it does not stand beyond it. */
const SHORT = 16;

/** One trip of a train. It stands still at its end until the next one. */
export interface Trip {
  start: number;
  end: number;
  legs: Leg[];
  rides: Ride[];
  goal: Berth;
}

/** Where a train is: its middle, as a distance along the track that it is on. */
export interface Position {
  track: Track;
  s: number;
}

type Track = Leg["track"];

interface Errand {
  agent: string;
  start: number;
  end: number;
  path?: string;
}

type View = Point & { zoom: number };

/**
 * The timetable of a film: the map, when each train goes where, and what the
 * camera looks at. Everything is planned at once, so that any moment can be
 * read from it on its own.
 */
export class Service implements Course {
  readonly map: TransitMap;
  readonly land: Land;
  /** When the opening is over and the whole map is there. */
  readonly opening: number;
  /** The interchange that trains start from. Missing on a map without any. */
  readonly depot: Hub | undefined;
  readonly trips = new Map<string, Trip[]>();
  /** Where each train is before its first trip. */
  private readonly homes = new Map<string, Berth>();
  private readonly helpers: string[];
  private readonly asked: boolean;
  private readonly views: View[] = [];

  constructor(private readonly plan: CoursePlan) {
    const { steps, files, frame, rng } = plan;
    this.map = layOut(files, frame, createRng(Math.floor(rng() * 1e6)));
    this.land = landOf(this.map, rng);
    const first = steps[0];
    this.asked = first?.step.action === "prompt";
    this.opening = first && this.asked ? first.end : 0.6;
    this.helpers = steps.flatMap(({ step }) => (step.action === "spawn" ? step.data.agents.map(({ id }) => id) : []));
    const most = Math.max(0, ...this.map.hubs.map(({ calls }) => calls.length));
    this.depot = this.map.hubs.find(({ calls }) => calls.length === most);
    this.station();
    this.travel();
    this.film();
  }

  /** Gives every train a place to wait: the main one on the trunk, and the others on the tracks beside it. */
  private station(): void {
    const { depot, map } = this;
    const trunk = map.lines[0];
    if (!trunk) return;
    const home: Berth = { line: trunk, s: depot?.calls.find(({ line }) => line === trunk)?.s ?? trunk.track.length / 2 };
    this.homes.set("main", home);
    // Everyone waits right outside an interchange, where its line has come from or goes to.
    const berths = [...map.hubs].sort((a, b) => Number(b === depot) - Number(a === depot)).flatMap(({ calls }) => calls.flatMap(({ line, s }): Berth[] =>
      [s - 44, s + 44].filter((at) => at > 20 && at < line.track.length - 20).slice(0, line === trunk ? 0 : 1).map((at) => ({ line, s: at }))));
    for (let nth = 1; nth <= 9; nth++) for (const way of [-1, 1]) berths.push({ line: trunk, s: clamp(home.s + way * nth * 62, 0, trunk.track.length) });
    for (const [index, id] of this.helpers.entries()) this.homes.set(id, berths[index % berths.length] as Berth);
  }

  /** Everything that sends a train somewhere, in order of time. */
  private errands(): Errand[] {
    const { steps, stops } = this.plan;
    const known = (id: string) => (this.helpers.includes(id) ? id : "main");
    const all: Errand[] = stops.flatMap(({ path, step, kind, start, end }) => (kind === "read" || kind === "edit" ? [{ agent: known(steps[step]?.step.agent ?? "main"), start, end, path }] : []));
    const own = steps.map(({ step, start, end }) => ({ agent: known(step.agent), start, end }));
    for (const { step, start, end } of steps) {
      for (const [agent, deeds] of Map.groupBy(step.meanwhile ?? [], (deed) => deed.agent)) {
        const each = (end - start) / deeds.length;
        for (const [nth, { action, text }] of deeds.entries()) {
          const at = { start: start + nth * each, end: start + (nth + 1) * each };
          const busy = own.some((slot) => slot.agent === agent && at.start < slot.end && slot.start < at.end);
          if (this.helpers.includes(agent) && !busy && (action === "read" || action === "edit") && this.map.stations.has(text)) all.push({ agent, ...at, path: text });
        }
      }
      if ((step.action === "commit" || step.action === "end") && known(step.agent) === "main") all.push({ agent: "main", start, end });
    }
    return all.sort((a, b) => a.start - b.start);
  }

  /** The interchange in the middle of a line, as a distance along it. */
  middleOf(line: Line): number {
    const calls = this.map.hubs.flatMap((hub) => hub.calls.filter((call) => call.line === line)).sort((a, b) => a.s - b.s);
    return calls[Math.floor(calls.length / 2)]?.s ?? line.track.length / 2;
  }

  /** Where a train stops at a station. */
  private berthAt(path: string): Berth | undefined {
    const station = this.map.stations.get(path);
    if (!station) return undefined;
    const { line, s } = station;
    const end = line.branches.find(({ tip }) => tip === s);
    return { line, s: end ? s - Math.sign(end.tip - end.root) * SHORT : s };
  }

  /** Plans all trips. Long ones are fast, as all of them have to fit the time of their visit. */
  private travel(): void {
    const at = new Map(this.homes);
    const free = new Map<string, number>();
    for (const { agent, start, end, path } of this.errands()) {
      const goal = path === undefined ? this.homes.get("main") : this.berthAt(path);
      const from = at.get(agent);
      if (!goal || !from) continue;
      const since = free.get(agent) ?? (agent === "main" ? this.opening : start);
      free.set(agent, end);
      if (from.line === goal.line && Math.abs(from.s - goal.s) < 1) continue;
      at.set(agent, goal);
      const rides = routeOf(this.map, from, goal);
      const trip: Trip = { start: Math.min(start, Math.max(since, start - EARLY)), end: start + Math.min(0.6, (end - start) * 0.55), legs: legsOf(rides), rides, goal: { line: goal.line, s: goal.s } };
      this.trips.set(agent, [...(this.trips.get(agent) ?? []), trip]);
    }
  }

  /** The trip that a train is on, or has made last. */
  tripAt(id: string, t: number): Trip | undefined {
    return this.trips.get(this.helpers.includes(id) ? id : "main")?.findLast((trip) => trip.start <= t);
  }

  /** Where a train is on its track. */
  position(id: string, t: number): Position | undefined {
    const trip = this.tripAt(id, t);
    if (!trip) {
      const home = this.homes.get(this.helpers.includes(id) ? id : "main");
      return home ? { track: home.line.track, s: home.s } : undefined;
    }
    // Every leg begins and ends at rest, and short ones get a little more time than their share.
    const weights = trip.legs.map(({ long }) => long ** 0.7 + 1);
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    let left = part(t, trip.start, trip.end) * total;
    for (const [index, leg] of trip.legs.entries()) {
      const weight = weights[index] as number;
      if (left <= weight || index === trip.legs.length - 1) return { track: leg.track, s: SPARE + pace(left / weight) * leg.long };
      left -= weight;
    }
    return undefined;
  }

  agent(id: string, t: number): Point {
    const at = this.position(id, t);
    return at ? at.track.spot(at.s) : { x: 0, y: 0 };
  }

  /** The most room that a station takes. Its first platform is on the line, and the others are to the left of it or above it. */
  place({ path }: FileInfo): Box {
    const { x, y, level } = this.map.stations.get(path) as Station;
    return level ? { x: x - RADIUS, y: y - RADIUS - GROWN, w: RADIUS * 2, h: RADIUS * 2 + GROWN } : { x: x - RADIUS - GROWN, y: y - RADIUS, w: RADIUS * 2 + GROWN, h: RADIUS * 2 };
  }

  /** How much of the map has been drawn in the opening, from 0 to 1. */
  laid(t: number): number {
    return easeInOut(part(t, this.asked ? this.opening * (ASKED + 0.07) : 0, this.opening + 0.1));
  }

  camera(t: number): View {
    const at = clamp(t * RATE, 0, this.views.length - 1.001);
    const [a, b] = [this.views[Math.floor(at)], this.views[Math.floor(at) + 1]] as [View, View];
    const k = at % 1;
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, zoom: a.zoom + (b.zoom - a.zoom) * k };
  }

  /** Pixels at the top that the map keeps clear of: above the safe part, or the overview of several subagents. */
  private inset(t: number): number {
    const { steps, frame } = this.plan;
    let count = 0;
    for (const { step, start, end } of steps) {
      if (step.action !== "spawn" || t < (start + end) / 2) continue;
      const ids = new Set(step.data.agents.map(({ id }) => id));
      const until = Math.max(end, ...steps.flatMap((slot) => (ids.has(slot.step.agent) || slot.step.meanwhile?.some((deed) => ids.has(deed.agent)) ? [slot.end] : [])));
      if (t < until + 0.5) count += ids.size;
    }
    return count > 1 ? stripRoom(frame, count) : frame.safe.y;
  }

  /**
   * On which side of the frame the code of a station goes: 1 for right. The
   * station goes to the other side, so the code covers what is beyond it, and
   * that is the smaller part of the map.
   */
  aside(path: string): -1 | 1 {
    const { bounds, stations } = this.map;
    return (stations.get(path)?.x ?? 0) >= bounds.x + bounds.w / 2 ? 1 : -1;
  }

  /** What the camera should have in view at a moment. */
  private aim(t: number): View {
    const { frame, steps, stops } = this.plan;
    const { bounds, stations } = this.map;
    const isWide = frame.width > frame.height;
    const active = steps.flatMap((slot, index) => (slot.start <= t && t < slot.end ? [{ ...slot, index }] : []));
    const inset = this.inset(t);
    const all = room(frame);
    const does = (action: string) => active.some(({ step }) => step.action === action);
    const top = Math.max(all.y, inset + 24);
    // Commands, tickets, and the numbers at the end are at the foot of the frame. Output needs more of it, and so does a goods train, or the strip of stops in a frame that is not wide.
    const said = Math.max(0, ...active.map(({ step }) => (step.action === "run" ? Math.min(2, step.data.output.length) : 0)));
    const isDone = active.some(({ step }) => step.action === "run" && step.data.ok);
    const foot = does("end") ? 172 : 78 + said * 22 + (isDone || (does("read") && !isWide) ? 30 : 0);
    const space = { ...all, y: top, h: all.y + all.h - top - foot };
    const wide = Math.min(this.map.fit, space.w / bounds.w, space.h / bounds.h);
    /** Puts a point of the map at a point of the frame, but never shows more than a little of what is beyond the map. */
    const look = (point: Point, at: Point, zoom: number, loose = { x: 0, y: 0 }): View => {
      const axis = (value: number, spot: number, low: number, size: number, from: number, long: number, slack: number): number => {
        const middle = low + size / 2 - (from + long / 2 - spot) / zoom;
        const room = Math.max(0, size * zoom - long) / 2 / zoom + slack / zoom;
        return clamp(value, middle - room, middle + room);
      };
      const x = axis(point.x, at.x, bounds.x, bounds.w, space.x, space.w, loose.x);
      const y = axis(point.y, at.y, bounds.y, bounds.h, space.y, space.h, loose.y);
      return { x: x - (at.x - frame.width / 2) / zoom, y: y - (at.y - frame.height / 2) / zoom, zoom };
    };
    const center = { x: space.x + space.w / 2, y: space.y + space.h / 2 };
    const overview = look({ x: bounds.x + bounds.w / 2, y: bounds.y + bounds.h / 2 }, center, wide);
    const visits = stops.filter((stop) => (stop.kind === "read" || stop.kind === "edit") && stop.end > t && active.some((slot) => slot.index === stop.step));
    const spots = [...new Set(visits.slice(0, active.length > 1 ? 4 : 2).map(({ path }) => path))].flatMap((path) => stations.get(path) ?? []);
    const first = spots[0];
    if (!first || active.length > 1) return overview;
    const edit = active[0]?.step;
    if (edit?.action !== "edit") {
      const middle = { x: spots.reduce((sum, { x }) => sum + x, 0) / spots.length, y: spots.reduce((sum, { y }) => sum + y, 0) / spots.length };
      return look(middle, center, Math.max(wide, Math.min(1.6, wide * 1.07)));
    }
    const near = Math.max(wide, edit.spotlight ? 1.75 : 1.5);
    if (edit.data.path.includes("█") || edit.data.lines.length === 0) return look(first, center, near, { x: 120, y: 60 });
    // The code goes beside the station, or below it in others.
    if (isWide) return look(first, { x: frame.width * (this.aside(first.path) > 0 ? 0.24 : 0.68), y: space.y + space.h * 0.5 }, near, { x: frame.width, y: 40 });
    const shelf = frame.width < frame.height ? safeBottom(frame, 0) - inset : frame.height - 2 * inset;
    return look(first, { x: frame.width * 0.4, y: inset + shelf * 0.25 }, near, { x: 200, y: frame.height });
  }

  /** Works out the camera's path: a spring that follows what is going on, and looks a little ahead. */
  private film(): void {
    const { duration } = this.plan;
    const state = this.aim(0);
    const speed = { x: 0, y: 0, zoom: 0 };
    for (let at = 0; at <= Math.ceil((duration + 1) * RATE) + 1; at++) {
      const goal = this.aim(Math.min(duration - 0.01, at / RATE + 0.14));
      for (const key of ["x", "y", "zoom"] as const) {
        speed[key] += (CHASE * CHASE * (goal[key] - state[key]) - 2 * CHASE * speed[key]) / RATE;
        state[key] += speed[key] / RATE;
      }
      this.views.push({ ...state });
    }
  }
}

/** Half the distance between two stations, for what is drawn around one of them. */
export const HALF = STEP / 2;
