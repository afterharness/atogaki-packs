import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { hits, loadRecordings, mix, RATE, resolvePack, sampleBoards, wav } from "@atogaki/render";
import { duration } from "@atogaki/schema";

const root = join(import.meta.dirname, "../packs");
const packs = readdirSync(root).filter((name) => existsSync(join(root, name, "package.json")));
const films = packs.flatMap((name) => (["full", "bare", "tiny"] as const).map((film) => [name, film] as const));

describe("the sounds", () => {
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
