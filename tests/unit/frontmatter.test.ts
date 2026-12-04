import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import {
  normalizeTag,
  parsePostSource,
  parseTags,
  serializePost,
  validateFrontmatter,
  type PostFrontmatter,
} from "../../src/lib/frontmatter";
import {
  isCanonicalSource,
  parseFrontmatterSource,
  serializePostSource,
} from "../../src/lib/frontmatter-format.js";

// The only post whose last writer was Pages CMS (commit 0385d85). Its
// frontmatter is the canonical output this codec has to reproduce.
const pagesCmsPost = new URL(
  "../../src/content/posts/es/como-desplegar-pagescms-selfhosted-gratis-vercel-neon-github.md",
  import.meta.url,
);

const base: PostFrontmatter = {
  title: "My post",
  description: "One or two sentences.",
  date: "2026-11-30",
  lang: "en",
  category: "notes",
  tags: [],
  featured: false,
  draft: false,
};

function frontmatterBlock(source: string): string {
  const end = source.indexOf("\n---", 4);
  return end === -1 ? source : source.slice(0, end + 4);
}

function bodyOf(source: string): string {
  return source.slice(source.indexOf("\n---", 4) + 5);
}

test.describe("frontmatter codec", () => {
  test("rewrites a Pages CMS post without changing it", () => {
    const source = readFileSync(pagesCmsPost, "utf8");
    const parsed = parsePostSource(source, "es");
    const output = serializePost(parsed.frontmatter, parsed.body);

    expect(frontmatterBlock(output)).toBe(frontmatterBlock(source));
    expect(output.trimEnd()).toBe(source.trimEnd());
    expect(output).toContain("date: 2026-11-26");
    expect(output).not.toContain('date: "2026-11-26"');
  });

  test("converges legacy admin frontmatter to the canonical style", () => {
    const legacy = [
      "---",
      'title: "Canción de otoño"',
      'description: "Una o dos frases."',
      'date: "2026-11-25"',
      'lang: "es"',
      'category: "notes"',
      'tags: ["Astro", "IA, ética"]',
      "featured: false",
      "draft: true",
      "---",
      "",
      "Body.",
      "",
    ].join("\n");

    const parsed = parsePostSource(legacy, "es");
    const output = serializePost(parsed.frontmatter, parsed.body);

    expect(output).toContain("title: Canción de otoño");
    expect(output).toContain("date: 2026-11-25");
    expect(output).toContain("tags:\n  - Astro\n  - IA, ética\n");
    expect(output).not.toContain('"');
    expect(output.endsWith("---\nBody.\n")).toBe(true);
  });

  test("writes tags: [] when the list is missing or empty", () => {
    const withoutTags = [
      "---",
      "title: A post",
      "description: A description.",
      "date: 2026-11-30",
      "lang: en",
      "category: notes",
      "featured: false",
      "draft: false",
      "---",
      "",
      "Body.",
      "",
    ].join("\n");

    const missing = parsePostSource(withoutTags, "en");
    expect(serializePost(missing.frontmatter, missing.body)).toContain(
      "tags: []",
    );

    const empty = withoutTags.replace("featured:", "tags: []\nfeatured:");
    const parsed = parsePostSource(empty, "en");
    expect(parsed.frontmatter.tags).toEqual([]);
    expect(serializePost(parsed.frontmatter, parsed.body)).toContain(
      "tags: []",
    );
  });

  test("quotes date-like tags and leaves plain tags unquoted", () => {
    const output = serializePost(
      {
        ...base,
        tags: ["2026-11-26", "no", "yes", "on", "off", "12:30", "devops"],
      },
      "",
    );

    expect(output).toContain('  - "2026-11-26"');
    for (const tag of ["no", "yes", "on", "off", "12:30", "devops"]) {
      expect(output).toContain(`  - ${tag}\n`);
    }
    expect(output).not.toContain('"no"');
  });

  test("preserves unknown keys after the known fields", () => {
    const source = [
      "---",
      "title: A post",
      "description: A description.",
      "date: 2026-11-30",
      "serie: x",
      "lang: en",
      "category: notes",
      "tags:",
      "  - Astro",
      "featured: false",
      "draft: false",
      "---",
      "",
      "Body.",
      "",
    ].join("\n");

    const { data, body } = parseFrontmatterSource(source);
    const output = serializePostSource(data, body);

    expect(output).toContain("serie: x");
    expect(output.indexOf("serie: x")).toBeGreaterThan(
      output.indexOf("draft: false"),
    );
    expect(serializePostSource(data, body, { serie: "y" })).toContain(
      "serie: y",
    );

    const again = parseFrontmatterSource(output);
    expect(serializePostSource(again.data, again.body)).toBe(output);
  });

  test("parses and serializes the optional project slug after draft", () => {
    const source = [
      "---",
      "title: A post",
      "description: A description.",
      "date: 2026-11-30",
      "lang: en",
      "category: notes",
      "tags: []",
      "featured: false",
      "draft: false",
      "project: akcstudio-grimorio",
      "---",
      "",
      "Body.",
      "",
    ].join("\n");

    const parsed = parsePostSource(source, "en");
    expect(parsed.frontmatter.project).toBe("akcstudio-grimorio");
    expect(parsed.unknownFrontmatter).toEqual({});

    const output = serializePost(parsed.frontmatter, parsed.body);
    expect(output).toMatch(/draft: false\nproject: akcstudio-grimorio\n/);
  });

  test("omits an empty project and rejects non-text values", () => {
    const blank = validateFrontmatter({ ...base, project: "   " }, "en");
    expect(blank.ok).toBe(true);
    if (blank.ok) {
      expect(serializePost(blank.value, "")).not.toContain("project:");
    }

    const invalid = validateFrontmatter({ ...base, project: 42 }, "en");
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) expect(invalid.errors.project).toMatch(/text/);
  });

  test("parses block and inline tag lists the same way", () => {
    const head = [
      "---",
      "title: A post",
      "description: A description.",
      "date: 2026-11-30",
      "lang: en",
      "category: notes",
    ];
    const tail = ["featured: false", "draft: false", "---", "", "Body.", ""];

    const block = [...head, "tags:", "  - Astro", "  - IA, ética", ...tail];
    const inline = [...head, 'tags: ["Astro", "IA, ética"]', ...tail];

    for (const lines of [block, inline]) {
      const parsed = parsePostSource(lines.join("\n"), "en");
      expect(parsed.frontmatter.tags).toEqual(["Astro", "IA, ética"]);
    }
  });

  test("normalizes tags with NFC and keeps commas", () => {
    expect(normalizeTag("  Cancio\u0301n  ")).toBe("Canción");
    expect(parseTags([" Astro ", "IA, ética", ""])).toEqual([
      "Astro",
      "IA, ética",
    ]);
    expect(parseTags("Astro, Blog")).toEqual(["Astro", "Blog"]);
    expect(parseTags(42)).toBeUndefined();
  });

  test("accepts a missing tags key as canonical", () => {
    const canonical = [
      "---",
      "title: A post",
      "description: A description.",
      "date: 2026-11-30",
      "lang: en",
      "category: notes",
      "featured: false",
      "draft: false",
      "---",
      "Body.",
      "",
    ].join("\n");

    expect(isCanonicalSource(canonical)).toBe(true);
    expect(
      isCanonicalSource(
        canonical.replace("featured:", 'tags: ["X"]\nfeatured:'),
      ),
    ).toBe(false);
  });

  test("is idempotent", () => {
    const once = serializePost(
      { ...base, tags: ["2026-11-26", "IA, ética"] },
      "Body.\n\n",
    );
    const parsed = parsePostSource(once, "en");
    const twice = serializePost(parsed.frontmatter, parsed.body);

    expect(twice).toBe(once);
    expect(once.endsWith("---\nBody.\n")).toBe(true);
    expect(bodyOf(once)).toBe("Body.\n");
  });
});
