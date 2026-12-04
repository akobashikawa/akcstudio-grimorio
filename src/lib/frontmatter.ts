import {
  categoryNames,
  normalizeCategory,
  type Category,
} from "../data/post-options";
import {
  POST_FRONTMATTER_FIELDS,
  parseFrontmatterSource,
  serializePostSource,
} from "./frontmatter-format.js";

export type PostLanguage = "en" | "es";

export type PostFrontmatter = {
  title: string;
  description: string;
  date: string; // YYYY-MM-DD
  updated?: string; // YYYY-MM-DD
  lang: PostLanguage;
  category: Category;
  // Optional slug of the project/product/service this article belongs to.
  project?: string;
  tags: string[];
  featured: boolean;
  draft: boolean;
};

export type ParsedPost = {
  frontmatter: PostFrontmatter;
  body: string;
  // Keys outside the schema, kept so a save does not drop another editor's data.
  unknownFrontmatter: Record<string, unknown>;
};

export type FrontmatterErrors = Partial<Record<keyof PostFrontmatter, string>>;

export type FrontmatterValidation =
  | { ok: true; value: PostFrontmatter }
  | { ok: false; errors: FrontmatterErrors };

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const KNOWN_FRONTMATTER_FIELDS = new Set<string>(POST_FRONTMATTER_FIELDS);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function today(): string {
  return new Date().toISOString().slice(0, 10);
}

export function normalizeDate(value: unknown): string | undefined {
  if (value instanceof Date) {
    return Number.isNaN(value.valueOf())
      ? undefined
      : value.toISOString().slice(0, 10);
  }
  if (typeof value === "number") {
    const date = new Date(value);
    return Number.isNaN(date.valueOf())
      ? undefined
      : date.toISOString().slice(0, 10);
  }
  if (typeof value !== "string") return undefined;

  const date = value.trim();
  if (!date) return undefined;
  if (DATE_PATTERN.test(date)) {
    const parsed = new Date(`${date}T00:00:00Z`);
    return !Number.isNaN(parsed.valueOf()) &&
      parsed.toISOString().slice(0, 10) === date
      ? date
      : undefined;
  }

  const parsed = new Date(date);
  return Number.isNaN(parsed.valueOf())
    ? undefined
    : parsed.toISOString().slice(0, 10);
}

/** Trim and NFC-normalize a single tag. Commas are part of the tag. */
export function normalizeTag(value: string): string {
  return value.normalize("NFC").trim();
}

export function parseTags(value: unknown): string[] | undefined {
  // A post without tags is valid: Pages CMS omits the key when the list is
  // empty and the content schema defaults it to [].
  if (value === undefined || value === null) return [];
  if (typeof value === "string") {
    // Legacy: tags used to be edited as a comma-separated string.
    return value.split(",").map(normalizeTag).filter(Boolean);
  }
  if (!Array.isArray(value)) return undefined;
  if (!value.every((tag): tag is string => typeof tag === "string")) {
    return undefined;
  }
  return value.map(normalizeTag).filter(Boolean);
}

export function validateFrontmatter(
  value: unknown,
  expectedLang: PostLanguage,
): FrontmatterValidation {
  const errors: FrontmatterErrors = {};
  if (!isRecord(value)) {
    return { ok: false, errors: { title: "Frontmatter is not an object." } };
  }

  const title = typeof value.title === "string" ? value.title.trim() : "";
  if (!title) errors.title = "Title is required.";

  const description =
    typeof value.description === "string" ? value.description.trim() : "";
  if (!description) errors.description = "Description is required.";

  const date = normalizeDate(value.date);
  if (!date) errors.date = "Use a valid date (YYYY-MM-DD).";

  let updated: string | undefined;
  if (
    value.updated !== undefined &&
    value.updated !== null &&
    value.updated !== ""
  ) {
    updated = normalizeDate(value.updated);
    if (!updated) errors.updated = "Use a valid date (YYYY-MM-DD).";
  }

  const lang = value.lang ?? expectedLang;
  if (lang !== expectedLang) {
    errors.lang = `Language must match the folder (${expectedLang}).`;
  }

  const categoryValue =
    typeof value.category === "string" ? value.category : "";
  const category = normalizeCategory(categoryValue);
  if (!categoryNames.includes(category as Category)) {
    errors.category = "Choose a valid category.";
  }

  let project: string | undefined;
  if (value.project !== undefined && value.project !== null) {
    if (typeof value.project !== "string") {
      errors.project = "Project must be text.";
    } else {
      project = value.project.trim() || undefined;
    }
  }

  const tags = parseTags(value.tags);
  if (!tags) errors.tags = "Tags must be a list of text values.";

  const featured = value.featured === undefined ? false : value.featured;
  if (typeof featured !== "boolean") {
    errors.featured = "Featured must be true or false.";
  }

  const draft = value.draft === undefined ? false : value.draft;
  if (typeof draft !== "boolean") {
    errors.draft = "Draft must be true or false.";
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };

  return {
    ok: true,
    value: {
      title,
      description,
      date: date as string,
      ...(updated ? { updated } : {}),
      lang: expectedLang,
      category: category as Category,
      ...(project ? { project } : {}),
      tags: tags as string[],
      featured: featured as boolean,
      draft: draft as boolean,
    },
  };
}

export function parsePostSource(
  source: string,
  lang: PostLanguage,
): ParsedPost {
  const { data, body } = parseFrontmatterSource(source);
  const result = validateFrontmatter(data, lang);
  if (!result.ok) {
    const details = Object.entries(result.errors)
      .map(([field, message]) => `${field}: ${message}`)
      .join(" ");
    throw new Error(`Invalid frontmatter. ${details}`);
  }

  return {
    frontmatter: result.value,
    body,
    unknownFrontmatter: Object.fromEntries(
      Object.entries(data).filter(
        ([key]) => !KNOWN_FRONTMATTER_FIELDS.has(key),
      ),
    ),
  };
}

export function serializePost(
  frontmatter: PostFrontmatter,
  body: string,
  extras: Record<string, unknown> = {},
): string {
  return serializePostSource(frontmatter, body, extras);
}
