import { expect, test } from "vitest";
import { sampleBoards } from "@atogaki/render";
import type { Storyboard } from "@atogaki/schema";
import { dawn, Film, type Box, type FileInfo, type World } from "@atogaki/stage";
import { divide, makeUp, sheetOf, type Makeup } from "../src/grid.js";
import pack from "../src/index.js";
import type { Page } from "../src/page.js";

const world = pack.world as World;
const SIZES = ["16:9", "1:1", "9:16"] as const;
const SHAPES = [[1920, 1080], [1080, 1080], [1080, 1920]] as const;
const make = (board: Storyboard, size: "16:9" | "1:1" | "9:16" = "16:9") => {
  const film = new Film({ size, theme: dawn, board }, world);
  return { film, page: film.at(0).course as Page };
};

/** Invented files in a number of folders, some of them long, some idle, and some not there at first. */
const repo = (count: number, folders: number): FileInfo[] =>
  Array.from({ length: count }, (_, index) => {
    const group = index % folders;
    const lines = 4 + ((index * index * 37) % 1400);
    return { path: `f${group}/n${index}.ts`, name: `n${index}.ts`, dir: `f${group}`, index, group, created: index % 7 === 3, before: index % 7 === 3 ? 0 : lines, after: lines + 20, idle: index % 3 === 1 };
  });

const overlap = (a: Box, b: Box): boolean => a.x < b.x + b.w - 0.01 && b.x < a.x + a.w - 0.01 && a.y < b.y + b.h - 0.01 && b.y < a.y + a.h - 0.01;

const inside = (box: Box, room: Box): boolean => box.x >= room.x - 0.01 && box.y >= room.y - 0.01 && box.x + box.w <= room.x + room.w + 0.01 && box.y + box.h <= room.y + room.h + 0.01;

const places = ({ stacks }: Makeup, open: (file: FileInfo) => number): Map<string, Box> => new Map(stacks.flatMap((stack) => [...divide(stack, open)]));

const cases = [[1, 1], [2, 2], [5, 1], [9, 8], [15, 8], [55, 10], [60, 1], [80, 40], [80, 80]] as const;

test.each(cases)("%i articles in %i sections fill the page, and none lies on another", (count, folders) => {
  for (const [width, height] of SHAPES) {
    const isWide = width > height;
    const { body } = sheetOf({ width, height });
    const files = repo(count, folders);
    const makeup = makeUp(files, body, isWide, (file) => (file.index === 0 ? 1 : 0));
    expect(makeup.stacks.flatMap((stack) => stack.files).length).toBe(count);
    for (const k of [0, 0.3, 1]) {
      const all = places(makeup, (file) => (file.created ? k : 1));
      const here = files.filter((file) => !file.created || k > 0).map((file) => all.get(file.path) as Box);
      for (const [index, box] of here.entries()) {
        expect(inside(box, body)).toBe(true);
        expect(box.h).toBeGreaterThan(0);
        for (const other of here.slice(index + 1)) expect(overlap(box, other)).toBe(false);
      }
      for (const stack of makeup.stacks) {
        const foot = Math.max(...stack.files.map((file) => all.get(file.path) as Box).map(({ y, h }) => y + h));
        expect(foot).toBeCloseTo(stack.y + stack.h, 3);
      }
    }
  }
});

test.each(cases)("each section of %i articles in %i has one label, right above its first article", (count, folders) => {
  for (const [width, height] of SHAPES) {
    const isWide = width > height;
    const { body } = sheetOf({ width, height });
    const makeup = makeUp(repo(count, folders), body, isWide);
    const all = places(makeup, () => 1);
    const named = makeup.sections.filter(({ name }) => name !== "");
    expect(named.map(({ group }) => group).sort((a, b) => a - b)).toEqual(Array.from({ length: folders }, (_, index) => index));
    for (const { box, above, files } of makeup.sections) {
      const first = all.get((files[0] as FileInfo).path) as Box;
      const stack = makeup.stacks.find((item) => item.files.some(({ path }) => path === above));
      const label = above && stack ? { ...box, y: first.y - stack.label, h: stack.label } : box;
      if (above) expect(box.x).toBeCloseTo(first.x, 3);
      for (const article of all.values()) expect(overlap(label, article)).toBe(false);
    }
  }
});

test("a column makes room for a new article without a jump", () => {
  const { body } = sheetOf({ width: 1920, height: 1080 });
  const files = repo(40, 6);
  const makeup = makeUp(files, body, true);
  let before = places(makeup, (file) => (file.created ? 0 : 1));
  for (let k = 0.01; k <= 1; k += 0.01) {
    const now = places(makeup, (file) => (file.created ? k : 1));
    for (const file of files) {
      if (file.created) continue;
      const [a, b] = [before.get(file.path) as Box, now.get(file.path) as Box];
      expect(Math.abs(a.y - b.y) + Math.abs(a.h - b.h)).toBeLessThan(12);
    }
    before = now;
  }
});

test("the file with the most work is the lead story, at the head of the page and wider than one column", () => {
  const files = repo(15, 8);
  const { body } = sheetOf({ width: 1920, height: 1080 });
  const makeup = makeUp(files, body, true, (file) => (file.index === 9 ? 1 : 0));
  const lead = makeup.stacks.find((stack) => stack.files.some(({ index }) => index === 9));
  expect(lead?.span).toBeGreaterThan(1);
  expect(lead?.y).toBeLessThan(body.y + 40);
});

const boards = { ...sampleBoards("front-page"), crowd: { ...sampleBoards("front-page").full, repo: repo(66, 9).map(({ path, after }) => ({ path, lines: after })) } };

test.each(Object.entries(boards))("pencils and the camera never jump, in %s", (_, board) => {
  for (const size of SIZES) {
    const { film, page } = make(board, size);
    for (let t = 0; t < film.duration; t += 0.01) {
      const [a, b] = [page.camera(t), page.camera(t + 0.01)];
      expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeLessThan(40);
      expect(Math.abs(b.zoom - a.zoom)).toBeLessThan(0.04);
      for (const { id } of film.at(0).agents) {
        const [from, to] = [page.agent(id, t), page.agent(id, t + 0.01)];
        expect(Math.hypot(to.x - from.x, to.y - from.y)).toBeLessThan(75);
      }
    }
  }
});

test("a prompt is the headline once it has landed, and the next one takes its place", () => {
  const { film, page } = make(boards.full);
  const prompts = boards.full.steps.flatMap((step, index) => (step.action === "prompt" ? [{ text: step.data.text, ...(film.slots[index] as { start: number; end: number }) }] : []));
  const [first, second] = prompts as [(typeof prompts)[number], (typeof prompts)[number]];
  expect(page.headline(first.start + 0.1)?.ink).toBe(0);
  expect(page.headline(first.end)).toMatchObject({ text: first.text, ink: 1 });
  expect(page.headline(second.start + 0.1)?.text).toBe(first.text);
  expect(page.headline(second.end)).toMatchObject({ text: second.text, ink: 1 });
});

test("a film without files still has a page", () => {
  const steps = boards.full.steps.filter(({ action }) => action === "prompt" || action === "run" || action === "end");
  for (const size of SIZES) {
    const { film, page } = make({ ...boards.full, steps }, size);
    expect(page.makeup.stacks).toEqual([]);
    expect(Number.isFinite(film.at(1).agents[0]?.x)).toBe(true);
    expect(film.at(1).camera.zoom).toBeGreaterThan(0.5);
  }
});
