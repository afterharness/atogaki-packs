import { expect, test } from "vitest";
import { sampleBoards } from "@atogaki/render";
import type { Storyboard } from "@atogaki/schema";
import { dawn, Film, type World } from "@atogaki/stage";
import { Clock } from "../src/clock.js";
import { halfWidth, MODULE, ROOT, TIP } from "../src/gears.js";
import clockwork from "../src/index.js";
import type { Movement } from "../src/movement.js";
import { plateBox } from "../src/plate.js";
import { BALANCE_RADIUS, ESCAPE_RADIUS, SCREW, type Wheel } from "../src/train.js";

const world = clockwork.world as World;
const make = (board: Storyboard, size: "16:9" | "1:1" | "9:16" = "16:9") => {
  const film = new Film({ size, theme: dawn, board }, world);
  return { film, movement: film.at(0).course as Movement };
};

/** A film about a repo with many files, most of which are only there. */
const crowd: Storyboard = {
  ...sampleBoards("clockwork").full,
  repo: Array.from({ length: 66 }, (_, index) => ({ path: `lib/part${index % 9}/file${index}.ts`, lines: 20 + ((index * 167) % 1600) })),
};
const boards = { ...sampleBoards("clockwork"), crowd };
const films = Object.entries(boards).flatMap(([name, board]) => (["16:9", "1:1", "9:16"] as const).map((size) => [name, size, board] as const));
const far = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
const turning = ({ train }: Movement): Wheel[] => [...train.wheels.values()].filter((wheel) => wheel.seen < Infinity && wheel.driver);

/** How deep a point is inside the metal of a wheel, in modules. Below zero it is in the open. */
function depth(wheel: Wheel, phase: number, x: number, y: number): number {
  const height = (Math.hypot(x - wheel.x, y - wheel.y) - wheel.r) / MODULE;
  if (height > TIP) return -1;
  if (height < -ROOT) return -ROOT - height;
  const step = (Math.PI * 2) / wheel.teeth;
  const angle = Math.atan2(y - wheel.y, x - wheel.x) - phase;
  const off = (angle / step - Math.round(angle / step)) * step;
  return halfWidth(height) - (Math.abs(off) * (wheel.r + height * MODULE)) / MODULE;
}

/** The worst overlap between two wheels: the outline of each against the metal of the other. */
function overlap(a: Wheel, b: Wheel, phases: [number, number]): number {
  let worst = -Infinity;
  for (const [one, two, own, other] of [[a, b, phases[0], phases[1]], [b, a, phases[1], phases[0]]] as const) {
    const towards = Math.atan2(two.y - one.y, two.x - one.x);
    const step = (Math.PI * 2) / one.teeth;
    const near = Math.round((towards - own) / step);
    for (let tooth = near - 3; tooth <= near + 3; tooth++) {
      for (let height = -ROOT; height <= TIP; height += 0.125) {
        for (const side of [-1, 1]) {
          const r = one.r + height * MODULE;
          const angle = own + tooth * step + (side * halfWidth(height) * MODULE) / r;
          worst = Math.max(worst, depth(two, other, one.x + Math.cos(angle) * r, one.y + Math.sin(angle) * r));
        }
      }
    }
  }
  return worst;
}

test.each(films)("teeth interlock and never cut into each other, in %s %s", (_, size, board) => {
  const { film, movement } = make(board, size);
  for (const wheel of turning(movement)) {
    const driver = wheel.driver as Wheel;
    expect(far(wheel, driver)).toBeCloseTo(wheel.r + driver.r, 6);
    for (let t = 0; t <= film.duration; t += 0.37) {
      const worst = overlap(driver, wheel, [movement.phase(driver, t), movement.phase(wheel, t)]);
      // A hundredth of a tooth's size cannot be seen. Without any contact they would not mesh at all.
      expect(worst).toBeLessThan(0.06);
      expect(worst).toBeGreaterThan(-0.4);
    }
  }
});

test.each(films)("only wheels that mesh touch each other, in %s %s", (_, size, board) => {
  const { train } = make(board, size).movement;
  const parts = [train.barrel, { ...train.escapement.wheel, tip: ESCAPE_RADIUS }, { ...train.escapement.balance, tip: BALANCE_RADIUS, path: "balance" }, ...train.wheels.values()];
  for (const [index, a] of parts.entries()) {
    for (const b of parts.slice(index + 1)) {
      const isPair = ("driver" in a && a.driver?.path === b.path) || ("driver" in b && b.driver?.path === a.path);
      if (!isPair) expect(far(a, b)).toBeGreaterThan(a.tip + b.tip);
    }
  }
});

test.each(films)("every wheel that turns is driven by one that turns, all the way to the barrel, in %s %s", (_, size, board) => {
  const { movement } = make(board, size);
  for (const wheel of movement.train.wheels.values()) {
    if (wheel.seen === Infinity) continue;
    let at: Wheel | undefined = wheel;
    while (at && at.path !== "") {
      const driver: Wheel | undefined = at.driver;
      expect(driver).toBeDefined();
      expect(driver?.seen).toBeLessThanOrEqual(at.seen);
      expect(driver?.way).toBe(-at.way);
      at = driver;
    }
  }
});

test("the movement stands still from a failing check until one passes, except for the first steps after the fix", () => {
  const { film, movement } = make(boards.full);
  const steps = film.at(0).steps;
  const moved = (from: number, to: number) => movement.clock.teeth(to) - movement.clock.teeth(from);
  const at = (index: number, share: number) => { const { start, end } = steps[index] as { start: number; end: number }; return start + (end - start) * share; };
  const [failed, edit, again, fix, passed] = [9, 10, 11, 12, 13];
  expect(steps[failed]?.step.action === "run" && steps[fix]?.step.spotlight).toBe(true);
  expect(moved(0, at(failed, 0.4))).toBeGreaterThan(8);
  expect(Math.abs(moved(at(edit, 0), at(again, 0.9)))).toBeLessThan(0.1);
  expect(Math.abs(moved(at(again, 0.9), at(fix, 0.79)))).toBeLessThan(0.1);
  expect(moved(at(fix, 0.8), at(passed, 0.4))).toBeGreaterThan(0.2);
  expect(moved(at(passed, 0.5), film.duration)).toBeGreaterThan(8);
  const tiny = make(boards.tiny);
  expect(Math.abs(tiny.movement.clock.teeth(tiny.film.duration) - tiny.movement.clock.teeth(4.5))).toBeLessThan(0.1);
});

test("the train never jumps, and only ever springs back by the play between its teeth", () => {
  for (const board of Object.values(boards)) {
    const { film, movement } = make(board);
    let last = movement.clock.teeth(0);
    for (let t = 0.005; t < film.duration + 0.9; t += 0.005) {
      const now = movement.clock.teeth(t);
      expect(now - last).toBeGreaterThan(-0.05);
      expect(now - last).toBeLessThan(0.03);
      last = now;
    }
  }
});

test("a clock without any steps does not fail", () => {
  expect(new Clock([], 2).teeth(1)).toBeGreaterThan(0);
});

test.each(films)("agents never jump, in %s %s", (_, size, board) => {
  const { film, movement } = make(board, size);
  for (const { id } of film.at(0).agents) {
    for (let t = 0; t < film.duration; t += 0.004) {
      const step = far(movement.agent(id, t), movement.agent(id, t + 0.004));
      expect(step).toBeLessThan(90);
    }
  }
});

test("every seed builds a movement of its own, and the same one every time", () => {
  const shape = (seed: number) => [...make({ ...boards.full, seed }).movement.train.wheels.values()].map(({ x, y }) => `${x},${y}`).join(" ");
  const shapes = [1, 2, 3, 4, 5].map(shape);
  expect(new Set(shapes).size).toBe(5);
  expect(shape(2)).toBe(shapes[1]);
});

test.each(films)("no wheel or name of a folder lies under the screws in the corners of the plate, in %s %s", (_, size, board) => {
  for (const seed of [3, 7, 11]) {
    const { movement } = make({ ...board, seed }, size);
    const { wheels, engravings, letters, escapement: { balance } } = movement.train;
    const box = plateBox(movement);
    for (const x of [box.x + SCREW, box.x + box.w - SCREW]) {
      for (const y of [box.y + SCREW, box.y + box.h - SCREW]) {
        for (const wheel of wheels.values()) expect(far(wheel, { x, y })).toBeGreaterThan(wheel.tip + 13);
        expect(far(balance, { x, y })).toBeGreaterThan(BALANCE_RADIUS + 13);
        for (const word of engravings) expect(Math.abs(word.x - x) > word.text.length * letters.folder * 0.3 || Math.abs(word.y - y) > letters.folder * 0.5).toBe(true);
      }
    }
  }
});

test("a film without files still has a movement", () => {
  const steps = boards.full.steps.filter(({ action }) => action === "prompt" || action === "end");
  const { film } = make({ ...boards.full, steps });
  expect(Number.isFinite(film.at(1).agents[0]?.x)).toBe(true);
  expect(Number.isFinite(film.at(1).camera.zoom)).toBe(true);
});

test("the balance swings weakly until the first change, and keeps its beat", () => {
  const { full } = boards;
  const plain: Storyboard = { ...full, steps: full.steps.map(({ phase: _, ...step }) => step as Storyboard["steps"][number]) };
  const [{ film, movement: { clock } }, { movement: { clock: before } }] = [make(full), make(plain)];
  const change = film.slots[full.steps.findIndex(({ phase }) => phase === "change")] as { start: number };
  expect(clock.swing(change.start - 0.1)).toBeLessThan(before.swing(change.start - 0.1) * 0.5);
  expect(clock.swing(change.start + 1)).toBeCloseTo(before.swing(change.start + 1));
  for (let t = 0; t < film.duration; t += 0.05) expect([clock.ticks(t), clock.teeth(t)]).toEqual([before.ticks(t), before.teeth(t)]);
});
