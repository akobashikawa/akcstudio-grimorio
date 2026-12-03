import { expect, test } from "vitest";
import { defaultProjectTemplate } from "../../src/data/project-options";
import { relatedPosts } from "../../src/lib/projects";
import type { PostSummary } from "../../src/lib/posts";

const post = (project?: string): PostSummary => ({
  id: project ?? "x",
  title: project ?? "x",
  description: "",
  date: "2026-01-02",
  category: "notes",
  project,
  tags: [],
  featured: false,
  minutes: 1,
  cover: "",
});

test("relatedPosts filters by project slug", () => {
  const posts = [post("akcstudio-grimorio"), post(), post("other-project")];
  expect(relatedPosts(posts, "akcstudio-grimorio")).toEqual([posts[0]]);
});

test("defaultProjectTemplate returns landing for products and services", () => {
  expect(defaultProjectTemplate("project")).toBe("moc");
  expect(defaultProjectTemplate("product")).toBe("landing");
  expect(defaultProjectTemplate("service")).toBe("landing");
});
