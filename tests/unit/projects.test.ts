import { expect, test } from "vitest";
import { defaultProjectTemplate } from "../../src/data/project-options";
import {
  projectStats,
  relatedPosts,
  type ProjectSummary,
} from "../../src/lib/projects";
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

const project = (overrides: Partial<ProjectSummary> = {}): ProjectSummary => ({
  id: "akcstudio-grimorio",
  title: "AKC Studio - Grimorio",
  description: "",
  date: "2026-01-02",
  kind: "project",
  status: "active",
  template: "moc",
  tech: ["Astro", "Vue", "TypeScript"],
  tags: ["astro", "blog"],
  featured: true,
  ...overrides,
});

test("projectStats counts related posts, tech and tags", () => {
  const posts = [
    post("akcstudio-grimorio"),
    post("other-project"),
    post("akcstudio-grimorio"),
  ];
  const related = relatedPosts(posts, "akcstudio-grimorio");

  expect(projectStats(project(), related)).toEqual({
    posts: 2,
    tech: 3,
    tags: 2,
  });
  expect(projectStats(project({ tech: [], tags: [] }), [])).toEqual({
    posts: 0,
    tech: 0,
    tags: 0,
  });
});
