import { getCollection, type CollectionEntry } from "astro:content";
import {
  defaultProjectTemplate,
  type ProjectKind,
  type ProjectStatus,
  type ProjectTemplate,
} from "../data/project-options";
import { languages, localizePath, type Language } from "../i18n";
import type { PostSummary } from "./posts";

export type ProjectSummary = {
  id: string;
  title: string;
  description: string;
  date: string;
  updated?: string;
  kind: ProjectKind;
  status: ProjectStatus;
  template: ProjectTemplate;
  url?: string;
  repo?: string;
  icon?: string;
  tech: string[];
  tags: string[];
  featured: boolean;
  order?: number;
};

function compareProjects(
  a: CollectionEntry<"projects">,
  b: CollectionEntry<"projects">,
): number {
  const aOrder = a.data.order ?? Number.MAX_SAFE_INTEGER;
  const bOrder = b.data.order ?? Number.MAX_SAFE_INTEGER;
  if (aOrder !== bOrder) return aOrder - bOrder;
  return (
    b.data.date.valueOf() - a.data.date.valueOf() ||
    a.data.title.localeCompare(b.data.title)
  );
}

// Full entries are needed to render the body and to generate static paths.
export async function getProjectEntries(lang: Language) {
  return (
    await getCollection(
      "projects",
      ({ data }) => !data.draft && data.lang === lang,
    )
  ).sort(compareProjects);
}

export async function getProjects(lang: Language): Promise<ProjectSummary[]> {
  return (await getProjectEntries(lang)).map(summarizeProject);
}

export function summarizeProject(
  project: CollectionEntry<"projects">,
): ProjectSummary {
  return {
    id: getProjectId(project),
    title: project.data.title,
    description: project.data.description,
    date: project.data.date.toISOString().slice(0, 10),
    updated: project.data.updated?.toISOString().slice(0, 10),
    kind: project.data.kind,
    status: project.data.status,
    template:
      project.data.template ?? defaultProjectTemplate(project.data.kind),
    url: project.data.url,
    repo: project.data.repo,
    icon: project.data.icon,
    tech: project.data.tech,
    tags: project.data.tags,
    featured: project.data.featured,
    order: project.data.order,
  };
}

export function getProjectId(project: CollectionEntry<"projects">): string {
  const prefix = `${project.data.lang.toLowerCase()}/`;
  return project.id.startsWith(prefix)
    ? project.id.slice(prefix.length)
    : project.id;
}

export function projectPath(lang: Language, id: string): string {
  return `${localizePath(lang, "/projects/")}${id}/`;
}

// Languages that have a published project with this id (slug).
export async function getProjectLanguages(id: string): Promise<Language[]> {
  const available = await Promise.all(
    languages.map(async (lang) =>
      (await getProjectEntries(lang)).some(
        (project) => getProjectId(project) === id,
      )
        ? lang
        : undefined,
    ),
  );
  return available.filter((lang): lang is Language => lang !== undefined);
}

export function relatedPosts(
  posts: PostSummary[],
  projectId: string,
): PostSummary[] {
  return posts.filter((post) => post.project === projectId);
}

export type ProjectStats = {
  posts: number;
  tech: number;
  tags: number;
};

export function projectStats(
  project: ProjectSummary,
  related: PostSummary[],
): ProjectStats {
  return {
    posts: related.length,
    tech: project.tech.length,
    tags: project.tags.length,
  };
}
