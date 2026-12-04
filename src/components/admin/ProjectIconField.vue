<script setup lang="ts">
defineProps<{
  id: string;
  modelValue: string;
  invalid?: boolean;
  error?: string;
}>();

const emit = defineEmits<{
  "update:modelValue": [value: string];
}>();

// Split the examples so the Tailwind icon plugin does not treat the
// placeholder names as real icon candidates.
const lucideExample = ["icon-[lucide--", "name]"].join("");
const simpleIconsExample = ["icon-[simple-icons--", "name]"].join("");

function onInput(event: Event) {
  emit("update:modelValue", (event.target as HTMLInputElement).value);
}
</script>

<template>
  <div class="admin-field">
    <label class="admin-field-label" :for="id">Icon</label>
    <input
      :id="id"
      :value="modelValue"
      type="text"
      placeholder="icon-[lucide--package]"
      :class="{ invalid }"
      @input="onInput"
    />
    <small class="admin-field-help">
      Browse
      <a
        href="https://icon-sets.iconify.design/lucide/"
        target="_blank"
        rel="noreferrer"
        >Lucide</a
      >
      or
      <a
        href="https://icon-sets.iconify.design/simple-icons/"
        target="_blank"
        rel="noreferrer"
        >Simple Icons</a
      >. Use <code>{{ lucideExample }}</code> or
      <code>{{ simpleIconsExample }}</code
      >.
    </small>
    <small v-if="error" class="admin-field-error">
      {{ error }}
    </small>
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
.admin-field input {
  width: 100%;
  padding: 8px 10px;
  border: 1px solid var(--line-strong);
  border-radius: 6px;
  background: var(--card);
  color: var(--text);
  font: inherit;
  font-size: 14px;
}
.admin-field input:focus {
  border-color: var(--accent);
  outline: 2px solid color-mix(in srgb, var(--accent) 28%, transparent);
  outline-offset: 1px;
}
.admin-field .invalid {
  border-color: #b42318;
}
.admin-field-help {
  color: var(--muted);
  font-size: 12px;
  overflow-wrap: anywhere;
}
.admin-field-help a {
  color: var(--accent);
}
.admin-field-help code {
  font-family: var(--font-mono);
}
.admin-field-error {
  color: #b42318;
  font-size: 12px;
}
:global(.dark) .admin-field-error {
  color: #ff9b8f;
}
</style>
