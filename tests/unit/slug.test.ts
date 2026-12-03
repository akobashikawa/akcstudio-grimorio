import { expect, test } from "vitest";
import { SLUG_MAX_LENGTH, slugify } from "../../src/lib/slug";

test("slugify lowercases and removes diacritics", () => {
  expect(slugify("Número 1: ¿Qué tal?")).toBe("numero-1-que-tal");
});

test("slugify collapses non-alphanumeric runs into hyphens", () => {
  expect(slugify("  Hello,   world!!  ")).toBe("hello-world");
  expect(slugify("Astro + Vue = ❤️")).toBe("astro-vue");
});

test("slugify keeps short slugs and clips long ones at a word boundary", () => {
  expect(slugify("a".repeat(SLUG_MAX_LENGTH))).toBe(
    "a".repeat(SLUG_MAX_LENGTH),
  );

  const long = Array.from({ length: 10 }, (_, index) => `palabra${index}`).join(
    " ",
  );
  const full = long.toLowerCase().replaceAll(" ", "-");
  const slug = slugify(long);
  expect(slug.length).toBeLessThanOrEqual(SLUG_MAX_LENGTH);
  expect(full.startsWith(slug)).toBe(true);
  expect(full[slug.length]).toBe("-");
});
