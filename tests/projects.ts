import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import type { Language } from "../src/i18n";

const projectsDirectory = fileURLToPath(
  new URL("../src/content/projects", import.meta.url),
);

// Slugs of the published projects for a language. Mirrors the pages the
// content collection builds and the sitemap lists (drafts are excluded).
export function publishedProjects(lang: Language): string[] {
  return readdirSync(join(projectsDirectory, lang))
    .filter((file) => file.endsWith(".md") && !file.startsWith("_"))
    .filter((file) => {
      const source = readFileSync(join(projectsDirectory, lang, file), "utf8");
      const match = /^---\r?\n([\s\S]*?)\r?\n---/.exec(source);
      const data = match ? (parse(match[1]) ?? {}) : {};
      return data.draft !== true;
    })
    .map((file) => file.replace(/\.md$/, ""));
}
