export type FrontmatterRecord = Record<string, unknown>;

export const FRONTMATTER_FIELDS: readonly [
  "title",
  "description",
  "date",
  "updated",
  "lang",
  "category",
  "tags",
  "featured",
  "draft",
];

export const CANONICAL_YAML_OPTIONS: {
  schema: "core";
  customTags: readonly ["timestamp"];
  merge: true;
};

export function parseFrontmatterSource(source: string): {
  data: FrontmatterRecord;
  body: string;
};

export function serializePostSource(
  frontmatter: FrontmatterRecord | null | undefined,
  body: string,
  extras?: FrontmatterRecord,
): string;

export function isCanonicalSource(source: string): boolean;
