<script setup lang="ts">
import { computed, nextTick, ref } from "vue";
import { localizePath } from "../../i18n";
import {
  projectKinds,
  projectStatuses,
  type ProjectKind,
  type ProjectStatus,
} from "../../data/project-options";
import type { PostSummary } from "../../lib/github-content";
import type { PostLanguage } from "../../lib/frontmatter";
import type { ProjectAdminSummary } from "../../lib/github-projects";

type LanguageFilter = "all" | PostLanguage;
type KindFilter = "all" | ProjectKind;
type StatusFilter = "all" | ProjectStatus;

const props = defineProps<{
  projects: ProjectAdminSummary[];
  loading: boolean;
  deleting?: boolean;
  error?: string;
  posts: PostSummary[];
}>();

const emit = defineEmits<{
  edit: [project: ProjectAdminSummary];
  create: [lang: PostLanguage];
  translate: [project: ProjectAdminSummary];
  refresh: [];
  delete: [project: ProjectAdminSummary];
  editPost: [post: PostSummary];
}>();

const query = ref("");
const language = ref<LanguageFilter>("all");
const kind = ref<KindFilter>("all");
const status = ref<StatusFilter>("all");
const pendingDelete = ref<string | null>(null);
const confirmButton = ref<HTMLButtonElement | null>(null);

function setConfirmButton(el: unknown) {
  if (el instanceof HTMLButtonElement) confirmButton.value = el;
}

const languageOptions: { value: LanguageFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "en", label: "English" },
  { value: "es", label: "Spanish" },
];

const kinds = [...projectKinds];
const statuses = [...projectStatuses];

const counts = computed(() => ({
  all: props.projects.length,
  en: props.projects.filter((project) => project.lang === "en").length,
  es: props.projects.filter((project) => project.lang === "es").length,
}));

const filtered = computed(() => {
  const needle = query.value.trim().toLowerCase();
  return props.projects.filter((project) => {
    if (language.value !== "all" && project.lang !== language.value) {
      return false;
    }
    if (kind.value !== "all" && project.kind !== kind.value) return false;
    if (status.value !== "all" && project.status !== status.value) return false;
    if (!needle) return true;
    const haystack = [
      project.title,
      project.slug,
      ...project.tech,
      ...project.tags,
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(needle);
  });
});

const emptyMessage = computed(() =>
  props.projects.length === 0
    ? "No projects found in the repository."
    : "No projects match the current filters.",
);

function startCreate() {
  emit("create", language.value === "all" ? "en" : language.value);
}

const otherLanguage = (lang: PostLanguage): PostLanguage =>
  lang === "es" ? "en" : "es";
const languageName = (lang: PostLanguage) =>
  lang === "es" ? "Spanish" : "English";
const canTranslate = (project: ProjectAdminSummary) =>
  !props.projects.some(
    (candidate) =>
      candidate.lang === otherLanguage(project.lang) &&
      candidate.slug === project.slug,
  );

const projectsPath = (lang: PostLanguage) => localizePath(lang, "/projects/");
const postsPath = (lang: PostLanguage) => localizePath(lang, "/posts/");
const projectHref = (project: ProjectAdminSummary) =>
  `${projectsPath(project.lang)}${project.slug}/`;
const tagHref = (project: ProjectAdminSummary, tag: string) =>
  `${postsPath(project.lang)}?tag=${encodeURIComponent(tag)}`;

const deleteKey = (project: ProjectAdminSummary) =>
  `${project.lang}/${project.slug}`;
const relatedPosts = (project: ProjectAdminSummary) =>
  props.posts.filter(
    (post) => post.lang === project.lang && post.project === project.slug,
  );
const postHref = (post: PostSummary) => `${postsPath(post.lang)}${post.slug}/`;
const postEditHref = (post: PostSummary) =>
  `/admin/?view=post&lang=${encodeURIComponent(post.lang)}&slug=${encodeURIComponent(post.slug)}`;

async function askDelete(project: ProjectAdminSummary) {
  pendingDelete.value = deleteKey(project);
  await nextTick();
  confirmButton.value?.focus();
}

function cancelDelete() {
  pendingDelete.value = null;
}

function confirmDelete(project: ProjectAdminSummary) {
  if (pendingDelete.value !== deleteKey(project)) return;
  pendingDelete.value = null;
  emit("delete", project);
}
</script>

<template>
  <section class="admin-projects" aria-labelledby="admin-projects-title">
    <div class="admin-projects-toolbar">
      <div>
        <h2 id="admin-projects-title">Projects</h2>
        <p class="admin-projects-count">
          {{ projects.length }}
          {{ projects.length === 1 ? "project" : "projects" }}
        </p>
      </div>
      <div class="admin-projects-actions">
        <button
          class="btn secondary"
          type="button"
          :disabled="loading"
          @click="emit('refresh')"
        >
          Refresh
        </button>
        <button class="btn" type="button" @click="startCreate">
          New project
        </button>
      </div>
    </div>

    <div class="admin-projects-controls">
      <div
        class="admin-filters"
        role="group"
        aria-label="Filter projects by language"
      >
        <button
          v-for="option in languageOptions"
          :key="option.value"
          class="admin-filter"
          :class="{ active: language === option.value }"
          type="button"
          :aria-pressed="language === option.value"
          @click="language = option.value"
        >
          {{ option.label }}
          <span aria-hidden="true">{{ counts[option.value] }}</span>
        </button>
      </div>

      <div class="admin-project-selects">
        <label class="admin-compact-field">
          <span>Kind</span>
          <select v-model="kind">
            <option value="all">All</option>
            <option v-for="item in kinds" :key="item" :value="item">
              {{ item }}
            </option>
          </select>
        </label>
        <label class="admin-compact-field">
          <span>Status</span>
          <select v-model="status">
            <option value="all">All</option>
            <option v-for="item in statuses" :key="item" :value="item">
              {{ item }}
            </option>
          </select>
        </label>
        <label class="admin-search">
          <span>Search projects</span>
          <input
            v-model="query"
            type="search"
            placeholder="Title, slug, tech or tag"
            autocomplete="off"
            spellcheck="false"
          />
        </label>
      </div>
    </div>

    <p v-if="loading" class="admin-hint">Loading projects...</p>
    <p v-else-if="error" class="admin-error" role="alert">{{ error }}</p>
    <p v-else-if="filtered.length === 0" class="admin-empty">
      {{ emptyMessage }}
    </p>
    <ul v-else class="admin-project-list">
      <li v-for="project in filtered" :key="`${project.lang}/${project.slug}`">
        <div class="admin-project-item">
          <div class="admin-project-row">
            <div class="admin-project-main">
              <strong>{{ project.title }}</strong>
              <a
                v-if="!project.draft"
                class="admin-project-slug"
                :href="projectHref(project)"
                target="_blank"
                rel="noreferrer"
                :title="`Open ${project.lang}/${project.slug} on the site`"
                >{{ project.lang }}/{{ project.slug }}</a
              >
              <span
                v-else
                class="admin-project-slug"
                title="Draft projects have no public page"
                >{{ project.lang }}/{{ project.slug }}</span
              >
              <div class="admin-project-meta">
                <span
                  class="admin-badge"
                  :class="project.draft ? 'is-draft' : 'is-live'"
                >
                  {{ project.draft ? "Draft" : "Published" }}
                </span>
                <span class="admin-project-kind">{{ project.kind }}</span>
                <span class="admin-project-status">{{ project.status }}</span>
                <span>{{ project.date }}</span>
                <span v-if="project.order !== undefined">
                  order {{ project.order }}
                </span>
              </div>
              <div
                v-if="project.tech.length || project.tags.length"
                class="admin-project-taxonomy"
              >
                <span v-for="item in project.tech" :key="`tech-${item}`">
                  {{ item }}
                </span>
                <a
                  v-for="tag in project.tags"
                  :key="`tag-${tag}`"
                  class="admin-project-tag"
                  :href="tagHref(project, tag)"
                  target="_blank"
                  rel="noreferrer"
                  :aria-label="`View ${languageName(project.lang)} posts tagged ${tag}`"
                  ># {{ tag }}</a
                >
              </div>
              <div
                v-if="relatedPosts(project).length"
                class="admin-project-posts"
              >
                <span class="admin-project-posts-label">Related posts</span>
                <ul>
                  <li
                    v-for="post in relatedPosts(project)"
                    :key="`${post.lang}/${post.slug}`"
                  >
                    <a
                      v-if="!post.draft"
                      class="admin-project-post-title"
                      :href="postHref(post)"
                      target="_blank"
                      rel="noreferrer"
                      :aria-label="`Open post ${post.lang}/${post.slug}`"
                      >{{ post.title }}</a
                    >
                    <span v-else class="admin-project-post-title">
                      {{ post.title }}
                    </span>
                    <span v-if="post.draft" class="admin-project-post-draft">
                      Draft
                    </span>
                    <a
                      :href="postEditHref(post)"
                      :aria-label="`Edit post ${post.lang}/${post.slug}`"
                      @click.prevent="emit('editPost', post)"
                      >Edit</a
                    >
                  </li>
                </ul>
              </div>
              <p v-else class="admin-project-posts-empty">No related posts.</p>
            </div>
            <div class="admin-project-actions">
              <button
                class="admin-edit"
                type="button"
                :aria-label="`Edit project ${project.lang}/${project.slug}`"
                @click="emit('edit', project)"
              >
                <span class="icon-[lucide--pencil]" aria-hidden="true"></span>
              </button>
              <button
                v-if="canTranslate(project)"
                class="admin-translate"
                type="button"
                :aria-label="`Create ${languageName(otherLanguage(project.lang))} translation of ${project.lang}/${project.slug}`"
                @click="emit('translate', project)"
              >
                <span
                  class="icon-[lucide--languages]"
                  aria-hidden="true"
                ></span>
              </button>
              <button
                v-if="pendingDelete !== deleteKey(project)"
                class="admin-trash"
                type="button"
                :disabled="deleting || loading"
                :aria-label="`Delete project ${project.lang}/${project.slug}`"
                @click="askDelete(project)"
              >
                <span class="icon-[lucide--trash-2]" aria-hidden="true"></span>
              </button>
            </div>
          </div>
          <div
            v-if="pendingDelete === deleteKey(project)"
            class="admin-delete-confirm"
            role="group"
            :aria-label="`Confirm deleting ${project.lang}/${project.slug}`"
          >
            <div class="admin-delete-copy">
              <span class="admin-delete-path">
                src/content/projects/{{ project.lang }}/{{ project.slug }}.md
              </span>
              <span class="admin-delete-note">
                Posts that reference this project keep their
                <code>project</code> field.
              </span>
            </div>
            <button
              :ref="setConfirmButton"
              class="btn danger"
              type="button"
              :disabled="deleting"
              @click="confirmDelete(project)"
            >
              Delete
            </button>
            <button class="btn secondary" type="button" @click="cancelDelete">
              Cancel
            </button>
          </div>
        </div>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.admin-projects {
  display: grid;
  gap: 16px;
}
.admin-projects-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}
.admin-projects-toolbar h2 {
  margin: 0;
  font-size: 22px;
  font-weight: 600;
}
.admin-projects-count {
  margin: 4px 0 0;
  color: var(--muted);
  font-size: 13px;
}
.admin-projects-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.admin-projects-actions .btn {
  font-size: 13px;
  padding: 6px 12px;
}
.admin-projects-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px;
}
.admin-project-selects {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 10px;
}
.admin-filters {
  display: inline-flex;
  overflow: hidden;
  border: 1px solid var(--line-strong);
  border-radius: 6px;
}
.admin-filter {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 12px;
  border: 0;
  background: transparent;
  color: var(--muted);
  font: inherit;
  font-size: 13px;
  cursor: pointer;
}
.admin-filter + .admin-filter {
  border-left: 1px solid var(--line);
}
.admin-filter:hover {
  color: var(--text);
}
.admin-filter.active {
  background: var(--accent-soft);
  color: var(--accent);
}
.admin-filter span {
  font-size: 11px;
  opacity: 0.75;
}
.admin-compact-field {
  display: grid;
  gap: 5px;
  color: var(--muted);
  font-size: 12px;
}
.admin-compact-field select {
  padding: 7px 10px;
  border: 1px solid var(--line-strong);
  border-radius: 6px;
  background: var(--card);
  color: var(--text);
  font: inherit;
  font-size: 14px;
  text-transform: capitalize;
}
.admin-search {
  display: grid;
  gap: 5px;
  width: min(260px, 100%);
  color: var(--muted);
  font-size: 12px;
}
.admin-search input {
  width: 100%;
  padding: 7px 10px;
  border: 1px solid var(--line-strong);
  border-radius: 6px;
  background: var(--card);
  color: var(--text);
  font: inherit;
  font-size: 14px;
}
.admin-search input:focus,
.admin-compact-field select:focus {
  border-color: var(--accent);
  outline: 2px solid color-mix(in srgb, var(--accent) 28%, transparent);
  outline-offset: 1px;
}
.admin-project-list {
  margin: 0;
  padding: 0;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  list-style: none;
}
.admin-project-list > li + li {
  border-top: 1px solid var(--line);
}
.admin-project-row {
  display: flex;
  width: 100%;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 14px 16px;
  color: var(--text);
}
.admin-project-main {
  display: grid;
  flex: 1;
  gap: 3px;
  min-width: 0;
}
.admin-project-main strong {
  overflow: hidden;
  font-size: 15px;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.admin-project-slug {
  justify-self: start;
  color: var(--muted);
  font-family: var(--font-mono);
  font-size: 12px;
  text-decoration: none;
}
a.admin-project-slug:hover {
  color: var(--accent);
  text-decoration: underline;
}
.admin-project-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  color: var(--muted);
  font-size: 12px;
}
.admin-project-kind,
.admin-project-status {
  text-transform: capitalize;
}
.admin-badge {
  padding: 2px 8px;
  border: 1px solid var(--line-strong);
  border-radius: 999px;
  color: var(--muted);
  font-size: 11px;
  line-height: 1.5;
}
.admin-badge.is-draft {
  border-color: transparent;
  background: var(--accent-soft);
  color: var(--accent);
}
.admin-project-taxonomy {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 10px;
  margin-top: 2px;
  color: var(--muted);
  font-size: 12px;
}
.admin-project-tag {
  color: var(--accent);
  text-decoration: none;
}
.admin-project-tag:hover,
.admin-project-tag:focus-visible {
  text-decoration: underline;
}
.admin-project-posts {
  display: grid;
  gap: 5px;
  margin-top: 6px;
  padding-top: 6px;
  border-top: 1px dashed var(--line);
}
.admin-project-posts-label {
  color: var(--muted);
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}
.admin-project-posts ul {
  display: grid;
  gap: 3px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.admin-project-posts li {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  font-size: 12px;
}
.admin-project-post-title {
  color: var(--text);
  text-decoration: none;
}
a.admin-project-post-title:hover,
a.admin-project-post-title:focus-visible {
  color: var(--accent);
  text-decoration: underline;
}
.admin-project-post-draft {
  color: var(--accent);
  font-size: 11px;
}
.admin-project-posts li a {
  color: var(--accent);
  font-size: 12px;
  text-decoration: none;
}
.admin-project-posts li a:hover,
.admin-project-posts li a:focus-visible {
  text-decoration: underline;
}
.admin-project-posts-empty {
  margin: 4px 0 0;
  color: var(--muted);
  font-size: 12px;
}
.admin-project-actions {
  display: flex;
  align-items: center;
  flex-shrink: 0;
  gap: 2px;
}
.admin-edit,
.admin-translate,
.admin-trash {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 34px;
  height: 34px;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--muted);
  font-size: 16px;
  cursor: pointer;
}
.admin-edit:hover:not(:disabled),
.admin-translate:hover:not(:disabled) {
  background: var(--accent-soft);
  color: var(--accent);
}
.admin-trash:hover:not(:disabled) {
  background: #fdf2f1;
  color: #b42318;
}
.admin-edit:disabled,
.admin-translate:disabled,
.admin-trash:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
:global(.dark) .admin-trash:hover:not(:disabled) {
  background: #2c211f;
  color: #ff9b8f;
}
.admin-delete-confirm {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin: 10px 16px;
  padding: 10px 14px;
  border: 1px solid #e7b4ae;
  border-radius: var(--radius);
  background: #fdf2f1;
}
:global(.dark) .admin-delete-confirm {
  border-color: #623b37;
  background: #2c211f;
}
.admin-delete-copy {
  display: grid;
  flex: 1;
  gap: 2px;
  min-width: 200px;
}
.admin-delete-path {
  color: var(--text);
  font-family: var(--font-mono);
  font-size: 12px;
  overflow-wrap: anywhere;
}
.admin-delete-note {
  color: #b42318;
  font-size: 12px;
}
:global(.dark) .admin-delete-note {
  color: #ff9b8f;
}
.admin-delete-note code {
  font-family: var(--font-mono);
}
.admin-delete-confirm .btn {
  font-size: 13px;
  padding: 5px 11px;
}
.btn.danger {
  border-color: #e7b4ae;
  background: #b42318;
  color: #fff;
}
.btn.danger:hover:not(:disabled) {
  background: #b42318;
  filter: brightness(1.1);
  color: #fff;
}
:global(.dark) .btn.danger {
  border-color: #623b37;
  background: #b42318;
  color: #fff;
}
.admin-project-row a:focus-visible,
.admin-edit:focus-visible,
.admin-translate:focus-visible,
.admin-trash:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
.admin-hint,
.admin-empty {
  margin: 0;
  padding: 18px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--surface);
  color: var(--muted);
  font-size: 14px;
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
@media (max-width: 640px) {
  .admin-project-row {
    flex-direction: column;
    gap: 10px;
  }
  .admin-project-actions {
    align-self: flex-end;
  }
  .admin-projects-controls {
    align-items: stretch;
  }
  .admin-project-selects {
    align-items: stretch;
  }
  .admin-search {
    width: 100%;
  }
}
</style>
