<script setup lang="ts">
import { computed, nextTick, ref } from "vue";
import { localizePath } from "../../i18n";
import { postPath, type TagCatalog } from "../../lib/github-content";
import { normalizeTag } from "../../lib/frontmatter";
import { transformTags, type TagChange } from "../../lib/tags";

const props = defineProps<{
  catalog: TagCatalog | null;
  loading: boolean;
  applying: boolean;
  error?: string;
  notice?: string;
}>();

const emit = defineEmits<{
  back: [];
  refresh: [];
  change: [change: TagChange];
}>();

const editingTag = ref<string | null>(null);
const draftName = ref("");
const editorInput = ref<HTMLInputElement | null>(null);
const pendingChange = ref<TagChange | null>(null);

function setEditorInput(el: unknown) {
  editorInput.value = el instanceof HTMLInputElement ? el : null;
}

function tagHref(lang: "en" | "es", tag: string): string {
  return `${localizePath(lang, "/posts/")}?tag=${encodeURIComponent(tag)}`;
}

async function startRename(tag: string) {
  pendingChange.value = null;
  editingTag.value = tag;
  draftName.value = tag;
  await nextTick();
  editorInput.value?.focus();
  editorInput.value?.select();
}

function cancelEdit() {
  editingTag.value = null;
  draftName.value = "";
}

function renameDisabled(tag: string) {
  const name = normalizeTag(draftName.value);
  return props.applying || !name || name === tag;
}

function saveRename(tag: string) {
  const to = normalizeTag(draftName.value);
  if (!to || to === tag) return;
  pendingChange.value = { type: "rename", from: tag, to };
  cancelEdit();
}

function requestDelete(tag: string) {
  cancelEdit();
  pendingChange.value = { type: "delete", tag };
}

function cancelChange() {
  pendingChange.value = null;
}

function confirmChange() {
  const change = pendingChange.value;
  if (!change || props.applying) return;
  pendingChange.value = null;
  emit("change", change);
}

const changeLabel = computed(() => {
  const change = pendingChange.value;
  if (!change) return "";
  return change.type === "rename"
    ? `Rename tag "${change.from}"`
    : `Delete tag "${change.tag}"`;
});

// The preview mirrors commitTagChange(): a post is affected only when
// transformTags() returns a new list, so no-op posts never reach the tree.
const affectedPosts = computed(() => {
  const change = pendingChange.value;
  const catalog = props.catalog;
  if (!change || !catalog) return [];
  return catalog.posts.filter(
    (post) => transformTags(post.tags, change) !== post.tags,
  );
});

const mergeNotice = computed(() => {
  const change = pendingChange.value;
  if (!change || change.type !== "rename" || !props.catalog) return "";
  const targets = props.catalog.posts.filter((post) =>
    post.tags.includes(change.to),
  );
  if (targets.length === 0) return "";
  return `"${change.to}" already exists in ${targets.length} posts. The lists will be merged.`;
});
</script>

<template>
  <section class="admin-tags" aria-labelledby="admin-tags-title">
    <div class="admin-tags-toolbar">
      <div>
        <h2 id="admin-tags-title">Tags</h2>
        <p class="admin-tags-count">
          {{ catalog?.tags.length ?? 0 }}
          {{ (catalog?.tags.length ?? 0) === 1 ? "tag" : "tags" }}
        </p>
      </div>
      <div class="admin-tags-actions">
        <button
          class="btn secondary"
          type="button"
          :disabled="loading || applying"
          @click="$emit('refresh')"
        >
          Refresh
        </button>
        <button
          class="btn secondary"
          type="button"
          :disabled="applying"
          @click="$emit('back')"
        >
          Back to posts
        </button>
      </div>
    </div>

    <p v-if="notice" class="admin-success" role="status">{{ notice }}</p>
    <p v-if="error" class="admin-error" role="alert">{{ error }}</p>

    <p v-if="loading" class="admin-hint">Loading tags...</p>
    <p v-else-if="catalog && catalog.tags.length === 0" class="admin-empty">
      No tags found in the repository.
    </p>
    <template v-else-if="catalog">
      <div
        class="admin-tags-scroll"
        role="region"
        aria-label="Tags table"
        tabindex="0"
      >
        <table class="admin-tags-table" aria-labelledby="admin-tags-title">
          <thead>
            <tr>
              <th scope="col">Tag</th>
              <th scope="col">English</th>
              <th scope="col">Spanish</th>
              <th scope="col">Total</th>
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="usage in catalog.tags" :key="usage.tag">
              <th scope="row">{{ usage.tag }}</th>
              <td>
                <a
                  v-if="usage.en > 0"
                  :href="tagHref('en', usage.tag)"
                  :aria-label="`View English posts tagged ${usage.tag}`"
                  >{{ usage.en }}</a
                >
                <span v-else>{{ usage.en }}</span>
              </td>
              <td>
                <a
                  v-if="usage.es > 0"
                  :href="tagHref('es', usage.tag)"
                  :aria-label="`View Spanish posts tagged ${usage.tag}`"
                  >{{ usage.es }}</a
                >
                <span v-else>{{ usage.es }}</span>
              </td>
              <td>{{ usage.total }}</td>
              <td class="admin-tag-actions">
                <template v-if="editingTag === usage.tag">
                  <input
                    :ref="setEditorInput"
                    v-model="draftName"
                    class="admin-tag-input"
                    type="text"
                    autocomplete="off"
                    spellcheck="false"
                    :aria-label="`New name for tag ${usage.tag}`"
                    :disabled="applying"
                    @keydown.enter.prevent="saveRename(usage.tag)"
                    @keydown.esc.prevent="cancelEdit"
                  />
                  <button
                    class="btn"
                    type="button"
                    :disabled="renameDisabled(usage.tag)"
                    @click="saveRename(usage.tag)"
                  >
                    Save
                  </button>
                  <button
                    class="btn secondary"
                    type="button"
                    :disabled="applying"
                    @click="cancelEdit"
                  >
                    Cancel
                  </button>
                </template>
                <template v-else>
                  <button
                    class="btn secondary"
                    type="button"
                    :disabled="applying"
                    :aria-label="`Rename tag ${usage.tag}`"
                    @click="startRename(usage.tag)"
                  >
                    Rename
                  </button>
                  <button
                    class="btn secondary"
                    type="button"
                    :disabled="applying"
                    :aria-label="`Delete tag ${usage.tag}`"
                    @click="requestDelete(usage.tag)"
                  >
                    Delete
                  </button>
                </template>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <section
        v-if="pendingChange"
        class="admin-tag-preview"
        role="region"
        aria-label="Tag change preview"
      >
        <h3>{{ changeLabel }}</h3>
        <p>This will update {{ affectedPosts.length }} posts:</p>
        <ul class="admin-tag-paths">
          <li v-for="post in affectedPosts" :key="`${post.lang}/${post.slug}`">
            {{ postPath(post.lang, post.slug) }}
          </li>
        </ul>
        <p v-if="mergeNotice" class="admin-tag-merge">{{ mergeNotice }}</p>
        <div class="admin-tag-preview-actions">
          <button
            class="btn secondary"
            type="button"
            :disabled="applying"
            @click="cancelChange"
          >
            Cancel
          </button>
          <button
            v-if="pendingChange.type === 'rename'"
            class="btn"
            type="button"
            :disabled="applying"
            @click="confirmChange"
          >
            Confirm rename
          </button>
          <button
            v-else
            class="btn"
            type="button"
            :disabled="applying"
            @click="confirmChange"
          >
            Confirm delete
          </button>
        </div>
      </section>
    </template>
  </section>
</template>

<style scoped>
.admin-tags {
  display: grid;
  gap: 16px;
  min-width: 0;
}
.admin-tags-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}
.admin-tags-toolbar h2 {
  margin: 0;
  font-size: 22px;
  font-weight: 600;
}
.admin-tags-count {
  margin: 4px 0 0;
  color: var(--muted);
  font-size: 13px;
}
.admin-tags-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.admin-tags-actions .btn {
  font-size: 13px;
  padding: 6px 12px;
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
.admin-tags-scroll {
  overflow-x: auto;
  border: 1px solid var(--line);
  border-radius: var(--radius);
}
.admin-tags-scroll:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
.admin-tags-table {
  width: 100%;
  min-width: 560px;
  border-collapse: collapse;
  font-size: 14px;
}
.admin-tags-table th,
.admin-tags-table td {
  padding: 10px 14px;
  border-bottom: 1px solid var(--line);
  text-align: left;
}
.admin-tags-table thead th {
  background: var(--surface);
  color: var(--muted);
  font-size: 12px;
  font-weight: 500;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}
.admin-tags-table tbody th {
  font-family: var(--font-mono);
  font-weight: 500;
  overflow-wrap: anywhere;
}
.admin-tags-table td {
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}
.admin-tags-table td a {
  color: var(--accent);
}
.admin-tags-table td a:hover,
.admin-tags-table td a:focus-visible {
  text-decoration: underline;
}
.admin-tags-table tbody tr:last-child th,
.admin-tags-table tbody tr:last-child td {
  border-bottom: 0;
}
.admin-tag-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.admin-tag-actions .btn {
  font-size: 12px;
  padding: 4px 10px;
}
.admin-tag-input {
  min-width: 130px;
  max-width: 200px;
  padding: 4px 8px;
  border: 1px solid var(--line-strong);
  border-radius: 4px;
  background: var(--bg);
  color: var(--text);
  font-family: var(--font-mono);
  font-size: 13px;
}
.admin-tag-preview {
  display: grid;
  gap: 10px;
  padding: 16px 18px;
  border: 1px solid var(--line-strong);
  border-radius: var(--radius);
  background: var(--surface);
}
.admin-tag-preview h3 {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}
.admin-tag-preview p {
  margin: 0;
  color: var(--muted);
  font-size: 14px;
}
.admin-tag-paths {
  margin: 0;
  padding-left: 20px;
  color: var(--muted);
  font-family: var(--font-mono);
  font-size: 13px;
}
.admin-tag-merge {
  color: var(--text);
}
.admin-tag-preview-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
</style>
