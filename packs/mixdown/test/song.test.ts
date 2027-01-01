import { expect, test } from "vitest";
import { sampleBoards } from "@atogaki/render";
import type { Storyboard } from "@atogaki/schema";
import { dawn, Film, type World } from "@atogaki/stage";
import mixdown from "../src/index.js";
import type { Song } from "../src/song.js";
import { loudness, motifOf } from "../src/wave.js";

const world = mixdown.world as World;
const make = (board: Storyboard, size: "16:9" | "1:1" | "9:16" = "16:9") => {
  const film = new Film({ size, theme: dawn, board }, world);
  return { film, song: film.at(0).course as Song };
};

/** A film about a repo with many files, most of which are only there. */
const crowd: Storyboard = {
  ...sampleBoards("mixdown").full,
  repo: Array.from({ length: 66 }, (_, index) => ({ path: `lib/part${index % 9}/file${index}.ts`, lines: 20 + ((index * 67) % 600) })),
};

const films = Object.entries({ ...sampleBoards("mixdown"), crowd }).flatMap(([name, board]) => (["16:9", "1:1", "9:16"] as const).map((size) => [`${name}, ${size}`, board, size] as const));

/** Moments of a film, a tenth of a second apart. */
const moments = ({ duration }: Film): number[] => Array.from({ length: Math.ceil(duration * 10) }, (_, index) => index / 10);

test.each(films)("tracks lie below each other and stay in their part of the frame, in %s", (_, board, size) => {
  const { film, song } = make(board, size);
  for (const t of moments(film)) {
    const { top, bottom } = song.area(t);
    let last = top;
    for (const folder of song.folders) {
      for (const box of [song.label(folder, t), ...folder.tracks.map(({ path }) => song.lane(path, t))]) {
        expect(Number.isFinite(box.y + box.h)).toBe(true);
        expect(box.y).toBeGreaterThanOrEqual(last - 1.5);
        last = box.y + box.h;
      }
    }
    expect(last).toBeLessThanOrEqual(bottom + 3);
  }
});

test.each(films)("a track has room for its name while a take is recorded, in %s", (_, board, size) => {
  const { film, song } = make(board, size);
  for (const { path, kind, start, end } of song.clips) {
    if (kind !== "take" || end - start < 0.5) continue;
    expect(song.lane(path, (start + end) / 2).h, `${path} at ${film.duration}`).toBeGreaterThan(24);
  }
});

test.each(films)("the tape never runs back before the ending, and nothing jumps, in %s", (_, board, size) => {
  const { film, song } = make(board, size);
  for (let t = 0; t < film.duration; t += 0.01) {
    if (t + 0.01 < song.ending) expect(song.tape(t + 0.01)).toBeGreaterThanOrEqual(song.tape(t));
    for (const { id } of film.at(0).agents) {
      const [a, b] = [song.agent(id, t), song.agent(id, t + 0.01)];
      expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeLessThan(90);
    }
  }
});

test("the tape stands still while a check has failed, and runs again with the next step", () => {
  const { film, song } = make(sampleBoards("mixdown").full);
  const at = film.slots[film.board.steps.findIndex((step) => step.action === "run" && !step.data.ok)];
  if (!at) throw new Error("there is no failing command");
  expect(song.tape(at.end) - song.tape(at.end - 0.1)).toBeLessThan(0.02);
  expect(song.tape(at.end + 0.7) - song.tape(at.end + 0.6)).toBeGreaterThan(0.09);
});

test("in the end, all of the song is in the frame", () => {
  for (const [, board, size] of films) {
    const { film, song } = make(board, size);
    for (const { from, to } of song.clips) {
      expect(song.x(from, film.duration)).toBeGreaterThanOrEqual(song.desk.names);
      expect(song.x(to, film.duration)).toBeLessThanOrEqual(film.at(0).frame.width);
    }
  }
});

test("takes that a check complained about are found, and only those that were replaced are muted", () => {
  const { song } = make(sampleBoards("mixdown").full);
  const faulty = song.clips.filter((clip) => clip.faulty !== undefined);
  expect(faulty.map(({ path }) => path).sort()).toEqual(["src/api/router.ts", "src/limiter.ts", "src/limiter.ts"]);
  expect(faulty.filter((clip) => clip.replaced).map(({ path }) => path)).toEqual(["src/limiter.ts", "src/limiter.ts"]);
  for (const clip of faulty) expect(clip.cleared).toBeGreaterThan(clip.faulty as number);
});

test("every file has a pattern of its own, which is never too loud", () => {
  const names = Array.from({ length: 40 }, (_, index) => `src/file${index}.ts`);
  expect(new Set(names.map((name) => motifOf(name).notes.join())).size).toBe(40);
  for (const name of names) for (let at = 0; at < 4; at += 0.01) expect(loudness(motifOf(name), at)).toBeLessThanOrEqual(1);
});

test("a film without files still has a tape", () => {
  const { full } = sampleBoards("mixdown");
  const { film, song } = make({ ...full, steps: full.steps.filter(({ action }) => ["prompt", "run", "end"].includes(action)) });
  expect(song.clips).toEqual([]);
  expect(Number.isFinite(film.at(film.duration / 2).agents[0]?.y)).toBe(true);
});
