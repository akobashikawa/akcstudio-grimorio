import { expect, test } from "vitest";
import {
  decodeBase64,
  encodeBase64,
  isValidSlug,
  postPath,
} from "../../src/lib/github-content";

test("isValidSlug accepts lowercase kebab-case", () => {
  expect(isValidSlug("welcome")).toBe(true);
  expect(isValidSlug("my-post-2")).toBe(true);
});

test("isValidSlug rejects uppercase, underscores and empty segments", () => {
  for (const slug of [
    "Welcome",
    "my_post",
    "my--post",
    "-my-post",
    "my-post-",
    "",
  ]) {
    expect(isValidSlug(slug)).toBe(false);
  }
});

test("postPath builds the content path for each language", () => {
  expect(postPath("en", "welcome")).toBe("src/content/posts/en/welcome.md");
  expect(postPath("es", "bienvenido")).toBe(
    "src/content/posts/es/bienvenido.md",
  );
});

test("base64 helpers round-trip UTF-8 text", () => {
  const text = "Número 1: ¿Qué tal? ❤️";
  expect(decodeBase64(encodeBase64(text))).toBe(text);
});

test("decodeBase64 ignores line breaks and spaces", () => {
  const encoded = encodeBase64("hello world");
  expect(decodeBase64(` ${encoded.slice(0, 4)}\n${encoded.slice(4)} `)).toBe(
    "hello world",
  );
});
