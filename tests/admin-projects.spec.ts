import { expect, test, type Page } from "@playwright/test";
import {
  defaultProjectTemplate,
  type ProjectKind,
  type ProjectStatus,
  type ProjectTemplate,
} from "../src/data/project-options";
import { serializePost } from "../src/lib/frontmatter";
import { serializeProject } from "../src/lib/project-frontmatter";

const OWNER = "akobashikawa";
const REPO = "akcstudio-grimorio";
const REPO_PATH = `/repos/${OWNER}/${REPO}`;
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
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

const SESSION_PAYLOAD = {
  token: "write-token",
  login: "tester",
  expiresAt: Date.now() + 60 * 60 * 1000,
  canWrite: true,
};

const stubSession = (page: Page, payload: unknown = SESSION_PAYLOAD): void => {
  page.route("**/api/auth/session/", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(payload),
    }),
  );
};

type ProjectFixture = {
  lang: "en" | "es";
  slug: string;
  title: string;
  description?: string;
  date?: string;
  kind?: ProjectKind;
  status?: ProjectStatus;
  template?: ProjectTemplate;
  url?: string;
  repo?: string;
  icon?: string;
  tech?: string[];
  tags?: string[];
  featured?: boolean;
  draft?: boolean;
  order?: number;
  extra?: Record<string, unknown>;
  body?: string;
};

const projectSource = (fixture: ProjectFixture): string =>
  serializeProject(
    {
      title: fixture.title,
      description: fixture.description ?? "A fixture project",
      date: fixture.date ?? "2026-01-02",
      lang: fixture.lang,
      kind: fixture.kind ?? "project",
      status: fixture.status ?? "active",
      template:
        fixture.template ?? defaultProjectTemplate(fixture.kind ?? "project"),
      ...(fixture.url ? { url: fixture.url } : {}),
      ...(fixture.repo ? { repo: fixture.repo } : {}),
      ...(fixture.icon ? { icon: fixture.icon } : {}),
      tech: fixture.tech ?? [],
      tags: fixture.tags ?? [],
      featured: fixture.featured ?? false,
      draft: fixture.draft ?? false,
      ...(fixture.order !== undefined ? { order: fixture.order } : {}),
    },
    fixture.body ?? "Fixture body.",
    fixture.extra,
  );

type PostFixture = {
  lang: "en" | "es";
  slug: string;
  title: string;
  project?: string;
  draft?: boolean;
};

const POST_FIXTURES: PostFixture[] = [
  {
    lang: "en",
    slug: "welcome",
    title: "Welcome to AKC Studio",
    project: "akcstudio-grimorio",
  },
  {
    lang: "en",
    slug: "draft-welcome",
    title: "Draft welcome",
    project: "akcstudio-grimorio",
    draft: true,
  },
  {
    lang: "es",
    slug: "bienvenido",
    title: "Bienvenido a AKC Studio",
    project: "akcstudio-grimorio",
  },
  {
    lang: "en",
    slug: "navidad-notes",
    title: "Navidad notes",
    project: "navidad-2026",
  },
];

const postSource = (post: PostFixture) =>
  serializePost(
    {
      title: post.title,
      description: "A fixture post.",
      date: "2026-01-02",
      lang: post.lang,
      category: "notes",
      project: post.project,
      tags: [],
      featured: false,
      draft: post.draft ?? false,
    },
    "Post body.",
  );

type PutCall = {
  path: string;
  message: string;
  markdown: string;
};

type DeleteCall = {
  path: string;
  message: string;
};

type ProjectApiCalls = {
  puts: PutCall[];
  deletes: DeleteCall[];
  actionsHeads: string[];
  setPutStatus: (status: number) => void;
  setDeleteStatus: (status: number) => void;
  setProjectsStatus: (status: number) => void;
};

const stubProjectApi = (
  page: Page,
  fixtures: ProjectFixture[],
): ProjectApiCalls => {
  let putStatus = 200;
  let deleteStatus = 200;
  let projectsStatus = 200;
  const calls: ProjectApiCalls = {
    puts: [],
    deletes: [],
    actionsHeads: [],
    setPutStatus: (status) => {
      putStatus = status;
    },
    setDeleteStatus: (status) => {
      deleteStatus = status;
    },
    setProjectsStatus: (status) => {
      projectsStatus = status;
    },
  };

  page.route("https://api.github.com/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === "OPTIONS") {
      return route.fulfill({ status: 204, headers: CORS });
    }

    for (const lang of ["en", "es"] as const) {
      if (
        url.pathname === `${REPO_PATH}/contents/src/content/posts/${lang}` &&
        request.method() === "GET"
      ) {
        return route.fulfill(
          jsonResponse(
            POST_FIXTURES.filter((post) => post.lang === lang).map((post) => ({
              type: "file",
              name: `${post.slug}.md`,
              path: `src/content/posts/${lang}/${post.slug}.md`,
              sha: `${lang}-${post.slug}-sha`,
            })),
          ),
        );
      }
    }

    const postFile = url.pathname.match(
      /\/contents\/src\/content\/posts\/(en|es)\/([^/]+)\.md$/,
    );
    if (postFile && request.method() === "GET") {
      const [, lang, slug] = postFile;
      const post = POST_FIXTURES.find(
        (candidate) => candidate.lang === lang && candidate.slug === slug,
      );
      if (!post) {
        return route.fulfill({ status: 404, headers: CORS, body: "{}" });
      }
      return route.fulfill(
        jsonResponse({
          type: "file",
          name: `${slug}.md`,
          path: `src/content/posts/${lang}/${slug}.md`,
          sha: `${lang}-${slug}-sha`,
          content: Buffer.from(postSource(post), "utf8").toString("base64"),
          encoding: "base64",
        }),
      );
    }

    for (const lang of ["en", "es"] as const) {
      if (
        url.pathname === `${REPO_PATH}/contents/src/content/projects/${lang}` &&
        request.method() === "GET"
      ) {
        if (projectsStatus !== 200) {
          return route.fulfill(
            jsonResponse({ message: "Forbidden" }, {}, projectsStatus),
          );
        }
        const items = fixtures
          .filter((fixture) => fixture.lang === lang)
          .map((fixture) => ({
            type: "file",
            name: `${fixture.slug}.md`,
            path: `src/content/projects/${lang}/${fixture.slug}.md`,
            sha: `${lang}-${fixture.slug}-sha`,
          }));
        return route.fulfill(jsonResponse(items));
      }
    }

    const file = url.pathname.match(
      /\/contents\/src\/content\/projects\/(en|es)\/([^/]+)\.md$/,
    );
    if (file) {
      const [, lang, slug] = file;
      const fixture = fixtures.find(
        (candidate) => candidate.lang === lang && candidate.slug === slug,
      );

      if (request.method() === "GET") {
        if (!fixture) {
          return route.fulfill({ status: 404, headers: CORS, body: "{}" });
        }
        return route.fulfill(
          jsonResponse({
            type: "file",
            name: `${slug}.md`,
            path: `src/content/projects/${lang}/${slug}.md`,
            sha: `${lang}-${slug}-sha`,
            content: Buffer.from(projectSource(fixture), "utf8").toString(
              "base64",
            ),
            encoding: "base64",
          }),
        );
      }

      if (request.method() === "PUT") {
        if (putStatus !== 200) {
          return route.fulfill(
            jsonResponse({ message: "Conflict" }, {}, putStatus),
          );
        }
        const body = request.postDataJSON() as {
          message?: string;
          content?: string;
        };
        calls.puts.push({
          path: url.pathname,
          message: body.message ?? "",
          markdown: Buffer.from(body.content ?? "", "base64").toString("utf8"),
        });
        return route.fulfill(
          jsonResponse(
            {
              content: { sha: "file-sha-2" },
              commit: { sha: "commit-sha" },
            },
            {},
            201,
          ),
        );
      }

      if (request.method() === "DELETE") {
        if (deleteStatus !== 200) {
          return route.fulfill(
            jsonResponse({ message: "Delete failed" }, {}, deleteStatus),
          );
        }
        const body = request.postDataJSON() as { message?: string };
        calls.deletes.push({
          path: url.pathname,
          message: body.message ?? "",
        });
        return route.fulfill(
          jsonResponse({ commit: { sha: "delete-commit-sha" } }),
        );
      }
    }

    if (url.pathname === `${REPO_PATH}/actions/runs`) {
      calls.actionsHeads.push(url.searchParams.get("head_sha") ?? "");
      return route.fulfill(jsonResponse({ total_count: 0, workflow_runs: [] }));
    }

    return route.fulfill({ status: 404, headers: CORS, body: "{}" });
  });

  return calls;
};

const FIXTURES: ProjectFixture[] = [
  {
    lang: "en",
    slug: "akcstudio-grimorio",
    title: "AKC Studio - Grimorio",
    description: "The blog template behind this site.",
    kind: "project",
    status: "active",
    template: "moc",
    tech: ["Astro", "Vue"],
    tags: ["astro", "blog"],
    featured: true,
    order: 1,
    extra: { serie: "x" },
  },
  {
    lang: "es",
    slug: "akcstudio-grimorio",
    title: "AKC Studio - Grimorio",
    description: "La plantilla del blog.",
    kind: "project",
    status: "active",
    template: "moc",
    tech: ["Astro"],
    tags: ["astro"],
    order: 1,
  },
  {
    lang: "en",
    slug: "navidad-2026",
    title: "Navidad 2026",
    description: "A small seasonal product page.",
    kind: "product",
    status: "idea",
    template: "landing",
    tech: ["Astro", "Cloudflare"],
    tags: ["astro"],
    draft: true,
    order: 2,
  },
  {
    lang: "es",
    slug: "navidad-2026",
    title: "Navidad 2026",
    description: "Una página de producto pequeña.",
    kind: "product",
    status: "idea",
    template: "landing",
    draft: true,
    order: 2,
  },
];

async function openProjects(
  page: Page,
  fixtures: ProjectFixture[] = FIXTURES,
): Promise<ProjectApiCalls> {
  await page.addInitScript(() => {
    localStorage.setItem("grimorio.admin", "1");
  });
  stubSession(page);
  const calls = stubProjectApi(page, fixtures);
  await page.goto("/admin/?view=projects");
  await expect(page.getByText("@tester")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Projects", exact: true }),
  ).toBeVisible();
  return calls;
}

async function expectIconCatalogLinks(page: Page): Promise<void> {
  const lucide = page.getByRole("link", { name: "Lucide", exact: true });
  await expect(lucide).toHaveAttribute(
    "href",
    "https://icon-sets.iconify.design/lucide/",
  );
  await expect(lucide).toHaveAttribute("target", "_blank");
  await expect(lucide).toHaveAttribute("rel", "noreferrer");

  const simpleIcons = page.getByRole("link", {
    name: "Simple Icons",
    exact: true,
  });
  await expect(simpleIcons).toHaveAttribute(
    "href",
    "https://icon-sets.iconify.design/simple-icons/",
  );
  await expect(simpleIcons).toHaveAttribute("target", "_blank");
  await expect(simpleIcons).toHaveAttribute("rel", "noreferrer");

  await expect(page.getByLabel("Icon", { exact: true })).toHaveAttribute(
    "placeholder",
    "icon-[lucide--package]",
  );

  const iconField = page
    .locator(".admin-field")
    .filter({ has: page.getByLabel("Icon", { exact: true }) });
  const help = iconField.locator(".admin-field-help");
  // Split the examples so the Tailwind icon plugin does not treat them as
  // real icon candidates.
  const lucideExample = ["icon-[lucide--", "name]"].join("");
  const simpleIconsExample = ["icon-[simple-icons--", "name]"].join("");
  await expect(help).toContainText(lucideExample);
  await expect(help).toContainText(simpleIconsExample);

  expect(await lucide.evaluate((element) => element.closest("label"))).toBe(
    null,
  );
}

test("Admin nav shows Posts, Projects and Tags", async ({ page }) => {
  await openProjects(page);

  await expect(
    page.getByRole("heading", { name: "Content editor", exact: true }),
  ).toBeVisible();
  const nav = page.getByRole("navigation", { name: "Admin sections" });
  await expect(nav.getByRole("button", { name: "Posts" })).toBeVisible();
  await expect(nav.getByRole("button", { name: "Projects" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(nav.getByRole("button", { name: "Tags" })).toBeVisible();
});

test("Projects list shows both languages, badges and public links", async ({
  page,
}) => {
  await openProjects(page);

  const rows = page.locator(".admin-project-list > li");
  await expect(rows).toHaveCount(4);
  await expect(page.getByText("4 projects")).toBeVisible();

  const grimorio = page
    .getByRole("listitem")
    .filter({ hasText: "AKC Studio - Grimorio" })
    .filter({ hasText: "en/akcstudio-grimorio" });
  await expect(
    grimorio.getByRole("link", { name: "AKC Studio - Grimorio" }),
  ).toHaveCount(0);
  await expect(
    grimorio.getByRole("link", { name: "en/akcstudio-grimorio" }),
  ).toHaveAttribute("href", "/en/projects/akcstudio-grimorio/");
  await expect(grimorio.getByText("project", { exact: true })).toBeVisible();
  await expect(grimorio.getByText("active", { exact: true })).toBeVisible();
  await expect(grimorio.getByText("Astro", { exact: true })).toBeVisible();
  await expect(
    grimorio.getByRole("link", { name: "View English posts tagged astro" }),
  ).toHaveAttribute("href", "/en/posts/?tag=astro");

  const navidad = page
    .getByRole("listitem")
    .filter({ hasText: "Navidad 2026" })
    .filter({ hasText: "en/navidad-2026" });
  await expect(navidad.getByText("Draft", { exact: true })).toBeVisible();
  await expect(navidad.getByText("product", { exact: true })).toBeVisible();
  await expect(navidad.getByText("idea", { exact: true })).toBeVisible();
  await expect(
    navidad.getByRole("link", { name: "en/navidad-2026" }),
  ).toHaveCount(0);
  await expect(navidad.getByRole("link", { name: "Navidad 2026" })).toHaveCount(
    0,
  );

  const esGrimorio = page
    .getByRole("listitem")
    .filter({ hasText: "es/akcstudio-grimorio" });
  await expect(
    esGrimorio.getByRole("link", { name: "es/akcstudio-grimorio" }),
  ).toHaveAttribute("href", "/es/projects/akcstudio-grimorio/");
  await expect(
    esGrimorio.getByRole("link", { name: "View Spanish posts tagged astro" }),
  ).toHaveAttribute("href", "/es/posts/?tag=astro");
});

test("Projects list shows related posts with edit links", async ({ page }) => {
  await openProjects(page);

  const grimorio = page
    .getByRole("listitem")
    .filter({ hasText: "AKC Studio - Grimorio" })
    .filter({ hasText: "en/akcstudio-grimorio" });
  const related = grimorio.locator(".admin-project-posts li");
  await expect(related).toHaveCount(2);

  const welcome = related.filter({ hasText: "Welcome to AKC Studio" });
  await expect(
    welcome.getByRole("link", { name: "Open post en/welcome" }),
  ).toHaveAttribute("href", "/en/posts/welcome/");
  await expect(
    welcome.getByRole("link", { name: "Edit post en/welcome" }),
  ).toHaveAttribute("href", "/admin/?view=post&lang=en&slug=welcome");

  const draft = related.filter({ hasText: "Draft welcome" });
  await expect(
    draft.getByRole("link", { name: "Open post en/draft-welcome" }),
  ).toHaveCount(0);
  await expect(draft.getByText("Draft", { exact: true })).toBeVisible();
  await draft.getByRole("link", { name: "Edit post en/draft-welcome" }).click();

  await expect(
    page.getByRole("heading", { name: "Edit post", exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("Title")).toHaveValue("Draft welcome");
});

test("Projects list filters by language, kind, status and search", async ({
  page,
}) => {
  await openProjects(page);

  await page.getByRole("button", { name: /Spanish/ }).click();
  await expect(page.locator(".admin-project-list > li")).toHaveCount(2);
  await expect(page.getByText("en/akcstudio-grimorio")).toHaveCount(0);

  await page.getByLabel("Kind").selectOption("product");
  await expect(page.locator(".admin-project-list > li")).toHaveCount(1);
  await expect(page.getByText("es/navidad-2026")).toBeVisible();

  await page.getByLabel("Status").selectOption("idea");
  await expect(page.locator(".admin-project-list > li")).toHaveCount(1);

  await page.getByLabel("Search projects").fill("Astro");
  await expect(page.locator(".admin-project-list > li")).toHaveCount(0);

  await page.getByRole("button", { name: /All/ }).click();
  await page.getByLabel("Kind").selectOption("all");
  await page.getByLabel("Status").selectOption("all");
  await page.getByLabel("Search projects").fill("Cloudflare");
  await expect(page.locator(".admin-project-list > li")).toHaveCount(1);
  await expect(page.getByText("Navidad 2026").first()).toBeVisible();
});

test("Creating a product defaults to the landing template", async ({
  page,
}) => {
  const calls = await openProjects(page, []);

  await page.getByRole("button", { name: "New project" }).click();
  await expect(
    page.getByRole("heading", { name: "New project", exact: true }),
  ).toBeVisible();

  await page.getByLabel("Title").fill("Navidad 2026");
  await page.getByRole("button", { name: "Generate from title" }).click();
  await expect(page.getByLabel("Slug")).toHaveValue("navidad-2026");
  await page.getByLabel("Description").fill("Una página de producto.");
  await page.getByLabel("Kind").selectOption("product");
  await expect(page.getByLabel("Template")).toHaveValue("landing");
  await page.getByLabel("URL").fill("https://example.com/navidad-2026/");
  await page.getByLabel("Tech").fill("Astro");
  await page.getByLabel("Tech").press("Enter");
  await page.getByLabel("Tags").fill("astro");
  await page.getByLabel("Tags").press("Enter");
  await page.getByLabel("Body", { exact: true }).fill("Cuerpo de prueba.");

  await page.getByRole("button", { name: "Create project" }).click();

  await expect(page.locator(".admin-success")).toContainText(
    "Created projects/en/navidad-2026.md.",
  );
  expect(calls.puts).toHaveLength(1);
  expect(calls.puts[0].path).toBe(
    `${REPO_PATH}/contents/src/content/projects/en/navidad-2026.md`,
  );
  expect(calls.puts[0].message).toBe("cms: create projects/en/navidad-2026.md");
  const markdown = calls.puts[0].markdown;
  expect(markdown).toContain("kind: product");
  expect(markdown).toContain("template: landing");
  expect(markdown).toContain("draft: true");
  expect(markdown).toContain("tech:\n  - Astro");
  expect(markdown).toMatch(/tags:\n {2}- astro/);
  expect(markdown).toContain("Cuerpo de prueba.");
  await expect.poll(() => calls.actionsHeads.includes("commit-sha")).toBe(true);
});

test("new project icon field links to the Iconify catalogs", async ({
  page,
}) => {
  await openProjects(page, []);

  await page.getByRole("button", { name: "New project" }).click();
  await expect(
    page.getByRole("heading", { name: "New project", exact: true }),
  ).toBeVisible();

  await expectIconCatalogLinks(page);

  await page.setViewportSize({ width: 375, height: 800 });
  const overflow = await page.evaluate(() => ({
    page: document.documentElement.scrollWidth,
    viewport: window.innerWidth,
  }));
  expect(overflow.page).toBeLessThanOrEqual(overflow.viewport);
});

test("project editor icon field links to the Iconify catalogs", async ({
  page,
}) => {
  const calls = await openProjects(page);

  await page
    .getByRole("button", { name: "Edit project en/akcstudio-grimorio" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Edit project", exact: true }),
  ).toBeVisible();

  await expectIconCatalogLinks(page);

  await page
    .getByLabel("Icon", { exact: true })
    .fill("icon-[simple-icons--astro]");
  await page.getByRole("button", { name: "Save changes" }).click();

  await expect.poll(() => calls.puts.length).toBe(1);
  expect(calls.puts[0].markdown).toContain("icon: icon-[simple-icons--astro]");
});

test("Changing kind follows the default template until it is overridden", async ({
  page,
}) => {
  await openProjects(page, []);

  await page.getByRole("button", { name: "New project" }).click();
  await expect(page.getByLabel("Template")).toHaveValue("moc");

  await page.getByLabel("Kind").selectOption("product");
  await expect(page.getByLabel("Template")).toHaveValue("landing");

  await page.getByLabel("Template").selectOption("moc");
  await page.getByLabel("Kind").selectOption("service");
  await expect(page.getByLabel("Template")).toHaveValue("moc");
});

test("The editor preserves unknown keys and writes the project fields", async ({
  page,
}) => {
  const calls = await openProjects(page);

  await page
    .getByRole("button", { name: "Edit project en/akcstudio-grimorio" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Edit project", exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("Title")).toHaveValue("AKC Studio - Grimorio");
  await expect(page.getByLabel("Kind")).toHaveValue("project");
  await expect(page.getByLabel("Template")).toHaveValue("moc");
  await expect(page.locator(".chip-input .chip span")).toHaveText([
    "Astro",
    "Vue",
    "astro",
    "blog",
  ]);

  await page
    .getByLabel("Body", { exact: true })
    .fill("Fixture body.\n\nExtra paragraph.\n");
  await page.getByRole("button", { name: "Save changes" }).click();

  await expect.poll(() => calls.puts.length).toBe(1);
  const markdown = calls.puts[0].markdown;
  expect(calls.puts[0].message).toBe(
    "cms: update projects/en/akcstudio-grimorio.md",
  );
  expect(markdown).toContain("serie: x");
  expect(markdown).toContain("kind: project");
  expect(markdown).toContain("template: moc");
  expect(markdown).toMatch(/draft: false\norder: 1\nserie: x\n/);
  expect(markdown).toContain("Extra paragraph.");
});

test("Saving without changes does not create a commit", async ({ page }) => {
  const calls = await openProjects(page);

  await page
    .getByRole("button", { name: "Edit project en/akcstudio-grimorio" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Edit project", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Save changes" }).click();

  await expect(page.locator(".admin-success")).toContainText(
    "Saved. No changes.",
  );
  expect(calls.puts).toHaveLength(0);
});

test("An invalid URL blocks the save with an inline error", async ({
  page,
}) => {
  const calls = await openProjects(page);

  await page
    .getByRole("button", { name: "Edit project en/akcstudio-grimorio" })
    .click();
  await page.getByLabel("URL").fill("ftp://example.com/project");
  await page.getByLabel("Order").fill("1.5");
  await page.getByRole("button", { name: "Save changes" }).click();

  await expect(page.getByRole("alert")).toContainText(
    "Fix the highlighted fields",
  );
  await expect(page.getByText(/absolute http/)).toBeVisible();
  await expect(page.getByText(/whole number/)).toBeVisible();
  expect(calls.puts).toHaveLength(0);
});

test("A 409 on save offers to reload the latest version", async ({ page }) => {
  const calls = await openProjects(page);
  calls.setPutStatus(409);

  await page
    .getByRole("button", { name: "Edit project en/akcstudio-grimorio" })
    .click();
  await page
    .getByLabel("Body", { exact: true })
    .fill("Fixture body.\n\nChanged elsewhere.\n");
  await page.getByRole("button", { name: "Save changes" }).click();

  await expect(page.getByRole("alert")).toContainText(
    "changed on GitHub after you opened it",
  );
  await expect(
    page.getByRole("button", { name: "Reload latest version" }),
  ).toBeVisible();
  expect(calls.puts).toHaveLength(0);
});

test("Delete shows the exact path and commits", async ({ page }) => {
  const calls = await openProjects(page);

  await page
    .getByRole("button", { name: "Delete project en/akcstudio-grimorio" })
    .click();
  await expect(
    page.getByText("src/content/projects/en/akcstudio-grimorio.md"),
  ).toBeVisible();
  await expect(page.getByText(/keep their/)).toBeVisible();
  await page.getByRole("button", { name: "Delete", exact: true }).click();

  await expect(page.locator(".admin-success")).toContainText(
    "Deleted projects/en/akcstudio-grimorio.md.",
  );
  expect(calls.deletes).toHaveLength(1);
  expect(calls.deletes[0].message).toBe(
    "cms: delete projects/en/akcstudio-grimorio.md",
  );
  await expect
    .poll(() => calls.actionsHeads.includes("delete-commit-sha"))
    .toBe(true);
});

test("Deleting a project that is already gone is treated as success", async ({
  page,
}) => {
  const calls = await openProjects(page);

  await page
    .getByRole("button", { name: "Delete project en/akcstudio-grimorio" })
    .click();
  calls.setDeleteStatus(404);
  // The GET before DELETE still finds the file, so simulate the race at DELETE.
  await page.getByRole("button", { name: "Delete", exact: true }).click();

  await expect(page.getByRole("alert")).toBeHidden();
  expect(calls.deletes).toHaveLength(0);
});

test("A project deep link opens the editor", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("grimorio.admin", "1");
  });
  stubSession(page);
  stubProjectApi(page, FIXTURES);

  await page.goto("/admin/?view=project&lang=en&slug=akcstudio-grimorio");
  await expect(
    page.getByRole("heading", { name: "Edit project", exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("Title")).toHaveValue("AKC Studio - Grimorio");
});

test("Translate prefills the creator from the other language", async ({
  page,
}) => {
  const single = FIXTURES.filter(
    (fixture) => fixture.lang === "en" && fixture.slug === "akcstudio-grimorio",
  );
  await openProjects(page, single);

  await page
    .getByRole("button", {
      name: "Create Spanish translation of en/akcstudio-grimorio",
    })
    .click();

  await expect(
    page.getByRole("heading", { name: "New project", exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("Language")).toHaveValue("es");
  await expect(page.getByLabel("Slug")).toHaveValue("akcstudio-grimorio");
  await expect(page.getByLabel("Title")).toHaveValue("AKC Studio - Grimorio");
  await expect(
    page.getByText(/Prefilled from the existing version/),
  ).toBeVisible();
});

test("A 401 while loading projects returns to the login", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("grimorio.admin", "1");
  });
  stubSession(page);
  const calls = stubProjectApi(page, FIXTURES);
  calls.setProjectsStatus(401);

  await page.goto("/admin/?view=projects");

  await expect(
    page.getByRole("heading", { name: "Connect with GitHub", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Your GitHub session expired. Connect again."),
  ).toBeVisible();
});

test("The projects list does not overflow at 375 px", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await openProjects(page);

  const overflow = await page.evaluate(() => ({
    page: document.documentElement.scrollWidth,
    viewport: window.innerWidth,
  }));
  expect(overflow.page).toBeLessThanOrEqual(overflow.viewport);
});
