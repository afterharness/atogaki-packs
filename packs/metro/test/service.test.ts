import { expect, test } from "vitest";
import { sampleBoards } from "@atogaki/render";
import type { Storyboard } from "@atogaki/schema";
import { dawn, Film, type Point, type World } from "@atogaki/stage";
import metro from "../src/index.js";
import { legsOf, pace, routeOf, SPARE, type Leg } from "../src/rails.js";
import type { Service } from "../src/service.js";

const world = metro.world as World;
const make = (board: Storyboard, size: "16:9" | "1:1" | "9:16" = "16:9") => {
  const film = new Film({ size, theme: dawn, board }, world);
  return { film, service: film.at(0).course as Service };
};

/** A film about a repo with many files, most of which are only there. */
const crowd = (seed: number): Storyboard => ({
  ...sampleBoards("metro").full, seed,
  repo: Array.from({ length: 66 }, (_, index) => ({ path: `lib/part${index % 9}/file${index}.ts`, lines: 20 + ((index * 67) % 600) })),
});

const boards = { ...sampleBoards("metro"), "crowd 3": crowd(3), "crowd 8": crowd(8), "crowd 21": crowd(21) };
const films = Object.entries(boards).flatMap(([name, board]) => (["16:9", "1:1", "9:16"] as const).map((size) => ({ name, board, size })));

const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** The distance of a point to the closest line. Trains that change lines are on neither of them for a moment, but never far from an interchange. */
function offTrack({ map }: Service, point: Point): number {
  const near = Math.min(...map.lines.map(({ track }) => apart(track.spot(track.nearest(point)), point)));
  const isChanging = map.hubs.some(({ x, calls }) => Math.abs(x - point.x) < 150 && calls.some(({ y }) => y >= point.y - 1) && calls.some(({ y }) => y <= point.y + 1));
  return isChanging ? 0 : near;
}

test.each(films)("trains never leave the tracks, in $name, $size", ({ board, size }) => {
  const { film, service } = make(board, size);
  for (const { id } of film.at(0).agents) {
    for (let t = 0; t < film.duration; t += 0.02) {
      const at = service.position(id, t);
      if (!at) throw new Error("a train without a track");
      expect(offTrack(service, at.track.spot(at.s)), `${id} at ${t.toFixed(2)}`).toBeLessThan(1.5);
    }
  }
});

/** Where the cars of a train are when its middle is at a distance along a leg. */
const cars = ({ track }: Leg, s: number): Point[] => [-24, 0, 24].map((off) => track.spot(s + off));

test.each(films)("a train goes on from where it stands, with all of its cars, in $name, $size", ({ board, size }) => {
  const { service } = make(board, size);
  for (const [id, trips] of service.trips) {
    const legs = trips.flatMap((trip) => trip.legs);
    for (const [index, next] of legs.entries()) {
      const last = legs[index - 1];
      if (!last) continue;
      const [stands, leaves] = [cars(last, last.track.length - SPARE), cars(next, SPARE)];
      // A train that turns back has its first car at its other end.
      const straight = Math.max(...leaves.map((point, nth) => apart(point, stands[nth] as Point)));
      const turned = Math.max(...leaves.map((point, nth) => apart(point, stands[2 - nth] as Point)));
      expect(Math.min(straight, turned), `${id}, leg ${index}`).toBeLessThan(6);
    }
  }
});

test.each(films)("trains are at their station while it is in use, in $name, $size", ({ board, size }) => {
  const { film, service } = make(board, size);
  for (const [index, { step, start, end }] of film.at(0).steps.entries()) {
    if (step.action !== "edit") continue;
    const at = service.agent(step.agent, start + (end - start) * 0.7);
    const station = service.map.stations.get(step.data.path);
    expect(apart(at, station as Point), `step ${index + 1}`).toBeLessThan(18);
  }
});

test("any two stations are connected, and the way back is as long", () => {
  const { service } = make(boards["crowd 8"]);
  const stations = [...service.map.stations.values()];
  const long = (rides: ReturnType<typeof routeOf>) => rides.reduce((sum, { from, to }) => sum + Math.abs(to - from), 0);
  for (const from of stations.filter((_, index) => index % 5 === 0)) {
    for (const to of stations.filter((_, index) => index % 7 === 0)) {
      const [there, back] = [routeOf(service.map, from, to), routeOf(service.map, to, from)];
      expect(there.at(-1)?.line).toBe(to.line);
      expect(long(there)).toBeCloseTo(long(back), 3);
      const last = legsOf(there).at(-1);
      expect(apart(last?.track.spot(last.track.length - SPARE) as Point, to)).toBeLessThan(1);
    }
  }
});

test("trains start and stop gently", () => {
  expect([pace(0), pace(1)]).toEqual([0, 1]);
  expect(pace(0.5)).toBeCloseTo(0.5);
  for (let k = 0; k < 1; k += 0.01) expect(pace(k + 0.01)).toBeGreaterThan(pace(k));
  expect(pace(0.02)).toBeLessThan(0.002);
});

test("a film without files still has a place for its agent", () => {
  const steps = boards.full.steps.filter(({ action }) => action === "prompt" || action === "end");
  const { film } = make({ ...boards.full, steps });
  expect(Number.isFinite(film.at(1).agents[0]?.x)).toBe(true);
});
