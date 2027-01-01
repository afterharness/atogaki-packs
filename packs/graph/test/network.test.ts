import { expect, test } from "vitest";
import { sampleBoards } from "@atogaki/render";
import type { Storyboard } from "@atogaki/schema";
import { dawn, Film, type World } from "@atogaki/stage";
import graph from "../src/index.js";
import { imported, resolveImport, type Network } from "../src/network.js";

const world = graph.world as World;
const make = (board: Storyboard, size: "16:9" | "1:1" | "9:16" = "16:9") => {
  const film = new Film({ size, theme: dawn, board }, world);
  return { film, network: film.at(0).course as Network };
};

/** A film about a repo with many files, most of which are only there. */
const crowd = (seed: number): Storyboard => ({
  ...sampleBoards("graph").full, seed,
  repo: Array.from({ length: 66 }, (_, index) => ({ path: `lib/part${index % 9}/file${index}.ts`, lines: 20 + ((index * 67) % 600) })),
});

const boards = { ...sampleBoards("graph"), crowd: crowd(3) };
const spots = (network: Network) => [...network.nodes.values()].map(({ x, y }) => `${x},${y}`).join(" ");

test("every seed grows a network of its own, and the same one every time", () => {
  const shapes = [1, 2, 3, 4, 5].map((seed) => spots(make({ ...boards.full, seed }).network));
  expect(new Set(shapes).size).toBe(5);
  expect(spots(make({ ...boards.full, seed: 2 }).network)).toBe(shapes[1]);
});

test.each(Object.entries(boards))("nodes keep apart, in %s", (_, board) => {
  for (const size of ["16:9", "1:1", "9:16"] as const) {
    const nodes = [...make(board, size).network.nodes.values()];
    for (const [index, a] of nodes.entries()) for (const b of nodes.slice(index + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(a.r + b.r + 10);
  }
});

test.each(Object.entries(boards))("everything is connected, and grows out of what is there already, in %s", (_, board) => {
  const { network } = make(board);
  const root = network.root;
  for (const node of network.nodes.values()) {
    if (node.parent) expect(network.nodes.get(node.parent)?.born).toBeLessThanOrEqual(node.born);
    expect(network.route(root?.path ?? "", node.path).at(-1)).toBe(node.path);
  }
});

test.each(Object.entries(boards))("agents never jump, in %s", (_, board) => {
  const { film, network } = make(board);
  for (const { id } of film.at(0).agents) {
    for (let t = 0; t < film.duration; t += 0.004) {
      const [a, b] = [network.agent(id, t), network.agent(id, t + 0.004)];
      expect(Number.isFinite(b.x + b.y)).toBe(true);
      expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeLessThan(150);
    }
  }
});

test("a film without files still has a place for its agent", () => {
  const steps = boards.full.steps.filter(({ action }) => action === "prompt" || action === "end");
  const { film } = make({ ...boards.full, steps });
  expect(Number.isFinite(film.at(1).agents[0]?.x)).toBe(true);
});

test("imports in changed lines are found", () => {
  expect(imported('import { a } from "./limiter.js";')).toEqual(["./limiter.js"]);
  expect(imported('const b = require("../store/redis");')).toEqual(["../store/redis"]);
  expect(imported('say("from here to there");')).toEqual([]);
  const { film } = make({ ...boards.full, repo: [{ path: "src/store/index.ts", lines: 12 }] });
  const { files } = film.at(0);
  const from = film.at(0).file("src/api/router.ts");
  if (!from) throw new Error("missing file");
  expect(resolveImport(from, "../limiter.js", files)?.path).toBe("src/limiter.ts");
  expect(resolveImport(from, "../store", files)?.path).toBe("src/store/index.ts");
  expect(resolveImport(from, "zod", files)).toBeUndefined();
});
