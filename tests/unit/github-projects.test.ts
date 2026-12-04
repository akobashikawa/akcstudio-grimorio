import { expect, test } from "vitest";

import {
  adminProjectPath,
  isValidSlug,
  summarizeProjectFile,
  type ProjectFile,
} from "../../src/lib/github-projects";

test("adminProjectPath builds the content path for each language", () => {
  expect(adminProjectPath("en", "akcstudio-grimorio")).toBe(
    "src/content/projects/en/akcstudio-grimorio.md",
  );
  expect(adminProjectPath("es", "navidad-2026")).toBe(
    "src/content/projects/es/navidad-2026.md",
  );
});

test("isValidSlug is re-exported for the project creator", () => {
  expect(isValidSlug("navidad-2026")).toBe(true);
  expect(isValidSlug("Navidad_2026")).toBe(false);
});

test("summarizeProjectFile copies the fields used by the admin list", () => {
  const file: ProjectFile = {
    lang: "es",
    slug: "navidad-2026",
    path: "src/content/projects/es/navidad-2026.md",
    sha: "file-sha",
    body: "Cuerpo.",
    unknownFrontmatter: {},
    frontmatter: {
      title: "Navidad 2026",
      description: "Una página de producto.",
      date: "2026-12-01",
      lang: "es",
      kind: "product",
      status: "idea",
      template: "landing",
      tech: ["Astro"],
      tags: ["astro"],
      featured: true,
      draft: false,
      order: 2,
    },
  };

  expect(summarizeProjectFile(file)).toEqual({
    lang: "es",
    slug: "navidad-2026",
    title: "Navidad 2026",
    date: "2026-12-01",
    kind: "product",
    status: "idea",
    template: "landing",
    draft: false,
    featured: true,
    order: 2,
    tech: ["Astro"],
    tags: ["astro"],
    sha: "file-sha",
  });
});
