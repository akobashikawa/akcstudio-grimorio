<script setup lang="ts">
import { ref } from "vue";
import { normalizeTag } from "../../lib/frontmatter";

const props = defineProps<{
  modelValue: string[];
  id: string;
  invalid?: boolean;
}>();

const emit = defineEmits<{ "update:modelValue": [tags: string[]] }>();

const pending = ref("");
const helpId = `${props.id}-help`;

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
    <label class="admin-field-label" :for="id">Tags</label>
    <div class="chip-input" :class="{ invalid }">
      <ul v-if="modelValue.length" class="chip-list" :aria-describedby="helpId">
        <li v-for="(tag, index) in modelValue" :key="tag" class="chip">
          <span>{{ tag }}</span>
          <button
            type="button"
            :aria-label="`Remove tag ${tag}`"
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
        aria-label="Tags"
        :aria-describedby="helpId"
        :aria-invalid="invalid ? 'true' : undefined"
        @keydown.enter.prevent="commitPending"
        @keydown.backspace="removeLast"
      />
    </div>
    <small :id="helpId" class="admin-field-help">
      Enter to add. Commas stay inside the tag.
    </small>
  </div>
</template>
