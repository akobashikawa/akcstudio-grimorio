import type { Category } from "../data/post-options";
import type { AdminRepoConfig } from "./admin-config";
import {
  createContentRepository,
  type ContentFile,
} from "./content-repository";
import {
  GithubApiError,
  githubFetch,
  githubJson,
  repoPath,
  type GitCommitResponse,
  type GitObjectResponse,
  type GitRefResponse,
  type GitTreeResponse,
  type RepoResponse,
  type UserResponse,
} from "./github-api";
import {
  parsePostSource,
  serializePost,
  validateFrontmatter,
  type PostFrontmatter,
  type PostLanguage,
} from "./frontmatter";
import {
  summarizeTags,
  transformTags,
  type TagChange,
  type TagUsage,
} from "./tags";

export { decodeBase64, encodeBase64 } from "./github-api";
export { SLUG_PATTERN, isValidSlug } from "./content-repository";
export { GithubApiError };

const CONTENT_ROOT = "src/content/posts";

/** The branch moved after the tag catalog was read, so nothing was written. */
export class TagRefConflictError extends Error {
  constructor(message = "The repository changed while preparing this change.") {
    super(message);
    this.name = "TagRefConflictError";
  }
}

export type TokenValidation = {
  token: string;
  user: string;
  expires?: string;
  canWrite: boolean;
};

export type WriteAccessResult =
  { canWrite: true } | { canWrite: false; status: number; message: string };

export type PostFile = ContentFile<PostFrontmatter, PostLanguage>;

export type PostSummary = {
  lang: PostLanguage;
  slug: string;
  title: string;
  date: string;
  category: string;
  project?: string;
  tags: string[];
  draft: boolean;
  updated?: string;
  sha: string;
};

// A snapshot of the repository at one commit. The tag admin previews and
// writes against this exact tree; if the branch moves, the write is rejected.
export type TagCatalog = {
  headSha: string;
  tags: TagUsage[];
  posts: PostSummary[];
};

export type TagChangeResult = {
  // null when no file changed and no commit was created
  commitSha: string | null;
  changed: Array<{ lang: PostLanguage; slug: string }>;
};

export type SavePostInput = {
  lang: PostLanguage;
  slug: string;
  sha: string;
  frontmatter: PostFrontmatter;
  body: string;
  unknownFrontmatter?: Record<string, unknown>;
};

export type SavePostResult = {
  sha: string;
  // null when the file was already identical and no commit was created
  commitSha: string | null;
  changed: boolean;
  frontmatter: PostFrontmatter;
};

export type CreatePostInput = {
  lang: PostLanguage;
  slug: string;
  frontmatter: PostFrontmatter;
  body: string;
};

export type CreatePostResult = {
  lang: PostLanguage;
  slug: string;
  path: string;
  sha: string;
  commitSha: string;
};

// Values used to prefill the creator when a translation is missing.
export type CreatePostPrefill = {
  lang: PostLanguage;
  slug: string;
  title: string;
  description: string;
  date: string;
  category: Category;
  project?: string;
  tags: string[];
  featured: boolean;
  body: string;
};

export type DeletePostResult = {
  lang: PostLanguage;
  slug: string;
  path: string; // src/content/posts/{lang}/{slug}.md
  commitSha: string;
};

export type DeployRun = {
  status:
    | "queued"
    | "in_progress"
    | "completed"
    | "requested"
    | "waiting"
    | "pending";
  conclusion:
    | "success"
    | "failure"
    | "cancelled"
    | "skipped"
    | "startup_failure"
    | "timed_out"
    | null;
  htmlUrl: string;
  runStartedAt: string | null;
  updatedAt: string;
};

export function postPath(lang: PostLanguage, slug: string): string {
  return `${CONTENT_ROOT}/${lang}/${slug}.md`;
}

function summarizePost(post: PostFile): PostSummary {
  return {
    lang: post.lang,
    slug: post.slug,
    title: post.frontmatter.title,
    date: post.frontmatter.date,
    category: post.frontmatter.category,
    project: post.frontmatter.project,
    tags: post.frontmatter.tags,
    draft: post.frontmatter.draft,
    updated: post.frontmatter.updated,
    sha: post.sha,
  };
}

function comparePosts(a: PostSummary, b: PostSummary): number {
  return b.date.localeCompare(a.date) || a.title.localeCompare(b.title);
}

const posts = createContentRepository<
  PostFrontmatter,
  PostSummary,
  PostLanguage
>({
  root: CONTENT_ROOT,
  path: postPath,
  parse: parsePostSource,
  serialize: serializePost,
  validate: validateFrontmatter,
  summarize: summarizePost,
  compare: comparePosts,
  commits: {
    create: (lang, slug) => `cms: create posts/${lang}/${slug}.md`,
    update: (lang, slug) => `cms: update posts/${lang}/${slug}.md`,
    delete: (lang, slug) => `cms: delete posts/${lang}/${slug}.md`,
  },
  notFound: (lang, slug) =>
    `posts/${lang}/${slug}.md does not exist (it was already deleted).`,
  alreadyExists: (lang, slug) =>
    `A post with slug "${slug}" already exists in ${lang}.`,
});

export async function validateToken(
  config: AdminRepoConfig,
  token: string,
): Promise<TokenValidation> {
  const [repoResponse, userResponse] = await Promise.all([
    githubFetch(repoPath(config), token),
    githubFetch("/user", token),
  ]);
  const repo = (await repoResponse.json()) as RepoResponse;
  const user = (await userResponse.json()) as UserResponse;
  const expires =
    repoResponse.headers.get("github-authentication-token-expiration") ??
    userResponse.headers.get("github-authentication-token-expiration") ??
    undefined;

  return {
    token,
    user: user.login,
    expires: expires || undefined,
    canWrite: repo.permissions?.push === true,
  };
}

// `permissions.push` describes the user's role, not necessarily what the
// token is allowed to do. The only reliable capability check is a write call.
// This creates an unreferenced blob (no commit and no ref update); GitHub
// garbage-collects it later.
export async function verifyWriteAccess(
  config: AdminRepoConfig,
  token: string,
): Promise<WriteAccessResult> {
  try {
    await githubJson<GitObjectResponse>(
      `${repoPath(config)}/git/blobs`,
      token,
      {
        method: "POST",
        body: JSON.stringify({
          content: "opencode-admin-write-check",
          encoding: "utf-8",
        }),
      },
    );
    return { canWrite: true };
  } catch (reason) {
    if (
      reason instanceof GithubApiError &&
      (reason.status === 401 || reason.status === 403 || reason.status === 404)
    ) {
      return {
        canWrite: false,
        status: reason.status,
        message: reason.message,
      };
    }
    throw reason;
  }
}

export function listPosts(
  config: AdminRepoConfig,
  token: string,
  lang: PostLanguage,
  ref?: string,
): Promise<PostSummary[]> {
  return posts.list(config, token, lang, ref);
}

export function getPost(
  config: AdminRepoConfig,
  token: string,
  lang: PostLanguage,
  slug: string,
  ref?: string,
): Promise<PostFile> {
  return posts.get(config, token, lang, slug, ref);
}

export function savePost(
  config: AdminRepoConfig,
  token: string,
  input: SavePostInput,
): Promise<SavePostResult> {
  return posts.save(config, token, input);
}

export function createPost(
  config: AdminRepoConfig,
  token: string,
  input: CreatePostInput,
): Promise<CreatePostResult> {
  return posts.create(config, token, input);
}

export function deletePost(
  config: AdminRepoConfig,
  token: string,
  lang: PostLanguage,
  slug: string,
): Promise<DeletePostResult> {
  return posts.remove(config, token, lang, slug);
}

export async function listTagCatalog(
  config: AdminRepoConfig,
  token: string,
): Promise<TagCatalog> {
  const ref = await githubJson<GitRefResponse>(
    `${repoPath(config)}/git/ref/heads/${encodeURIComponent(config.branch)}`,
    token,
  );
  const headSha = ref.object.sha;

  const [en, es] = await Promise.all([
    listPosts(config, token, "en", headSha),
    listPosts(config, token, "es", headSha),
  ]);
  const posts = [...en, ...es];

  return { headSha, tags: summarizeTags(posts), posts };
}

/**
 * Rename or delete one tag in every post, as a single commit. Nothing is
 * written when the branch moved after the catalog was read, and files whose
 * tags do not change are left out of the tree.
 */
export async function commitTagChange(
  config: AdminRepoConfig,
  token: string,
  input: { headSha: string; change: TagChange },
): Promise<TagChangeResult> {
  const repo = repoPath(config);
  const branch = encodeURIComponent(config.branch);

  const ref = await githubJson<GitRefResponse>(
    `${repo}/git/ref/heads/${branch}`,
    token,
  );
  if (ref.object.sha !== input.headSha) throw new TagRefConflictError();

  const [en, es] = await Promise.all([
    listPosts(config, token, "en", input.headSha),
    listPosts(config, token, "es", input.headSha),
  ]);
  const affected = [...en, ...es].filter(
    (post) => transformTags(post.tags, input.change) !== post.tags,
  );

  if (affected.length === 0) return { commitSha: null, changed: [] };

  const files = await Promise.all(
    affected.map(async (post) => {
      const file = await getPost(
        config,
        token,
        post.lang,
        post.slug,
        input.headSha,
      );
      return {
        path: file.path,
        content: serializePost(
          {
            ...file.frontmatter,
            tags: transformTags(file.frontmatter.tags, input.change),
          },
          file.body,
          file.unknownFrontmatter,
        ),
      };
    }),
  );

  const head = await githubJson<GitCommitResponse>(
    `${repo}/git/commits/${input.headSha}`,
    token,
  );
  const tree = await githubJson<GitTreeResponse>(`${repo}/git/trees`, token, {
    method: "POST",
    body: JSON.stringify({
      base_tree: head.tree.sha,
      tree: files.map((file) => ({
        path: file.path,
        mode: "100644",
        type: "blob",
        content: file.content,
      })),
    }),
  });

  const message =
    input.change.type === "rename"
      ? `cms: rename tag ${input.change.from} to ${input.change.to}`
      : `cms: delete tag ${input.change.tag}`;
  const commit = await githubJson<GitObjectResponse>(
    `${repo}/git/commits`,
    token,
    {
      method: "POST",
      body: JSON.stringify({
        message,
        tree: tree.sha,
        parents: [input.headSha],
      }),
    },
  );

  try {
    await githubJson<GitRefResponse>(
      `${repo}/git/refs/heads/${branch}`,
      token,
      {
        method: "PATCH",
        body: JSON.stringify({ sha: commit.sha, force: false }),
      },
    );
  } catch (error) {
    // 422 means the ref moved between the pre-check and the PATCH.
    if (error instanceof GithubApiError && error.status === 422) {
      throw new TagRefConflictError();
    }
    throw error;
  }

  return {
    commitSha: commit.sha,
    changed: affected.map(({ lang, slug }) => ({ lang, slug })),
  };
}

// The Deploy workflow is the one that changes what a visitor sees; the admin
// indicator tracks it and ignores the parallel Quality checks run.
const DEPLOY_WORKFLOW_PATH = ".github/workflows/deploy.yml";

type WorkflowRunResponse = {
  workflow_runs?: {
    path?: string;
    head_sha?: string;
    status?: string;
    conclusion?: string | null;
    html_url?: string;
    created_at?: string;
    run_started_at?: string;
    updated_at?: string;
  }[];
};

/**
 * Latest run of the Deploy workflow for a commit. Requires the GitHub App to
 * have Actions: Read-only. Returns null when the run has not been created yet.
 */
export async function listDeployRuns(
  config: AdminRepoConfig,
  token: string,
  headSha: string,
): Promise<DeployRun | null> {
  const query = new URLSearchParams({ head_sha: headSha, per_page: "20" });
  const data = await githubJson<WorkflowRunResponse>(
    `${repoPath(config)}/actions/runs?${query.toString()}`,
    token,
  );
  const runs = (data.workflow_runs ?? [])
    .filter((run) => run.path === DEPLOY_WORKFLOW_PATH)
    .sort((a, b) => (a.created_at ?? "").localeCompare(b.created_at ?? ""));
  const latest = runs.at(-1);
  if (!latest) return null;

  return {
    status: (latest.status ?? "queued") as DeployRun["status"],
    conclusion: (latest.conclusion ?? null) as DeployRun["conclusion"],
    htmlUrl: latest.html_url ?? "",
    runStartedAt: latest.run_started_at ?? null,
    updatedAt: latest.updated_at ?? latest.created_at ?? "",
  };
}
