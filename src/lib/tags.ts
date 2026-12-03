import type { PostLanguage } from "./frontmatter";

export type TagUsage = {
  tag: string;
  en: number;
  es: number;
  total: number;
};

export type TagChange =
  | { type: "rename"; from: string; to: string }
  | { type: "delete"; tag: string };

/**
 * Count how many posts use each tag. A post counts once per tag even when the
 * YAML repeats it. The list is sorted case-insensitively; case is the
 * tie-breaker so `Astro` and `astro` keep a stable order.
 */
export function summarizeTags(
  posts: Array<{ lang: PostLanguage; tags: string[] }>,
): TagUsage[] {
  const usages = new Map<string, TagUsage>();

  for (const post of posts) {
    for (const tag of new Set(post.tags)) {
      const usage = usages.get(tag) ?? { tag, en: 0, es: 0, total: 0 };
      usage[post.lang] += 1;
      usage.total += 1;
      usages.set(tag, usage);
    }
  }

  return [...usages.values()].sort(
    (a, b) =>
      a.tag.localeCompare(b.tag, "en", { sensitivity: "base" }) ||
      (a.tag < b.tag ? -1 : a.tag > b.tag ? 1 : 0),
  );
}

/**
 * Apply a tag change to one post's tag list. Returns the same array when the
 * change does not touch that post, so callers can skip it without comparing.
 */
export function transformTags(tags: string[], change: TagChange): string[] {
  if (change.type === "delete") {
    return tags.includes(change.tag)
      ? tags.filter((tag) => tag !== change.tag)
      : tags;
  }

  const { from, to } = change;
  if (from === to || !tags.includes(from)) return tags;

  const replaced = tags.map((tag) => (tag === from ? to : tag));
  const firstTarget = replaced.indexOf(to);

  // Merge: keep the first occurrence of the target, drop the others. Tags
  // unrelated to the change are never deduplicated.
  return replaced.filter((tag, index) => tag !== to || index === firstTarget);
}
