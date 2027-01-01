import { expect, test } from "vitest";
import { createRng, FRAMES, type Box, type FileInfo, type Point } from "@atogaki/stage";
import { layOut, type TransitMap } from "../src/map.js";
import { LEADING, NAME, nameRows, wide } from "../src/names.js";
import { LANE, platforms, TRACKS, WIDTH } from "../src/shapes.js";

const NAMES = ["index", "router", "limiter", "session", "cache", "useThing", "parser", "a-rather-long-component-name", "queue", "types", "format"];

/** An invented repo with a folder for each number, which says how many files are in it. */
const repo = (sizes: number[]): FileInfo[] => {
  const all = sizes.flatMap((count, group) => Array.from({ length: count }, (_, nth) => ({ group, nth })));
  return all.map(({ group, nth }, index) => {
    const dir = group === 0 ? "" : `src/part${group}`;
    const name = `${NAMES[(group * 3 + nth) % NAMES.length]}${nth}.ts`;
    const lines = (index * index * 37) % 1400;
    return { path: dir ? `${dir}/${name}` : name, name, dir, index, group, created: (group + nth) % 5 === 4, before: lines, after: lines, idle: false };
  });
};

const REPOS: Record<string, number[]> = {
  "one file": [1], "three files": [3], "one folder": [9], "two folders": [2, 1], "a small repo": [4, 3, 2], "a usual repo": [4, 1, 1, 3, 2, 1, 2, 1],
  "ten folders": [6, 6, 6, 6, 6, 5, 5, 5, 5, 5], "one large folder": [40, 5, 3], "single files": Array<number>(12).fill(1), "eighty files": [14, 12, 10, 9, 8, 7, 6, 5, 4, 2, 2, 1], "thirty folders": Array<number>(30).fill(3),
};

const cases = Object.entries(REPOS).flatMap(([name, sizes]) => (["16:9", "1:1", "9:16"] as const).flatMap((size) => [1, 2, 3, 4].map((seed) => ({ name, size, seed, files: repo(sizes) }))));
const mapOf = ({ files, size, seed }: (typeof cases)[number]) => layOut(files, FRAMES[size], createRng(seed));

/** Where the name of a station is, with the most room that it can take. */
const nameBoxes = (map: TransitMap): { path: string; box: Box }[] => [...map.stations.values()].map(({ path, x, y, rows, level }) => {
  const [w, h] = [wide(rows), rows.length * LEADING];
  return { path, box: level ? { x: x - w / 2, y: y + 24, w, h } : { x: x + NAME, y: y - h / 2, w, h } };
});

const stationBoxes = (map: TransitMap, files: FileInfo[]): { path: string; box: Box }[] => files.map(({ path, after }) => {
  const { x, y, level } = map.stations.get(path) as Point & { level: boolean };
  const grown = platforms(after) * TRACKS;
  return { path, box: level ? { x: x - 9, y: y - 9 - grown, w: 18, h: 18 + grown } : { x: x - 9 - grown, y: y - 9, w: 18 + grown, h: 18 } };
});

const touch = (a: Box, b: Box, gap = 0) => a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;

/** Whether a line runs through a box, tried every few units. */
const crosses = (points: Point[], box: Box, half: number): boolean => points.slice(1).some((b, index) => {
  const a = points[index] as Point;
  const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 3));
  return Array.from({ length: steps + 1 }, (_, step) => step / steps).some((k) => {
    const [x, y] = [a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k];
    return x > box.x - half && x < box.x + box.w + half && y > box.y - half && y < box.y + box.h + half;
  });
});

test.each(cases)("every file is a station of its own: $name, $size, $seed", (item) => {
  const map = mapOf(item);
  expect(map.stations.size).toBe(item.files.length);
  const boxes = stationBoxes(map, item.files);
  for (const [index, a] of boxes.entries()) for (const b of boxes.slice(index + 1)) expect(touch(a.box, b.box, 3), `${a.path} ${b.path}`).toBe(false);
  for (const station of map.stations.values()) {
    const on = station.line.track.spot(station.s);
    expect(Math.hypot(on.x - station.x, on.y - station.y)).toBeLessThan(0.5);
  }
});

test.each(cases)("names and plates keep clear of everything: $name, $size, $seed", (item) => {
  const map = mapOf(item);
  const names = nameBoxes(map);
  const plates = map.lines.flatMap(({ name, plates: own }) => own.map((box) => ({ path: `plate of ${name}`, box })));
  const words = [...names, ...plates];
  for (const [index, a] of words.entries()) {
    for (const b of words.slice(index + 1)) expect(touch(a.box, b.box), `${a.path} ${b.path}`).toBe(false);
    for (const b of stationBoxes(map, item.files)) expect(touch(a.box, b.box), `${a.path} ${b.path}`).toBe(false);
    for (const line of map.lines) expect(crosses(line.track.points, a.box, WIDTH / 2), `${a.path} on ${line.name}`).toBe(false);
    for (const { x, calls } of map.hubs) {
      const [top, low] = [Math.min(...calls.map(({ y }) => y)), Math.max(...calls.map(({ y }) => y))];
      expect(touch(a.box, { x: x - 11, y: top - 11, w: 22, h: low - top + 22 }), `${a.path} on an interchange`).toBe(false);
    }
  }
});

test.each(cases)("lines turn at 45 degrees only, and keep their distance: $name, $size, $seed", (item) => {
  const map = mapOf(item);
  const straights = map.lines.map(({ track }) => track.points.slice(1).flatMap((b, index) => {
    const a = track.points[index] as Point;
    // Short pieces are parts of a curve.
    return Math.hypot(b.x - a.x, b.y - a.y) > 4 ? [{ a, b }] : [];
  }));
  for (const { a, b } of straights.flat()) {
    const eighth = (Math.atan2(b.y - a.y, b.x - a.x) / Math.PI) * 4;
    expect(Math.abs(eighth - Math.round(eighth))).toBeLessThan(0.001);
  }
  for (const [index, { track }] of map.lines.entries()) {
    for (const other of map.lines.slice(index + 1)) {
      for (const point of track.points) {
        const near = other.track.spot(other.track.nearest(point));
        const isSameLane = map.hubs.some(({ x, calls }) => Math.abs(point.x - x) < 1 && calls.some(({ y }) => Math.abs(y - point.y) < 1));
        if (!isSameLane) expect(Math.hypot(near.x - point.x, near.y - point.y)).toBeGreaterThan(LANE - 1.2);
      }
    }
  }
});

test.each(cases)("everything can be reached, and is inside the bounds: $name, $size, $seed", (item) => {
  const map = mapOf(item);
  const reached = new Set([map.lines[0]]);
  for (let round = 0; round < map.hubs.length + 1; round++) {
    for (const { calls } of map.hubs) if (calls.some(({ line }) => reached.has(line))) for (const { line } of calls) reached.add(line);
  }
  expect(reached.size).toBe(map.lines.length);
  const { bounds } = map;
  for (const { path, box } of [...nameBoxes(map), ...stationBoxes(map, item.files)]) {
    expect(box.x, path).toBeGreaterThanOrEqual(bounds.x - 1);
    expect(box.x + box.w, path).toBeLessThanOrEqual(bounds.x + bounds.w + 1);
    expect(box.y, path).toBeGreaterThanOrEqual(bounds.y - 1);
    expect(box.y + box.h, path).toBeLessThanOrEqual(bounds.y + bounds.h + 1);
  }
});

test("a seed always gives the same map, and the frame decides its shape", () => {
  const item = cases.find(({ name }) => name === "a usual repo") as (typeof cases)[number];
  const spots = (map: TransitMap) => JSON.stringify([...map.stations.values()].map(({ x, y }) => [x, y]));
  expect(spots(mapOf(item))).toBe(spots(mapOf(item)));
  const [wideMap, square] = [mapOf({ ...item, size: "16:9" }), mapOf({ ...item, size: "1:1" })];
  expect(wideMap.bounds.w / wideMap.bounds.h).toBeGreaterThan(square.bounds.w / square.bounds.h);
});

test("long names break where a word ends", () => {
  expect(nameRows("src/limiter.ts")).toEqual(["limiter.ts"]);
  expect(nameRows("src/a-long-component-name.ts")).toEqual(["a-long-", "component-name.ts"]);
  expect(nameRows("src/useVeryLongHookName.ts")).toEqual(["useVeryLong", "HookName.ts"]);
  for (const row of nameRows(`src/${"x".repeat(60)}.ts`)) expect(row.length).toBeLessThanOrEqual(17);
});
