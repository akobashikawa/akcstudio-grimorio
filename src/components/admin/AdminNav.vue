<script setup lang="ts">
export type AdminSection = "posts" | "projects" | "tags";

defineProps<{
  section: AdminSection;
}>();

const emit = defineEmits<{ navigate: [section: AdminSection] }>();

const sections: { value: AdminSection; label: string }[] = [
  { value: "posts", label: "Posts" },
  { value: "projects", label: "Projects" },
  { value: "tags", label: "Tags" },
];
</script>

<template>
  <nav class="admin-nav" aria-label="Admin sections">
    <button
      v-for="item in sections"
      :key="item.value"
      class="admin-nav-item"
      :class="{ active: section === item.value }"
      type="button"
      :aria-current="section === item.value ? 'page' : undefined"
      @click="emit('navigate', item.value)"
    >
      {{ item.label }}
    </button>
  </nav>
</template>

<style scoped>
.admin-nav {
  display: inline-flex;
  overflow: hidden;
  justify-self: start;
  border: 1px solid var(--line-strong);
  border-radius: 6px;
}
.admin-nav-item {
  padding: 7px 16px;
  border: 0;
  background: transparent;
  color: var(--muted);
  font: inherit;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
}
.admin-nav-item + .admin-nav-item {
  border-left: 1px solid var(--line);
}
.admin-nav-item:hover {
  color: var(--text);
}
.admin-nav-item.active {
  background: var(--accent-soft);
  color: var(--accent);
}
.admin-nav-item:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: -2px;
}
</style>
