import { defineCollection } from "astro:content";
import { z } from "astro/zod";
import { glob } from "astro/loaders";
import { categoryNames, normalizeCategory } from "./data/post-options";
import {
  projectKinds,
  projectStatuses,
  projectTemplates,
} from "./data/project-options";
import { defaultLanguage, languages } from "./i18n";

const optionalText = z.preprocess(
  (value) =>
    typeof value === "string" && value.trim() === "" ? undefined : value,
  z.string().trim().optional(),
);
const optionalUrl = z.preprocess(
  (value) =>
    typeof value === "string" && value.trim() === "" ? undefined : value,
  z.string().url().optional(),
);

const posts = defineCollection({
  loader: glob({ pattern: "**/[^_]*.md", base: "./src/content/posts" }),
  schema: z.object({
    title: z.string().trim().min(1),
    description: z.string().trim().min(1),
    date: z.coerce.date(),
    // Optional: set when you revise a post so search engines see the update.
    updated: z.coerce.date().optional(),
    lang: z.enum(languages).default(defaultLanguage),
    category: z.preprocess(
      (value) => (typeof value === "string" ? normalizeCategory(value) : value),
      z.enum(categoryNames),
    ),
    // Optional slug of the project/product/service this article belongs to.
    // Edited in Pages CMS or frontmatter; the custom admin keeps it as an extra.
    project: z.preprocess(
      (value) =>
        typeof value === "string" && value.trim() === "" ? undefined : value,
      z.string().trim().optional(),
    ),
    // Editors (Pages CMS) may omit the field when empty; [] keeps the build green.
    tags: z.array(z.string().trim().min(1)).default([]),
    featured: z.boolean().default(false),
    draft: z.boolean().default(false),
  }),
});

const projects = defineCollection({
  loader: glob({ pattern: "**/[^_]*.md", base: "./src/content/projects" }),
  schema: z.object({
    title: z.string().trim().min(1),
    description: z.string().trim().min(1),
    date: z.coerce.date(),
    updated: z.coerce.date().optional(),
    lang: z.enum(languages).default(defaultLanguage),
    kind: z.enum(projectKinds).default("project"),
    status: z.enum(projectStatuses).default("active"),
    template: z.enum(projectTemplates).optional(),
    url: optionalUrl,
    repo: optionalUrl,
    icon: optionalText,
    tech: z.array(z.string().trim().min(1)).default([]),
    tags: z.array(z.string().trim().min(1)).default([]),
    featured: z.boolean().default(false),
    draft: z.boolean().default(false),
    order: z.number().int().optional(),
  }),
});

export const collections = { posts, projects };
