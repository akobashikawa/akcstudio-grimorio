import { expect, test } from "vitest";

import {
  parseProjectSource,
  serializeProject,
  validateProjectFrontmatter,
  type ProjectFrontmatter,
} from "../../src/lib/project-frontmatter";

const base = {
  title: "Navidad 2026",
  description: "Una página de producto pequeña y de temporada.",
  date: "2026-12-01",
  lang: "es",
};

test("applies kind, status and template defaults", () => {
  const result = validateProjectFrontmatter(base, "es");
  expect(result.ok).toBe(true);
  if (!result.ok) return;

  expect(result.value.kind).toBe("project");
  expect(result.value.status).toBe("active");
  expect(result.value.template).toBe("moc");
  expect(result.value.tech).toEqual([]);
  expect(result.value.tags).toEqual([]);
  expect(result.value.featured).toBe(false);
  expect(result.value.draft).toBe(false);
  expect(result.value.url).toBeUndefined();
  expect(result.value.repo).toBeUndefined();
  expect(result.value.icon).toBeUndefined();
  expect(result.value.order).toBeUndefined();
});

test("products and services default to the landing template", () => {
  for (const kind of ["product", "service"] as const) {
    const result = validateProjectFrontmatter({ ...base, kind }, "es");
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.template).toBe("landing");
  }
});

test("an explicit template wins over the kind default", () => {
  const result = validateProjectFrontmatter(
    { ...base, kind: "product", template: "moc" },
    "es",
  );
  expect(result.ok).toBe(true);
  if (result.ok) expect(result.value.template).toBe("moc");
});

test("rejects invalid URLs and non-integer order", () => {
  const result = validateProjectFrontmatter(
    {
      ...base,
      url: "not-a-url",
      repo: "mailto:hello@example.com",
      order: "1.5",
    },
    "es",
  );
  expect(result.ok).toBe(false);
  if (result.ok) return;

  expect(result.errors.url).toMatch(/http/);
  expect(result.errors.repo).toMatch(/http/);
  expect(result.errors.order).toMatch(/whole number/);
});

test("accepts absolute http(s) URLs and integer order values", () => {
  const result = validateProjectFrontmatter(
    {
      ...base,
      url: "https://example.com/navidad",
      repo: "http://github.com/example/navidad",
      order: "0",
    },
    "es",
  );
  expect(result.ok).toBe(true);
  if (!result.ok) return;

  expect(result.value.url).toBe("https://example.com/navidad");
  expect(result.value.repo).toBe("http://github.com/example/navidad");
  expect(result.value.order).toBe(0);
});

test("accepts negative order values and rejects text", () => {
  const negative = validateProjectFrontmatter({ ...base, order: -2 }, "es");
  expect(negative.ok).toBe(true);
  if (negative.ok) expect(negative.value.order).toBe(-2);

  const text = validateProjectFrontmatter({ ...base, order: "abc" }, "es");
  expect(text.ok).toBe(false);
});

test("rejects a lang that does not match the folder", () => {
  const result = validateProjectFrontmatter({ ...base, lang: "en" }, "es");
  expect(result.ok).toBe(false);
  if (!result.ok) expect(result.errors.lang).toMatch(/folder/);
});

test("serializes the canonical field order and preserves unknown keys", () => {
  const frontmatter: ProjectFrontmatter = {
    title: "Navidad 2026",
    description: "Una página de producto pequeña y de temporada.",
    date: "2026-12-01",
    updated: "2026-12-02",
    lang: "es",
    kind: "product",
    status: "idea",
    template: "landing",
    url: "https://example.com/navidad-2026/",
    repo: "https://github.com/example/navidad-2026",
    icon: "icon-[lucide--package]",
    tech: ["Astro", "Cloudflare"],
    tags: ["astro"],
    featured: false,
    draft: false,
    order: 2,
  };

  const source = serializeProject(frontmatter, "Cuerpo.", { serie: "x" });
  const fields = [
    "title:",
    "description:",
    "date:",
    "updated:",
    "lang:",
    "kind:",
    "status:",
    "template:",
    "url:",
    "repo:",
    "icon:",
    "tech:",
    "tags:",
    "featured:",
    "draft:",
    "order:",
    "serie:",
  ];
  const positions = fields.map((field) => source.indexOf(field));
  expect(positions.every((position) => position >= 0)).toBe(true);
  expect([...positions].sort((a, b) => a - b)).toEqual(positions);

  const parsed = parseProjectSource(source, "es");
  expect(parsed.frontmatter).toEqual(frontmatter);
  expect(parsed.unknownFrontmatter).toEqual({ serie: "x" });
  expect(parsed.body.trim()).toBe("Cuerpo.");
});

test("omits empty optional fields and writes empty lists", () => {
  const frontmatter: ProjectFrontmatter = {
    title: "Solo",
    description: "Sin enlaces.",
    date: "2026-12-01",
    lang: "en",
    kind: "project",
    status: "active",
    template: "moc",
    tech: [],
    tags: [],
    featured: false,
    draft: true,
  };

  const source = serializeProject(frontmatter, "");
  expect(source).not.toContain("url:");
  expect(source).not.toContain("repo:");
  expect(source).not.toContain("icon:");
  expect(source).not.toContain("order:");
  expect(source).not.toContain("updated:");
  expect(source).toContain("tech: []");
  expect(source).toContain("tags: []");
});
