export const projectKinds = ["project", "product", "service"] as const;
export type ProjectKind = (typeof projectKinds)[number];

export const projectStatuses = [
  "idea",
  "active",
  "paused",
  "shipped",
  "archived",
] as const;
export type ProjectStatus = (typeof projectStatuses)[number];

export const projectTemplates = ["moc", "landing"] as const;
export type ProjectTemplate = (typeof projectTemplates)[number];

export const projectKindLabelKeys = {
  project: "projects.kind.project",
  product: "projects.kind.product",
  service: "projects.kind.service",
} as const;

export const projectStatusLabelKeys = {
  idea: "projects.status.idea",
  active: "projects.status.active",
  paused: "projects.status.paused",
  shipped: "projects.status.shipped",
  archived: "projects.status.archived",
} as const;

// Complete literal classes so @iconify/tailwind4 can see them in the source.
export const projectKindIcons = {
  project: "icon-[lucide--folder-git-2]",
  product: "icon-[lucide--package]",
  service: "icon-[lucide--briefcase]",
} satisfies Record<ProjectKind, string>;

// Projects are Maps of Content by default. Products and services read better
// as landing pages unless frontmatter opts into another template.
export function defaultProjectTemplate(kind: ProjectKind): ProjectTemplate {
  return kind === "project" ? "moc" : "landing";
}
