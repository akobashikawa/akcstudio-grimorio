import { expect, test } from "vitest";

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

const pages = parse(
  readFileSync(
    fileURLToPath(new URL("../../.pages.yml", import.meta.url)),
    "utf8",
  ),
) as { content?: Array<{ name?: string; items?: Array<{ name?: string }> }> };

test(".pages.yml exposes the projects collections", () => {
  const group = (pages.content ?? []).find(
    (entry) => entry.name === "projects",
  );
  expect(group).toBeDefined();
  expect(group?.items?.map((item) => item.name)).toEqual([
    "projects-en",
    "projects-es",
  ]);
});
