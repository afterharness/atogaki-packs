import { expect, test } from "vitest";
import type { FileInfo } from "@atogaki/stage";
import { arrange, ROW, rows } from "../src/tree.js";

test("lists folders before files, and joins folders that hold only one folder", () => {
  const list = rows(["README.md", "packages/cli/src/b.ts", "packages/cli/src/a.ts", "packages/stage/x.ts"]);
  expect(list.map(({ label, depth }) => `${"  ".repeat(depth)}${label}`)).toEqual(["packages", "  cli/src", "    a.ts", "    b.ts", "  stage", "    x.ts", "README.md"]);
});

test("a file that is not there yet takes no room, and neither does its folder", () => {
  const files = ["new/a.ts", "z.ts"].map((path) => ({ path }) as FileInfo);
  expect(arrange(files, [0, 1], 300)[1]?.y).toBe(0);
  expect(arrange(files, [1, 1], 300)[1]?.y).toBe(ROW * 2);
});
