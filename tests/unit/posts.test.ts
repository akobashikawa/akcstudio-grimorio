import { expect, test } from "vitest";
import { countWords } from "../../src/lib/posts";

test("countWords counts whitespace-separated words", () => {
  expect(countWords("one two three")).toBe(3);
});

test("countWords ignores leading, trailing and repeated whitespace", () => {
  expect(countWords("  one\n\n two\tthree  ")).toBe(3);
});

test("countWords returns 0 for empty or blank bodies", () => {
  expect(countWords("")).toBe(0);
  expect(countWords(" \n\t ")).toBe(0);
});
