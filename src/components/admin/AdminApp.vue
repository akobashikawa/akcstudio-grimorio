<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue";
import type { Category } from "../../data/post-options";
import type {
  ProjectKind,
  ProjectStatus,
  ProjectTemplate,
} from "../../data/project-options";
import type { AdminRepoConfig } from "../../lib/admin-config";
import {
  clearLegacySession,
  fetchSession,
  forgetSignedIn,
  rememberSignedIn,
  signOut,
} from "../../lib/admin-auth-client";
import type { AdminSessionPayload } from "../../lib/admin-auth";
import {
  commitTagChange,
  deletePost,
  getPost,
  GithubApiError,
  isValidSlug,
  listDeployRuns,
  listPosts,
  listTagCatalog,
  TagRefConflictError,
  type CreatePostPrefill,
  type CreatePostResult,
  type DeployRun,
  type PostSummary,
  type TagCatalog,
} from "../../lib/github-content";
import {
  deleteProject,
  getProject,
  listProjects,
  type CreateProjectPrefill,
  type CreateProjectResult,
  type ProjectAdminSummary,
} from "../../lib/github-projects";
import { today, type PostLanguage } from "../../lib/frontmatter";
import type { TagChange } from "../../lib/tags";
import AdminNav from "./AdminNav.vue";
import LoginCard from "./LoginCard.vue";
import PostCreator from "./PostCreator.vue";
import PostEditor from "./PostEditor.vue";
import PostList from "./PostList.vue";
import ProjectCreator from "./ProjectCreator.vue";
import ProjectEditor from "./ProjectEditor.vue";
import ProjectList from "./ProjectList.vue";
import TagAdmin from "./TagAdmin.vue";

type AdminSection = "posts" | "projects" | "tags";
type AdminView = "list" | "edit" | "new";
type ProjectView = "list" | "edit" | "new";

const props = defineProps<{
  repo: AdminRepoConfig;
  categories: Category[];
  projectKinds: ProjectKind[];
  projectStatuses: ProjectStatus[];
  projectTemplates: ProjectTemplate[];
}>();

// The access token lives only in memory; localStorage holds the non-secret
// `grimorio.admin` flag, and the real session sits in the Worker's KV.
const session = ref<AdminSessionPayload | null>(null);
const loading = ref(true);
const loginError = ref("");
const posts = ref<PostSummary[]>([]);
const loadingPosts = ref(false);
const postsError = ref("");
const view = ref<AdminView>("list");
const selectedPost = ref<PostSummary | null>(null);
const createLang = ref<PostLanguage>("en");
const createPrefill = ref<CreatePostPrefill | null>(null);
const createNotice = ref("");
const listNotice = ref("");
const deleting = ref(false);
const section = ref<AdminSection>("posts");
const projects = ref<ProjectAdminSummary[]>([]);
const loadingProjects = ref(false);
const projectsError = ref("");
const projectsNotice = ref("");
const projectView = ref<ProjectView>("list");
const selectedProject = ref<ProjectAdminSummary | null>(null);
const projectCreateLang = ref<PostLanguage>("en");
const projectPrefill = ref<CreateProjectPrefill | null>(null);
const projectCreateNotice = ref("");
const projectCreateSource = ref<{ lang: PostLanguage; slug: string } | null>(
  null,
);
const deletingProject = ref(false);
const tagCatalog = ref<TagCatalog | null>(null);
const tagLoading = ref(false);
const tagApplying = ref(false);
const tagError = ref("");
const tagNotice = ref("");

type DeployStatus = {
  sha: string; // commit being deployed
  status: DeployRun["status"];
  conclusion: DeployRun["conclusion"];
  htmlUrl: string;
  startedAt: number; // epoch ms used by the elapsed counter
  error?: "forbidden" | "unavailable";
};

const deploy = ref<DeployStatus | null>(null);
const deployNow = ref(Date.now()); // ticks once per second for the counter
let deployPoll: ReturnType<typeof setInterval> | null = null;
let deployClock: ReturnType<typeof setInterval> | null = null;
let deployDeadline = 0;

function stopDeployTracking() {
  if (deployPoll !== null) clearInterval(deployPoll);
  if (deployClock !== null) clearInterval(deployClock);
  deployPoll = null;
  deployClock = null;
}

/** Follow the Deploy workflow run for a commit the admin just wrote. */
function trackDeploy(commitSha: string) {
  const current = session.value;
  if (!current || !commitSha) return;
  stopDeployTracking();
  deployDeadline = Date.now() + 15 * 60 * 1000;
  deploy.value = {
    sha: commitSha,
    status: "queued",
    conclusion: null,
    htmlUrl: "",
    startedAt: Date.now(),
  };
  deployNow.value = Date.now();

  const poll = async () => {
    const payload = session.value;
    const target = deploy.value;
    if (!payload || !target || Date.now() > deployDeadline) {
      stopDeployTracking();
      return;
    }
    deployNow.value = Date.now();
    try {
      const run = await listDeployRuns(props.repo, payload.token, target.sha);
      if (deploy.value?.sha !== target.sha) return; // superseded by a new save
      if (run) {
        deploy.value = {
          ...target,
          status: run.status,
          conclusion: run.conclusion,
          htmlUrl: run.htmlUrl,
          startedAt: run.runStartedAt
            ? Date.parse(run.runStartedAt)
            : target.startedAt,
        };
        if (run.status === "completed") stopDeployTracking();
        return;
      }
      if (Date.now() > target.startedAt + 2 * 60 * 1000) {
        deploy.value = { ...target, error: "unavailable" };
        stopDeployTracking();
      }
    } catch (reason) {
      stopDeployTracking();
      if (
        deploy.value?.sha === target.sha &&
        reason instanceof GithubApiError &&
        reason.status === 403
      ) {
        deploy.value = { ...target, error: "forbidden" };
      }
      // 401 or network failures stop the tracking silently.
    }
  };

  void poll();
  deployPoll = setInterval(poll, 10_000);
  deployClock = setInterval(() => (deployNow.value = Date.now()), 1000);
}
const fallbackCategory: Category = props.categories.includes(
  "notes" as Category,
)
  ? "notes"
  : (props.categories[0] ?? "notes");

const workflowUrl = `https://github.com/${props.repo.owner}/${props.repo.repo}/actions/workflows/deploy.yml`;

function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const seconds = String(total % 60).padStart(2, "0");
  const minutes = Math.floor(total / 60);
  return `${minutes}:${seconds}`;
}

const deployLabel = computed(() => {
  const status = deploy.value;
  if (!status) return "";
  if (status.error === "forbidden") {
    return "Deploy status unavailable. Add Actions: Read-only to the GitHub App.";
  }
  if (status.error === "unavailable") return "Deploy not started yet";
  const elapsed = formatElapsed(
    Math.max(0, deployNow.value - status.startedAt),
  );
  if (status.status === "completed") {
    if (status.conclusion === "success") return `Live · ${elapsed}`;
    if (status.conclusion === "failure") return `Deploy failed · ${elapsed}`;
    return `Deploy ${status.conclusion ?? "finished"} · ${elapsed}`;
  }
  if (
    status.status === "in_progress" ||
    status.status === "waiting" ||
    status.status === "pending" ||
    status.status === "requested"
  ) {
    return `Deploying… ${elapsed}`;
  }
  return "Deploy queued";
});

const deployClass = computed(() => {
  const status = deploy.value;
  if (!status) return "";
  if (status.error) return "is-stalled";
  if (status.status === "completed" && status.conclusion === "success")
    return "is-live";
  if (status.status === "completed") return "is-failed";
  if (status.status === "queued") return "is-queued";
  return "is-running";
});

onMounted(async () => {
  clearLegacySession();
  try {
    const payload = await fetchSession();
    if (!payload) {
      return; // Unauthenticated: the login card shows below.
    }
    if (!payload.canWrite) {
      loginError.value = `GitHub did not grant write access to ${props.repo.owner}/${props.repo.repo}. Check that the app is installed on the repository and that you have write access.`;
      return;
    }
    session.value = payload;
    rememberSignedIn();
    await Promise.all([loadPosts(), loadProjects()]);
    await openFromQuery();
  } catch (reason) {
    loginError.value =
      reason instanceof Error
        ? reason.message
        : "Could not load the admin session.";
  } finally {
    loading.value = false;
  }
});

onUnmounted(stopDeployTracking);

async function loadPosts() {
  const current = session.value;
  if (!current) return;

  loadingPosts.value = true;
  postsError.value = "";
  try {
    const [en, es] = await Promise.all([
      listPosts(props.repo, current.token, "en"),
      listPosts(props.repo, current.token, "es"),
    ]);
    posts.value = [...en, ...es].sort(
      (a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title),
    );
  } catch (reason) {
    if (reason instanceof GithubApiError && reason.status === 401) {
      onUnauthorized();
    } else if (reason instanceof GithubApiError && reason.status === 403) {
      postsError.value = `GitHub denied access: ${reason.message}. Check that the GitHub App is installed on ${props.repo.owner}/${props.repo.repo} with Contents: Read and write.`;
    } else {
      postsError.value =
        reason instanceof Error ? reason.message : "Could not load posts.";
    }
  } finally {
    loadingPosts.value = false;
  }
}

async function loadProjects() {
  const current = session.value;
  if (!current) return;

  loadingProjects.value = true;
  projectsError.value = "";
  try {
    const [en, es] = await Promise.all([
      listProjects(props.repo, current.token, "en"),
      listProjects(props.repo, current.token, "es"),
    ]);
    projects.value = [...en, ...es].sort(compareProjects);
  } catch (reason) {
    if (reason instanceof GithubApiError && reason.status === 401) {
      onUnauthorized();
    } else if (reason instanceof GithubApiError && reason.status === 403) {
      projectsError.value = `GitHub denied access: ${reason.message}. Check that the GitHub App is installed on ${props.repo.owner}/${props.repo.repo} with Contents: Read and write.`;
    } else {
      projectsError.value =
        reason instanceof Error ? reason.message : "Could not load projects.";
    }
  } finally {
    loadingProjects.value = false;
  }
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

async function loadTags() {
  const current = session.value;
  if (!current) return;

  tagLoading.value = true;
  tagError.value = "";
  try {
    tagCatalog.value = await listTagCatalog(props.repo, current.token);
  } catch (reason) {
    if (reason instanceof GithubApiError && reason.status === 401) {
      onUnauthorized();
    } else if (reason instanceof GithubApiError && reason.status === 403) {
      tagError.value = `GitHub denied access: ${reason.message}. Check that the GitHub App is installed on ${props.repo.owner}/${props.repo.repo} with Contents: Read and write.`;
    } else {
      tagError.value =
        reason instanceof Error ? reason.message : "Could not load tags.";
    }
  } finally {
    tagLoading.value = false;
  }
}

function describeTagChange(change: TagChange, count: number): string {
  const posts = count === 1 ? "post" : "posts";
  return change.type === "rename"
    ? `Renamed "${change.from}" to "${change.to}" in ${count} ${posts}.`
    : `Deleted "${change.tag}" from ${count} ${posts}.`;
}

async function applyTagChange(change: TagChange) {
  const current = session.value;
  const catalog = tagCatalog.value;
  if (!current || !catalog || tagApplying.value) return;

  tagApplying.value = true;
  tagError.value = "";
  tagNotice.value = "";
  try {
    const result = await commitTagChange(props.repo, current.token, {
      headSha: catalog.headSha,
      change,
    });
    if (!result.commitSha) return;
    tagNotice.value = describeTagChange(change, result.changed.length);
    trackDeploy(result.commitSha);
    await loadTags();
  } catch (reason) {
    if (reason instanceof TagRefConflictError) {
      tagError.value =
        "The repository changed while preparing this change. Nothing was published. Refresh the tags and try again.";
    } else if (reason instanceof GithubApiError && reason.status === 401) {
      onUnauthorized();
    } else if (reason instanceof GithubApiError && reason.status === 403) {
      tagError.value = `GitHub denied access: ${reason.message}. Check that the GitHub App is installed on ${props.repo.owner}/${props.repo.repo} with Contents: Read and write.`;
    } else {
      tagError.value =
        reason instanceof Error ? reason.message : "Could not change tags.";
    }
  } finally {
    tagApplying.value = false;
  }
}

function logout() {
  forgetSignedIn();
  stopDeployTracking();
  deploy.value = null;
  session.value = null;
  posts.value = [];
  postsError.value = "";
  listNotice.value = "";
  createNotice.value = "";
  createPrefill.value = null;
  projects.value = [];
  projectsError.value = "";
  projectsNotice.value = "";
  projectPrefill.value = null;
  projectCreateNotice.value = "";
  projectCreateSource.value = null;
  deletingProject.value = false;
  tagCatalog.value = null;
  tagError.value = "";
  tagNotice.value = "";
  tagApplying.value = false;
  section.value = "posts";
  view.value = "list";
  projectView.value = "list";
  selectedPost.value = null;
  selectedProject.value = null;
  loginError.value = "";
  void signOut().catch(() => {
    // The local state is already cleared; the server session expires on its own.
  });
  updateQuery();
}

function editPost(post: PostSummary) {
  section.value = "posts";
  listNotice.value = "";
  selectedPost.value = post;
  view.value = "edit";
  updateQuery();
}

function startCreate(lang: PostLanguage = "en") {
  section.value = "posts";
  listNotice.value = "";
  createNotice.value = "";
  createPrefill.value = null;
  createLang.value = lang;
  selectedPost.value = null;
  view.value = "new";
  updateQuery();
}

function navigate(next: AdminSection) {
  if (next === "tags") {
    openTags();
    return;
  }
  if (next === "projects") {
    openProjects();
    return;
  }
  backToList();
}

function openProjects() {
  section.value = "projects";
  projectView.value = "list";
  selectedProject.value = null;
  projectsNotice.value = "";
  projectCreateNotice.value = "";
  projectPrefill.value = null;
  projectCreateSource.value = null;
  updateQuery();
  void loadProjects();
}

function openTags() {
  section.value = "tags";
  listNotice.value = "";
  createNotice.value = "";
  createPrefill.value = null;
  selectedPost.value = null;
  tagError.value = "";
  tagNotice.value = "";
  updateQuery();
  void loadTags();
}

function backToList() {
  section.value = "posts";
  listNotice.value = "";
  createNotice.value = "";
  createPrefill.value = null;
  tagError.value = "";
  tagNotice.value = "";
  view.value = "list";
  selectedPost.value = null;
  updateQuery();
}

function backToProjects() {
  section.value = "projects";
  projectView.value = "list";
  selectedProject.value = null;
  projectsNotice.value = "";
  projectCreateNotice.value = "";
  projectPrefill.value = null;
  projectCreateSource.value = null;
  updateQuery();
}

function editProject(project: ProjectAdminSummary) {
  section.value = "projects";
  projectView.value = "edit";
  selectedProject.value = project;
  projectsNotice.value = "";
  updateQuery();
}

function startCreateProject(lang: PostLanguage = "en") {
  section.value = "projects";
  projectView.value = "new";
  projectCreateLang.value = lang;
  selectedProject.value = null;
  projectPrefill.value = null;
  projectCreateNotice.value = "";
  projectCreateSource.value = null;
  updateQuery();
}

async function translateProject(project: ProjectAdminSummary) {
  const current = session.value;
  if (!current) return;

  const lang: PostLanguage = project.lang === "es" ? "en" : "es";
  section.value = "projects";
  selectedProject.value = null;
  projectPrefill.value = null;
  projectCreateNotice.value = "";
  projectCreateSource.value = { lang: project.lang, slug: project.slug };

  try {
    const source = await getProject(
      props.repo,
      current.token,
      project.lang,
      project.slug,
    );
    projectPrefill.value = {
      lang,
      slug: project.slug,
      title: source.frontmatter.title,
      description: source.frontmatter.description,
      date: source.frontmatter.date,
      kind: source.frontmatter.kind,
      status: source.frontmatter.status,
      template: source.frontmatter.template,
      url: source.frontmatter.url,
      repo: source.frontmatter.repo,
      icon: source.frontmatter.icon,
      tech: source.frontmatter.tech,
      tags: source.frontmatter.tags,
      featured: source.frontmatter.featured,
      body: source.body,
    };
  } catch (reason) {
    if (reason instanceof GithubApiError && reason.status === 401) {
      onUnauthorized();
      return;
    }
    projectCreateNotice.value =
      "Could not load the original project. Fill in the fields manually.";
  }

  projectCreateLang.value = lang;
  projectView.value = "new";
  updateQuery();
}

function onProjectSaved(updated: ProjectAdminSummary, commitSha: string) {
  selectedProject.value = updated;
  projects.value = projects.value
    .map((project) =>
      project.lang === updated.lang && project.slug === updated.slug
        ? updated
        : project,
    )
    .sort(compareProjects);
  trackDeploy(commitSha);
}

async function removeProject(project: ProjectAdminSummary) {
  const current = session.value;
  if (!current || deletingProject.value) return;
  deletingProject.value = true;
  projectsError.value = "";
  try {
    const result = await deleteProject(
      props.repo,
      current.token,
      project.lang,
      project.slug,
    );
    projects.value = projects.value.filter(
      (candidate) =>
        candidate.lang !== project.lang || candidate.slug !== project.slug,
    );
    projectsNotice.value = `Deleted projects/${project.lang}/${project.slug}.md.`;
    projectView.value = "list";
    selectedProject.value = null;
    updateQuery();
    trackDeploy(result.commitSha);
  } catch (reason) {
    if (reason instanceof GithubApiError && reason.status === 401) {
      onUnauthorized();
      return;
    }
    if (reason instanceof GithubApiError && reason.status === 404) {
      // Already gone (deleted elsewhere): treat it as a success.
      projects.value = projects.value.filter(
        (candidate) =>
          candidate.lang !== project.lang || candidate.slug !== project.slug,
      );
      projectsNotice.value = `projects/${project.lang}/${project.slug}.md was already deleted.`;
      projectView.value = "list";
      selectedProject.value = null;
      updateQuery();
      return;
    }
    projectsError.value =
      reason instanceof Error
        ? reason.message
        : "Could not delete the project.";
  } finally {
    deletingProject.value = false;
  }
}

async function onProjectCreated(result: CreateProjectResult) {
  await loadProjects();
  section.value = "projects";
  projectView.value = "list";
  selectedProject.value = null;
  projectCreateNotice.value = "";
  projectPrefill.value = null;
  projectCreateSource.value = null;
  projectsNotice.value = `Created projects/${result.lang}/${result.slug}.md.`;
  updateQuery();
  trackDeploy(result.commitSha);
}

function onPostSaved(updated: PostSummary, commitSha: string) {
  selectedPost.value = updated;
  posts.value = posts.value.map((post) =>
    post.lang === updated.lang && post.slug === updated.slug ? updated : post,
  );
  trackDeploy(commitSha);
}

async function removePost(post: PostSummary) {
  const current = session.value;
  if (!current || deleting.value) return;
  deleting.value = true;
  postsError.value = "";
  try {
    const result = await deletePost(
      props.repo,
      current.token,
      post.lang,
      post.slug,
    );
    posts.value = posts.value.filter(
      (candidate) =>
        candidate.lang !== post.lang || candidate.slug !== post.slug,
    );
    listNotice.value = `Deleted posts/${post.lang}/${post.slug}.md.`;
    view.value = "list";
    selectedPost.value = null;
    createPrefill.value = null;
    updateQuery();
    trackDeploy(result.commitSha);
  } catch (reason) {
    if (reason instanceof GithubApiError && reason.status === 401) {
      onUnauthorized();
      return;
    }
    if (reason instanceof GithubApiError && reason.status === 404) {
      // Already gone (deleted elsewhere): treat it as a success.
      posts.value = posts.value.filter(
        (candidate) =>
          candidate.lang !== post.lang || candidate.slug !== post.slug,
      );
      listNotice.value = `posts/${post.lang}/${post.slug}.md was already deleted.`;
      view.value = "list";
      selectedPost.value = null;
      createPrefill.value = null;
      updateQuery();
      return;
    }
    postsError.value =
      reason instanceof Error ? reason.message : "Could not delete the post.";
  } finally {
    deleting.value = false;
  }
}

async function onPostCreated(result: CreatePostResult) {
  await loadPosts();
  view.value = "list";
  selectedPost.value = null;
  createNotice.value = "";
  createPrefill.value = null;
  listNotice.value = `Created posts/${result.lang}/${result.slug}.md.`;
  updateQuery();
  trackDeploy(result.commitSha);
}

function onUnauthorized() {
  forgetSignedIn();
  session.value = null;
  posts.value = [];
  postsError.value = "";
  listNotice.value = "";
  createNotice.value = "";
  createPrefill.value = null;
  projects.value = [];
  projectsError.value = "";
  projectsNotice.value = "";
  projectPrefill.value = null;
  projectCreateNotice.value = "";
  projectCreateSource.value = null;
  deletingProject.value = false;
  tagCatalog.value = null;
  tagError.value = "";
  tagNotice.value = "";
  tagApplying.value = false;
  section.value = "posts";
  view.value = "list";
  projectView.value = "list";
  selectedPost.value = null;
  selectedProject.value = null;
  loginError.value = "Your GitHub session expired. Connect again.";
  updateQuery();
}

function updateQuery() {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  for (const key of ["view", "lang", "slug", "new", "fromLang", "fromSlug"]) {
    url.searchParams.delete(key);
  }

  if (section.value === "tags") {
    url.searchParams.set("view", "tags");
  } else if (section.value === "projects") {
    if (projectView.value === "edit" && selectedProject.value) {
      url.searchParams.set("view", "project");
      url.searchParams.set("lang", selectedProject.value.lang);
      url.searchParams.set("slug", selectedProject.value.slug);
    } else if (projectView.value === "new") {
      url.searchParams.set("view", "project-new");
      url.searchParams.set("lang", projectCreateLang.value);
      if (projectCreateSource.value) {
        url.searchParams.set("fromLang", projectCreateSource.value.lang);
        url.searchParams.set("fromSlug", projectCreateSource.value.slug);
      }
    } else {
      url.searchParams.set("view", "projects");
    }
  } else if (view.value === "edit" && selectedPost.value) {
    url.searchParams.set("view", "post");
    url.searchParams.set("lang", selectedPost.value.lang);
    url.searchParams.set("slug", selectedPost.value.slug);
  } else if (view.value === "new") {
    url.searchParams.set("new", "1");
    url.searchParams.set("lang", createLang.value);
  }

  window.history.replaceState(null, "", url.href);
}

async function openFromQuery() {
  if (typeof window === "undefined") return;
  const params = new URLSearchParams(window.location.search);
  const sectionParam = params.get("view");

  if (sectionParam === "projects") {
    openProjects();
    return;
  }

  if (sectionParam === "tags") {
    openTags();
    return;
  }

  if (sectionParam === "project") {
    const lang = params.get("lang");
    const slug = params.get("slug");
    if ((lang !== "en" && lang !== "es") || !slug) {
      openProjects();
      return;
    }
    section.value = "projects";
    if (projects.value.length === 0) await loadProjects();
    const project = projects.value.find(
      (candidate) => candidate.lang === lang && candidate.slug === slug,
    );
    if (!project) {
      projectView.value = "list";
      selectedProject.value = null;
      updateQuery();
      return;
    }
    projectView.value = "edit";
    selectedProject.value = project;
    return;
  }

  if (sectionParam === "project-new") {
    await openProjectCreateFromQuery(params);
    return;
  }

  if (params.get("new") === "1") {
    await openCreateFromQuery(params);
    return;
  }

  const lang = params.get("lang");
  const slug = params.get("slug");
  if (!lang || !slug) return;
  if (lang !== "en" && lang !== "es") {
    updateQuery();
    return;
  }
  const post = posts.value.find(
    (candidate) => candidate.lang === lang && candidate.slug === slug,
  );
  if (!post) {
    updateQuery();
    return;
  }
  section.value = "posts";
  selectedPost.value = post;
  view.value = "edit";
}

async function openCreateFromQuery(params: URLSearchParams) {
  const lang = params.get("lang");
  if (lang !== "en" && lang !== "es") {
    updateQuery();
    return;
  }

  const fromLang = params.get("fromLang");
  const fromSlug = params.get("fromSlug");
  let prefill: CreatePostPrefill | null = null;
  let notice = "";

  if (
    (fromLang === "en" || fromLang === "es") &&
    fromLang !== lang &&
    fromSlug &&
    isValidSlug(fromSlug)
  ) {
    const current = session.value;
    if (!current) return;
    try {
      const source = await getPost(
        props.repo,
        current.token,
        fromLang,
        fromSlug,
      );
      prefill = {
        lang,
        slug: fromSlug,
        title: source.frontmatter.title,
        description: source.frontmatter.description,
        date: source.frontmatter.date,
        category: source.frontmatter.category,
        project: source.frontmatter.project,
        tags: source.frontmatter.tags,
        featured: source.frontmatter.featured,
        body: source.body,
      };
    } catch (reason) {
      if (reason instanceof GithubApiError && reason.status === 401) {
        onUnauthorized();
        return;
      }
      prefill = {
        lang,
        slug: fromSlug,
        title: "",
        description: "",
        date: today(),
        category: fallbackCategory,
        tags: [],
        featured: false,
        body: "",
      };
      notice = "Could not load the original post. Fill in the fields manually.";
    }
  }

  section.value = "posts";
  createLang.value = lang;
  createPrefill.value = prefill;
  createNotice.value = notice;
  listNotice.value = "";
  selectedPost.value = null;
  view.value = "new";
}

async function openProjectCreateFromQuery(params: URLSearchParams) {
  const lang = params.get("lang");
  if (lang !== "en" && lang !== "es") {
    openProjects();
    return;
  }

  const fromLang = params.get("fromLang");
  const fromSlug = params.get("fromSlug");
  let prefill: CreateProjectPrefill | null = null;
  let notice = "";

  if (
    (fromLang === "en" || fromLang === "es") &&
    fromLang !== lang &&
    fromSlug &&
    isValidSlug(fromSlug)
  ) {
    const current = session.value;
    if (!current) return;
    try {
      const source = await getProject(
        props.repo,
        current.token,
        fromLang,
        fromSlug,
      );
      prefill = {
        lang,
        slug: fromSlug,
        title: source.frontmatter.title,
        description: source.frontmatter.description,
        date: source.frontmatter.date,
        kind: source.frontmatter.kind,
        status: source.frontmatter.status,
        template: source.frontmatter.template,
        url: source.frontmatter.url,
        repo: source.frontmatter.repo,
        icon: source.frontmatter.icon,
        tech: source.frontmatter.tech,
        tags: source.frontmatter.tags,
        featured: source.frontmatter.featured,
        body: source.body,
      };
    } catch (reason) {
      if (reason instanceof GithubApiError && reason.status === 401) {
        onUnauthorized();
        return;
      }
      notice =
        "Could not load the original project. Fill in the fields manually.";
    }
  }

  section.value = "projects";
  projectView.value = "new";
  projectCreateLang.value = lang;
  projectPrefill.value = prefill;
  projectCreateNotice.value = notice;
  projectCreateSource.value = prefill
    ? { lang: fromLang as PostLanguage, slug: fromSlug as string }
    : null;
  selectedProject.value = null;
  projectsNotice.value = "";
}

function formatExpiration(expiresAt: number): string {
  const date = new Date(expiresAt);
  if (Number.isNaN(date.valueOf())) return "";
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(date);
}
</script>

<template>
  <div class="admin-app">
    <header class="admin-header">
      <div>
        <p class="admin-eyebrow">Admin</p>
        <h1>Content editor</h1>
      </div>
      <div v-if="session" class="admin-account">
        <span class="admin-user">@{{ session.login }}</span>
        <span class="admin-expiry">
          Session expires {{ formatExpiration(session.expiresAt) }}
        </span>
        <button class="btn secondary" type="button" @click="logout">
          Log out
        </button>
      </div>
    </header>

    <div
      v-if="session && deploy"
      class="admin-deploy"
      :class="deployClass"
      role="status"
    >
      <span class="icon-[lucide--rocket]" aria-hidden="true"></span>
      <span class="admin-deploy-label">{{ deployLabel }}</span>
      <a
        v-if="
          deploy.error !== 'forbidden' &&
          (deploy.htmlUrl || deploy.error === 'unavailable')
        "
        class="admin-deploy-link"
        :href="deploy.htmlUrl || workflowUrl"
        target="_blank"
        rel="noreferrer"
      >
        View run<span class="icon-[lucide--arrow-up-right]"></span>
      </a>
    </div>

    <p v-if="loading" class="admin-hint">Checking session...</p>
    <LoginCard v-else-if="!session" :repo="repo" :initial-error="loginError" />
    <template v-else>
      <AdminNav :section="section" @navigate="navigate" />

      <template v-if="section === 'posts'">
        <template v-if="view === 'list'">
          <p v-if="listNotice" class="admin-success" role="status">
            {{ listNotice }}
          </p>
          <PostList
            :posts="posts"
            :loading="loadingPosts"
            :deleting="deleting"
            :error="postsError"
            :projects="projects"
            @edit="editPost"
            @create="startCreate"
            @refresh="loadPosts"
            @delete="removePost"
            @edit-project="editProject"
          />
        </template>
        <PostEditor
          v-else-if="view === 'edit' && selectedPost"
          :key="`${selectedPost.lang}/${selectedPost.slug}`"
          :repo="repo"
          :token="session.token"
          :post="selectedPost"
          :categories="categories"
          :projects="projects"
          :projects-loading="loadingProjects"
          :projects-error="projectsError"
          :deleting="deleting"
          @saved="onPostSaved"
          @back="backToList"
          @unauthorized="onUnauthorized"
          @delete="removePost"
        />
        <template v-else-if="view === 'new'">
          <p v-if="createNotice" class="admin-error" role="alert">
            {{ createNotice }}
          </p>
          <PostCreator
            :repo="repo"
            :token="session.token"
            :categories="categories"
            :projects="projects"
            :projects-loading="loadingProjects"
            :projects-error="projectsError"
            :initial-lang="createLang"
            :prefill="createPrefill ?? undefined"
            @created="onPostCreated"
            @back="backToList"
            @unauthorized="onUnauthorized"
          />
        </template>
        <section v-else class="admin-view">
          <button class="btn secondary" type="button" @click="backToList">
            ← Back to posts
          </button>
          <p>Choose a post from the list.</p>
        </section>
      </template>

      <template v-else-if="section === 'projects'">
        <p v-if="projectsNotice" class="admin-success" role="status">
          {{ projectsNotice }}
        </p>
        <ProjectList
          v-if="projectView === 'list'"
          :projects="projects"
          :loading="loadingProjects"
          :deleting="deletingProject"
          :error="projectsError"
          :posts="posts"
          @edit="editProject"
          @edit-post="editPost"
          @create="startCreateProject"
          @translate="translateProject"
          @refresh="loadProjects"
          @delete="removeProject"
        />
        <ProjectEditor
          v-else-if="projectView === 'edit' && selectedProject"
          :key="`project-${selectedProject.lang}/${selectedProject.slug}`"
          :repo="repo"
          :token="session.token"
          :project="selectedProject"
          :kinds="projectKinds"
          :statuses="projectStatuses"
          :templates="projectTemplates"
          :deleting="deletingProject"
          @saved="onProjectSaved"
          @back="backToProjects"
          @unauthorized="onUnauthorized"
          @delete="removeProject"
        />
        <template v-else-if="projectView === 'new'">
          <p v-if="projectCreateNotice" class="admin-error" role="alert">
            {{ projectCreateNotice }}
          </p>
          <ProjectCreator
            :repo="repo"
            :token="session.token"
            :kinds="projectKinds"
            :statuses="projectStatuses"
            :templates="projectTemplates"
            :initial-lang="projectCreateLang"
            :prefill="projectPrefill ?? undefined"
            @created="onProjectCreated"
            @back="backToProjects"
            @unauthorized="onUnauthorized"
          />
        </template>
        <section v-else class="admin-view">
          <button class="btn secondary" type="button" @click="backToProjects">
            ← Back to projects
          </button>
          <p>Choose a project from the list.</p>
        </section>
      </template>

      <TagAdmin
        v-else
        :catalog="tagCatalog"
        :loading="tagLoading"
        :applying="tagApplying"
        :error="tagError"
        :notice="tagNotice"
        @back="backToList"
        @refresh="loadTags"
        @change="applyTagChange"
      />
    </template>
  </div>
</template>

<style scoped>
.admin-app {
  display: grid;
  gap: 24px;
}
.admin-header {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
}
.admin-eyebrow {
  margin: 0 0 6px;
  color: var(--accent);
  font-size: 12px;
  font-weight: 500;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.admin-header h1 {
  margin: 0;
  font-size: 30px;
  font-weight: 600;
  line-height: 1.2;
}
.admin-account {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  font-size: 13px;
}
.admin-user {
  color: var(--text);
  font-weight: 500;
}
.admin-expiry {
  color: var(--muted);
}
.admin-account .btn {
  font-size: 13px;
  padding: 5px 11px;
}
.admin-deploy {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin: 0;
  padding: 9px 14px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--surface);
  color: var(--muted);
  font-size: 13px;
}
.admin-deploy.is-queued {
  color: var(--muted);
}
.admin-deploy.is-running {
  border-color: var(--accent);
  background: var(--accent-soft);
  color: var(--accent);
}
.admin-deploy.is-live {
  border-color: #b7dcc4;
  background: #eef8f1;
  color: #22633a;
}
:global(.dark) .admin-deploy.is-live {
  border-color: #315640;
  background: #1d2c23;
  color: #91d3a7;
}
.admin-deploy.is-failed {
  border-color: #e7b4ae;
  background: #fdf2f1;
  color: #b42318;
}
:global(.dark) .admin-deploy.is-failed {
  border-color: #623b37;
  background: #2c211f;
  color: #ff9b8f;
}
.admin-deploy.is-stalled {
  border-style: dashed;
}
.admin-deploy-label {
  flex: 1;
  min-width: 0;
}
.admin-deploy-link {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: inherit;
  font-weight: 500;
}
.admin-hint {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
}
.admin-success {
  margin: 0;
  padding: 12px 14px;
  border: 1px solid #b7dcc4;
  border-radius: var(--radius);
  background: #eef8f1;
  color: #22633a;
  font-size: 14px;
}
:global(.dark) .admin-success {
  border-color: #315640;
  background: #1d2c23;
  color: #91d3a7;
}
.admin-error {
  margin: 0;
  padding: 14px 16px;
  border: 1px solid #e7b4ae;
  border-radius: var(--radius);
  background: #fdf2f1;
  color: #b42318;
  font-size: 14px;
}
:global(.dark) .admin-error {
  border-color: #623b37;
  background: #2c211f;
  color: #ff9b8f;
}
.admin-view {
  display: grid;
  gap: 16px;
  justify-items: start;
  padding: 18px 20px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--surface);
  color: var(--muted);
  font-size: 14px;
}
.admin-view p {
  margin: 0;
}
.admin-view .btn {
  font-size: 13px;
  padding: 5px 11px;
}
</style>
