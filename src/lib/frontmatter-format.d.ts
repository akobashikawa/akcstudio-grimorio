export type FrontmatterRecord = Record<string, unknown>;

export const POST_FRONTMATTER_FIELDS: readonly string[];
export const PROJECT_FRONTMATTER_FIELDS: readonly string[];
/** @deprecated Use POST_FRONTMATTER_FIELDS. Kept for the post scripts. */
export const FRONTMATTER_FIELDS: readonly string[];

export const CANONICAL_YAML_OPTIONS: {
  schema: "core";
  customTags: readonly ["timestamp"];
  merge: true;
};

export function parseFrontmatterSource(source: string): {
  data: FrontmatterRecord;
  body: string;
};

export type FrontmatterSerializeOptions = {
  fields?: readonly string[];
  dateFields?: readonly string[];
  listFields?: readonly string[];
  body: string;
  extras?: FrontmatterRecord;
};

export function serializeFrontmatterSource(
  frontmatter: FrontmatterRecord | null | undefined,
  options: FrontmatterSerializeOptions,
): string;

export function serializePostSource(
  frontmatter: FrontmatterRecord | null | undefined,
  body: string,
  extras?: FrontmatterRecord,
): string;

export function isCanonicalSource(source: string): boolean;
