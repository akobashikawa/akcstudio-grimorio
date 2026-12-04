// Shared frontmatter codec. It is plain ESM with no repo imports so that the
// browser bundle, the Node scripts and the CI guard all write the same YAML.
//
// The format is the one Pages CMS produces: plain scalars, folding at 80
// columns, block lists, and quotes only when a value would resolve to a
// non-string.
import { parse, stringify } from "yaml";

export const POST_FRONTMATTER_FIELDS = [
  "title",
  "description",
  "date",
  "updated",
  "lang",
  "category",
  "tags",
  "featured",
  "draft",
  "project",
];

export const PROJECT_FRONTMATTER_FIELDS = [
  "title",
  "description",
  "date",
  "updated",
  "lang",
  "kind",
  "status",
  "template",
  "url",
  "repo",
  "icon",
  "tech",
  "tags",
  "featured",
  "draft",
  "order",
];

// Backwards-compatible name for the post fields. Scripts and frontmatter.ts
// still import FRONTMATTER_FIELDS.
export const FRONTMATTER_FIELDS = POST_FRONTMATTER_FIELDS;

// The same configuration the Astro frontmatter parser uses:
// @astrojs/internal-helpers/dist/yaml.js (schema core + the timestamp tag).
export const CANONICAL_YAML_OPTIONS = {
  schema: "core",
  customTags: ["timestamp"],
  merge: true,
};

const FRONTMATTER_PATTERN = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// `date` and `updated` are stored as YYYY-MM-DD strings in the app, but YAML
// should keep them as plain scalars. A Date stringifies to a plain date when
// it has no time component, while a look-alike tag stays quoted.
function toYamlDate(value) {
  if (value instanceof Date) return value;
  if (typeof value !== "string") return value;
  const date = value.trim();
  if (!DATE_PATTERN.test(date)) return value;
  const parsed = new Date(`${date}T00:00:00Z`);
  return Number.isNaN(parsed.valueOf()) ? value : parsed;
}

// A legacy list item written as an unquoted date arrives as a Date. Turn it
// back into text so the writer quotes it and the content schema keeps
// accepting it.
function toList(value) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) return value;
  return value.map((item) =>
    item instanceof Date ? item.toISOString().slice(0, 10) : item,
  );
}

function normalizeBody(body) {
  return body.replace(/\r\n/g, "\n").replace(/^\n+/, "").trimEnd();
}

export function parseFrontmatterSource(source) {
  const match = FRONTMATTER_PATTERN.exec(source);
  if (!match) throw new Error("Post is missing frontmatter.");

  const data = parse(match[1], CANONICAL_YAML_OPTIONS);
  if (data !== null && (typeof data !== "object" || Array.isArray(data))) {
    throw new Error("Frontmatter is not an object.");
  }

  return {
    data: data ?? {},
    body: source
      .slice(match[0].length)
      .replace(/\r\n/g, "\n")
      .replace(/^\n+/, ""),
  };
}

export function serializeFrontmatterSource(
  frontmatter,
  {
    fields = POST_FRONTMATTER_FIELDS,
    dateFields = ["date", "updated"],
    listFields = ["tags"],
    body,
    extras = {},
  } = {},
) {
  const ordered = {};

  for (const field of fields) {
    const raw = frontmatter?.[field];

    if (dateFields.includes(field)) {
      if (raw === undefined || raw === null) {
        // `updated` is optional; `date` is required but writing null would be
        // worse than omitting it and letting the schema report the problem.
        continue;
      }
      if (typeof raw === "string" && raw.trim() === "") continue;
      ordered[field] = toYamlDate(raw);
      continue;
    }

    if (listFields.includes(field)) {
      ordered[field] = toList(raw);
      continue;
    }

    if (raw !== undefined) ordered[field] = raw;
  }

  // Unknown keys already present in the parsed data are preserved, and an
  // explicit extras object wins over them without changing their position.
  for (const source of [frontmatter, extras]) {
    for (const [key, value] of Object.entries(source ?? {})) {
      if (fields.includes(key)) continue;
      ordered[key] = value;
    }
  }

  const yaml = stringify(ordered, CANONICAL_YAML_OPTIONS);
  const normalizedBody = normalizeBody(body);
  // No blank line between the closing fence and the body: that is what Pages
  // CMS writes and what "no leading blank lines" means for the body.
  return `---\n${yaml}---\n${normalizedBody}${normalizedBody ? "\n" : ""}`;
}

export function serializePostSource(frontmatter, body, extras = {}) {
  return serializeFrontmatterSource(frontmatter, {
    fields: POST_FRONTMATTER_FIELDS,
    dateFields: ["date", "updated"],
    listFields: ["tags"],
    body,
    extras,
  });
}

// Remove the `tags: []` line from inside the frontmatter, if present.
function withoutEmptyTagsLine(source) {
  const end = source.indexOf("\n---", 4);
  if (end === -1) return source;
  return source.slice(0, end).replace(/^tags: \[\]\n/m, "") + source.slice(end);
}

// True when the source already matches what the writer would produce. A
// missing `tags` key is accepted: Pages CMS omits it when the list is empty,
// and the content schema defaults it to [].
export function isCanonicalSource(source) {
  const { data, body } = parseFrontmatterSource(source);
  const expected = serializePostSource(data, body);
  return expected === source || withoutEmptyTagsLine(expected) === source;
}
