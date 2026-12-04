import { expect, test, type Page } from "@playwright/test";
import { parsePostSource, serializePost } from "../src/lib/frontmatter";
import { serializeProject } from "../src/lib/project-frontmatter";

const OWNER = "akobashikawa";
const REPO = "akcstudio-grimorio";
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, PUT, PATCH, OPTIONS",
  "access-control-allow-headers":
    "authorization, x-github-api-version, content-type, accept",
  "access-control-expose-headers": "github-authentication-token-expiration",
};
const jsonResponse = (
  body: unknown,
  extra: Record<string, string> = {},
  status = 200,
) => ({
  status,
  headers: { ...CORS, "content-type": "application/json", ...extra },
  body: JSON.stringify(body),
});

// SPEC 04: the browser asks /api/auth/session/ for a short-lived access
// token; `astro preview` serves no on-demand routes, so every admin test
// stubs this endpoint instead of hitting the Worker.
const SESSION_PAYLOAD = {
  token: "write-token",
  login: "tester",
  expiresAt: Date.now() + 60 * 60 * 1000,
  canWrite: true,
};

const stubSession = (page: Page, payload: unknown, status = 200): void => {
  page.route("**/api/auth/session/", (route) =>
    route.fulfill({
      status,
      contentType: "application/json",
      body: JSON.stringify(payload),
    }),
  );
};

const stubPostListings = (page: Page): void => {
  page.route("https://api.github.com/**", async (route) => {
    const url = new URL(route.request().url());
    if (
      url.pathname ===
        `/repos/${OWNER}/${REPO}/contents/src/content/posts/en` ||
      url.pathname === `/repos/${OWNER}/${REPO}/contents/src/content/posts/es`
    ) {
      return route.fulfill(jsonResponse([]));
    }
    return route.fulfill({ status: 404, headers: CORS, body: "{}" });
  });
};

type TagFixture = {
  lang: "en" | "es";
  slug: string;
  title: string;
  tags: string[];
  draft?: boolean;
  updated?: string;
  extra?: Record<string, unknown>;
};

const tagPostSource = (fixture: TagFixture): string =>
  serializePost(
    {
      title: fixture.title,
      description: "A fixture post",
      date: "2026-01-02",
      ...(fixture.updated ? { updated: fixture.updated } : {}),
      lang: fixture.lang,
      category: "notes",
      tags: fixture.tags,
      featured: false,
      draft: fixture.draft ?? false,
    },
    "Fixture body.",
    fixture.extra,
  );

const TAG_FIXTURES: TagFixture[] = [
  {
    lang: "en",
    slug: "astro",
    title: "Astro post",
    tags: ["Astro", "test"],
    updated: "2026-01-01",
    extra: { serie: "fixture" },
  },
  {
    lang: "en",
    slug: "draft",
    title: "Draft post",
    tags: ["Astro"],
    draft: true,
  },
  {
    lang: "es",
    slug: "astro",
    title: "Post de Astro",
    tags: ["Astro", "astro"],
  },
];

// The rename tests need posts the change does not touch, to prove they stay
// out of the tree.
const RENAME_FIXTURES: TagFixture[] = [
  ...TAG_FIXTURES,
  {
    lang: "es",
    slug: "guia",
    title: "Guía de Astro",
    tags: ["astro"],
  },
  {
    lang: "en",
    slug: "other",
    title: "Other post",
    tags: ["Vue"],
  },
];

// Adds a tag that only exists in English and needs URL encoding.
const LINK_FIXTURES: TagFixture[] = [
  ...TAG_FIXTURES,
  {
    lang: "en",
    slug: "ethics",
    title: "Ethics post",
    tags: ["IA, ética"],
  },
];

type TagTreeEntry = {
  path: string;
  mode: string;
  type: string;
  content: string;
};

type TagApiCalls = {
  trees: Array<{ base_tree?: string; tree: TagTreeEntry[] }>;
  commits: Array<{ message?: string; tree?: string; parents?: string[] }>;
  patches: Array<{ sha?: string; force?: boolean }>;
  headSha: () => string;
  actionsCalls: () => number;
  deployHeads: () => string[];
  postCommitRefReads: () => number;
  setRefStatus: (status: number) => void;
  setPatchStatus: (status: number) => void;
};

const stubTagApi = (
  page: Page,
  fixtures: TagFixture[] = TAG_FIXTURES,
): TagApiCalls => {
  let headSha = "head-sha";
  let refStatus = 200;
  let patchStatus = 200;
  let actionsCalls = 0;
  let commitDone = false;
  let postCommitRefReads = 0;
  const deployHeads: string[] = [];
  const calls: TagApiCalls = {
    trees: [],
    commits: [],
    patches: [],
    headSha: () => headSha,
    actionsCalls: () => actionsCalls,
    deployHeads: () => deployHeads,
    postCommitRefReads: () => postCommitRefReads,
    setRefStatus: (status) => {
      refStatus = status;
    },
    setPatchStatus: (status) => {
      patchStatus = status;
    },
  };
  const repo = `/repos/${OWNER}/${REPO}`;

  page.route("https://api.github.com/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === "OPTIONS") {
      return route.fulfill({ status: 204, headers: CORS });
    }
    if (url.pathname === `${repo}/git/ref/heads/master`) {
      if (commitDone) postCommitRefReads += 1;
      if (refStatus !== 200) {
        return route.fulfill(
          jsonResponse({ message: "Bad ref" }, {}, refStatus),
        );
      }
      return route.fulfill(jsonResponse({ object: { sha: headSha } }));
    }
    if (
      request.method() === "GET" &&
      url.pathname === `${repo}/git/commits/${headSha}`
    ) {
      return route.fulfill(
        jsonResponse({ sha: headSha, tree: { sha: "base-tree-sha" } }),
      );
    }
    if (request.method() === "POST" && url.pathname === `${repo}/git/trees`) {
      calls.trees.push(
        JSON.parse(request.postData() ?? "{}") as TagApiCalls["trees"][0],
      );
      return route.fulfill(jsonResponse({ sha: "new-tree-sha" }, {}, 201));
    }
    if (request.method() === "POST" && url.pathname === `${repo}/git/commits`) {
      calls.commits.push(
        JSON.parse(request.postData() ?? "{}") as TagApiCalls["commits"][0],
      );
      return route.fulfill(jsonResponse({ sha: "new-commit-sha" }, {}, 201));
    }
    if (
      request.method() === "PATCH" &&
      url.pathname === `${repo}/git/refs/heads/master`
    ) {
      const body = JSON.parse(request.postData() ?? "{}") as {
        sha?: string;
      };
      calls.patches.push(body);
      if (patchStatus !== 200) {
        return route.fulfill(
          jsonResponse(
            { message: "Update is not a fast forward" },
            {},
            patchStatus,
          ),
        );
      }
      headSha = body.sha ?? "new-commit-sha";
      commitDone = true;
      return route.fulfill(jsonResponse({ object: { sha: headSha } }));
    }
    if (url.pathname === `${repo}/actions/runs`) {
      actionsCalls += 1;
      deployHeads.push(url.searchParams.get("head_sha") ?? "");
      return route.fulfill(jsonResponse({ total_count: 0, workflow_runs: [] }));
    }
    for (const lang of ["en", "es"] as const) {
      if (url.pathname === `${repo}/contents/src/content/posts/${lang}`) {
        const items = fixtures
          .filter((fixture) => fixture.lang === lang)
          .map((fixture) => ({
            type: "file",
            name: `${fixture.slug}.md`,
            path: `src/content/posts/${lang}/${fixture.slug}.md`,
            sha: `${lang}-${fixture.slug}-sha`,
          }));
        return route.fulfill(jsonResponse(items));
      }
    }
    const file = url.pathname.match(
      /\/contents\/src\/content\/posts\/(en|es)\/([^/]+)\.md$/,
    );
    if (file) {
      const [, lang, slug] = file;
      const fixture = fixtures.find(
        (candidate) => candidate.lang === lang && candidate.slug === slug,
      );
      if (!fixture) {
        return route.fulfill({ status: 404, headers: CORS, body: "{}" });
      }
      return route.fulfill(
        jsonResponse({
          type: "file",
          name: `${slug}.md`,
          path: `src/content/posts/${lang}/${slug}.md`,
          sha: `${lang}-${slug}-sha`,
          content: Buffer.from(tagPostSource(fixture), "utf8").toString(
            "base64",
          ),
          encoding: "base64",
        }),
      );
    }
    return route.fulfill({ status: 404, headers: CORS, body: "{}" });
  });

  return calls;
};

async function openTagsView(
  page: Page,
  fixtures: TagFixture[] = TAG_FIXTURES,
): Promise<TagApiCalls> {
  await page.addInitScript(() => {
    localStorage.setItem("grimorio.admin", "1");
  });
  stubSession(page, SESSION_PAYLOAD);
  const calls = stubTagApi(page, fixtures);
  await page.goto("/admin/");
  await expect(page.getByText("@tester")).toBeVisible();
  await page
    .getByRole("navigation", { name: "Admin sections" })
    .getByRole("button", { name: "Tags" })
    .click();
  return calls;
}

test("Admin shows the login card when unauthenticated", async ({ page }) => {
  stubSession(page, { error: "unauthenticated" }, 401);
  await page.goto("/admin/");

  await expect(
    page.getByRole("heading", { name: "Content editor", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Connect with GitHub", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("alert")).toBeHidden();

  const loginLink = page.getByRole("link", {
    name: /Connect with GitHub/,
  });
  await expect(loginLink).toHaveAttribute(
    "href",
    /^\/api\/auth\/login\/\?next=%2Fadmin%2F$/,
  );

  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    "content",
    /noindex/,
  );
});

test("Admin is blocked in robots.txt", async ({ request }) => {
  const response = await request.get("/robots.txt");
  expect(await response.text()).toContain("Disallow: /admin/");
});

test("Admin shows the permission error when the session cannot write", async ({
  page,
}) => {
  stubSession(page, {
    token: "read-token",
    login: "reader",
    expiresAt: Date.now() + 60 * 60 * 1000,
    canWrite: false,
  });
  await page.goto("/admin/");

  await expect(page.getByRole("alert")).toContainText(/write access/i);
  await expect(page.getByText("@reader")).toBeHidden();
});

test("Admin loads the list with a session and purges legacy keys", async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem("grimorio.github.token", "legacy-token");
    localStorage.setItem("grimorio.github.writeVerified", "1");
  });
  stubSession(page, SESSION_PAYLOAD);
  stubPostListings(page);

  await page.goto("/admin/");
  await expect(page.getByText("@tester")).toBeVisible();
  expect(
    await page.evaluate(() => localStorage.getItem("grimorio.admin")),
  ).toBe("1");
  expect(
    await page.evaluate(() => localStorage.getItem("grimorio.github.token")),
  ).toBeNull();
  expect(
    await page.evaluate(() =>
      localStorage.getItem("grimorio.github.writeVerified"),
    ),
  ).toBeNull();
});

test("Tags view lists every tag with per-language counts", async ({ page }) => {
  await openTagsView(page);

  await expect(
    page.getByRole("heading", { name: "Tags", exact: true }),
  ).toBeVisible();

  const table = page.getByRole("table", { name: "Tags" });
  await expect(table.getByRole("rowheader")).toHaveText([
    "Astro",
    "astro",
    "test",
  ]);

  const astro = table
    .getByRole("rowheader", { name: "Astro", exact: true })
    .locator("..");
  const astroCells = astro.getByRole("cell");
  await expect(astroCells.nth(0)).toHaveText("2");
  await expect(astroCells.nth(1)).toHaveText("1");
  await expect(astroCells.nth(2)).toHaveText("3");

  const lowerAstro = table
    .getByRole("rowheader", { name: "astro", exact: true })
    .locator("..");
  const lowerCells = lowerAstro.getByRole("cell");
  await expect(lowerCells.nth(0)).toHaveText("0");
  await expect(lowerCells.nth(1)).toHaveText("1");
  await expect(lowerCells.nth(2)).toHaveText("1");
});

test("The tag counts link to the public list in each language", async ({
  page,
}) => {
  await openTagsView(page, LINK_FIXTURES);

  const table = page.getByRole("table", { name: "Tags" });
  const row = (tag: string) =>
    table.getByRole("rowheader", { name: tag, exact: true }).locator("..");

  const astro = row("Astro");
  await expect(
    astro.getByRole("link", {
      name: "View English posts tagged Astro",
      exact: true,
    }),
  ).toHaveAttribute("href", "/en/posts/?tag=Astro");
  await expect(
    astro.getByRole("link", {
      name: "View Spanish posts tagged Astro",
      exact: true,
    }),
  ).toHaveAttribute("href", "/es/posts/?tag=Astro");

  const lowerAstro = row("astro");
  await expect(
    lowerAstro.getByRole("link", {
      name: "View English posts tagged astro",
      exact: true,
    }),
  ).toHaveCount(0);
  await expect(lowerAstro.getByRole("cell").nth(0)).toHaveText("0");
  await expect(
    lowerAstro.getByRole("link", {
      name: "View Spanish posts tagged astro",
      exact: true,
    }),
  ).toHaveAttribute("href", "/es/posts/?tag=astro");

  const ethics = row("IA, ética");
  await expect(
    ethics.getByRole("link", {
      name: "View English posts tagged IA, ética",
      exact: true,
    }),
  ).toHaveAttribute("href", "/en/posts/?tag=IA%2C%20%C3%A9tica");
  await expect(
    ethics.getByRole("link", {
      name: "View Spanish posts tagged IA, ética",
      exact: true,
    }),
  ).toHaveCount(0);
  await expect(ethics.getByRole("cell").nth(1)).toHaveText("0");
});

test("Renaming a tag creates a single atomic commit", async ({ page }) => {
  const calls = await openTagsView(page, RENAME_FIXTURES);

  await page
    .getByRole("button", { name: "Rename tag Astro", exact: true })
    .click();
  const input = page.getByLabel("New name for tag Astro", { exact: true });
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("Astro");
  await expect(page.getByRole("button", { name: "Save" })).toBeDisabled();

  await input.fill("");
  await expect(page.getByRole("button", { name: "Save" })).toBeDisabled();
  await input.press("Escape");
  await expect(input).toBeHidden();

  await page
    .getByRole("button", { name: "Rename tag Astro", exact: true })
    .click();
  const renamedInput = page.getByLabel("New name for tag Astro", {
    exact: true,
  });
  await renamedInput.fill("AstroJS");
  await expect(page.getByRole("button", { name: "Save" })).toBeEnabled();
  await renamedInput.press("Enter");

  const preview = page.getByRole("region", { name: "Tag change preview" });
  await expect(preview).toContainText('Rename tag "Astro"');
  await expect(preview).toContainText("This will update 3 posts:");
  await expect(preview).toContainText("src/content/posts/en/astro.md");
  await expect(preview).toContainText("src/content/posts/en/draft.md");
  await expect(preview).toContainText("src/content/posts/es/astro.md");
  await expect(preview.getByRole("listitem")).toHaveCount(3);

  await preview.getByRole("button", { name: "Cancel" }).click();
  await expect(preview).toBeHidden();
  expect(calls.trees).toHaveLength(0);

  await page
    .getByRole("button", { name: "Rename tag Astro", exact: true })
    .click();
  await page
    .getByLabel("New name for tag Astro", { exact: true })
    .fill("AstroJS");
  await page
    .getByLabel("New name for tag Astro", { exact: true })
    .press("Enter");
  await expect(preview).toBeVisible();

  await page.getByRole("button", { name: "Confirm rename" }).click();

  await expect(page.locator(".admin-success")).toHaveText(
    'Renamed "Astro" to "AstroJS" in 3 posts.',
  );
  expect(calls.trees).toHaveLength(1);
  expect(calls.commits).toHaveLength(1);
  expect(calls.patches).toHaveLength(1);

  const tree = calls.trees[0];
  expect(tree.base_tree).toBe("base-tree-sha");
  expect(tree.tree.map((entry) => entry.path).sort()).toEqual([
    "src/content/posts/en/astro.md",
    "src/content/posts/en/draft.md",
    "src/content/posts/es/astro.md",
  ]);
  expect(
    tree.tree.every(
      (entry) => entry.mode === "100644" && entry.type === "blob",
    ),
  ).toBe(true);
  expect(tree.tree.some((entry) => entry.path.endsWith("other.md"))).toBe(
    false,
  );

  const contents = new Map(
    tree.tree.map((entry) => [entry.path, entry.content]),
  );
  const renamed = parsePostSource(
    contents.get("src/content/posts/en/astro.md") ?? "",
    "en",
  );
  expect(renamed.frontmatter.tags).toEqual(["AstroJS", "test"]);
  expect(renamed.frontmatter.updated).toBe("2026-01-01");
  expect(renamed.unknownFrontmatter).toEqual({ serie: "fixture" });
  expect(renamed.body).toContain("Fixture body.");

  expect(calls.commits[0].message).toBe("cms: rename tag Astro to AstroJS");
  expect(calls.commits[0].tree).toBe("new-tree-sha");
  expect(calls.commits[0].parents).toEqual(["head-sha"]);
  expect(calls.patches[0]).toEqual({
    sha: "new-commit-sha",
    force: false,
  });
  expect(calls.headSha()).toBe("new-commit-sha");
  await expect.poll(() => calls.postCommitRefReads()).toBeGreaterThanOrEqual(1);
  await expect
    .poll(() => calls.deployHeads().includes("new-commit-sha"))
    .toBe(true);
});

test("Renaming to an existing tag merges and deduplicates", async ({
  page,
}) => {
  const calls = await openTagsView(page, RENAME_FIXTURES);

  await page
    .getByRole("button", { name: "Rename tag astro", exact: true })
    .click();
  const input = page.getByLabel("New name for tag astro", { exact: true });
  await input.fill("Astro");
  await input.press("Enter");

  const preview = page.getByRole("region", { name: "Tag change preview" });
  await expect(preview).toContainText("This will update 2 posts:");
  await expect(preview).toContainText(
    '"Astro" already exists in 3 posts. The lists will be merged.',
  );
  await expect(preview.getByRole("listitem")).toHaveCount(2);

  await page.getByRole("button", { name: "Confirm rename" }).click();

  await expect(page.locator(".admin-success")).toHaveText(
    'Renamed "astro" to "Astro" in 2 posts.',
  );
  expect(calls.trees).toHaveLength(1);
  const tree = calls.trees[0];
  expect(tree.tree.map((entry) => entry.path).sort()).toEqual([
    "src/content/posts/es/astro.md",
    "src/content/posts/es/guia.md",
  ]);

  const contents = new Map(
    tree.tree.map((entry) => [entry.path, entry.content]),
  );
  expect(
    parsePostSource(contents.get("src/content/posts/es/astro.md") ?? "", "es")
      .frontmatter.tags,
  ).toEqual(["Astro"]);
  expect(
    parsePostSource(contents.get("src/content/posts/es/guia.md") ?? "", "es")
      .frontmatter.tags,
  ).toEqual(["Astro"]);

  expect(calls.commits[0].message).toBe("cms: rename tag astro to Astro");
});

test("Deleting a tag removes it from every post and writes tags: []", async ({
  page,
}) => {
  const calls = await openTagsView(page, RENAME_FIXTURES);

  await page
    .getByRole("button", { name: "Delete tag Astro", exact: true })
    .click();

  const preview = page.getByRole("region", { name: "Tag change preview" });
  await expect(preview).toContainText('Delete tag "Astro"');
  await expect(preview).toContainText("This will update 3 posts:");
  await expect(preview.getByRole("listitem")).toHaveCount(3);

  await page.getByRole("button", { name: "Confirm delete" }).click();

  await expect(page.locator(".admin-success")).toHaveText(
    'Deleted "Astro" from 3 posts.',
  );
  expect(calls.trees).toHaveLength(1);
  expect(calls.commits).toHaveLength(1);
  expect(calls.patches).toHaveLength(1);

  const tree = calls.trees[0];
  expect(tree.tree.map((entry) => entry.path).sort()).toEqual([
    "src/content/posts/en/astro.md",
    "src/content/posts/en/draft.md",
    "src/content/posts/es/astro.md",
  ]);
  expect(tree.tree.some((entry) => entry.path.endsWith("other.md"))).toBe(
    false,
  );

  const contents = new Map(
    tree.tree.map((entry) => [entry.path, entry.content]),
  );
  expect(
    parsePostSource(contents.get("src/content/posts/en/astro.md") ?? "", "en")
      .frontmatter.tags,
  ).toEqual(["test"]);
  expect(
    parsePostSource(contents.get("src/content/posts/es/astro.md") ?? "", "es")
      .frontmatter.tags,
  ).toEqual(["astro"]);
  const emptyTags = contents.get("src/content/posts/en/draft.md") ?? "";
  expect(emptyTags).toContain("tags: []");
  expect(parsePostSource(emptyTags, "en").frontmatter.tags).toEqual([]);

  expect(calls.commits[0].message).toBe("cms: delete tag Astro");
});

test("A ref that moved during the write publishes nothing and asks to refresh", async ({
  page,
}) => {
  const calls = await openTagsView(page, RENAME_FIXTURES);

  await page
    .getByRole("button", { name: "Delete tag Astro", exact: true })
    .click();
  calls.setPatchStatus(422);
  await page.getByRole("button", { name: "Confirm delete" }).click();

  await expect(page.getByRole("alert")).toHaveText(
    "The repository changed while preparing this change. Nothing was published. Refresh the tags and try again.",
  );
  await expect(page.locator(".admin-success")).toBeHidden();
  expect(calls.headSha()).toBe("head-sha");
  expect(calls.patches).toHaveLength(1);
  expect(calls.actionsCalls()).toBe(0);
  await expect(
    page.getByRole("heading", { name: "Tags", exact: true }),
  ).toBeVisible();
});

test("An expired session returns to the login", async ({ page }) => {
  const calls = await openTagsView(page, RENAME_FIXTURES);

  await page
    .getByRole("button", { name: "Delete tag Astro", exact: true })
    .click();
  calls.setRefStatus(401);
  await page.getByRole("button", { name: "Confirm delete" }).click();

  await expect(
    page.getByRole("heading", { name: "Connect with GitHub", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Your GitHub session expired. Connect again."),
  ).toBeVisible();
  expect(calls.trees).toHaveLength(0);
  expect(calls.commits).toHaveLength(0);
  expect(calls.actionsCalls()).toBe(0);
});

test("A 403 shows the permissions error", async ({ page }) => {
  const calls = await openTagsView(page, RENAME_FIXTURES);

  await page
    .getByRole("button", { name: "Delete tag Astro", exact: true })
    .click();
  calls.setPatchStatus(403);
  await page.getByRole("button", { name: "Confirm delete" }).click();

  const alert = page.getByRole("alert");
  await expect(alert).toContainText("GitHub denied access");
  await expect(alert).toContainText("Contents: Read and write");
  await expect(page.locator(".admin-success")).toBeHidden();
  expect(calls.headSha()).toBe("head-sha");
  expect(calls.actionsCalls()).toBe(0);
});

test("The tags table scrolls inside its container at 375 px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await openTagsView(page, RENAME_FIXTURES);

  const overflow = await page.evaluate(() => ({
    page: document.documentElement.scrollWidth,
    viewport: window.innerWidth,
  }));
  expect(overflow.page).toBeLessThanOrEqual(overflow.viewport);
  expect(
    await page
      .getByRole("region", { name: "Tags table" })
      .evaluate((element) => element.scrollWidth > element.clientWidth),
  ).toBe(true);
});

test("New post creates one file in the chosen language", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("grimorio.admin", "1");
  });
  stubSession(page, SESSION_PAYLOAD);

  const contents = `/repos/${OWNER}/${REPO}/contents/src/content/posts`;
  const puts: {
    lang: string;
    slug: string;
    body: Record<string, unknown>;
  }[] = [];

  await page.route("https://api.github.com/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === "OPTIONS") {
      return route.fulfill({ status: 204, headers: CORS });
    }
    if (
      url.pathname === `${contents}/en` ||
      url.pathname === `${contents}/es`
    ) {
      return route.fulfill(jsonResponse([]));
    }
    if (
      request.method() === "GET" &&
      /\/contents\/src\/content\/posts\/(en|es)\/[^/]+$/.test(url.pathname)
    ) {
      return route.fulfill({ status: 404, headers: CORS, body: "{}" });
    }
    if (request.method() === "PUT" && url.pathname.startsWith(`${contents}/`)) {
      const parts = url.pathname.split("/");
      const slug = (parts.pop() ?? "").replace(/\.md$/, "");
      const lang = parts.pop() ?? "";
      puts.push({
        lang,
        slug,
        body: JSON.parse(request.postData() ?? "{}") as Record<string, unknown>,
      });
      return route.fulfill(
        jsonResponse(
          { content: { sha: "file-sha" }, commit: { sha: "commit-sha" } },
          {},
          201,
        ),
      );
    }
    return route.fulfill({ status: 404, headers: CORS, body: "{}" });
  });

  await page.goto("/admin/");
  await expect(page.getByText("@tester")).toBeVisible();

  await page.getByRole("button", { name: "Spanish", exact: true }).click();
  await page.getByRole("button", { name: "New post", exact: true }).click();
  await expect(page.getByLabel("Language")).toHaveValue("es");
  await page.getByRole("button", { name: /Back to posts/ }).click();
  await page.getByRole("button", { name: "All", exact: true }).click();
  await page.getByRole("button", { name: "New post", exact: true }).click();

  await expect(page.getByLabel("Language")).toHaveValue("en");
  await page.getByLabel("Title").fill("Canción de otoño");
  await page.getByRole("button", { name: "Generate from title" }).click();
  await expect(page.getByLabel("Slug")).toHaveValue("cancion-de-otono");
  await page.getByLabel("Description").fill("Una canción de otoño.");
  await page.getByLabel("Body", { exact: true }).fill("Cuerpo de prueba.");

  await page.getByRole("button", { name: "Create post" }).click();
  await expect(page.locator(".admin-success")).toContainText(
    "Created posts/en/cancion-de-otono.md.",
  );
  await expect(
    page.getByRole("heading", { name: "Posts", exact: true }),
  ).toBeVisible();

  expect(puts).toHaveLength(1);
  expect(puts[0].lang).toBe("en");
  expect(puts[0].slug).toBe("cancion-de-otono");
  expect(puts[0].body.message).toBe("cms: create posts/en/cancion-de-otono.md");
  const markdown = Buffer.from(String(puts[0].body.content), "base64").toString(
    "utf8",
  );
  expect(markdown).toContain("title: Canción de otoño");
  expect(markdown).toContain("lang: en");
  expect(markdown).toContain("tags: []");
  expect(markdown).toContain("draft: true");
  expect(markdown).toContain("Cuerpo de prueba.");
});

test("Admin prefills a translation from the query", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("grimorio.admin", "1");
  });
  stubSession(page, SESSION_PAYLOAD);

  const contents = `/repos/${OWNER}/${REPO}/contents/src/content/posts`;
  const source = [
    "---",
    'title: "Welcome"',
    'description: "English description"',
    "date: 2026-01-02",
    "lang: en",
    "category: notes",
    'tags: ["Astro", "IA, ética"]',
    "featured: true",
    "draft: false",
    "---",
    "",
    "English body.",
    "",
  ].join("\n");

  await page.route("https://api.github.com/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === "OPTIONS") {
      return route.fulfill({ status: 204, headers: CORS });
    }
    if (
      url.pathname === `${contents}/en` ||
      url.pathname === `${contents}/es`
    ) {
      return route.fulfill(jsonResponse([]));
    }
    if (url.pathname === `${contents}/en/welcome.md`) {
      return route.fulfill(
        jsonResponse({
          type: "file",
          name: "welcome.md",
          path: "src/content/posts/en/welcome.md",
          sha: "source-sha",
          content: Buffer.from(source, "utf8").toString("base64"),
          encoding: "base64",
        }),
      );
    }
    return route.fulfill({ status: 404, headers: CORS, body: "{}" });
  });

  await page.goto("/admin/?new=1&lang=es&fromLang=en&fromSlug=welcome");

  await expect(
    page.getByRole("heading", { name: "New post", exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("Language")).toHaveValue("es");
  await expect(page.getByLabel("Slug")).toHaveValue("welcome");
  await expect(page.getByLabel("Title")).toHaveValue("Welcome");
  await expect(page.getByLabel("Description")).toHaveValue(
    "English description",
  );
  await expect(page.getByLabel("Tags")).toHaveValue("");
  await expect(page.locator(".chip-input .chip span")).toHaveText([
    "Astro",
    "IA, ética",
  ]);
  await expect(
    page.getByRole("button", { name: "Remove tag Astro" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Remove tag IA, ética" }),
  ).toBeVisible();
  await expect(page.getByLabel("Featured")).toBeChecked();
  await expect(page.getByLabel("Draft (hidden from the site)")).toBeChecked();
  await expect(page.getByLabel("Body", { exact: true })).toHaveValue(
    /English body\./,
  );
});

test("404 hides the missing-post shortcut when not signed in", async ({
  page,
}) => {
  const html = await missingTranslation404(page);
  await page.route("**/es/posts/**", (route) =>
    route.fulfill({ status: 404, contentType: "text/html", body: html }),
  );

  await page.goto("/es/posts/only-in-english/");
  await expect(page.locator("#missing-post-link")).toBeHidden();
});

test("404 offers the missing translation when signed in", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("grimorio.admin", "1");
  });

  const html = await missingTranslation404(page);
  await page.route("**/es/posts/**", (route) =>
    route.fulfill({ status: 404, contentType: "text/html", body: html }),
  );

  await page.goto("/es/posts/only-in-english/");
  const link = page.locator("#missing-post-link");
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute(
    "href",
    "/admin/?new=1&lang=es&fromLang=en&fromSlug=only-in-english",
  );
  await expect(link).toContainText("Crearlo en este idioma");
  await expect(page.locator("#old-archive-cta")).toBeHidden();
});

test("404 points anonymous readers to the previous site", async ({ page }) => {
  const html = await missingTranslation404(page);
  await page.route("**/es/posts/**", (route) =>
    route.fulfill({ status: 404, contentType: "text/html", body: html }),
  );

  await page.goto("/es/posts/only-in-english/");
  await expect(page.locator("#old-archive-cta")).toBeVisible();
  await expect(page.locator("#old-archive-link")).toHaveAttribute(
    "href",
    "https://old.akcstudio.com/posts/only-in-english/",
  );
});

const WELCOME_PATH = `/repos/${OWNER}/${REPO}/contents/src/content/posts/en/welcome.md`;
const WELCOME_MD = [
  "---",
  'title: "Welcome"',
  'description: "English description"',
  "date: 2026-01-02",
  "lang: en",
  "category: notes",
  'tags: ["Astro"]',
  "featured: true",
  "draft: false",
  "---",
  "",
  "English body.",
  "",
].join("\n");

const ES_WELCOME_PATH = `/repos/${OWNER}/${REPO}/contents/src/content/posts/es/bienvenido.md`;
const ES_WELCOME_MD = WELCOME_MD.replace("lang: en", "lang: es").replace(
  'title: "Welcome"',
  'title: "Bienvenido"',
);

// WELCOME_MD is legacy admin style; this is what the canonical writer makes of
// it, so saving it back without edits must be a no-op.
const CANONICAL_WELCOME = (() => {
  const parsed = parsePostSource(WELCOME_MD, "en");
  return serializePost(
    parsed.frontmatter,
    parsed.body,
    parsed.unknownFrontmatter,
  );
})();

const fileResponse = (body: string = WELCOME_MD) =>
  jsonResponse({
    type: "file",
    name: "welcome.md",
    path: "src/content/posts/en/welcome.md",
    sha: "file-sha",
    content: Buffer.from(body, "utf8").toString("base64"),
    encoding: "base64",
  });

const welcomeListing = () =>
  jsonResponse([
    {
      type: "file",
      name: "welcome.md",
      path: "src/content/posts/en/welcome.md",
      sha: "listing-sha",
    },
  ]);

type ProjectOption = {
  lang: "en" | "es";
  slug: string;
  title: string;
  draft?: boolean;
};

const PROJECT_OPTIONS: ProjectOption[] = [
  {
    lang: "en",
    slug: "akcstudio-grimorio",
    title: "AKC Studio - Grimorio",
  },
  {
    lang: "en",
    slug: "otro-proyecto",
    title: "Otro proyecto",
    draft: true,
  },
  {
    lang: "es",
    slug: "akcstudio-grimorio",
    title: "AKC Studio - Grimorio",
  },
];

const projectOptionSource = (project: ProjectOption) =>
  serializeProject(
    {
      title: project.title,
      description: "A fixture project.",
      date: "2026-01-02",
      lang: project.lang,
      kind: "project",
      status: "active",
      template: "moc",
      tech: [],
      tags: [],
      featured: false,
      draft: project.draft ?? false,
    },
    "Project body.",
  );

/** Stub session + listings so the list shows one post (en/welcome). */
async function openListWithWelcomePost(page: Page, fileBody = WELCOME_MD) {
  await page.addInitScript(() => {
    localStorage.setItem("grimorio.admin", "1");
  });
  stubSession(page, SESSION_PAYLOAD);
  const deletes: Record<string, unknown>[] = [];
  await page.route("https://api.github.com/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === "OPTIONS") {
      return route.fulfill({ status: 204, headers: CORS });
    }
    if (
      url.pathname === `/repos/${OWNER}/${REPO}/contents/src/content/posts/en`
    ) {
      return route.fulfill(welcomeListing());
    }
    if (
      url.pathname === `/repos/${OWNER}/${REPO}/contents/src/content/posts/es`
    ) {
      return route.fulfill(jsonResponse([]));
    }
    for (const lang of ["en", "es"] as const) {
      if (
        url.pathname ===
        `/repos/${OWNER}/${REPO}/contents/src/content/projects/${lang}`
      ) {
        return route.fulfill(
          jsonResponse(
            PROJECT_OPTIONS.filter((project) => project.lang === lang).map(
              (project) => ({
                type: "file",
                name: `${project.slug}.md`,
                path: `src/content/projects/${lang}/${project.slug}.md`,
                sha: `${lang}-${project.slug}-sha`,
              }),
            ),
          ),
        );
      }
    }
    const projectFile = url.pathname.match(
      /\/contents\/src\/content\/projects\/(en|es)\/([^/]+)\.md$/,
    );
    if (projectFile) {
      const [, lang, slug] = projectFile;
      const project = PROJECT_OPTIONS.find(
        (candidate) => candidate.lang === lang && candidate.slug === slug,
      );
      if (!project) {
        return route.fulfill({ status: 404, headers: CORS, body: "{}" });
      }
      return route.fulfill(
        jsonResponse({
          type: "file",
          name: `${slug}.md`,
          path: `src/content/projects/${lang}/${slug}.md`,
          sha: `${lang}-${slug}-sha`,
          content: Buffer.from(projectOptionSource(project), "utf8").toString(
            "base64",
          ),
          encoding: "base64",
        }),
      );
    }
    if (url.pathname === WELCOME_PATH && request.method() === "GET") {
      return route.fulfill(fileResponse(fileBody));
    }
    if (url.pathname === WELCOME_PATH && request.method() === "DELETE") {
      deletes.push(
        JSON.parse(request.postData() ?? "{}") as Record<string, unknown>,
      );
      return route.fulfill(jsonResponse({ commit: { sha: "commit-sha" } }));
    }
    return route.fulfill({ status: 404, headers: CORS, body: "{}" });
  });
  await page.goto("/admin/");
  await expect(page.getByText("@tester")).toBeVisible();
  return { deletes };
}

test("List deletes a post after confirmation", async ({ page }) => {
  const { deletes } = await openListWithWelcomePost(page);

  await page.getByRole("button", { name: "Delete post en/welcome" }).click();
  await expect(page.getByText("src/content/posts/en/welcome.md")).toBeVisible();
  await page.getByRole("button", { name: "Delete", exact: true }).click();

  await expect(page.locator(".admin-success")).toContainText(
    "Deleted posts/en/welcome.md.",
  );
  await expect(page).toHaveURL(/\/admin\/$/);
  await expect(
    page.getByRole("heading", { name: "Posts", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Welcome", { exact: true })).toBeHidden();
  expect(deletes).toHaveLength(1);
  expect(deletes[0].sha).toBe("file-sha");
  expect(deletes[0].message).toBe("cms: delete posts/en/welcome.md");
  expect(deletes[0].branch).toBe("master");
});

test("Editor keeps unknown frontmatter keys when saving", async ({ page }) => {
  const source = WELCOME_MD.replace("draft: false", "serie: x\ndraft: false");
  const puts: { content: string }[] = [];
  await openListWithWelcomePost(page, source);

  // Registered after the helper: this route wins for welcome.md and lets the
  // save reach the test instead of the helper's 404.
  await page.route(`**${WELCOME_PATH}`, async (route) => {
    const request = route.request();
    if (request.method() === "PUT") {
      puts.push(JSON.parse(request.postData() ?? "{}") as { content: string });
      return route.fulfill(
        jsonResponse({
          content: { sha: "file-sha-2" },
          commit: { sha: "commit-sha" },
        }),
      );
    }
    return route.fulfill(fileResponse(source));
  });

  await page.getByRole("button", { name: "Edit post en/welcome" }).click();
  await expect(
    page.getByRole("heading", { name: "Edit post", exact: true }),
  ).toBeVisible();
  await page
    .getByLabel("Body", { exact: true })
    .fill("English body.\n\nExtra paragraph.\n");
  await page.getByRole("button", { name: "Save changes" }).click();

  await expect.poll(() => puts.length).toBe(1);
  const markdown = Buffer.from(puts[0].content, "base64").toString("utf8");
  expect(markdown).toContain("serie: x");
  expect(markdown).toMatch(/draft: false\nserie: x\n/);
});

test("Editor header links to the public post in its language", async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem("grimorio.admin", "1");
  });
  stubSession(page, SESSION_PAYLOAD);
  await page.route("https://api.github.com/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === "OPTIONS") {
      return route.fulfill({ status: 204, headers: CORS });
    }
    if (
      url.pathname === `/repos/${OWNER}/${REPO}/contents/src/content/posts/en`
    ) {
      return route.fulfill(welcomeListing());
    }
    if (
      url.pathname === `/repos/${OWNER}/${REPO}/contents/src/content/posts/es`
    ) {
      return route.fulfill(
        jsonResponse([
          {
            type: "file",
            name: "bienvenido.md",
            path: "src/content/posts/es/bienvenido.md",
            sha: "listing-sha-es",
          },
        ]),
      );
    }
    if (url.pathname === WELCOME_PATH && request.method() === "GET") {
      return route.fulfill(fileResponse(WELCOME_MD));
    }
    if (url.pathname === ES_WELCOME_PATH && request.method() === "GET") {
      return route.fulfill(fileResponse(ES_WELCOME_MD));
    }
    return route.fulfill({ status: 404, headers: CORS, body: "{}" });
  });
  await page.goto("/admin/");
  await expect(page.getByText("@tester")).toBeVisible();

  await page.getByRole("button", { name: "Edit post en/welcome" }).click();
  const englishLink = page.getByRole("link", { name: "en/welcome" });
  await expect(englishLink).toHaveAttribute("href", "/en/posts/welcome/");
  await expect(englishLink).toHaveAttribute("target", "_blank");

  await page.getByRole("button", { name: "Back to posts" }).first().click();
  await page.getByRole("button", { name: "Edit post es/bienvenido" }).click();
  await expect(
    page.getByRole("link", { name: "es/bienvenido" }),
  ).toHaveAttribute("href", "/es/posts/bienvenido/");
});

test("List links a post to its public page, category and tags", async ({
  page,
}) => {
  await openListWithWelcomePost(page);

  const row = page.getByRole("listitem").filter({ hasText: "Welcome" });
  const postLink = row.getByRole("link", { name: "en/welcome", exact: true });
  await expect(postLink).toHaveAttribute("href", "/en/posts/welcome/");
  await expect(postLink).toHaveAttribute("target", "_blank");
  await expect(
    row.getByRole("link", { name: "View English posts in category notes" }),
  ).toHaveAttribute("href", "/en/posts/?category=notes");
  await expect(
    row.getByRole("link", { name: "View English posts tagged Astro" }),
  ).toHaveAttribute("href", "/en/posts/?tag=Astro");
  await expect(
    row.getByRole("button", { name: "Edit post en/welcome" }),
  ).toBeVisible();
});

test("List keeps draft posts unlinked from a public page", async ({ page }) => {
  await openListWithWelcomePost(
    page,
    WELCOME_MD.replace("draft: false", "draft: true"),
  );

  const row = page.getByRole("listitem").filter({ hasText: "Welcome" });
  await expect(row.getByText("en/welcome", { exact: true })).toBeVisible();
  await expect(row.getByRole("link", { name: "en/welcome" })).toHaveCount(0);
  await expect(
    row.getByRole("button", { name: "Edit post en/welcome" }),
  ).toBeVisible();
});

test("List localizes the post, category and tag links", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("grimorio.admin", "1");
  });
  stubSession(page, SESSION_PAYLOAD);
  await page.route("https://api.github.com/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === "OPTIONS") {
      return route.fulfill({ status: 204, headers: CORS });
    }
    if (
      url.pathname === `/repos/${OWNER}/${REPO}/contents/src/content/posts/en`
    ) {
      return route.fulfill(welcomeListing());
    }
    if (
      url.pathname === `/repos/${OWNER}/${REPO}/contents/src/content/posts/es`
    ) {
      return route.fulfill(
        jsonResponse([
          {
            type: "file",
            name: "bienvenido.md",
            path: "src/content/posts/es/bienvenido.md",
            sha: "listing-sha-es",
          },
        ]),
      );
    }
    if (url.pathname === WELCOME_PATH && request.method() === "GET") {
      return route.fulfill(fileResponse(WELCOME_MD));
    }
    if (url.pathname === ES_WELCOME_PATH && request.method() === "GET") {
      return route.fulfill(fileResponse(ES_WELCOME_MD));
    }
    return route.fulfill({ status: 404, headers: CORS, body: "{}" });
  });
  await page.goto("/admin/");
  await expect(page.getByText("@tester")).toBeVisible();

  const row = page.getByRole("listitem").filter({ hasText: "Bienvenido" });
  await expect(
    row.getByRole("link", { name: "es/bienvenido", exact: true }),
  ).toHaveAttribute("href", "/es/posts/bienvenido/");
  await expect(
    row.getByRole("link", { name: "View Spanish posts in category notes" }),
  ).toHaveAttribute("href", "/es/posts/?category=notes");
  await expect(
    row.getByRole("link", { name: "View Spanish posts tagged Astro" }),
  ).toHaveAttribute("href", "/es/posts/?tag=Astro");
});

test("Editor header does not link draft posts", async ({ page }) => {
  await openListWithWelcomePost(
    page,
    WELCOME_MD.replace("draft: false", "draft: true"),
  );
  await page.getByRole("button", { name: "Edit post en/welcome" }).click();
  await expect(
    page.getByRole("heading", { name: "Edit post", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "en/welcome" })).toHaveCount(0);
  await expect(page.getByText("en/welcome", { exact: true })).toBeVisible();
});

test("Editor keeps the project reference when saving", async ({ page }) => {
  const source = WELCOME_MD.replace(
    "draft: false",
    "draft: false\nproject: akcstudio-grimorio",
  );
  const puts: { content: string }[] = [];
  await openListWithWelcomePost(page, source);

  await page.route(`**${WELCOME_PATH}`, async (route) => {
    const request = route.request();
    if (request.method() === "PUT") {
      puts.push(JSON.parse(request.postData() ?? "{}") as { content: string });
      return route.fulfill(
        jsonResponse({
          content: { sha: "file-sha-2" },
          commit: { sha: "commit-sha" },
        }),
      );
    }
    return route.fulfill(fileResponse(source));
  });

  await page.getByRole("button", { name: "Edit post en/welcome" }).click();
  await expect(
    page.getByRole("heading", { name: "Edit post", exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("Project")).toHaveValue("akcstudio-grimorio");
  await page
    .getByLabel("Body", { exact: true })
    .fill("English body.\n\nExtra paragraph.\n");
  await page.getByRole("button", { name: "Save changes" }).click();

  await expect.poll(() => puts.length).toBe(1);
  const markdown = Buffer.from(puts[0].content, "base64").toString("utf8");
  expect(markdown).toContain("project: akcstudio-grimorio");
  expect(markdown).toMatch(/draft: false\nproject: akcstudio-grimorio\n/);
});

test("Post editor assigns and clears a project", async ({ page }) => {
  const source = WELCOME_MD.replace(
    "draft: false",
    "draft: false\nproject: akcstudio-grimorio",
  );
  const puts: { content: string }[] = [];
  await openListWithWelcomePost(page, source);

  await page.route(`**${WELCOME_PATH}`, async (route) => {
    const request = route.request();
    if (request.method() === "PUT") {
      puts.push(JSON.parse(request.postData() ?? "{}") as { content: string });
      return route.fulfill(
        jsonResponse({
          content: { sha: "file-sha-2" },
          commit: { sha: "commit-sha" },
        }),
      );
    }
    return route.fulfill(fileResponse(source));
  });

  await page.getByRole("button", { name: "Edit post en/welcome" }).click();
  const project = page.getByLabel("Project");
  await expect(project).toHaveValue("akcstudio-grimorio");
  await expect(
    project.getByRole("option", { name: /Otro proyecto/ }),
  ).toHaveCount(1);

  await project.selectOption("otro-proyecto");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect.poll(() => puts.length).toBe(1);
  expect(Buffer.from(puts[0].content, "base64").toString("utf8")).toMatch(
    /draft: false\nproject: otro-proyecto\n/,
  );

  await project.selectOption("");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect.poll(() => puts.length).toBe(2);
  const markdown = Buffer.from(puts[1].content, "base64").toString("utf8");
  expect(markdown).not.toContain("project:");
});

test("Post list links a post to its project page and editor", async ({
  page,
}) => {
  await openListWithWelcomePost(
    page,
    WELCOME_MD.replace(
      "draft: false",
      "draft: false\nproject: akcstudio-grimorio",
    ),
  );

  const row = page.getByRole("listitem").filter({ hasText: "Welcome" });
  await expect(
    row.getByRole("link", { name: "Open project akcstudio-grimorio" }),
  ).toHaveAttribute("href", "/en/projects/akcstudio-grimorio/");

  const edit = row.getByRole("link", {
    name: "Edit project akcstudio-grimorio",
  });
  await expect(edit).toHaveAttribute(
    "href",
    "/admin/?view=project&lang=en&slug=akcstudio-grimorio",
  );

  await edit.click();
  await expect(
    page.getByRole("heading", { name: "Edit project", exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("Title")).toHaveValue("AKC Studio - Grimorio");
});

test("Saving without changes does not create a commit", async ({ page }) => {
  const puts: string[] = [];
  await openListWithWelcomePost(page, CANONICAL_WELCOME);
  await page.route(`**${WELCOME_PATH}`, async (route) => {
    const request = route.request();
    if (request.method() === "PUT") {
      puts.push(request.postData() ?? "");
      return route.fulfill(
        jsonResponse({
          content: { sha: "file-sha-2" },
          commit: { sha: "commit-sha" },
        }),
      );
    }
    return route.fulfill(fileResponse(CANONICAL_WELCOME));
  });

  await page.getByRole("button", { name: "Edit post en/welcome" }).click();
  await expect(
    page.getByRole("heading", { name: "Edit post", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Save changes" }).click();

  await expect(page.locator(".admin-success")).toContainText(
    "Saved. No changes.",
  );
  expect(puts).toHaveLength(0);
});

test("Editor edits tags as chips and writes them in order", async ({
  page,
}) => {
  const puts: { content: string }[] = [];
  await openListWithWelcomePost(page);
  // Registered after the helper: this route wins for welcome.md and captures
  // the save instead of the helper's 404.
  await page.route(`**${WELCOME_PATH}`, async (route) => {
    const request = route.request();
    if (request.method() === "PUT") {
      puts.push(JSON.parse(request.postData() ?? "{}") as { content: string });
      return route.fulfill(
        jsonResponse({
          content: { sha: "file-sha-2" },
          commit: { sha: "commit-sha" },
        }),
      );
    }
    return route.fulfill(fileResponse());
  });

  await page.getByRole("button", { name: "Edit post en/welcome" }).click();
  await expect(
    page.getByRole("heading", { name: "Edit post", exact: true }),
  ).toBeVisible();

  const input = page.getByLabel("Tags");
  const chips = page.locator(".chip-input .chip");
  await expect(input).toHaveValue("");
  await expect(chips).toHaveCount(1);
  await expect(
    page.getByRole("button", { name: "Remove tag Astro" }),
  ).toBeVisible();

  // The comma is literal: Enter adds one tag, not two, and does not submit.
  await input.fill("IA, ética");
  await input.press("Enter");
  await expect(chips).toHaveCount(2);
  await expect(chips.nth(1).locator("span")).toHaveText("IA, ética");
  await expect(input).toHaveValue("");
  expect(puts).toHaveLength(0);

  // An exact duplicate is ignored and stays in the input so the user sees it.
  await input.fill("Astro");
  await input.press("Enter");
  await expect(chips).toHaveCount(2);
  await expect(input).toHaveValue("Astro");

  // Backspace with an empty input removes the last chip.
  await input.fill("");
  await input.press("Backspace");
  await expect(chips).toHaveCount(1);
  await expect(chips.first().locator("span")).toHaveText("Astro");

  // The chip button removes its own chip.
  await page.getByRole("button", { name: "Remove tag Astro" }).click();
  await expect(chips).toHaveCount(0);

  await input.fill("IA, ética");
  await input.press("Enter");
  await input.fill("Astro");
  await input.press("Enter");
  await expect(chips).toHaveCount(2);

  // Text left in the input is committed when the form is saved.
  await input.fill("Sin Enter");
  await page.getByRole("button", { name: "Save changes" }).click();

  await expect.poll(() => puts.length).toBe(1);
  const markdown = Buffer.from(puts[0].content, "base64").toString("utf8");
  expect(markdown).toContain("tags:\n  - IA, ética\n  - Astro\n  - Sin Enter");
});

test("Editor writes an empty tag list as tags: []", async ({ page }) => {
  const puts: { content: string }[] = [];
  await openListWithWelcomePost(page);
  await page.route(`**${WELCOME_PATH}`, async (route) => {
    const request = route.request();
    if (request.method() === "PUT") {
      puts.push(JSON.parse(request.postData() ?? "{}") as { content: string });
      return route.fulfill(
        jsonResponse({
          content: { sha: "file-sha-2" },
          commit: { sha: "commit-sha" },
        }),
      );
    }
    return route.fulfill(fileResponse());
  });

  await page.getByRole("button", { name: "Edit post en/welcome" }).click();
  await page.getByRole("button", { name: "Remove tag Astro" }).click();
  await page.getByRole("button", { name: "Save changes" }).click();

  await expect.poll(() => puts.length).toBe(1);
  const markdown = Buffer.from(puts[0].content, "base64").toString("utf8");
  expect(markdown).toContain("tags: []");
});

test("Cancel keeps the post and sends no request", async ({ page }) => {
  const { deletes } = await openListWithWelcomePost(page);

  await page.getByRole("button", { name: "Delete post en/welcome" }).click();
  await expect(page.getByText("src/content/posts/en/welcome.md")).toBeVisible();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();

  await expect(
    page.getByRole("button", { name: "Delete post en/welcome" }),
  ).toBeVisible();
  await expect(page.getByRole("status")).toBeHidden();
  expect(deletes).toHaveLength(0);
});

test("List treats a missing post as already deleted", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("grimorio.admin", "1");
  });
  stubSession(page, SESSION_PAYLOAD);
  await page.route("https://api.github.com/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    let fileGets = 0;
    if (request.method() === "OPTIONS") {
      return route.fulfill({ status: 204, headers: CORS });
    }
    if (
      url.pathname === `/repos/${OWNER}/${REPO}/contents/src/content/posts/en`
    ) {
      return route.fulfill(welcomeListing());
    }
    if (
      url.pathname === `/repos/${OWNER}/${REPO}/contents/src/content/posts/es`
    ) {
      return route.fulfill(jsonResponse([]));
    }
    for (const lang of ["en", "es"] as const) {
      if (
        url.pathname ===
        `/repos/${OWNER}/${REPO}/contents/src/content/projects/${lang}`
      ) {
        return route.fulfill(
          jsonResponse(
            PROJECT_OPTIONS.filter((project) => project.lang === lang).map(
              (project) => ({
                type: "file",
                name: `${project.slug}.md`,
                path: `src/content/projects/${lang}/${project.slug}.md`,
                sha: `${lang}-${project.slug}-sha`,
              }),
            ),
          ),
        );
      }
    }
    const projectFile = url.pathname.match(
      /\/contents\/src\/content\/projects\/(en|es)\/([^/]+)\.md$/,
    );
    if (projectFile) {
      const [, lang, slug] = projectFile;
      const project = PROJECT_OPTIONS.find(
        (candidate) => candidate.lang === lang && candidate.slug === slug,
      );
      if (!project) {
        return route.fulfill({ status: 404, headers: CORS, body: "{}" });
      }
      return route.fulfill(
        jsonResponse({
          type: "file",
          name: `${slug}.md`,
          path: `src/content/projects/${lang}/${slug}.md`,
          sha: `${lang}-${slug}-sha`,
          content: Buffer.from(projectOptionSource(project), "utf8").toString(
            "base64",
          ),
          encoding: "base64",
        }),
      );
    }
    if (url.pathname === WELCOME_PATH && request.method() === "GET") {
      // First GET loads the list; the sha GET before DELETE finds it gone.
      fileGets += 1;
      return fileGets === 1
        ? route.fulfill(fileResponse())
        : route.fulfill({ status: 404, headers: CORS, body: "{}" });
    }
    return route.fulfill({ status: 404, headers: CORS, body: "{}" });
  });
  await page.goto("/admin/");
  await expect(page.getByText("@tester")).toBeVisible();

  await page.getByRole("button", { name: "Delete post en/welcome" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();

  await expect(page.getByRole("status")).toContainText(
    "posts/en/welcome.md was already deleted.",
  );
  await expect(page.getByRole("alert")).toBeHidden();
  await expect(page.getByText("Welcome", { exact: true })).toBeHidden();
});

test("Editor preview renders Mermaid diagrams and reports invalid syntax", async ({
  page,
}) => {
  const valid = [
    "",
    "```mermaid",
    "flowchart LR",
    "A[Start] --> B[End]",
    "```",
    "",
  ].join("\n");
  await openListWithWelcomePost(page, WELCOME_MD + valid);
  await page.getByRole("button", { name: "Edit post en/welcome" }).click();
  await page.getByRole("button", { name: "Preview" }).click();
  const figure = page.locator(".admin-preview figure.mermaid-diagram");
  await expect(figure).toHaveAttribute("data-mermaid-state", "rendered", {
    timeout: 15_000,
  });
  await expect(figure.locator("svg")).toHaveCount(1);
  await expect(figure.locator(".mermaid-source-toggle")).toHaveAttribute(
    "aria-expanded",
    "false",
  );

  // Invalid syntax keeps the source and shows a status notice.
  const invalid = '```mermaid\nflowchart LR\nA --> [|"unclosed\n```';
  await page.getByRole("button", { name: "Write" }).click();
  await page.getByLabel("Body", { exact: true }).fill(invalid);
  await page.getByRole("button", { name: "Preview" }).click();
  await expect(figure).toHaveAttribute("data-mermaid-state", "error", {
    timeout: 15_000,
  });
  await expect(figure.locator(".mermaid-error")).toHaveText(
    "This diagram could not be rendered.",
  );
  await expect(figure.locator(".mermaid-error")).toHaveAttribute(
    "role",
    "status",
  );
  await expect(
    page.locator(".admin-preview pre code.language-mermaid"),
  ).toBeVisible();
});

test("Editor deletes the post and returns to the list", async ({ page }) => {
  const { deletes } = await openListWithWelcomePost(page);

  await page.getByRole("button", { name: "Edit post en/welcome" }).click();
  await expect(
    page.getByRole("heading", { name: "Edit post", exact: true }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Delete post", exact: true }).click();
  await expect(page.getByText("src/content/posts/en/welcome.md")).toBeVisible();
  await page.getByRole("button", { name: "Delete", exact: true }).click();

  await expect(page.locator(".admin-success")).toContainText(
    "Deleted posts/en/welcome.md.",
  );
  await expect(
    page.getByRole("heading", { name: "Posts", exact: true }),
  ).toBeVisible();
  expect(deletes).toHaveLength(1);
  expect(deletes[0].sha).toBe("file-sha");
});

test("List sends an expired session to the login card", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("grimorio.admin", "1");
  });
  stubSession(page, SESSION_PAYLOAD);
  await page.route("https://api.github.com/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === "OPTIONS") {
      return route.fulfill({ status: 204, headers: CORS });
    }
    if (
      url.pathname === `/repos/${OWNER}/${REPO}/contents/src/content/posts/en`
    ) {
      return route.fulfill(welcomeListing());
    }
    if (
      url.pathname === `/repos/${OWNER}/${REPO}/contents/src/content/posts/es`
    ) {
      return route.fulfill(jsonResponse([]));
    }
    for (const lang of ["en", "es"] as const) {
      if (
        url.pathname ===
        `/repos/${OWNER}/${REPO}/contents/src/content/projects/${lang}`
      ) {
        return route.fulfill(
          jsonResponse(
            PROJECT_OPTIONS.filter((project) => project.lang === lang).map(
              (project) => ({
                type: "file",
                name: `${project.slug}.md`,
                path: `src/content/projects/${lang}/${project.slug}.md`,
                sha: `${lang}-${project.slug}-sha`,
              }),
            ),
          ),
        );
      }
    }
    const projectFile = url.pathname.match(
      /\/contents\/src\/content\/projects\/(en|es)\/([^/]+)\.md$/,
    );
    if (projectFile) {
      const [, lang, slug] = projectFile;
      const project = PROJECT_OPTIONS.find(
        (candidate) => candidate.lang === lang && candidate.slug === slug,
      );
      if (!project) {
        return route.fulfill({ status: 404, headers: CORS, body: "{}" });
      }
      return route.fulfill(
        jsonResponse({
          type: "file",
          name: `${slug}.md`,
          path: `src/content/projects/${lang}/${slug}.md`,
          sha: `${lang}-${slug}-sha`,
          content: Buffer.from(projectOptionSource(project), "utf8").toString(
            "base64",
          ),
          encoding: "base64",
        }),
      );
    }
    if (url.pathname === WELCOME_PATH && request.method() === "GET") {
      return route.fulfill(fileResponse());
    }
    if (url.pathname === WELCOME_PATH && request.method() === "DELETE") {
      return route.fulfill({ status: 401, headers: CORS, body: "{}" });
    }
    return route.fulfill({ status: 404, headers: CORS, body: "{}" });
  });
  await page.goto("/admin/");
  await expect(page.getByText("@tester")).toBeVisible();

  await page.getByRole("button", { name: "Delete post en/welcome" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();

  await expect(
    page.getByRole("heading", { name: "Connect with GitHub", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => localStorage.getItem("grimorio.admin")),
  ).toBeNull();
});

const deployRun = (over: Record<string, unknown> = {}) => ({
  path: ".github/workflows/deploy.yml",
  head_sha: "commit-sha",
  status: "queued",
  conclusion: null,
  html_url:
    "https://github.com/akobashikawa/akcstudio-grimorio/actions/runs/123",
  created_at: "2026-11-27T18:00:00Z",
  run_started_at: "2026-11-27T18:00:10Z",
  updated_at: "2026-11-27T18:00:30Z",
  ...over,
});

const actionsResponse = (runs: Record<string, unknown>[] | null) =>
  jsonResponse({ total_count: runs?.length ?? 0, workflow_runs: runs ?? [] });

test("Deploy indicator follows the workflow after a save", async ({ page }) => {
  // Advance the mocked clock instead of waiting for the real 10 s polling.
  await page.clock.install({ time: new Date("2026-11-27T18:00:00Z") });
  await page.addInitScript(() => {
    localStorage.setItem("grimorio.admin", "1");
  });
  stubSession(page, SESSION_PAYLOAD);

  // One state per poll: no run yet, queued, in progress, success.
  const states: (Record<string, unknown> | null)[] = [
    null,
    deployRun(),
    deployRun({ status: "in_progress", run_started_at: null }),
    deployRun({
      status: "completed",
      conclusion: "success",
      updated_at: "2026-11-27T18:02:30Z",
    }),
    deployRun({
      status: "completed",
      conclusion: "success",
      updated_at: "2026-11-27T18:02:30Z",
    }),
    deployRun({
      status: "completed",
      conclusion: "success",
      updated_at: "2026-11-27T18:02:30Z",
    }),
  ];
  await page.route("https://api.github.com/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === "OPTIONS") {
      return route.fulfill({ status: 204, headers: CORS });
    }
    if (
      url.pathname === `/repos/${OWNER}/${REPO}/contents/src/content/posts/en`
    ) {
      return route.fulfill(welcomeListing());
    }
    if (
      url.pathname === `/repos/${OWNER}/${REPO}/contents/src/content/posts/es`
    ) {
      return route.fulfill(jsonResponse([]));
    }
    for (const lang of ["en", "es"] as const) {
      if (
        url.pathname ===
        `/repos/${OWNER}/${REPO}/contents/src/content/projects/${lang}`
      ) {
        return route.fulfill(
          jsonResponse(
            PROJECT_OPTIONS.filter((project) => project.lang === lang).map(
              (project) => ({
                type: "file",
                name: `${project.slug}.md`,
                path: `src/content/projects/${lang}/${project.slug}.md`,
                sha: `${lang}-${project.slug}-sha`,
              }),
            ),
          ),
        );
      }
    }
    const projectFile = url.pathname.match(
      /\/contents\/src\/content\/projects\/(en|es)\/([^/]+)\.md$/,
    );
    if (projectFile) {
      const [, lang, slug] = projectFile;
      const project = PROJECT_OPTIONS.find(
        (candidate) => candidate.lang === lang && candidate.slug === slug,
      );
      if (!project) {
        return route.fulfill({ status: 404, headers: CORS, body: "{}" });
      }
      return route.fulfill(
        jsonResponse({
          type: "file",
          name: `${slug}.md`,
          path: `src/content/projects/${lang}/${slug}.md`,
          sha: `${lang}-${slug}-sha`,
          content: Buffer.from(projectOptionSource(project), "utf8").toString(
            "base64",
          ),
          encoding: "base64",
        }),
      );
    }
    if (url.pathname === WELCOME_PATH && request.method() === "GET") {
      return route.fulfill(fileResponse());
    }
    if (url.pathname === WELCOME_PATH && request.method() === "PUT") {
      return route.fulfill(
        jsonResponse({
          content: { sha: "file-sha-2" },
          commit: { sha: "commit-sha" },
        }),
      );
    }
    return route.fulfill({ status: 404, headers: CORS, body: "{}" });
  });
  // Registered after the api.github.com route: Playwright matches routes in
  // reverse registration order, so this one wins for /actions/runs.
  await page.route("**/actions/runs*", (route) => {
    const state = states.shift() ?? null;
    return route.fulfill(actionsResponse(state ? [state] : null));
  });

  await page.goto("/admin/");
  await expect(page.getByText("@tester")).toBeVisible();

  await page.getByRole("button", { name: "Edit post en/welcome" }).click();
  await expect(
    page.getByRole("heading", { name: "Edit post", exact: true }),
  ).toBeVisible();
  await page
    .getByLabel("Body", { exact: true })
    .fill("English body.\n\nEdited for the deploy test.\n");
  await page.getByRole("button", { name: "Save changes" }).click();

  await expect(page.locator(".admin-deploy")).toContainText("Deploy queued");

  await page.clock.runFor(21_000);
  await expect(page.locator(".admin-deploy")).toContainText(
    /Deploying… \d+:\d\d/,
  );
  await expect(
    page.locator(".admin-deploy").getByRole("link", { name: /View run/ }),
  ).toHaveAttribute(
    "href",
    "https://github.com/akobashikawa/akcstudio-grimorio/actions/runs/123",
  );

  await page.clock.runFor(21_000);
  await expect(page.locator(".admin-deploy")).toContainText(/Live · \d+:\d\d/);
});

test("Deploy indicator reports a missing Actions permission", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-11-27T18:00:00Z") });
  await page.addInitScript(() => {
    localStorage.setItem("grimorio.admin", "1");
  });
  stubSession(page, SESSION_PAYLOAD);
  await page.route("https://api.github.com/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === "OPTIONS") {
      return route.fulfill({ status: 204, headers: CORS });
    }
    if (
      url.pathname === `/repos/${OWNER}/${REPO}/contents/src/content/posts/en`
    ) {
      return route.fulfill(welcomeListing());
    }
    if (
      url.pathname === `/repos/${OWNER}/${REPO}/contents/src/content/posts/es`
    ) {
      return route.fulfill(jsonResponse([]));
    }
    for (const lang of ["en", "es"] as const) {
      if (
        url.pathname ===
        `/repos/${OWNER}/${REPO}/contents/src/content/projects/${lang}`
      ) {
        return route.fulfill(
          jsonResponse(
            PROJECT_OPTIONS.filter((project) => project.lang === lang).map(
              (project) => ({
                type: "file",
                name: `${project.slug}.md`,
                path: `src/content/projects/${lang}/${project.slug}.md`,
                sha: `${lang}-${project.slug}-sha`,
              }),
            ),
          ),
        );
      }
    }
    const projectFile = url.pathname.match(
      /\/contents\/src\/content\/projects\/(en|es)\/([^/]+)\.md$/,
    );
    if (projectFile) {
      const [, lang, slug] = projectFile;
      const project = PROJECT_OPTIONS.find(
        (candidate) => candidate.lang === lang && candidate.slug === slug,
      );
      if (!project) {
        return route.fulfill({ status: 404, headers: CORS, body: "{}" });
      }
      return route.fulfill(
        jsonResponse({
          type: "file",
          name: `${slug}.md`,
          path: `src/content/projects/${lang}/${slug}.md`,
          sha: `${lang}-${slug}-sha`,
          content: Buffer.from(projectOptionSource(project), "utf8").toString(
            "base64",
          ),
          encoding: "base64",
        }),
      );
    }
    if (url.pathname === WELCOME_PATH && request.method() === "GET") {
      return route.fulfill(fileResponse());
    }
    if (url.pathname === WELCOME_PATH && request.method() === "PUT") {
      return route.fulfill(
        jsonResponse({
          content: { sha: "file-sha-2" },
          commit: { sha: "commit-sha" },
        }),
      );
    }
    return route.fulfill({ status: 404, headers: CORS, body: "{}" });
  });
  // Registered after the api.github.com route (reverse registration order).
  await page.route("**/actions/runs*", (route) =>
    route.fulfill({ status: 403, headers: CORS, body: "{}" }),
  );

  await page.goto("/admin/");
  await expect(page.getByText("@tester")).toBeVisible();

  await page.getByRole("button", { name: "Edit post en/welcome" }).click();
  await page
    .getByLabel("Body", { exact: true })
    .fill("English body.\n\nEdited before saving.\n");
  await page.getByRole("button", { name: "Save changes" }).click();

  await expect(page.locator(".admin-deploy")).toContainText(
    "Deploy status unavailable",
  );
  // Editing keeps working with the stalled indicator.
  await expect(
    page.getByRole("heading", { name: "Edit post", exact: true }),
  ).toBeVisible();
});

test("Deploy indicator waits for the run to appear", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-11-27T18:00:00Z") });
  await page.addInitScript(() => {
    localStorage.setItem("grimorio.admin", "1");
  });
  stubSession(page, SESSION_PAYLOAD);
  await page.route("https://api.github.com/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === "OPTIONS") {
      return route.fulfill({ status: 204, headers: CORS });
    }
    if (
      url.pathname === `/repos/${OWNER}/${REPO}/contents/src/content/posts/en`
    ) {
      return route.fulfill(welcomeListing());
    }
    if (
      url.pathname === `/repos/${OWNER}/${REPO}/contents/src/content/posts/es`
    ) {
      return route.fulfill(jsonResponse([]));
    }
    for (const lang of ["en", "es"] as const) {
      if (
        url.pathname ===
        `/repos/${OWNER}/${REPO}/contents/src/content/projects/${lang}`
      ) {
        return route.fulfill(
          jsonResponse(
            PROJECT_OPTIONS.filter((project) => project.lang === lang).map(
              (project) => ({
                type: "file",
                name: `${project.slug}.md`,
                path: `src/content/projects/${lang}/${project.slug}.md`,
                sha: `${lang}-${project.slug}-sha`,
              }),
            ),
          ),
        );
      }
    }
    const projectFile = url.pathname.match(
      /\/contents\/src\/content\/projects\/(en|es)\/([^/]+)\.md$/,
    );
    if (projectFile) {
      const [, lang, slug] = projectFile;
      const project = PROJECT_OPTIONS.find(
        (candidate) => candidate.lang === lang && candidate.slug === slug,
      );
      if (!project) {
        return route.fulfill({ status: 404, headers: CORS, body: "{}" });
      }
      return route.fulfill(
        jsonResponse({
          type: "file",
          name: `${slug}.md`,
          path: `src/content/projects/${lang}/${slug}.md`,
          sha: `${lang}-${slug}-sha`,
          content: Buffer.from(projectOptionSource(project), "utf8").toString(
            "base64",
          ),
          encoding: "base64",
        }),
      );
    }
    if (url.pathname === WELCOME_PATH && request.method() === "GET") {
      return route.fulfill(fileResponse());
    }
    if (url.pathname === WELCOME_PATH && request.method() === "PUT") {
      return route.fulfill(
        jsonResponse({
          content: { sha: "file-sha-2" },
          commit: { sha: "commit-sha" },
        }),
      );
    }
    return route.fulfill({ status: 404, headers: CORS, body: "{}" });
  });
  // Registered after the api.github.com route (reverse registration order).
  await page.route("**/actions/runs*", (route) =>
    route.fulfill(actionsResponse(null)),
  );

  await page.goto("/admin/");
  await expect(page.getByText("@tester")).toBeVisible();

  await page.getByRole("button", { name: "Edit post en/welcome" }).click();
  await page
    .getByLabel("Body", { exact: true })
    .fill("English body.\n\nEdited while waiting.\n");
  await page.getByRole("button", { name: "Save changes" }).click();

  await expect(page.locator(".admin-deploy")).toContainText("Deploy queued");
  await page.clock.runFor(2 * 60_000 + 21_000);

  await expect(page.locator(".admin-deploy")).toContainText(
    "Deploy not started yet",
  );
  await expect(
    page.locator(".admin-deploy").getByRole("link", { name: /View run/ }),
  ).toHaveAttribute(
    "href",
    "https://github.com/akobashikawa/akcstudio-grimorio/actions/workflows/deploy.yml",
  );
});
async function missingTranslation404(page: Page): Promise<string> {
  const response = await page.request.get("/es/404.html");
  const html = await response.text();
  const patched = html.replace(
    /<script[^>]*id="missing-post-index"[^>]*>[\s\S]*?<\/script>/,
    '<script type="application/json" id="missing-post-index">{"en":["only-in-english"],"es":[]}</script>',
  );
  expect(patched).toContain("only-in-english");
  return patched;
}
