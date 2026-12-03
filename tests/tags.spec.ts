import { expect, test } from "@playwright/test";
import { summarizeTags, transformTags } from "../src/lib/tags";

test("summarizeTags counts posts once and sorts case-insensitively", () => {
  const usages = summarizeTags([
    { lang: "en", tags: ["Astro", "Astro", "test"] },
    { lang: "es", tags: ["astro"] },
    { lang: "en", tags: ["Blogging"] },
    { lang: "en", tags: [] },
  ]);

  expect(usages).toEqual([
    { tag: "Astro", en: 1, es: 0, total: 1 },
    { tag: "astro", en: 0, es: 1, total: 1 },
    { tag: "Blogging", en: 1, es: 0, total: 1 },
    { tag: "test", en: 1, es: 0, total: 1 },
  ]);
});

test("transformTags renames exact matches and keeps the order", () => {
  const tags = ["Astro", "x", "astro"];

  expect(
    transformTags(tags, { type: "rename", from: "Astro", to: "AstroJS" }),
  ).toEqual(["AstroJS", "x", "astro"]);
});

test("transformTags merges a rename target without duplicating it", () => {
  expect(
    transformTags(["Astro", "x", "astro"], {
      type: "rename",
      from: "Astro",
      to: "astro",
    }),
  ).toEqual(["astro", "x"]);

  expect(
    transformTags(["x", "astro", "Astro"], {
      type: "rename",
      from: "Astro",
      to: "astro",
    }),
  ).toEqual(["x", "astro"]);
});

test("transformTags deletes every exact match and preserves order", () => {
  expect(
    transformTags(["Astro", "x", "Astro"], { type: "delete", tag: "Astro" }),
  ).toEqual(["x"]);
  expect(transformTags(["Astro"], { type: "delete", tag: "Astro" })).toEqual(
    [],
  );
});

test("transformTags returns the same array when nothing changes", () => {
  const tags = ["Astro", "x"];

  expect(
    transformTags(tags, { type: "rename", from: "React", to: "Vue" }),
  ).toBe(tags);
  expect(transformTags(tags, { type: "delete", tag: "React" })).toBe(tags);
  expect(
    transformTags(tags, { type: "rename", from: "Astro", to: "Astro" }),
  ).toBe(tags);
});
