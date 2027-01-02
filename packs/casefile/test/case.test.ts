import { describe, expect, test } from "vitest";
import { sampleBoards } from "@atogaki/render";
import type { Storyboard } from "@atogaki/schema";
import { dawn, Film, FRAMES, type Box, type World } from "@atogaki/stage";
import type { Case } from "../src/case.js";
import { nameLines } from "../src/cards.js";
import casefile from "../src/index.js";
import { folderName, heightOf, kindOf } from "../src/layout.js";

const world = casefile.world as World;
const SIZES = ["16:9", "1:1", "9:16"] as const;
const make = (board: Storyboard, size: (typeof SIZES)[number] = "16:9") => {
  const film = new Film({ size, theme: dawn, board }, world);
  return { film, course: film.at(0).course as Case };
};

/** A film about a repo with many files, most of which are only there. */
const crowd: Storyboard = {
  ...sampleBoards("casefile").full,
  repo: Array.from({ length: 70 }, (_, index) => ({ path: `lib/part${index % 11}/file${index}.ts`, lines: 20 + ((index * 67) % 900) })),
};
const boards = { ...sampleBoards("casefile"), crowd };
const films = Object.entries(boards).flatMap(([name, board]) => SIZES.map((size) => [name, size, board] as const));

const overlap = (a: Box, b: Box): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe("the board", () => {
  test.each(films)("keeps its sheets apart, and all of them on the cork, in %s at %s", (_, size, board) => {
    const { layout } = make(board, size).course;
    const hung = [...layout.spots.values()].filter((spot) => spot.pile < 0);
    const all: Box[] = [layout.note, ...hung, ...layout.tapes];
    for (const [index, a] of all.entries()) for (const b of all.slice(index + 1)) expect(overlap(a, b)).toBe(false);
    for (const { x, y, w, h } of [layout.note, ...layout.spots.values()]) {
      expect(x).toBeGreaterThan(layout.board.x);
      expect(y).toBeGreaterThan(layout.board.y);
      expect(x + w).toBeLessThan(layout.board.x + layout.board.w);
      expect(y + h).toBeLessThan(layout.board.y + layout.board.h);
    }
  });

  test("is as large as the frame at the widest view", () => {
    for (const size of SIZES) {
      const { board, view } = make(boards.full, size).course.layout;
      expect(board.w * view.zoom).toBeLessThan(FRAMES[size].width);
      expect(board.w * view.zoom).toBeGreaterThan(FRAMES[size].width * 0.9);
    }
  });

  test("is the same every time", () => {
    const places = () => [...make(boards.full).course.layout.spots.values()].map(({ x, y, tilt }) => [x, y, tilt]);
    expect(places()).toEqual(places());
  });

  test("piles up what nobody needs", () => {
    const { layout } = make(crowd).course;
    const piled = [...layout.spots].filter(([, spot]) => spot.pile >= 0);
    expect(piled.length).toBe(70);
    expect(piled.filter(([, spot]) => spot.pinned).length).toBe(11);
  });
});

describe("the agents", () => {
  test.each(films)("never jump, in %s at %s", (_, size, board) => {
    const { film, course } = make(board, size);
    for (const { id } of film.at(0).agents) {
      for (let t = 0; t < film.duration; t += 0.004) {
        const [a, b] = [course.agent(id, t), course.agent(id, t + 0.004)];
        expect(Number.isFinite(b.x + b.y)).toBe(true);
        expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeLessThan(160);
      }
    }
  });

  test.each(films)("are followed by a view that glides, in %s at %s", (_, size, board) => {
    const { film, course } = make(board, size);
    for (let t = 0; t < film.duration; t += 1 / 60) {
      const [a, b] = [course.camera(t), course.camera(t + 1 / 60)];
      expect(Math.hypot(b.x - a.x, b.y - a.y) * b.zoom).toBeLessThan(70);
      expect(Math.abs(b.zoom / a.zoom - 1)).toBeLessThan(0.05);
    }
  });

  test("leave a string from pin to pin, and only where there are sheets already", () => {
    const { film, course } = make(boards.full);
    const main = course.threads.filter(({ agent }) => agent === "main");
    expect(main[0]?.ends[0]).toBe("");
    for (const [index, thread] of main.entries()) {
      expect(thread.end).toBeGreaterThan(thread.start);
      if (index > 0) expect(thread.start).toBeGreaterThanOrEqual((main[index - 1] as (typeof main)[number]).end);
      for (const path of thread.ends) if (path) expect(film.at(thread.end).file(path)?.born).toBeGreaterThan(0);
    }
  });

  test("keep only their latest strings, and let the old ones fade", () => {
    const paths = Array.from({ length: 30 }, (_, index) => `src/file${index}.ts`);
    const steps = boards.full.steps.map((step): Storyboard["steps"][number] => (step.action === "read" ? { ...step, data: { paths, total: 30 } } : step));
    const { film, course } = make({ ...boards.full, steps });
    const left = course.threads.filter((thread) => thread.agent === "main" && thread.end < film.duration && course.strength(thread, film.duration) > 0);
    expect(left.length).toBeLessThanOrEqual(18);
    expect(course.strength(left.at(-1) as (typeof left)[number], film.duration)).toBe(1);
  });
});

test("a failure snaps a string, which is tied again at the turning point", () => {
  const { film, course } = make(boards.full);
  expect(course.breaks.length).toBe(2);
  const turn = film.slots[boards.full.steps.findIndex((step) => step.spotlight)];
  for (const { at, mended, thread } of course.breaks) {
    expect(thread.end).toBeLessThan(at);
    expect(mended).toBeGreaterThan(turn?.start ?? Infinity);
    expect(mended).toBeLessThan(turn?.end ?? 0);
  }
  expect(make(boards.tiny).course.breaks[0]?.mended).toBe(Infinity);
});

test("the lamp goes on once the prompt hangs on the board, and dips when something fails", () => {
  const { course } = make(boards.full);
  expect(course.lamp(0.5).power).toBeLessThan(0.4);
  expect(course.lamp(course.opening).power).toBe(1);
  const failure = course.verdicts.find(({ ok }) => !ok)?.at ?? 0;
  expect(course.lamp(failure - 0.01).power).toBe(1);
  expect(course.lamp(failure + 0.13).power).toBeLessThan(0.5);
  expect(course.lamp(failure + 0.6).power).toBe(1);
});

test("a film without files still has a board and a place for its agent", () => {
  const steps = boards.full.steps.filter(({ action }) => action === "prompt" || action === "end");
  const { film } = make({ ...boards.full, steps });
  expect(Number.isFinite(film.at(1).agents[0]?.x)).toBe(true);
});

test("kinds of files can be told apart", () => {
  const kinds = { "src/limiter.ts": "page", "test/limiter.ts": "photo", "src/limiter.test.ts": "photo", "pkg/store_test.go": "photo", "docs/limits.md": "note", LICENSE: "note", "package.json": "card", "src/config.ts": "card", ".gitignore": "card", "src/latest.ts": "page", "██/████.md": "note" };
  for (const [path, kind] of Object.entries(kinds)) expect([path, kindOf(path)]).toEqual([path, kind]);
  expect(heightOf("page", 400)).toBeGreaterThan(heightOf("page", 40));
  expect(heightOf("page", 40_000)).toBe(heightOf("page", 4000));
});

test("names are broken where they can be, and keep their ends", () => {
  expect(nameLines("limiter.ts", 16)).toEqual(["limiter.ts"]);
  expect(nameLines("a-rather-long-component-name.ts", 17)).toEqual(["a-rather-long-", "component-name.ts"]);
  expect(nameLines("useEverythingAtOnceAndForever.tsx", 18)).toEqual(["useEverythingAt", "OnceAndForever.tsx"]);
  for (const line of nameLines("x".repeat(80), 16)) expect(line.length).toBeLessThanOrEqual(16);
  expect(folderName("src/api/handlers")).toBe("api/handlers");
  expect(folderName("src")).toBe("src");
  expect(folderName("")).toBe("");
});

describe("the lamp while the agent explores", () => {
  const { full } = boards;
  const plain: Storyboard = { ...full, steps: full.steps.map(({ phase: _, ...step }) => step as Storyboard["steps"][number]) };
  const lamps = (board: Storyboard, size: (typeof SIZES)[number]) => {
    const { film, course } = make(board, size);
    return Array.from({ length: Math.floor(film.duration * 30) }, (_, index) => course.lamp(index / 30));
  };

  test.each(SIZES)("is a beam until the first change, and never jumps, at %s", (size) => {
    const { film } = make(full, size);
    const change = film.slots[full.steps.findIndex(({ phase }) => phase === "change")]?.start as number;
    const [now, before] = [lamps(full, size), lamps(plain, size)];
    const at = (t: number) => Math.round(t * 30);
    expect(now[at(change - 0.5)]?.beam).toBeGreaterThan(0.9);
    expect(now[at(change - 0.5)]?.reach).toBeLessThan((before[at(change - 0.5)]?.reach ?? 0) * 0.75);
    for (const key of ["x", "y", "reach"] as const) expect(now[at(change + 2)]?.[key]).toBeCloseTo(before[at(change + 2)]?.[key] as number, 0);
    for (const [index, lamp] of now.entries()) expect(Math.abs(lamp.beam - (now[index - 1] ?? lamp).beam)).toBeLessThan(0.15);
  });

  test("is as it was in a film without phases", () => {
    for (const { beam } of lamps(plain, "16:9")) expect(beam).toBe(0);
  });
});
