import { expect, test } from "vitest";
import { wrapped } from "@atogaki/stage";

test("long lines wrap below themselves without losing anything", () => {
  const text = `  const lines = excerpt(hunks.filter((hunk) => hunk.length > 0), { most: 36, width: 160 });`;
  const rows = wrapped([{ op: "+", text }, { op: " ", text: "}" }], 40);
  expect(rows.every((row) => row.text.length <= 40)).toBe(true);
  expect(rows.map((row) => row.more)).toEqual([false, ...rows.slice(1, -1).map(() => true), false]);
  expect(rows.slice(0, -1).map((row) => row.text).join("").replace(/\s/g, "")).toBe(text.replace(/\s/g, ""));
});
