<script setup lang="ts">
import { reactive, ref } from "vue";
import {
  defaultProjectTemplate,
  type ProjectKind,
  type ProjectStatus,
  type ProjectTemplate,
} from "../../data/project-options";
import type { AdminRepoConfig } from "../../lib/admin-config";
import { GithubApiError } from "../../lib/github-content";
import {
  createProject,
  isValidSlug,
  type CreateProjectPrefill,
  type CreateProjectResult,
} from "../../lib/github-projects";
import { parseTags, today, type PostLanguage } from "../../lib/frontmatter";
import {
  validateProjectFrontmatter,
  type ProjectFrontmatter,
  type ProjectFrontmatterErrors,
} from "../../lib/project-frontmatter";
import { slugify } from "../../lib/slug";
import MarkdownPreview from "./MarkdownPreview.vue";
import TagListInput from "./TagListInput.vue";

const props = defineProps<{
  repo: AdminRepoConfig;
  token: string;
  kinds: ProjectKind[];
  statuses: ProjectStatus[];
  templates: ProjectTemplate[];
  initialLang?: PostLanguage;
  prefill?: CreateProjectPrefill;
}>();

const emit = defineEmits<{
  created: [result: CreateProjectResult];
  back: [];
  unauthorized: [];
}>();

const initialKind = props.prefill?.kind ?? "project";
const initialTemplate =
  props.prefill?.template ?? defaultProjectTemplate(initialKind);
const slugPlaceholder = "<slug>";

const form = reactive({
  lang: (props.prefill?.lang ?? props.initialLang ?? "en") as string,
  slug: props.prefill?.slug ?? "",
  title: props.prefill?.title ?? "",
  description: props.prefill?.description ?? "",
  date: props.prefill?.date ?? today(),
  kind: initialKind as string,
  status: (props.prefill?.status ?? "active") as string,
  template: initialTemplate as string,
  url: props.prefill?.url ?? "",
  repo: props.prefill?.repo ?? "",
  icon: props.prefill?.icon ?? "",
  order: "",
  tech: [...(props.prefill?.tech ?? [])],
  tags: [...(props.prefill?.tags ?? [])],
  featured: props.prefill?.featured ?? false,
  draft: true,
  body: props.prefill?.body ?? "",
});

const lastKind = ref<ProjectKind>(initialKind);
const saving = ref(false);
const techInput = ref<InstanceType<typeof TagListInput> | null>(null);
const tagInput = ref<InstanceType<typeof TagListInput> | null>(null);
const error = ref("");
const slugError = ref("");
const errors = ref<ProjectFrontmatterErrors>({});
const bodyMode = ref<"write" | "preview">("write");

function errorMessage(reason: unknown): string {
  if (reason instanceof GithubApiError) {
    if (reason.status === 401) {
      return "Your GitHub token expired. Connect again.";
    }
    if (reason.status === 403) {
      return `GitHub denied access: ${reason.message}. The token needs Contents: Read and write and access to ${props.repo.owner}/${props.repo.repo}. If it already has that, log out and reconnect.`;
    }
    if (reason.status === 409) {
      return reason.message || "A project with this slug already exists.";
    }
    if (reason.status === 422) {
      return "GitHub rejected the file. Check the fields and try again.";
    }
    return reason.message;
  }
  if (reason instanceof TypeError) {
    return "Could not reach GitHub. Check your connection and try again.";
  }
  return reason instanceof Error
    ? reason.message
    : "Could not create the project.";
}

function generateSlug() {
  if (!form.title.trim()) return;
  form.slug = slugify(form.title);
  slugError.value = "";
}

function onKindChange() {
  if (form.template === defaultProjectTemplate(lastKind.value)) {
    form.template = defaultProjectTemplate(form.kind as ProjectKind);
  }
  lastKind.value = form.kind as ProjectKind;
}

function validate(): ProjectFrontmatter | undefined {
  // The inputs may hold tech or tags typed but not confirmed with Enter.
  techInput.value?.commitPending();
  tagInput.value?.commitPending();
  error.value = "";
  errors.value = {};
  slugError.value = "";

  const slug = form.slug.trim();
  if (!slug) {
    slugError.value = "Slug is required.";
  } else if (!isValidSlug(slug)) {
    slugError.value =
      "Use lowercase letters, numbers and hyphens, for example: my-first-project.";
  }

  const lang = form.lang as PostLanguage;
  const validation = validateProjectFrontmatter(
    {
      title: form.title,
      description: form.description,
      date: form.date,
      lang,
      kind: form.kind,
      status: form.status,
      template: form.template,
      url: form.url,
      repo: form.repo,
      icon: form.icon,
      order: form.order,
      tech: parseTags(form.tech) ?? [],
      tags: parseTags(form.tags) ?? [],
      featured: form.featured,
      draft: form.draft,
    },
    lang,
  );

  if (!validation.ok) errors.value = validation.errors;

  if (slugError.value || !validation.ok) {
    error.value = "Fix the highlighted fields before creating the project.";
    return undefined;
  }
  return validation.value;
}

async function submit() {
  const frontmatter = validate();
  if (!frontmatter) return;

  saving.value = true;
  try {
    const result = await createProject(props.repo, props.token, {
      lang: frontmatter.lang,
      slug: form.slug.trim(),
      frontmatter,
      body: form.body,
    });
    emit("created", result);
  } catch (reason) {
    if (reason instanceof GithubApiError && reason.status === 401) {
      emit("unauthorized");
      return;
    }
    error.value = errorMessage(reason);
    if (reason instanceof GithubApiError && reason.status === 409) {
      slugError.value = error.value;
    }
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <section class="admin-creator" aria-labelledby="admin-creator-title">
    <div class="admin-creator-head">
      <div>
        <p class="admin-eyebrow">New content</p>
        <h2 id="admin-creator-title">New project</h2>
      </div>
      <button class="btn secondary" type="button" @click="emit('back')">
        ← Back to projects
      </button>
    </div>

    <p class="admin-creator-lede">
      Creates one Markdown file in the selected language. No file is created for
      the other language, so this project can stay untranslated.
    </p>
    <p v-if="prefill" class="admin-creator-note">
      Prefilled from the existing version. Review and translate the content
      before publishing.
    </p>

    <form class="admin-form" @submit.prevent="submit">
      <div class="admin-field-grid">
        <label class="admin-field">
          <span>Language</span>
          <select v-model="form.lang">
            <option value="en">English</option>
            <option value="es">Spanish</option>
          </select>
        </label>

        <label class="admin-field">
          <span>Date</span>
          <input
            v-model="form.date"
            type="date"
            :class="{ invalid: errors.date }"
          />
          <small v-if="errors.date" class="admin-field-error">
            {{ errors.date }}
          </small>
        </label>

        <label class="admin-field">
          <span>Kind</span>
          <select
            v-model="form.kind"
            :class="{ invalid: errors.kind }"
            @change="onKindChange"
          >
            <option v-for="item in kinds" :key="item" :value="item">
              {{ item }}
            </option>
          </select>
          <small v-if="errors.kind" class="admin-field-error">
            {{ errors.kind }}
          </small>
        </label>
      </div>

      <label class="admin-field">
        <span>Title</span>
        <input
          v-model="form.title"
          type="text"
          :class="{ invalid: errors.title }"
        />
        <small v-if="errors.title" class="admin-field-error">
          {{ errors.title }}
        </small>
      </label>

      <div class="admin-field">
        <label class="admin-field-label" for="admin-creator-slug">Slug</label>
        <div class="admin-slug-row">
          <input
            id="admin-creator-slug"
            v-model="form.slug"
            type="text"
            placeholder="my-first-project"
            autocomplete="off"
            spellcheck="false"
            :class="{ invalid: slugError }"
          />
          <button
            class="btn secondary"
            type="button"
            :disabled="!form.title.trim()"
            @click="generateSlug"
          >
            Generate from title
          </button>
        </div>
        <small class="admin-field-help">
          Lowercase letters, numbers and hyphens.
        </small>
        <small v-if="slugError" class="admin-field-error">
          {{ slugError }}
        </small>
      </div>

      <label class="admin-field">
        <span>Description</span>
        <textarea
          v-model="form.description"
          rows="2"
          :class="{ invalid: errors.description }"
        ></textarea>
        <small v-if="errors.description" class="admin-field-error">
          {{ errors.description }}
        </small>
      </label>

      <div class="admin-field-grid">
        <label class="admin-field">
          <span>Status</span>
          <select v-model="form.status" :class="{ invalid: errors.status }">
            <option v-for="item in statuses" :key="item" :value="item">
              {{ item }}
            </option>
          </select>
          <small v-if="errors.status" class="admin-field-error">
            {{ errors.status }}
          </small>
        </label>
        <label class="admin-field">
          <span>Template</span>
          <select v-model="form.template" :class="{ invalid: errors.template }">
            <option v-for="item in templates" :key="item" :value="item">
              {{ item }}
            </option>
          </select>
          <small v-if="errors.template" class="admin-field-error">
            {{ errors.template }}
          </small>
        </label>
        <label class="admin-field">
          <span>Order</span>
          <input
            v-model="form.order"
            type="text"
            inputmode="numeric"
            placeholder="Optional"
            :class="{ invalid: errors.order }"
          />
          <small v-if="errors.order" class="admin-field-error">
            {{ errors.order }}
          </small>
        </label>
      </div>

      <div class="admin-field-grid">
        <label class="admin-field">
          <span>URL</span>
          <input
            v-model="form.url"
            type="url"
            placeholder="https://example.com"
            :class="{ invalid: errors.url }"
          />
          <small v-if="errors.url" class="admin-field-error">
            {{ errors.url }}
          </small>
        </label>
        <label class="admin-field">
          <span>Repository</span>
          <input
            v-model="form.repo"
            type="url"
            placeholder="https://github.com/you/project"
            :class="{ invalid: errors.repo }"
          />
          <small v-if="errors.repo" class="admin-field-error">
            {{ errors.repo }}
          </small>
        </label>
        <label class="admin-field">
          <span>Icon</span>
          <input
            v-model="form.icon"
            type="text"
            placeholder="icon-[lucide--package]"
            :class="{ invalid: errors.icon }"
          />
          <small v-if="errors.icon" class="admin-field-error">
            {{ errors.icon }}
          </small>
        </label>
      </div>

      <div class="admin-chip-grid">
        <div class="admin-tags-field">
          <TagListInput
            id="admin-creator-tech"
            ref="techInput"
            v-model="form.tech"
            label="Tech"
            help="Enter to add. Commas stay inside the item."
            :invalid="Boolean(errors.tech)"
          />
          <small v-if="errors.tech" class="admin-field-error">
            {{ errors.tech }}
          </small>
        </div>
        <div class="admin-tags-field">
          <TagListInput
            id="admin-creator-tags"
            ref="tagInput"
            v-model="form.tags"
            :invalid="Boolean(errors.tags)"
          />
          <small v-if="errors.tags" class="admin-field-error">
            {{ errors.tags }}
          </small>
        </div>
      </div>

      <div class="admin-checks">
        <label>
          <input v-model="form.featured" type="checkbox" />
          Featured
        </label>
        <label>
          <input v-model="form.draft" type="checkbox" />
          Draft (hidden from the site)
        </label>
      </div>

      <div class="admin-body-field">
        <div class="admin-body-head">
          <label for="admin-creator-body">Body</label>
          <div class="admin-body-tabs" role="group" aria-label="Body view">
            <button
              type="button"
              :class="{ active: bodyMode === 'write' }"
              :aria-pressed="bodyMode === 'write'"
              @click="bodyMode = 'write'"
            >
              Write
            </button>
            <button
              type="button"
              :class="{ active: bodyMode === 'preview' }"
              :aria-pressed="bodyMode === 'preview'"
              @click="bodyMode = 'preview'"
            >
              Preview
            </button>
          </div>
        </div>
        <textarea
          v-if="bodyMode === 'write'"
          id="admin-creator-body"
          v-model="form.body"
          class="admin-body"
          rows="22"
          spellcheck="true"
        ></textarea>
        <MarkdownPreview v-else :markdown="form.body" />
        <small class="admin-field-help">
          Markdown. Switch to Preview to check the rendered result.
        </small>
      </div>

      <div class="admin-paths">
        <p>File to create:</p>
        <code>
          src/content/projects/{{ form.lang }}/{{
            form.slug || slugPlaceholder
          }}.md
        </code>
      </div>

      <p v-if="error" class="admin-error" role="alert">{{ error }}</p>

      <div class="admin-form-actions">
        <button class="btn" type="submit" :disabled="saving">
          {{ saving ? "Creating..." : "Create project" }}
        </button>
        <button class="btn secondary" type="button" @click="emit('back')">
          Cancel
        </button>
      </div>
    </form>
  </section>
</template>

<style scoped>
.admin-creator {
  display: grid;
  gap: 18px;
}
.admin-creator-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}
.admin-eyebrow {
  margin: 0 0 6px;
  color: var(--accent);
  font-family: var(--font-mono);
  font-size: 12px;
  text-transform: uppercase;
}
.admin-creator-head h2 {
  margin: 0;
  font-size: 24px;
  font-weight: 600;
}
.admin-creator-head .btn {
  font-size: 13px;
  padding: 5px 11px;
}
.admin-creator-lede,
.admin-creator-note {
  max-width: 72ch;
  margin: 0;
  color: var(--muted);
  font-size: 14px;
  line-height: 1.65;
}
.admin-creator-note {
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--surface);
  color: var(--text);
}
.admin-form {
  display: grid;
  gap: 16px;
}
.admin-field-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}
.admin-chip-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}
.admin-tags-field {
  display: grid;
  gap: 5px;
}
.admin-field {
  display: grid;
  gap: 5px;
  color: var(--muted);
  font-size: 12px;
}
.admin-field > span,
.admin-field-label {
  color: var(--text);
  font-size: 13px;
  font-weight: 500;
}
.admin-field input,
.admin-field textarea,
.admin-field select {
  width: 100%;
  padding: 8px 10px;
  border: 1px solid var(--line-strong);
  border-radius: 6px;
  background: var(--card);
  color: var(--text);
  font: inherit;
  font-size: 14px;
}
.admin-field textarea {
  resize: vertical;
}
.admin-field input:focus,
.admin-field textarea:focus,
.admin-field select:focus {
  border-color: var(--accent);
  outline: 2px solid color-mix(in srgb, var(--accent) 28%, transparent);
  outline-offset: 1px;
}
.admin-field .invalid {
  border-color: #b42318;
}
.admin-slug-row {
  display: flex;
  align-items: stretch;
  gap: 8px;
}
.admin-slug-row input {
  flex: 1;
  min-width: 0;
}
.admin-slug-row .btn {
  flex: 0 0 auto;
  font-size: 13px;
  padding: 5px 11px;
  white-space: nowrap;
}
.admin-field-help {
  color: var(--muted);
  font-size: 12px;
}
.admin-field-error {
  color: #b42318;
  font-size: 12px;
}
:global(.dark) .admin-field-error {
  color: #ff9b8f;
}
.admin-checks {
  display: flex;
  flex-wrap: wrap;
  gap: 18px;
  color: var(--text);
  font-size: 14px;
}
.admin-checks label {
  display: inline-flex;
  align-items: center;
  gap: 7px;
}
.admin-checks input {
  width: 16px;
  height: 16px;
}
.admin-body-field {
  display: grid;
  gap: 6px;
}
.admin-body-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.admin-body-head > label {
  color: var(--text);
  font-size: 13px;
  font-weight: 500;
}
.admin-body-tabs {
  display: inline-flex;
  overflow: hidden;
  border: 1px solid var(--line-strong);
  border-radius: 6px;
}
.admin-body-tabs button {
  padding: 5px 10px;
  border: 0;
  background: transparent;
  color: var(--muted);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
.admin-body-tabs button + button {
  border-left: 1px solid var(--line);
}
.admin-body-tabs button:hover {
  color: var(--text);
}
.admin-body-tabs button.active {
  background: var(--accent-soft);
  color: var(--accent);
}
.admin-body {
  min-height: 360px;
  font-family: var(--font-mono) !important;
  font-size: 13px !important;
  line-height: 1.6;
  tab-size: 2;
}
.admin-paths {
  display: grid;
  gap: 4px;
  padding: 12px 14px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--surface);
}
.admin-paths p {
  margin: 0 0 2px;
  color: var(--muted);
  font-size: 12px;
}
.admin-paths code {
  color: var(--text);
  font-family: var(--font-mono);
  font-size: 12px;
  overflow-wrap: anywhere;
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
.admin-form-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding-top: 4px;
}
.admin-form-actions .btn {
  font-size: 14px;
}
@media (max-width: 760px) {
  .admin-field-grid,
  .admin-chip-grid {
    grid-template-columns: 1fr;
  }
  .admin-slug-row {
    flex-direction: column;
  }
}
</style>
