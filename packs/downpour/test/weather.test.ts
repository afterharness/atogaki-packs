import { describe, expect, test } from "vitest";
import { sampleBoards } from "@atogaki/render";
import type { Size, Storyboard } from "@atogaki/schema";
import { dawn, Film, FRAMES, type World } from "@atogaki/stage";
import downpour from "../src/index.js";
import type { Weather } from "../src/weather.js";

const world = downpour.world as World;
const make = (board: Storyboard, size: Size = "16:9") => {
  const film = new Film({ size, theme: dawn, board }, world);
  return { film, weather: film.at(0).course as Weather };
};

const samples = sampleBoards("downpour");

/** A film about a repo with many files, most of which are only there. */
const crowd: Storyboard = { ...samples.full, repo: Array.from({ length: 66 }, (_, index) => ({ path: `lib/part${index % 9}/file${index}.ts`, lines: 20 + ((index * 67) % 1600) })) };

/** A film about one large folder, which has to be split to fit into a square frame. */
const heap: Storyboard = { ...samples.tiny, repo: Array.from({ length: 48 }, (_, index) => ({ path: `src/file${index}.ts`, lines: 100 })) };

const boards = { ...samples, crowd, heap };
const sizes = ["16:9", "1:1", "9:16"] as const;
const films = Object.entries(boards).flatMap(([name, board]) => sizes.map((size) => [name, size, board] as const));

describe("the shore", () => {
  test.each(films)("gives every file a column with room around it, in %s, %s", (_, size, board) => {
    const { film, weather } = make(board, size);
    const { places, bounds, horizon } = weather.shore;
    expect(places.filter(Boolean)).toHaveLength(film.at(0).files.length);
    for (const [index, a] of places.entries()) {
      expect(a.y).toBeGreaterThan(horizon);
      expect(a.x).toBeGreaterThanOrEqual(bounds.x - 0.01);
      expect(a.x + a.w).toBeLessThanOrEqual(bounds.x + bounds.w + 0.01);
      for (const b of places.slice(index + 1)) if (a.y === b.y) expect(Math.abs(a.x - b.x)).toBeGreaterThan(a.w * 1.4);
    }
  });

  test("keeps the files of a folder next to each other", () => {
    const { weather } = make(crowd);
    for (const { files, x, w } of weather.shore.banks) {
      const own = files.map((file) => weather.shore.places[file.index]);
      for (const place of own) expect(place && place.x >= x && place.x + place.w <= x + w).toBe(true);
    }
  });

  test.each(films)("is in view as a whole when nobody is at a file, in %s, %s", (_, size, board) => {
    const { film } = make(board, size);
    const { width, height } = FRAMES[size];
    for (const { view } of film.at(0).files) {
      expect(view.x).toBeGreaterThan(0);
      expect(view.x + view.w).toBeLessThan(width);
      expect(view.y).toBeGreaterThan(0);
      expect(view.y + view.h).toBeLessThan(height);
    }
  });
});

describe("the rain", () => {
  const { film, weather } = make(boards.full);
  const stepAt = (match: (step: Storyboard["steps"][number]) => boolean) => {
    const index = boards.full.steps.findIndex(match);
    const { start, end } = film.slots[index] as { start: number; end: number };
    return (share: number) => start + (end - start) * share;
  };

  /** The steps of the sample, without the phases if nobody is to know them. */
  const check = (isKnown: boolean) => {
    const [test, pass] = [boards.full.steps.find((step) => step.action === "edit"), boards.full.steps.find((step) => step.action === "run" && step.data.ok && step.data.class === "test")] as [Storyboard["steps"][number], Storyboard["steps"][number]];
    const steps = [{ ...test, phase: "change" }, { ...test, seconds: 2, phase: "verify" }, { ...pass, seconds: 1, phase: "verify" }, { ...test, phase: "change" }].map((step, index) => ({ ...step, id: `c${index}`, phase: isKnown ? step.phase : undefined }) as Storyboard["steps"][number]);
    const { film, weather } = make({ ...boards.full, steps });
    const [writing, running] = [film.slots[1], film.slots[2]] as [{ start: number }, { start: number }];
    return { writing: weather.at(writing.start + 1).pace, waiting: weather.at(running.start + 0.35).pace, told: weather.at(running.start + 0.75).pace };
  };

  test("hangs in the air while a result is waited for, and comes down with a good one", () => {
    const { writing, waiting, told } = check(true);
    for (const pace of [writing, waiting]) {
      expect(pace).toBeGreaterThan(0.15);
      expect(pace).toBeLessThan(0.3);
    }
    expect(told).toBeGreaterThan(1.5);
  });

  test("goes by the steps alone in a film without phases", () => {
    const { writing, waiting, told } = check(false);
    expect(writing).toBeCloseTo(0.62, 1);
    expect(waiting).toBeGreaterThan(0.9);
    expect(told).toBeCloseTo(1, 1);
  });

  test("falls up after a failure", () => {
    const at = stepAt((step) => step.action === "run" && !step.data.ok);
    expect(weather.at(at(0.2)).pace).toBeGreaterThan(0.2);
    expect(weather.at(at(0.95)).pace).toBeLessThan(-0.5);
    expect(weather.at(at(0.95)).clock).toBeLessThan(weather.at(at(0.75)).clock);
  });

  test("hangs still for a commit, and then falls", () => {
    const at = stepAt((step) => step.action === "commit");
    expect(Math.abs(weather.at(at(0.7)).pace)).toBeLessThan(0.1);
    expect(weather.at(at(1)).pace).toBeGreaterThan(1);
  });

  test("leans for a search, and has stopped at the end", () => {
    expect(Math.abs(weather.at(stepAt((step) => step.action === "search")(0.5)).wind)).toBeGreaterThan(0.3);
    expect(weather.at(film.duration).dry).toBeGreaterThan(0.95);
  });

  test("comes to rest in a file that is read, and never in others", () => {
    const at = stepAt((step) => step.action === "read");
    expect(weather.loose("src/api/router.ts", at(0))).toBeLessThan(0);
    for (const later of [1, 2, 5]) expect(weather.loose("src/api/router.ts", at(1) + later)).toBeCloseTo(0);
    expect(weather.loose("nobody/looked.ts", 9)).not.toBeCloseTo(weather.loose("nobody/looked.ts", 10));
  });
});

test.each(films)("agents and the camera never jump, in %s, %s", (_, size, board) => {
  const { film, weather } = make(board, size);
  const step = 0.004;
  for (const { id } of film.at(0).agents) {
    for (let t = 0; t < film.duration; t += step) {
      const [a, b] = [weather.agent(id, t), weather.agent(id, t + step)];
      expect(Number.isFinite(b.x + b.y)).toBe(true);
      expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeLessThan(110);
    }
  }
  for (let t = 0; t < film.duration; t += step) {
    const [a, b] = [weather.camera(t), weather.camera(t + step)];
    expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeLessThan(14);
    expect(Math.abs(b.zoom / a.zoom - 1)).toBeLessThan(0.03);
  }
});

test("a film without files still has a shore, and a place for its agent", () => {
  const steps = boards.full.steps.filter(({ action }) => action === "prompt" || action === "spawn" || action === "end");
  const { film } = make({ ...boards.full, steps });
  for (const t of [0, 1, film.duration]) expect(Number.isFinite((film.at(t).agents[0]?.x ?? NaN) + film.at(t).camera.zoom)).toBe(true);
});
