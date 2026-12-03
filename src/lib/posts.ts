import { getCollection, type CollectionEntry } from "astro:content";
import { categoryNames, type Category } from "../data/post-options";
import { languages, type Language } from "../i18n";

export type PostSummary = {
  id: string;
  title: string;
  description: string;
  date: string;
  category: Category;
  project?: string;
  tags: string[];
  featured: boolean;
  minutes: number;
  // The post's first image, shown on the list card. Empty when it has none.
  cover: string;
};
export const categories = categoryNames;

export async function getPosts(lang: Language) {
  return (
    await getCollection(
      "posts",
      ({ data }) => !data.draft && data.lang === lang,
    )
  ).sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
}
// Languages that have a published post with this id (slug).
export async function getPostLanguages(id: string): Promise<Language[]> {
  const available = await Promise.all(
    languages.map(async (lang) =>
      (await getPosts(lang)).some((post) => getPostId(post) === id)
        ? lang
        : undefined,
    ),
  );
  return available.filter((lang): lang is Language => lang !== undefined);
}
export function summarize(post: CollectionEntry<"posts">): PostSummary {
  const id = getPostId(post);
  return {
    id,
    ...post.data,
    date: post.data.date.toISOString().slice(0, 10),
    minutes: readingMinutes(post.body ?? "", post.data.lang),
    cover: firstImage(post.body ?? "") ?? "",
  };
}
// First Markdown image in the body: ![alt](url).
function firstImage(body: string): string | undefined {
  return body.match(/!\[[^\]]*\]\(\s*(\S+?)\s*\)/)?.[1];
}
export function countWords(body: string): number {
  return body.trim().split(/\s+/).filter(Boolean).length;
}
function readingMinutes(body: string, lang: string): number {
  const rate = lang === "es" ? 180 : 200;
  return Math.max(1, Math.ceil(countWords(body) / rate));
}
export function getPostId(post: CollectionEntry<"posts">): string {
  const prefix = `${post.data.lang.toLowerCase()}/`;
  return post.id.startsWith(prefix) ? post.id.slice(prefix.length) : post.id;
}
export function getTags(posts: PostSummary[]) {
  return [...new Set(posts.flatMap((post) => post.tags))];
}
