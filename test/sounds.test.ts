import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { hits, loadRecordings, mix, RATE, resolvePack, sampleBoards, wav } from "@atogaki/render";
import { duration } from "@atogaki/schema";

const root = join(import.meta.dirname, "../packs");
const packs = readdirSync(root).filter((name) => existsSync(join(root, name, "package.json")));
const films = packs.flatMap((name) => (["full", "bare", "tiny"] as const).map((film) => [name, film] as const));

describe("the sounds", () => {
  test.each(["abyss", "arcade", "blueprint", "casefile", "clockwork", "downpour", "front-page", "graph", "hacker", "metro", "mixdown", "plain-terminal", "terminal"])("of %s distinguish zero results from missing paths", async (name) => {
    const { sounds } = await resolvePack(join(root, name));
    if (!sounds) throw new Error(`missing sounds for ${name}`);
    const board = sampleBoards(name).full;
    const search = board.steps.find(step => step.action === "search")!;
    const stops = (count: number | null) => {
      const step = { ...search, data: { ...search.data, hits: count, paths: [] } };
      return hits({ ...board, steps: [step] }, sounds).filter(hit => hit.voice === "stop").length;
    };
    expect([stops(null), stops(0), stops(9)]).toEqual([0, 1, 0]);
  });

  // Mixing is plain arithmetic, so on a busy machine it takes several times as long.
  test.each(films)("of %s, %s, have the film's length, are never too loud, and are the same every time", { timeout: 30_000 }, async (name, film) => {
    const pack = await resolvePack(join(root, name));
    const { sounds } = pack;
    if (!sounds) return;
    const board = sampleBoards(name)[film];
    const recordings = await loadRecordings(sounds, pack);
    const make = () => mix(hits(board, sounds), sounds, duration(board), recordings);
    const [left, right] = make();
    expect(left.length).toBe(Math.ceil(duration(board) * RATE));
    const peak = [left, right].reduce((most, side) => side.reduce((max, x) => Math.max(max, Math.abs(x)), most), 0);
    expect(peak).toBeGreaterThan(0.02);
    expect(peak).toBeLessThan(1);
    expect(wav(make()).equals(wav([left, right]))).toBe(true);
  });
});
