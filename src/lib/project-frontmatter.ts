import {
  defaultProjectTemplate,
  projectKinds,
  projectStatuses,
  projectTemplates,
  type ProjectKind,
  type ProjectStatus,
  type ProjectTemplate,
} from "../data/project-options";
import {
  normalizeDate,
  normalizeTag,
  parseTags,
  type PostLanguage,
} from "./frontmatter";
import {
  PROJECT_FRONTMATTER_FIELDS,
  parseFrontmatterSource,
  serializeFrontmatterSource,
} from "./frontmatter-format.js";

export type ProjectFrontmatter = {
  title: string;
  description: string;
  date: string; // YYYY-MM-DD
  updated?: string; // YYYY-MM-DD
  lang: PostLanguage;
  kind: ProjectKind;
  status: ProjectStatus;
  template: ProjectTemplate;
  url?: string;
  repo?: string;
  icon?: string;
  tech: string[];
  tags: string[];
  featured: boolean;
  draft: boolean;
  order?: number;
};

export type ParsedProject = {
  frontmatter: ProjectFrontmatter;
  body: string;
  // Keys outside the schema, kept so a save does not drop another editor's data.
  unknownFrontmatter: Record<string, unknown>;
};

export type ProjectFrontmatterErrors = Partial<
  Record<keyof ProjectFrontmatter, string>
>;

export type ProjectValidation =
  | { ok: true; value: ProjectFrontmatter }
  | { ok: false; errors: ProjectFrontmatterErrors };

const KNOWN_PROJECT_FIELDS = new Set<string>(PROJECT_FRONTMATTER_FIELDS);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeOptionalUrl(
  value: unknown,
): { ok: true; value?: string } | { ok: false } {
  if (value === undefined || value === null) return { ok: true };
  if (typeof value !== "string") return { ok: false };

  const trimmed = value.trim();
  if (!trimmed) return { ok: true };

  try {
    const url = new URL(trimmed);
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return { ok: false };
    }
    return { ok: true, value: trimmed };
  } catch {
    return { ok: false };
  }
}

function normalizeOptionalInteger(
  value: unknown,
): { ok: true; value?: number } | { ok: false } {
  if (value === undefined || value === null) return { ok: true };
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return { ok: true };
    value = trimmed;
  }
  if (typeof value !== "string" && typeof value !== "number") {
    return { ok: false };
  }
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(number)) return { ok: false };
  return { ok: true, value: number };
}

export function validateProjectFrontmatter(
  value: unknown,
  expectedLang: PostLanguage,
): ProjectValidation {
  const errors: ProjectFrontmatterErrors = {};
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

  const kindValue = typeof value.kind === "string" ? value.kind : "project";
  const kind = kindValue as ProjectKind;
  if (!projectKinds.includes(kind)) {
    errors.kind = "Choose a valid kind (project, product or service).";
  }
  const validKind = projectKinds.includes(kind) ? kind : "project";

  const statusValue =
    typeof value.status === "string" ? value.status : "active";
  const status = statusValue as ProjectStatus;
  if (!projectStatuses.includes(status)) {
    errors.status =
      "Choose a valid status (idea, active, paused, shipped or archived).";
  }

  let template: ProjectTemplate;
  if (
    value.template === undefined ||
    value.template === null ||
    value.template === ""
  ) {
    template = defaultProjectTemplate(validKind);
  } else if (
    typeof value.template === "string" &&
    projectTemplates.includes(value.template as ProjectTemplate)
  ) {
    template = value.template as ProjectTemplate;
  } else {
    errors.template = "Choose a valid template (moc or landing).";
    template = defaultProjectTemplate(validKind);
  }

  const url = normalizeOptionalUrl(value.url);
  if (!url.ok) errors.url = "Use an absolute http(s) URL.";
  const urlValue = url.ok ? url.value : undefined;

  const repo = normalizeOptionalUrl(value.repo);
  if (!repo.ok) errors.repo = "Use an absolute http(s) URL.";
  const repoValue = repo.ok ? repo.value : undefined;

  let icon: string | undefined;
  if (value.icon !== undefined && value.icon !== null) {
    if (typeof value.icon !== "string") {
      errors.icon = "Icon must be text.";
    } else {
      icon = value.icon.trim() || undefined;
    }
  }

  const tech = parseTags(value.tech);
  if (!tech) errors.tech = "Tech must be a list of text values.";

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

  const order = normalizeOptionalInteger(value.order);
  if (!order.ok) errors.order = "Order must be a whole number.";
  const orderValue = order.ok ? order.value : undefined;

  if (Object.keys(errors).length > 0) return { ok: false, errors };

  return {
    ok: true,
    value: {
      title,
      description,
      date: date as string,
      ...(updated ? { updated } : {}),
      lang: expectedLang,
      kind: validKind,
      status: status as ProjectStatus,
      template,
      ...(urlValue ? { url: urlValue } : {}),
      ...(repoValue ? { repo: repoValue } : {}),
      ...(icon ? { icon } : {}),
      tech: tech as string[],
      tags: tags as string[],
      featured: featured as boolean,
      draft: draft as boolean,
      ...(orderValue !== undefined ? { order: orderValue } : {}),
    },
  };
}

export function parseProjectSource(
  source: string,
  lang: PostLanguage,
): ParsedProject {
  const { data, body } = parseFrontmatterSource(source);
  const result = validateProjectFrontmatter(data, lang);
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
      Object.entries(data).filter(([key]) => !KNOWN_PROJECT_FIELDS.has(key)),
    ),
  };
}

export function serializeProject(
  frontmatter: ProjectFrontmatter,
  body: string,
  extras: Record<string, unknown> = {},
): string {
  return serializeFrontmatterSource(frontmatter, {
    fields: PROJECT_FRONTMATTER_FIELDS,
    dateFields: ["date", "updated"],
    listFields: ["tech", "tags"],
    body,
    extras,
  });
}

// Re-exported so the editor can normalize chips without importing the post
// frontmatter module twice.
export { normalizeTag };
