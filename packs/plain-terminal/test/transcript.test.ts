import { expect, test } from "vitest";
import { sampleBoards } from "@atogaki/render";
import type { Storyboard } from "@atogaki/schema";
import { dawn, Film, FRAMES, type World } from "@atogaki/stage";
import plain from "../src/index.js";
import { fold, gridOf, shorten } from "../src/grid.js";
import { piecesOf } from "../src/openings.js";
import type { Transcript } from "../src/transcript.js";

const world = plain.world as World;
const sizes = ["16:9", "1:1", "9:16"] as const;
const make = (board: Storyboard, size: (typeof sizes)[number] = "16:9") => {
  const film = new Film({ size, theme: dawn, board }, world);
  return { film, script: film.at(0).course as Transcript };
};

const samples = sampleBoards("plain-terminal");

/** A film about a repo with many files, most of which are only there. */
const crowd: Storyboard = { ...samples.full, repo: Array.from({ length: 66 }, (_, index) => ({ path: `lib/part${index % 9}/${index % 11 ? "file" : "a-rather-long-component-name"}${index}.ts`, lines: 20 + ((index * 67) % 600) })) };

/** Nine subagents, two of which write long code at the same time. */
const team = structuredClone(samples.full);
const started = team.steps.find((step) => step.action === "spawn");
if (started?.action === "spawn") started.data.agents.push(...["a4", "a5", "a6", "a7", "a8", "a9"].map((id) => ({ id, name: `job ${id}` })));
const long = Array.from({ length: 40 }, (_, index) => ({ op: "+" as const, text: `  await step(${index});` }));
for (const step of team.steps) if (step.action === "edit" && step.agent !== "main") Object.assign(step, { seconds: 3, data: { ...step.data, lines: long } });

const boards = { ...samples, crowd, team };

test.each(Object.entries(boards))("every block begins below the one before it, in %s", (_, board) => {
  for (const size of sizes) {
    const { script } = make(board, size);
    for (const [index, block] of script.blocks.slice(1).entries()) {
      const before = script.blocks[index];
      expect(block.y).toBeGreaterThanOrEqual((before?.y ?? 0) + (before?.h ?? 0));
    }
  }
});

test.each(Object.entries(boards))("the page only moves up, and never jumps, in %s", (_, board) => {
  for (const size of sizes) {
    const { film, script } = make(board, size);
    for (let t = 0; t < film.duration; t += 1 / 60) {
      const moved = script.above(t + 1 / 60) - script.above(t);
      expect(moved).toBeGreaterThanOrEqual(0);
      expect(moved).toBeLessThan(150);
    }
  }
});

test.each(Object.entries(boards))("what is being printed is in view, in %s", (_, board) => {
  for (const size of sizes) {
    const { film, script } = make(board, size);
    for (const [index, { start, end, step }] of film.at(0).steps.entries()) {
      const t = start + (end - start) * 0.7;
      const block = script.block(index);
      const { y } = script.agent(step.agent, t);
      expect(y - script.above(t), `${step.action} ${index} at ${t}`).toBeLessThan(FRAMES[size].height - 60);
      expect(y, `${step.action} ${index} at ${t}`).toBeGreaterThan(block ? script.ceiling(t) : script.above(t));
    }
  }
});

test.each(Object.entries(boards))("files are always somewhere in the frame, in %s", (_, board) => {
  for (const size of sizes) {
    const { film } = make(board, size);
    const { width, height } = FRAMES[size];
    for (let t = 0; t < film.duration; t += 0.21) {
      for (const { view, path } of film.at(t).files) {
        expect(view.y, path).toBeGreaterThanOrEqual(-1);
        expect(view.y + view.h, path).toBeLessThanOrEqual(height + 1);
        expect(view.x, path).toBeGreaterThanOrEqual(0);
        expect(view.x + view.w, path).toBeLessThanOrEqual(width);
      }
    }
  }
});

test.each(Object.entries(boards))("cursors glide, and never jump from one frame to the next, in %s", (_, board) => {
  for (const size of sizes) {
    const { film, script } = make(board, size);
    for (const { id } of film.at(0).agents) {
      for (let t = 0; t < film.duration; t += 1 / 60) {
        const [a, b] = [script.agent(id, t), script.agent(id, t + 1 / 60)];
        expect(Number.isFinite(b.x + b.y)).toBe(true);
        expect(Math.hypot(b.x - a.x, b.y - a.y), `${id} at ${t}`).toBeLessThan(FRAMES[size].width * 0.22);
      }
    }
  }
});

test("everything in the listing fits between the margins, and nothing overlaps", () => {
  for (const size of sizes) {
    const { film, script } = make(crowd, size);
    const files = script.listing?.files ?? [];
    expect(files).toHaveLength(film.at(0).files.filter(({ created }) => !created).length);
    for (const [index, { x, y, w }] of files.entries()) {
      expect(x + w).toBeLessThanOrEqual(script.grid.right + 1);
      const next = files[index + 1];
      if (next?.y === y) expect(next.x).toBeGreaterThan(x + w);
    }
  }
});

test("lines that stay at the top have room of their own, also while another subagent is still to join", () => {
  const code = (path: string, agent: string) => ({ action: "edit", agent, seconds: 4, data: { path, added: 40, removed: 0, lines: long } });
  const start = (...ids: string[]) => ({ action: "spawn", agent: "main", seconds: 1, data: { agents: ids.map((id) => ({ id, name: `job ${id}` })) } });
  const steps = [start("a", "b", "c"), code("a.ts", "a"), code("b.ts", "b"), start("d"), code("d.ts", "d"), code("a.ts", "a")].map((step, index) => ({ id: `s${index + 1}`, ...step }));
  for (const size of sizes) {
    const { film, script } = make({ ...samples.full, steps } as Storyboard, size);
    let held = 0;
    for (let t = 0; t < film.duration; t += 0.1) {
      for (const job of script.jobs.values()) {
        const y = script.jobY(job, t);
        if (t < job.from || y - job.y <= 0.5) continue;
        held++;
        expect(script.ceiling(t)).toBeGreaterThanOrEqual(y + job.team.row);
      }
    }
    expect(held).toBeGreaterThan(0);
  }
});

test("a film without files, and a subagent on its own, still have their places", () => {
  const steps = samples.full.steps.filter(({ action }) => action === "prompt" || action === "end");
  expect(make({ ...samples.full, steps }).script.listing).toBeUndefined();
  const alone = structuredClone(samples.full);
  for (const step of alone.steps) if (step.action === "spawn") step.data.agents.length = 1;
  const { script } = make(alone);
  expect(script.teams).toHaveLength(0);
  expect(script.blocks).toHaveLength(alone.steps.length);
});

test("text is folded and shortened without losing what tells it apart", () => {
  const { cols } = gridOf(FRAMES["1:1"]);
  const text = "Add rate limiting to the public API, and keep every existing test green while you are at it.";
  expect(fold(text, cols).join(" ")).toBe(text);
  expect(Math.max(...fold("x".repeat(200), cols).map((line) => line.length))).toBe(cols);
  expect(shorten("src/api/handlers/login.ts", 20)).toBe("…/handlers/login.ts");
  expect(shorten("src/api/handlers/login.ts", 12)).toBe("…/login.ts");
  expect(shorten("a-rather-long-component-name14.tsx", 20)).toBe("a-rather-l…ame14.tsx");
});

test("no letter of a prompt is lost on its way from the large setting to the small one", () => {
  const text = "Add rate limiting to the public API, and keep every existing test green while you are at it.";
  for (const [large, small] of [[20, 47], [13, 70], [28, 30]] as const) {
    const pieces = piecesOf(fold(text, large), fold(text, small));
    expect(pieces.map((piece) => piece.text).join("")).toBe(text.replaceAll(" ", ""));
  }
});
