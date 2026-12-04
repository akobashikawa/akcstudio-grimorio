import type { AdminRepoConfig } from "./admin-config";
import {
  contentsPath,
  decodeBase64,
  encodeBase64,
  GithubApiError,
  githubFetch,
  githubJson,
  repoPath,
  type ContentsDeleteResponse,
  type ContentsFile,
  type ContentsItem,
  type ContentsPutResponse,
} from "./github-api";
import { today } from "./frontmatter";

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function isValidSlug(slug: string): boolean {
  return SLUG_PATTERN.test(slug);
}

export type ContentFile<TFrontmatter, TLanguage extends string = string> = {
  lang: TLanguage;
  slug: string;
  path: string;
  sha: string;
  frontmatter: TFrontmatter;
  body: string;
  // Keys outside the schema, in the order they appeared in the file.
  unknownFrontmatter: Record<string, unknown>;
};

export type ContentValidation<TFrontmatter> =
  | { ok: true; value: TFrontmatter }
  | { ok: false; errors: Record<string, string> };

export type ContentDescriptor<
  TFrontmatter extends { updated?: string },
  TSummary,
  TLanguage extends string,
> = {
  /** Repository directory, for example `src/content/projects`. */
  root: string;
  path: (lang: TLanguage, slug: string) => string;
  parse: (
    source: string,
    lang: TLanguage,
  ) => {
    frontmatter: TFrontmatter;
    body: string;
    unknownFrontmatter: Record<string, unknown>;
  };
  serialize: (
    frontmatter: TFrontmatter,
    body: string,
    extras?: Record<string, unknown>,
  ) => string;
  validate: (
    value: unknown,
    lang: TLanguage,
  ) => ContentValidation<TFrontmatter>;
  summarize: (file: ContentFile<TFrontmatter, TLanguage>) => TSummary;
  compare: (a: TSummary, b: TSummary) => number;
  commits: {
    create: (lang: TLanguage, slug: string) => string;
    update: (lang: TLanguage, slug: string) => string;
    delete: (lang: TLanguage, slug: string) => string;
  };
  notFound: (lang: TLanguage, slug: string) => string;
  alreadyExists: (lang: TLanguage, slug: string) => string;
};

export type SaveContentInput<TFrontmatter, TLanguage extends string> = {
  lang: TLanguage;
  slug: string;
  sha: string;
  frontmatter: TFrontmatter;
  body: string;
  unknownFrontmatter?: Record<string, unknown>;
};

export type SaveContentResult<TFrontmatter> = {
  sha: string;
  // null when the file was already identical and no commit was created
  commitSha: string | null;
  changed: boolean;
  frontmatter: TFrontmatter;
};

export type CreateContentInput<TFrontmatter, TLanguage extends string> = {
  lang: TLanguage;
  slug: string;
  frontmatter: TFrontmatter;
  body: string;
};

export type CreateContentResult<TLanguage extends string> = {
  lang: TLanguage;
  slug: string;
  path: string;
  sha: string;
  commitSha: string;
};

export type DeleteContentResult<TLanguage extends string> = {
  lang: TLanguage;
  slug: string;
  path: string;
  commitSha: string;
};

function formatErrors(errors: Record<string, string>): string {
  return Object.entries(errors)
    .map(([field, message]) => `${field}: ${message}`)
    .join(" ");
}

/**
 * CRUD over one Markdown collection stored in `src/content/<collection>`.
 * The descriptor owns the domain (parse, validate, serialize, summarize); this
 * module owns the GitHub Contents API, base64, conflicts and no-op saves.
 */
export function createContentRepository<
  TFrontmatter extends { updated?: string },
  TSummary,
  TLanguage extends string,
>(descriptor: ContentDescriptor<TFrontmatter, TSummary, TLanguage>) {
  async function list(
    config: AdminRepoConfig,
    token: string,
    lang: TLanguage,
    ref?: string,
  ): Promise<TSummary[]> {
    const items = await githubJson<ContentsItem[]>(
      contentsPath(config, `${descriptor.root}/${lang}`, ref),
      token,
    );
    const files = items.filter(
      (item) =>
        item.type === "file" &&
        item.name.endsWith(".md") &&
        !item.name.startsWith("_"),
    );

    const summaries = await Promise.all(
      files.map(async (item) => {
        const slug = item.name.replace(/\.md$/, "");
        try {
          const file = await get(config, token, lang, slug, ref);
          return descriptor.summarize(file);
        } catch (error) {
          const message =
            error instanceof Error ? error.message : String(error);
          throw new Error(
            `Could not read ${descriptor.root}/${lang}/${slug}.md: ${message}`,
          );
        }
      }),
    );

    return summaries.sort(descriptor.compare);
  }

  async function get(
    config: AdminRepoConfig,
    token: string,
    lang: TLanguage,
    slug: string,
    ref?: string,
  ): Promise<ContentFile<TFrontmatter, TLanguage>> {
    const path = descriptor.path(lang, slug);
    const file = await githubJson<ContentsFile>(
      contentsPath(config, path, ref),
      token,
    );
    if (file.type !== "file" || typeof file.content !== "string") {
      throw new Error(`GitHub did not return file content for ${path}.`);
    }
    const parsed = descriptor.parse(decodeBase64(file.content), lang);
    return {
      lang,
      slug,
      path,
      sha: file.sha,
      frontmatter: parsed.frontmatter,
      body: parsed.body,
      unknownFrontmatter: parsed.unknownFrontmatter,
    };
  }

  async function save(
    config: AdminRepoConfig,
    token: string,
    input: SaveContentInput<TFrontmatter, TLanguage>,
  ): Promise<SaveContentResult<TFrontmatter>> {
    const validation = descriptor.validate(input.frontmatter, input.lang);
    if (!validation.ok) {
      throw new Error(
        `Invalid frontmatter. ${formatErrors(validation.errors)}`,
      );
    }

    const path = descriptor.path(input.lang, input.slug);
    // Read the current file to tell a real edit from a save with no changes.
    // The PUT still uses the client's sha, so a stale edit keeps getting a 409.
    const current = await get(config, token, input.lang, input.slug);
    const unknownFrontmatter =
      input.unknownFrontmatter ?? current.unknownFrontmatter;
    const unchangedFrontmatter: TFrontmatter = {
      ...validation.value,
      ...(current.frontmatter.updated
        ? { updated: current.frontmatter.updated }
        : {}),
    };
    const unchanged =
      descriptor.serialize(
        unchangedFrontmatter,
        input.body,
        unknownFrontmatter,
      ) ===
      descriptor.serialize(
        current.frontmatter,
        current.body,
        current.unknownFrontmatter,
      );

    if (unchanged) {
      return {
        sha: current.sha,
        commitSha: null,
        changed: false,
        frontmatter: unchangedFrontmatter,
      };
    }

    const frontmatter = { ...validation.value, updated: today() };
    const response = await githubJson<ContentsPutResponse>(
      `${repoPath(config)}/contents/${path}`,
      token,
      {
        method: "PUT",
        body: JSON.stringify({
          message: descriptor.commits.update(input.lang, input.slug),
          content: encodeBase64(
            descriptor.serialize(frontmatter, input.body, unknownFrontmatter),
          ),
          branch: config.branch,
          sha: input.sha,
        }),
      },
    );

    return {
      sha: response.content.sha,
      commitSha: response.commit.sha,
      changed: true,
      frontmatter,
    };
  }

  async function create(
    config: AdminRepoConfig,
    token: string,
    input: CreateContentInput<TFrontmatter, TLanguage>,
  ): Promise<CreateContentResult<TLanguage>> {
    if (!isValidSlug(input.slug)) {
      throw new Error(
        "Slug must be lowercase kebab-case, for example: my-first-post.",
      );
    }

    const validation = descriptor.validate(input.frontmatter, input.lang);
    if (!validation.ok) {
      throw new Error(
        `Invalid frontmatter. ${formatErrors(validation.errors)}`,
      );
    }

    const path = descriptor.path(input.lang, input.slug);
    const existing = await githubFetch(
      contentsPath(config, path),
      token,
      {},
      { allowNotFound: true },
    );
    await existing.text();
    if (existing.status !== 404) {
      throw new GithubApiError(
        409,
        descriptor.alreadyExists(input.lang, input.slug),
      );
    }

    const response = await githubJson<ContentsPutResponse>(
      `${repoPath(config)}/contents/${path}`,
      token,
      {
        method: "PUT",
        body: JSON.stringify({
          message: descriptor.commits.create(input.lang, input.slug),
          content: encodeBase64(
            descriptor.serialize(validation.value, input.body, {}),
          ),
          branch: config.branch,
        }),
      },
    );

    return {
      lang: input.lang,
      slug: input.slug,
      path,
      sha: response.content.sha,
      commitSha: response.commit.sha,
    };
  }

  /**
   * Delete a single Markdown file. DELETE needs the current blob sha, so the
   * file is read first; a 404 on that read means it was already deleted and is
   * surfaced as a GithubApiError(404) for the caller to treat as success.
   */
  async function remove(
    config: AdminRepoConfig,
    token: string,
    lang: TLanguage,
    slug: string,
  ): Promise<DeleteContentResult<TLanguage>> {
    const path = descriptor.path(lang, slug);
    const file = await githubFetch(
      contentsPath(config, path),
      token,
      {},
      { allowNotFound: true },
    );
    if (file.status === 404) {
      throw new GithubApiError(404, descriptor.notFound(lang, slug));
    }
    const { sha } = (await file.json()) as ContentsFile;

    const response = await githubJson<ContentsDeleteResponse>(
      `${repoPath(config)}/contents/${path}`,
      token,
      {
        method: "DELETE",
        body: JSON.stringify({
          message: descriptor.commits.delete(lang, slug),
          sha,
          branch: config.branch,
        }),
      },
    );

    return {
      lang,
      slug,
      path,
      commitSha: response.commit.sha,
    };
  }

  return { list, get, save, create, remove };
}
