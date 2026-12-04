<script setup lang="ts">
import { computed, nextTick, ref } from "vue";
import type { PostSummary } from "../../lib/github-content";
import type { ProjectAdminSummary } from "../../lib/github-projects";
import type { PostLanguage } from "../../lib/frontmatter";
import { localizePath } from "../../i18n";

type LanguageFilter = "all" | "en" | "es";

const props = defineProps<{
  posts: PostSummary[];
  loading: boolean;
  deleting?: boolean;
  error?: string;
  projects?: ProjectAdminSummary[];
}>();

const emit = defineEmits<{
  edit: [post: PostSummary];
  create: [lang: PostLanguage];
  refresh: [];
  delete: [post: PostSummary];
  editProject: [project: ProjectAdminSummary];
}>();

const query = ref("");
const language = ref<LanguageFilter>("all");
const pendingDelete = ref<string | null>(null);
const confirmButton = ref<HTMLButtonElement | null>(null);

const languageOptions: { value: LanguageFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "en", label: "English" },
  { value: "es", label: "Spanish" },
];

const counts = computed(() => ({
  all: props.posts.length,
  en: props.posts.filter((post) => post.lang === "en").length,
  es: props.posts.filter((post) => post.lang === "es").length,
}));

const filtered = computed(() => {
  const needle = query.value.trim().toLowerCase();
  return props.posts.filter((post) => {
    if (language.value !== "all" && post.lang !== language.value) return false;
    if (!needle) return true;
    return `${post.title} ${post.slug}`.toLowerCase().includes(needle);
  });
});

const emptyMessage = computed(() =>
  props.posts.length === 0
    ? "No posts found in the repository."
    : "No posts match the current filters.",
);

function startCreate() {
  emit("create", language.value === "all" ? "en" : language.value);
}

const languageName = (lang: PostLanguage) =>
  lang === "es" ? "Spanish" : "English";
const postsPath = (lang: PostLanguage) => localizePath(lang, "/posts/");
const postHref = (post: PostSummary) => `${postsPath(post.lang)}${post.slug}/`;
const categoryHref = (post: PostSummary) =>
  `${postsPath(post.lang)}?category=${encodeURIComponent(post.category)}`;
const tagHref = (post: PostSummary, tag: string) =>
  `${postsPath(post.lang)}?tag=${encodeURIComponent(tag)}`;
const projectFor = (post: PostSummary) =>
  post.project
    ? props.projects?.find(
        (project) =>
          project.lang === post.lang && project.slug === post.project,
      )
    : undefined;
const projectHref = (post: PostSummary) =>
  `${localizePath(post.lang, "/projects/")}${post.project}/`;
const projectEditHref = (post: PostSummary) =>
  `/admin/?view=project&lang=${encodeURIComponent(post.lang)}&slug=${encodeURIComponent(post.project ?? "")}`;
function editProject(post: PostSummary) {
  const project = projectFor(post);
  if (project) emit("editProject", project);
}

const deleteKey = (post: PostSummary) => `${post.lang}/${post.slug}`;

async function askDelete(post: PostSummary) {
  pendingDelete.value = deleteKey(post);
  await nextTick();
  confirmButton.value?.focus();
}

function cancelDelete() {
  pendingDelete.value = null;
}

function confirmDelete(post: PostSummary) {
  if (pendingDelete.value !== deleteKey(post)) return;
  pendingDelete.value = null;
  emit("delete", post);
}
</script>

<template>
  <section class="admin-list" aria-labelledby="admin-list-title">
    <div class="admin-list-toolbar">
      <div>
        <h2 id="admin-list-title">Posts</h2>
        <p class="admin-list-count">
          {{ posts.length }} {{ posts.length === 1 ? "post" : "posts" }}
        </p>
      </div>
      <div class="admin-list-actions">
        <button
          class="btn secondary"
          type="button"
          :disabled="loading"
          @click="emit('refresh')"
        >
          Refresh
        </button>
        <button class="btn" type="button" @click="startCreate">New post</button>
      </div>
    </div>

    <div class="admin-list-controls">
      <div
        class="admin-filters"
        role="group"
        aria-label="Filter posts by language"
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

      <label class="admin-search">
        <span>Search posts</span>
        <input
          v-model="query"
          type="search"
          placeholder="Title or slug"
          autocomplete="off"
          spellcheck="false"
        />
      </label>
    </div>

    <p v-if="loading" class="admin-hint">Loading posts...</p>
    <p v-else-if="error" class="admin-error" role="alert">{{ error }}</p>
    <p v-else-if="filtered.length === 0" class="admin-empty">
      {{ emptyMessage }}
    </p>
    <ul v-else class="admin-post-list">
      <li v-for="post in filtered" :key="`${post.lang}/${post.slug}`">
        <div class="admin-post-item">
          <div class="admin-post-row">
            <div class="admin-post-main">
              <strong>{{ post.title }}</strong>
              <a
                v-if="!post.draft"
                class="admin-post-slug"
                :href="postHref(post)"
                target="_blank"
                rel="noreferrer"
                :title="`Open ${post.lang}/${post.slug} on the site`"
                >{{ post.lang }}/{{ post.slug }}</a
              >
              <span
                v-else
                class="admin-post-slug"
                title="Draft posts have no public page"
                >{{ post.lang }}/{{ post.slug }}</span
              >
              <div class="admin-post-meta">
                <span
                  class="admin-badge"
                  :class="post.draft ? 'is-draft' : 'is-live'"
                >
                  {{ post.draft ? "Draft" : "Published" }}
                </span>
                <span>{{ post.date }}</span>
                <a
                  class="admin-post-category"
                  :href="categoryHref(post)"
                  target="_blank"
                  rel="noreferrer"
                  :aria-label="`View ${languageName(post.lang)} posts in category ${post.category}`"
                  >{{ post.category }}</a
                >
              </div>
              <div v-if="post.tags.length" class="admin-post-tags">
                <a
                  v-for="tag in post.tags"
                  :key="tag"
                  :href="tagHref(post, tag)"
                  target="_blank"
                  rel="noreferrer"
                  :aria-label="`View ${languageName(post.lang)} posts tagged ${tag}`"
                  ># {{ tag }}</a
                >
              </div>
              <div v-if="post.project" class="admin-post-project">
                <span class="admin-post-project-label">project:</span>
                <a
                  v-if="projectFor(post) && !projectFor(post)?.draft"
                  :href="projectHref(post)"
                  target="_blank"
                  rel="noreferrer"
                  :aria-label="`Open project ${post.project}`"
                >
                  {{ projectFor(post)?.title }}
                </a>
                <span v-else-if="projectFor(post)">
                  {{ projectFor(post)?.title }} (draft)
                </span>
                <span v-else class="is-missing">
                  {{ post.project }} (missing)
                </span>
                <a
                  v-if="projectFor(post)"
                  :href="projectEditHref(post)"
                  :aria-label="`Edit project ${post.project}`"
                  @click.prevent="editProject(post)"
                  >Edit</a
                >
              </div>
            </div>
            <div class="admin-post-actions">
              <button
                class="admin-edit"
                type="button"
                :aria-label="`Edit post ${post.lang}/${post.slug}`"
                @click="emit('edit', post)"
              >
                <span class="icon-[lucide--pencil]" aria-hidden="true"></span>
              </button>
              <button
                v-if="pendingDelete !== deleteKey(post)"
                class="admin-trash"
                type="button"
                :disabled="deleting || loading"
                :aria-label="`Delete post ${post.lang}/${post.slug}`"
                @click="askDelete(post)"
              >
                <span class="icon-[lucide--trash-2]" aria-hidden="true"></span>
              </button>
            </div>
          </div>
          <div
            v-if="pendingDelete === deleteKey(post)"
            class="admin-delete-confirm"
            role="group"
            :aria-label="`Confirm deleting ${post.lang}/${post.slug}`"
          >
            <span class="admin-delete-path">
              src/content/posts/{{ post.lang }}/{{ post.slug }}.md
            </span>
            <button
              ref="confirmButton"
              class="btn danger"
              type="button"
              :disabled="deleting"
              @click="confirmDelete(post)"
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
.admin-list {
  display: grid;
  gap: 16px;
}
.admin-list-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}
.admin-list-toolbar h2 {
  margin: 0;
  font-size: 22px;
  font-weight: 600;
}
.admin-list-count {
  margin: 4px 0 0;
  color: var(--muted);
  font-size: 13px;
}
.admin-list-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.admin-list-actions .btn {
  font-size: 13px;
  padding: 6px 12px;
}
.admin-list-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px;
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
.admin-search {
  display: grid;
  gap: 5px;
  width: min(280px, 100%);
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
.admin-search input:focus {
  border-color: var(--accent);
  outline: 2px solid color-mix(in srgb, var(--accent) 28%, transparent);
  outline-offset: 1px;
}
.admin-post-list {
  margin: 0;
  padding: 0;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  list-style: none;
}
.admin-post-list li + li {
  border-top: 1px solid var(--line);
}
.admin-post-item {
  display: block;
}
.admin-edit,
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
.admin-edit:hover:not(:disabled) {
  background: var(--accent-soft);
  color: var(--accent);
}
.admin-trash:hover:not(:disabled) {
  background: #fdf2f1;
  color: #b42318;
}
.admin-edit:disabled,
.admin-trash:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
:global(.dark) .admin-trash:hover:not(:disabled) {
  background: #2c211f;
  color: #ff9b8f;
}
.admin-post-actions {
  display: flex;
  align-items: center;
  flex-shrink: 0;
  gap: 2px;
}
.admin-delete-confirm {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin: 10px 12px;
  padding: 10px 14px;
  border: 1px solid #e7b4ae;
  border-radius: var(--radius);
  background: #fdf2f1;
}
:global(.dark) .admin-delete-confirm {
  border-color: #623b37;
  background: #2c211f;
}
.admin-delete-path {
  flex: 1;
  min-width: 200px;
  color: var(--text);
  font-family: var(--font-mono);
  font-size: 12px;
  overflow-wrap: anywhere;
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
.admin-post-row {
  display: flex;
  width: 100%;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 14px 16px;
  color: var(--text);
}
.admin-post-main {
  display: grid;
  flex: 1;
  gap: 3px;
  min-width: 0;
}
.admin-post-main strong {
  overflow: hidden;
  font-size: 15px;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.admin-post-slug {
  justify-self: start;
  color: var(--muted);
  font-family: var(--font-mono);
  font-size: 12px;
  text-decoration: none;
}
a.admin-post-slug:hover {
  color: var(--accent);
  text-decoration: underline;
}
.admin-post-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  color: var(--muted);
  font-size: 12px;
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
.admin-post-category {
  color: inherit;
  text-transform: capitalize;
  text-decoration: underline;
  text-decoration-color: color-mix(in srgb, var(--muted) 40%, transparent);
  text-underline-offset: 2px;
}
.admin-post-category:hover {
  color: var(--accent);
}
.admin-post-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 10px;
  margin-top: 2px;
  font-size: 12px;
}
.admin-post-tags a {
  color: var(--muted);
  text-decoration: none;
}
.admin-post-tags a:hover {
  color: var(--accent);
  text-decoration: underline;
}
.admin-post-project {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  font-size: 12px;
}
.admin-post-project a,
.admin-post-project span {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--muted);
  text-decoration: none;
}
.admin-post-project-label {
  color: var(--muted);
}
.admin-post-project a:hover {
  color: var(--accent);
  text-decoration: underline;
}
.admin-post-project .is-missing {
  color: #b42318;
}
:global(.dark) .admin-post-project .is-missing {
  color: #ff9b8f;
}
.admin-post-row a:focus-visible,
.admin-edit:focus-visible,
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
  .admin-post-row {
    flex-direction: column;
    gap: 10px;
  }
  .admin-post-actions {
    align-self: flex-end;
  }
}
</style>
