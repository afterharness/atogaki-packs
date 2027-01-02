import { expect, test } from "vitest";
import type { Size, Storyboard } from "@atogaki/schema";
import arcade from "../src/index.js";
import { sampleBoards } from "@atogaki/render";
import { dawn, Film, type World } from "@atogaki/stage";
import type { Level } from "../src/course.js";

const world = arcade.world as World;
const run = (ok: boolean) => ({ action: "run", data: { command: "npm test", class: "test", ok, exit: null, output: [] } });
const edit = (path: string, seconds = 4) => ({ action: "edit", seconds, data: { path, added: 50, removed: 0, lines: [] } });
const board = (steps: object[], seed = 1) => ({ seed, steps: steps.map((step, index) => ({ id: `s${index}`, agent: "main", seconds: 1, ...step })) }) as Storyboard;
const film = (story: Storyboard, size: Size = "16:9") => {
  const made = new Film({ size, theme: dawn, board: story }, world);
  return { made, level: made.at(0).course as Level };
};

/** Four edits, so that every kind of challenge comes up, for a few seeds. */
const long = [1, 2, 3, 4].map((seed) => board([edit("a.ts"), edit("b.ts"), edit("c.ts"), edit("d.ts"), { action: "search", seconds: 3, data: { query: "x", hits: 0, paths: [] } }], seed));

test.each(["16:9", "1:1", "9:16"] as const)("the hero only ever runs forward, and never leaves its place in the frame, %s", (size) => {
  for (const story of [sampleBoards("arcade").full, ...long]) {
    const { made, level } = film(story, size);
    for (let t = 0.1; t < made.duration; t += 0.1) {
      expect(level.x(t)).toBeGreaterThanOrEqual(level.x(t - 0.1));
      const hero = made.at(t).agents[0];
      expect(hero?.x).toBeGreaterThan(60);
      expect(hero?.x).toBeLessThan(600);
    }
  }
});

test("the hero gets over everything in its way", () => {
  /** How high an obstacle is where the hero crosses it. */
  const heights: Record<string, number> = { spikes: 50, saw: 90, fire: 70, plant: 96, pit: 1, gap: 1 };
  const met = new Set<string>();
  for (const story of long) {
    const { level } = film(story);
    for (const { kind, at } of level.things) {
      met.add(kind);
      if (kind in heights) expect(level.lift(at)).toBeGreaterThan(heights[kind] as number);
    }
    for (const hole of level.holes.filter((item) => item.kind === "pit")) {
      for (let x = hole.from + 1; x < hole.to; x += 8) expect(level.lift(level.when(x))).toBeGreaterThan(0);
    }
  }
  expect([...met]).toEqual(expect.arrayContaining(["spikes", "saw", "plant", "pit", "mound", "gap", "walker", "bat"]));
});

test("the hero is at a file's block at the moment it is read", () => {
  const { made, level } = film(board([{ action: "read", seconds: 1.2, data: { paths: ["a.ts", "b.ts", "c.ts"], total: 3 } }]));
  expect(level.stations).toHaveLength(3);
  for (const { stop, box, at } of level.stations) {
    expect(level.x(at)).toBeCloseTo(box.x + box.w / 2);
    expect(made.at(at).file(stop.path)?.box).toEqual(box);
  }
});

test("a failing check lets the boss in, and it stays until a check passes", () => {
  const { level } = film(board([edit("a.ts"), run(false), edit("a.ts"), run(false), edit("a.ts"), run(true)]));
  expect(level.fights).toHaveLength(1);
  const [fight] = level.fights;
  expect(fight?.slams.map((at) => Math.floor(at))).toEqual([4, 9]);
  expect(fight?.won).toBeCloseTo(14.42);
  expect(level.gates).toHaveLength(0);
  expect(level.things.filter(({ at }) => at > 5 && at < 14).every(({ kind }) => kind === "fire" || kind === "blast")).toBe(true);
  expect(film(board([edit("a.ts"), run(false)])).level.fights[0]?.won).toBeNull();
});

test("the storyboard alone decides what the level is like", () => {
  const kinds = (story: Storyboard | undefined) => film(story as Storyboard).level.things.map(({ kind, at }) => `${kind} ${at}`);
  expect(kinds(long[0])).toEqual(kinds(long[0]));
  expect(kinds(long[0])).not.toEqual(kinds(long[1]));
});

test("phases that last are areas of the level, and do not change how the hero runs", () => {
  const steps = [{ ...edit("a.ts"), phase: "explore" }, { ...edit("b.ts"), phase: "change" }, { ...run(true), phase: "verify" }, { ...edit("c.ts"), phase: "change" }, { ...edit("c.test.ts"), phase: "verify" }];
  const [{ made, level }, { level: plain }] = [film(board(steps)), film(board(steps.map(({ phase: _, ...step }) => step)))];
  const areas = made.slots.map(({ start, end }) => level.area(level.x((start + end) / 2)));
  // The check in the middle is over too soon to be a castle.
  expect(areas).toEqual([{ site: 0, castle: 0 }, { site: 1, castle: 0 }, { site: 1, castle: 0 }, { site: 1, castle: 0 }, { site: 0, castle: 1 }]);
  for (let t = 0; t < made.duration; t += 0.1) {
    expect(level.x(t)).toBe(plain.x(t));
    expect(plain.area(plain.x(t))).toEqual({ site: 0, castle: 0 });
  }
});
