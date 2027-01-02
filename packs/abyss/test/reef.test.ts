import { describe, expect, test } from "vitest";
import { sampleBoards } from "@atogaki/render";
import type { Storyboard } from "@atogaki/schema";
import { besideFile, dawn, Film, panel, type World } from "@atogaki/stage";
import abyss from "../src/index.js";
import { FACE } from "../src/ledges.js";
import type { Reef } from "../src/reef.js";
import { drawPlant, heightOf, KIND_COUNT, sprout, TALLEST, type Look } from "../src/species.js";

const world = abyss.world as World;
const sizes = ["16:9", "1:1", "9:16"] as const;
const make = (board: Storyboard, size: (typeof sizes)[number] = "16:9") => {
  const film = new Film({ size, theme: dawn, board }, world);
  return { film, reef: film.at(0).course as Reef };
};

/** A film about a repo with many files, most of which are only there. */
const crowd = (folders: number): Storyboard => ({
  ...sampleBoards("abyss").full,
  repo: Array.from({ length: 60 }, (_, index) => ({ path: `lib/part${index % folders}/file${index}.ts`, lines: 20 + ((index * 167) % 1600) })),
});

const boards = { ...sampleBoards("abyss"), crowd: crowd(9), flat: crowd(1), scattered: crowd(60) };
const films = Object.entries(boards).flatMap(([name, board]) => sizes.map((size) => [name, size, board] as const));

describe("the reef", () => {
  test("every seed grows a reef of its own, and the same one every time", () => {
    const shape = (seed: number) => [...make({ ...boards.full, seed }).reef.spots.values()].map(({ x, y, plant }) => `${x},${y},${plant.phase}`).join(" ");
    const shapes = [1, 2, 3, 4, 5].map(shape);
    expect(new Set(shapes).size).toBe(5);
    expect(shape(2)).toBe(shapes[1]);
  });

  test.each(films)("neighbors have room, and nothing grows into the names above it, in %s, %s", (_, size, board) => {
    const { reef } = make(board, size);
    const spots = [...reef.spots.values()];
    for (const spot of spots) {
      const ledge = reef.ledges[spot.ledge];
      if (!ledge) throw new Error("missing ledge");
      expect(spot.x).toBeGreaterThan(ledge.x + 20);
      expect(spot.x).toBeLessThan(ledge.x + ledge.w - 20);
      for (const other of spots) {
        if (other === spot) continue;
        if (other.ledge === spot.ledge) expect(Math.abs(other.x - spot.x)).toBeGreaterThan(spot.room * 0.8);
        const upper = reef.ledges[other.ledge];
        if (upper && upper.tier > ledge.tier) expect(spot.y - spot.high).toBeGreaterThanOrEqual(upper.y + FACE - 4);
      }
    }
  });

  test.each(films)("folders rise in the order in which they matter, in %s, %s", (_, size, board) => {
    const { film, reef } = make(board, size);
    const first = new Map<number, number>();
    for (const { step, start } of film.at(0).steps) {
      const paths = [...(step.action === "read" || step.action === "search" ? step.data.paths : step.action === "edit" ? [step.data.path] : [])];
      for (const path of paths) {
        const group = reef.spots.get(path)?.group ?? -1;
        if (!first.has(group)) first.set(group, start);
      }
    }
    let highest = 0;
    for (const [group] of [...first].sort((a, b) => a[1] - b[1])) {
      const tiers = reef.ledges.filter((ledge) => ledge.group === group).map(({ tier }) => tier);
      expect(Math.min(...tiers)).toBeGreaterThanOrEqual(highest - 1);
      highest = Math.max(highest, ...tiers);
    }
  });

  test.each(films)("all of it is in view at the end, in %s, %s", (_, size, board) => {
    const { film } = make(board, size);
    const { files, frame } = film.at(film.duration - 0.05);
    for (const { view } of files) {
      expect(view.x + view.w / 2).toBeGreaterThan(20);
      expect(view.x + view.w / 2).toBeLessThan(frame.width - 20);
      expect(view.y).toBeGreaterThan(90);
      // The credit is there.
      expect(view.y + view.h).toBeLessThan(frame.height - 185);
    }
  });

  test.each(sizes)("a growth that is edited is in view, and clear of its code, in %s", (size) => {
    const { film } = make(boards.full, size);
    for (const { step, start, end } of film.at(0).steps) {
      if (step.action !== "edit" || step.agent !== "main") continue;
      const scene = film.at(start + (end - start) * 0.7);
      const file = scene.file(step.data.path);
      if (!file) throw new Error("missing file");
      const fit = panel(scene, step.data.lines);
      const at = besideFile(scene, file, fit);
      const { view } = file;
      const apart = view.x + view.w <= at.x || at.x + fit.w <= view.x || view.y + view.h <= at.y;
      expect(apart).toBe(true);
      expect(view.x).toBeGreaterThan(0);
      expect(view.x + view.w).toBeLessThan(scene.frame.width);
    }
  });
});

describe("those in the water", () => {
  test.each(films)("glide and never jump, in %s, %s", (_, size, board) => {
    const { film, reef } = make(board, size);
    for (const { id } of film.at(0).agents) {
      for (let t = 0; t < film.duration; t += 0.01) {
        const [a, b] = [reef.pose(id, t), reef.pose(id, t + 0.01)];
        expect(Number.isFinite(b.x + b.y + b.facing + b.aim.x + b.aim.y)).toBe(true);
        expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeLessThan(42);
        expect(Math.abs(b.facing - a.facing)).toBeLessThan(0.16);
      }
    }
  });

  test("the glass cracks with a failure, more with the next one, and closes with the pass", () => {
    const { film, reef } = make(boards.full);
    const runs = film.at(0).steps.filter(({ step }) => step.action === "run" && step.agent === "main" && ["test", "build"].includes(step.data.class));
    const [first, second, pass] = runs as [(typeof runs)[number], (typeof runs)[number], (typeof runs)[number]];
    expect(reef.cracks(first.start).count).toBe(0);
    expect(reef.lamp(first.start)).toBe(1);
    expect(reef.cracks(second.start).count).toBeCloseTo(1, 1);
    expect(reef.lamp(second.start)).toBeLessThan(0.8);
    expect(reef.cracks(pass.start).count).toBeCloseTo(2, 1);
    expect(reef.cracks(pass.end + 1).count).toBe(0);
    // The turning point brings the lamp back before the pass does.
    expect(reef.lamp(pass.start)).toBeGreaterThan(0.95);
  });

  test("a film without files still has water to be in", () => {
    const steps = boards.full.steps.filter(({ action }) => action === "prompt" || action === "end");
    for (const size of sizes) {
      const { film } = make({ ...boards.full, steps }, size);
      for (const t of [0, 2, film.duration]) expect(Number.isFinite(film.at(t).agents[0]?.x)).toBe(true);
    }
  });
});

describe("growths", () => {
  const look = (reach: number): Look => ({ reach, t: 1, open: 1, plain: false, droop: () => 0, color: () => "#000000" });
  const kinds = Array.from({ length: KIND_COUNT }, (_, kind) => kind);

  test("longer files are taller, also when they are very long already", () => {
    const heights = [0, 1, 5, 40, 200, 1000, 3000].map(heightOf);
    expect([...heights].sort((a, b) => a - b)).toEqual(heights);
    expect(new Set(heights).size).toBe(heights.length);
    expect(heights.at(-1)).toBeLessThanOrEqual(TALLEST);
  });

  test.each(kinds)("kind %i grows without a jump, and keeps to its own room", (kind) => {
    for (const seed of [1, 2, 3]) {
      const plant = sprout(kind, seed);
      const top = (reach: number) => Math.min(0, ...drawPlant(null, plant, look(reach)).map(({ y }) => y));
      // A new plate or stalk may begin at a height of its own, but only as a bud of a few units.
      for (let reach = 24; reach < TALLEST; reach += 0.5) expect(Math.abs(top(reach + 0.5) - top(reach))).toBeLessThan(8);
      const tips = drawPlant(null, plant, look(TALLEST));
      expect(tips.length).toBeGreaterThan(4);
      for (const { x } of tips) expect(Math.abs(x)).toBeLessThan(118);
      expect(Math.min(...tips.map(({ y }) => y))).toBeGreaterThan(-TALLEST - 14);
    }
  });
});

describe("the lamp", () => {
  const { full } = boards;
  const plain: Storyboard = { ...full, steps: full.steps.map(({ phase: _, ...step }) => step as Storyboard["steps"][number]) };
  const startOf = (film: Film, match: (step: Storyboard["steps"][number]) => boolean) => film.slots[full.steps.findIndex(match)] as { start: number; end: number };

  test("is a wide searchlight until the first change", () => {
    const { film, reef } = make(full);
    const before = make(plain).reef;
    const change = startOf(film, ({ phase }) => phase === "change");
    const search = startOf(film, ({ action }) => action === "search");
    expect(reef.pose("main", search.end - 0.1).beam).toBeGreaterThan(before.pose("main", search.end - 0.1).beam + 0.3);
    expect(reef.pose("main", change.start - 0.3).spot).toBeGreaterThan(before.pose("main", change.start - 0.3).spot * 1.4);
    expect(reef.pose("main", change.end - 0.05).spot).toBeCloseTo(before.pose("main", change.end - 0.05).spot, 0);
  });

  test("goes back to what was changed last while a check runs", () => {
    const { film, reef } = make(full);
    const check = startOf(film, ({ action, phase }) => action === "run" && phase === "verify");
    const { aim, beam } = reef.pose("main", check.end - 0.1);
    const changed = reef.spots.get("src/api/router.ts") as { x: number };
    expect(Math.abs(aim.x - changed.x)).toBeLessThan(20);
    expect(beam).toBeGreaterThan(0.8);
  });
});
