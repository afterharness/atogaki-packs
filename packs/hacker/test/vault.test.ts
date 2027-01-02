import { expect, test } from "vitest";
import { sampleBoards } from "@atogaki/render";
import type { Storyboard } from "@atogaki/schema";
import { dawn, Film, type World } from "@atogaki/stage";
import { TURN, along, longOf, turnTo, type Polar, type Way } from "../src/dial.js";
import hacker from "../src/index.js";
import { CHANNEL } from "../src/plan.js";
import type { Vault } from "../src/vault.js";

const world = hacker.world as World;
const SIZES = ["16:9", "1:1", "9:16"] as const;
const make = (board: Storyboard, size: (typeof SIZES)[number] = "16:9") => {
  const film = new Film({ size, theme: dawn, board }, world);
  return { film, vault: film.at(0).course as Vault };
};

/** A film about a repo with many files, most of which are only there. */
const crowd = (count: number): Storyboard => ({
  ...sampleBoards("hacker").full,
  repo: Array.from({ length: count }, (_, index) => ({ path: `lib/part${index % 9}/file${index}.ts`, lines: 20 + ((index * 67) % 600) })),
});

const boards = { ...sampleBoards("hacker"), crowd: crowd(40), throng: crowd(80) };
const cases = Object.entries(boards).flatMap(([name, board]) => SIZES.map((size) => [name, size, board] as const));

test.each(cases)("every file has a plate of its own, and the channel stays free, in %s %s", (_, size, board) => {
  const { film, vault } = make(board, size);
  const plates = [...vault.floor.plates.values()];
  expect(plates.length).toBe(film.at(0).files.length);
  for (const [index, a] of plates.entries()) {
    expect(Math.abs(turnTo(-Math.PI / 2, a.a)) - a.half).toBeGreaterThan(Math.asin(CHANNEL / a.r) - 0.001);
    for (const b of plates.slice(index + 1)) if (a.ring === b.ring) expect(Math.abs(turnTo(a.a, b.a))).toBeGreaterThan(a.half + b.half);
  }
});

test.each(cases)("rings and lanes keep apart, in %s %s", (_, size, board) => {
  const { rings, lanes, locks, thick, core } = make(board, size).vault.floor;
  for (const r of [...lanes, ...locks]) for (const ring of rings) expect(Math.abs(r - ring)).toBeGreaterThan(thick / 2);
  expect(Math.min(...lanes, ...locks)).toBeGreaterThan(core);
});

test.each(cases)("names keep apart and stay in the frame, in %s %s", (_, size, board) => {
  const { film, vault } = make(board, size);
  const { width, height } = film.at(0).frame;
  const rows = vault.floor.notes.map((note) => ({ ...note, end: note.bends.at(-1) as { x: number; y: number } }));
  for (const [index, a] of rows.entries()) {
    expect(Math.abs(a.end.x) + 8 + a.text.length * a.size * 0.6).toBeLessThan(width / 2);
    expect(Math.abs(a.end.y)).toBeLessThan(height / 2);
    for (const b of rows.slice(index + 1)) if (a.side === b.side) expect(Math.abs(a.end.y - b.end.y)).toBeGreaterThan(14);
  }
});

/** Checks that a way is made of arcs and cuts only, and that it never goes over a plate. */
function checkWay(vault: Vault, way: Way): void {
  const { plates, thick } = vault.floor;
  for (const [index, to] of way.slice(1).entries()) {
    const from = way[index] as Polar;
    expect(from.r === to.r || from.a === to.a).toBe(true);
    for (const plate of plates.values()) {
      const [low, high] = [Math.min(from.r, to.r), Math.max(from.r, to.r)];
      if (high < plate.r - thick / 2 || low > plate.r + thick / 2) continue;
      // Here it crosses the ring, which has to be next to the plate.
      expect(from.a).toBe(to.a);
      expect(Math.abs(turnTo(plate.a, from.a))).toBeGreaterThan(plate.half - 0.0001);
    }
  }
}

test.each(cases)("nobody goes over a plate, in %s %s", (_, size, board) => {
  const { film, vault } = make(board, size);
  for (const { id } of film.at(0).agents) {
    let last = vault.polar(id, 0);
    for (let t = 0; t < film.duration; t += 0.002) {
      const now = vault.polar(id, t);
      for (const plate of vault.floor.plates.values()) {
        if (Math.abs(now.r - plate.r) < vault.floor.thick / 2) expect(Math.abs(turnTo(plate.a, now.a))).toBeGreaterThan(plate.half - 0.0001);
      }
      // Nor does anybody jump.
      expect(Math.abs(now.r - last.r) + Math.abs(now.a - last.a) * now.r).toBeLessThan(60);
      last = now;
    }
  }
  for (const { way } of vault.traces) checkWay(vault, way);
  for (const path of vault.floor.plates.keys()) checkWay(vault, vault.wayIn(path, 1).slice(0, -1));
});

test("a way can be followed from its beginning to its end", () => {
  const way: Way = [{ r: 100, a: 0 }, { r: 100, a: 1 }, { r: 50, a: 1 }];
  expect(longOf(way)).toBe(150);
  expect(along(way, 0)).toEqual({ r: 100, a: 0 });
  expect(along(way, 1 / 3)).toEqual({ r: 100, a: 0.5 });
  expect(along(way, 1)).toEqual({ r: 50, a: 1 });
  expect(turnTo(0.1, TURN - 0.1)).toBeCloseTo(-0.2);
});

test("the vault opens with a check that passes, and is locked down by one that fails", () => {
  const { vault } = make(boards.full);
  const verdicts = boards.full.steps.flatMap(({ action, data }) => (action === "run" && "ok" in data ? [data] : []));
  expect(verdicts.map(({ ok }) => ok)).toEqual([true, false, false, true, true, true]);
  const [failed, passed] = [vault.marks.find(({ kind }) => kind === "fail"), vault.marks.find(({ kind }) => kind === "pass")];
  if (!failed || !passed) throw new Error("missing verdicts");
  expect([vault.open(failed.at - 0.1), vault.alarm(failed.at - 0.1)]).toEqual([0, 0]);
  expect(vault.alarm(failed.at + 1)).toBe(1);
  expect(vault.open(passed.at - 0.1)).toBe(0);
  for (const lock of vault.floor.locks.keys()) {
    expect(vault.gap(lock, failed.at + 1).half).toBe(0);
    expect(vault.gap(lock, passed.at + 1).a).toBeCloseTo(-Math.PI / 2);
  }
  expect([vault.open(passed.at + 1), vault.alarm(passed.at + 1)]).toEqual([1, 0]);
});

test("a film without files still has a vault", () => {
  const steps = boards.full.steps.filter(({ action }) => action === "prompt" || action === "end");
  const { film } = make({ ...boards.full, steps });
  expect(Number.isFinite(film.at(1).agents[0]?.x)).toBe(true);
});

test("the bars creep towards the open way while a check runs, and no further than almost", () => {
  const { full } = boards;
  const plain: Storyboard = { ...full, steps: full.steps.map(({ phase: _, ...step }) => step as Storyboard["steps"][number]) };
  const { film, vault } = make(full);
  const before = make(plain).vault;
  const off = (item: Vault, t: number) => Math.abs(turnTo(-Math.PI / 2, item.gap(0, t).a));
  const at = film.slots[full.steps.findIndex(({ phase }) => phase === "verify")] as { start: number; end: number };
  const known = at.start + (at.end - at.start) * 0.45;
  expect(off(vault, at.start)).toBeCloseTo(off(before, at.start));
  expect(off(vault, known)).toBeLessThan(off(before, known) * 0.6);
  expect(off(vault, known)).toBeGreaterThan(0.01);
  expect(off(vault, at.end + 0.3)).toBeCloseTo(off(before, at.end + 0.3));
  for (let t = 0; t < film.duration; t += 1 / 60) expect(Math.abs(turnTo(vault.gap(0, t).a, vault.gap(0, t + 1 / 60).a))).toBeLessThan(0.35);
});
