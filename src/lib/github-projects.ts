import type {
  ProjectKind,
  ProjectStatus,
  ProjectTemplate,
} from "../data/project-options";
import type { AdminRepoConfig } from "./admin-config";
import {
  createContentRepository,
  isValidSlug,
  type ContentFile,
} from "./content-repository";
import type { PostLanguage } from "./frontmatter";
import {
  parseProjectSource,
  serializeProject,
  validateProjectFrontmatter,
  type ProjectFrontmatter,
} from "./project-frontmatter";

const PROJECTS_ROOT = "src/content/projects";

export { isValidSlug };

export type ProjectAdminSummary = {
  lang: PostLanguage;
  slug: string;
  title: string;
  date: string;
  kind: ProjectKind;
  status: ProjectStatus;
  template: ProjectTemplate;
  draft: boolean;
  featured: boolean;
  order?: number;
  tech: string[];
  tags: string[];
  sha: string;
};

export type ProjectFile = ContentFile<ProjectFrontmatter, PostLanguage>;

export type SaveProjectInput = {
  lang: PostLanguage;
  slug: string;
  sha: string;
  frontmatter: ProjectFrontmatter;
  body: string;
  unknownFrontmatter?: Record<string, unknown>;
};

export type SaveProjectResult = {
  sha: string;
  // null when the file was already identical and no commit was created
  commitSha: string | null;
  changed: boolean;
  frontmatter: ProjectFrontmatter;
};

export type CreateProjectInput = {
  lang: PostLanguage;
  slug: string;
  frontmatter: ProjectFrontmatter;
  body: string;
};

export type CreateProjectResult = {
  lang: PostLanguage;
  slug: string;
  path: string;
  sha: string;
  commitSha: string;
};

export type DeleteProjectResult = {
  lang: PostLanguage;
  slug: string;
  path: string;
  commitSha: string;
};

// Values used to prefill the creator when a translation is missing.
export type CreateProjectPrefill = {
  lang: PostLanguage;
  slug: string;
  title: string;
  description: string;
  date: string;
  kind: ProjectKind;
  status: ProjectStatus;
  template: ProjectTemplate;
  url?: string;
  repo?: string;
  icon?: string;
  tech: string[];
  tags: string[];
  featured: boolean;
  body: string;
};

export function adminProjectPath(lang: PostLanguage, slug: string): string {
  return `${PROJECTS_ROOT}/${lang}/${slug}.md`;
}

export function summarizeProjectFile(file: ProjectFile): ProjectAdminSummary {
  return {
    lang: file.lang,
    slug: file.slug,
    title: file.frontmatter.title,
    date: file.frontmatter.date,
    kind: file.frontmatter.kind,
    status: file.frontmatter.status,
    template: file.frontmatter.template,
    draft: file.frontmatter.draft,
    featured: file.frontmatter.featured,
    order: file.frontmatter.order,
    tech: file.frontmatter.tech,
    tags: file.frontmatter.tags,
    sha: file.sha,
  };
}

function compareProjects(
  a: ProjectAdminSummary,
  b: ProjectAdminSummary,
): number {
  const aOrder = a.order ?? Number.MAX_SAFE_INTEGER;
  const bOrder = b.order ?? Number.MAX_SAFE_INTEGER;
  if (aOrder !== bOrder) return aOrder - bOrder;
  return b.date.localeCompare(a.date) || a.title.localeCompare(b.title);
}

const projects = createContentRepository<
  ProjectFrontmatter,
  ProjectAdminSummary,
  PostLanguage
>({
  root: PROJECTS_ROOT,
  path: adminProjectPath,
  parse: parseProjectSource,
  serialize: serializeProject,
  validate: validateProjectFrontmatter,
  summarize: summarizeProjectFile,
  compare: compareProjects,
  commits: {
    create: (lang, slug) => `cms: create projects/${lang}/${slug}.md`,
    update: (lang, slug) => `cms: update projects/${lang}/${slug}.md`,
    delete: (lang, slug) => `cms: delete projects/${lang}/${slug}.md`,
  },
  notFound: (lang, slug) =>
    `projects/${lang}/${slug}.md does not exist (it was already deleted).`,
  alreadyExists: (lang, slug) =>
    `A project with slug "${slug}" already exists in ${lang}.`,
});

export function listProjects(
  config: AdminRepoConfig,
  token: string,
  lang: PostLanguage,
  ref?: string,
): Promise<ProjectAdminSummary[]> {
  return projects.list(config, token, lang, ref);
}

export function getProject(
  config: AdminRepoConfig,
  token: string,
  lang: PostLanguage,
  slug: string,
  ref?: string,
): Promise<ProjectFile> {
  return projects.get(config, token, lang, slug, ref);
}

export function saveProject(
  config: AdminRepoConfig,
  token: string,
  input: SaveProjectInput,
): Promise<SaveProjectResult> {
  return projects.save(config, token, input);
}

export function createProject(
  config: AdminRepoConfig,
  token: string,
  input: CreateProjectInput,
): Promise<CreateProjectResult> {
  return projects.create(config, token, input);
}

export function deleteProject(
  config: AdminRepoConfig,
  token: string,
  lang: PostLanguage,
  slug: string,
): Promise<DeleteProjectResult> {
  return projects.remove(config, token, lang, slug);
}
