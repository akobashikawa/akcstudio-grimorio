<script setup lang="ts">
import { computed, ref } from "vue";
import { normalizeTag } from "../../lib/frontmatter";

const props = defineProps<{
  modelValue: string[];
  id: string;
  label?: string;
  help?: string;
  invalid?: boolean;
}>();

const emit = defineEmits<{ "update:modelValue": [tags: string[]] }>();

const pending = ref("");
const helpId = `${props.id}-help`;
const label = computed(() => props.label ?? "Tags");
const help = computed(
  () => props.help ?? "Enter to add. Commas stay inside the tag.",
);
const itemName = computed(() =>
  label.value.toLowerCase() === "tags" ? "tag" : label.value.toLowerCase(),
);

/**
 * Add the text currently in the input. A duplicate stays in the input so the
 * user can see why it was not added. Called on Enter and, through
 * `defineExpose`, by the parent form before validating on save.
 */
function commitPending() {
  const tag = normalizeTag(pending.value);
  if (!tag) return;
  if (props.modelValue.includes(tag)) return;
  emit("update:modelValue", [...props.modelValue, tag]);
  pending.value = "";
}

function removeAt(index: number) {
  emit(
    "update:modelValue",
    props.modelValue.filter((_, current) => current !== index),
  );
}

function removeLast() {
  if (pending.value !== "" || props.modelValue.length === 0) return;
  removeAt(props.modelValue.length - 1);
}

defineExpose({ commitPending });
</script>

<template>
  <div class="admin-field">
    <label class="admin-field-label" :for="id">{{ label }}</label>
    <div class="chip-input" :class="{ invalid }">
      <ul v-if="modelValue.length" class="chip-list" :aria-describedby="helpId">
        <li v-for="(tag, index) in modelValue" :key="tag" class="chip">
          <span>{{ tag }}</span>
          <button
            type="button"
            :aria-label="`Remove ${itemName} ${tag}`"
            @click="removeAt(index)"
          >
            ×
          </button>
        </li>
      </ul>
      <input
        :id="id"
        v-model="pending"
        type="text"
        :aria-label="label"
        :aria-describedby="helpId"
        :aria-invalid="invalid ? 'true' : undefined"
        @keydown.enter.prevent="commitPending"
        @keydown.backspace="removeLast"
      />
    </div>
    <small :id="helpId" class="admin-field-help">{{ help }}</small>
  </div>
</template>

<style scoped>
.admin-field {
  display: grid;
  gap: 5px;
  color: var(--muted);
  font-size: 12px;
}
.admin-field-label {
  color: var(--text);
  font-size: 13px;
  font-weight: 500;
}
.chip-input {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  width: 100%;
  max-width: 100%;
  min-width: 0;
  padding: 6px 8px;
  border: 1px solid var(--line-strong);
  border-radius: 6px;
  background: var(--card);
}
.chip-input:focus-within {
  border-color: var(--accent);
  outline: 2px solid color-mix(in srgb, var(--accent) 28%, transparent);
  outline-offset: 1px;
}
.chip-input.invalid {
  border-color: #b42318;
}
.chip-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  max-width: 100%;
  margin: 0;
  padding: 0;
  list-style: none;
}
.chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  max-width: 100%;
  padding: 2px 4px 2px 9px;
  border: 1px solid var(--line-strong);
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--text);
  font-size: 13px;
  line-height: 1.5;
}
.chip > span {
  min-width: 0;
  overflow-wrap: anywhere;
}
.chip button {
  display: inline-grid;
  flex: 0 0 auto;
  place-items: center;
  width: 20px;
  height: 20px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--muted);
  font: inherit;
  font-size: 15px;
  line-height: 1;
  cursor: pointer;
}
.chip button:hover {
  background: color-mix(in srgb, var(--text) 12%, transparent);
  color: var(--text);
}
.chip button:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}
.chip-input input {
  flex: 1 1 8rem;
  min-width: 8rem;
  padding: 2px 4px;
  border: 0;
  background: transparent;
  color: var(--text);
  font: inherit;
  font-size: 14px;
}
.chip-input input:focus {
  outline: none;
}
.chip-input input:focus-visible {
  border-radius: 3px;
  outline: 2px solid color-mix(in srgb, var(--accent) 55%, transparent);
  outline-offset: 1px;
}
.admin-field-help {
  color: var(--muted);
  font-size: 12px;
}
:global(.dark) .chip-input.invalid {
  border-color: #ff9b8f;
}
</style>
