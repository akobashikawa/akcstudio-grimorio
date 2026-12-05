import { test, expect } from "@playwright/test";
import { languages, localizePath, useTranslations } from "../src/i18n";

// Step 1: the project index points to the MOC of each project, not to its
// external URL, and shows the kind and status coming from the collection.
test("index links each published project to its MOC", async ({ page }) => {
  for (const lang of languages) {
    await page.goto(localizePath(lang, "/projects/"));
    const card = page.locator(".project-card", {
      hasText: "AKC Studio - Grimorio",
    });
    await expect(card).toHaveCount(1);
    await expect(card).toHaveAttribute(
      "href",
      localizePath(lang, "/projects/akcstudio-grimorio/"),
    );
    const t = useTranslations(lang);
    await expect(
      card.getByText(t("projects.kind.project"), { exact: true }),
    ).toBeVisible();
    await expect(
      card.getByText(t("projects.status.active"), { exact: true }),
    ).toBeVisible();
  }
});

// Step 2: the project MOC lists the posts whose `project` frontmatter points
// at the project, and the language switch reaches the translated project.
test("project MOC lists the posts linked to it", async ({ page }) => {
  const t = useTranslations("en");
  await page.goto(localizePath("en", "/projects/akcstudio-grimorio/"));
  const related = page.locator(".project-sidebar .project-related-list a");
  await expect(related).toHaveCount(1);
  await expect(related.first()).toContainText("Welcome to AKC Studio");
  await expect(related.first()).toHaveAttribute("href", "/en/posts/welcome/");

  const switchToSpanish = page.getByRole("link", { name: t("nav.language") });
  await expect(switchToSpanish).toHaveAttribute(
    "href",
    "/es/projects/akcstudio-grimorio/",
  );
  await switchToSpanish.click();
  await expect(page).toHaveURL(/\/es\/projects\/akcstudio-grimorio\//);
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
});

// Step 3: the moc template gets a right sidebar with scoped stats and the
// related posts list.
test("project MOC sidebar shows scoped stats and related posts", async ({
  page,
}) => {
  await page.goto(localizePath("en", "/projects/akcstudio-grimorio/"));
  const sidebar = page.locator(".project-sidebar");
  await expect(sidebar).toHaveCount(1);

  const stats = sidebar.locator(".project-stats");
  await expect(stats.locator("dt")).toHaveText(["Posts", "Techs", "Tags"]);
  await expect(stats.locator("dd")).toHaveText(["1", "3", "2"]);

  const related = sidebar.locator(".project-related-list a");
  await expect(related).toHaveCount(1);
  await expect(related.first()).toContainText("Welcome to AKC Studio");
  await expect(related.first()).toHaveAttribute("href", "/en/posts/welcome/");

  await page.goto(localizePath("es", "/projects/akcstudio-grimorio/"));
  await expect(page.locator(".project-sidebar dd")).toHaveText(["2", "3", "2"]);
  await expect(
    page.locator(".project-sidebar .project-related-list a"),
  ).toHaveCount(2);

  await page.goto(localizePath("es", "/projects/curso-opencode-en-devtalles/"));
  await expect(page.locator(".project-sidebar dd")).toHaveText(["0", "2", "2"]);
  await expect(
    page.locator(".project-sidebar .project-related-empty"),
  ).toHaveCount(1);
});

// Step 2: the project MOC reuses the post outline, and hides it when the body
// has no h2/h3 sections.
test("project MOC shows an outline from its body headings", async ({
  page,
}) => {
  await page.goto(localizePath("es", "/projects/curso-opencode-en-devtalles/"));
  const links = page.locator(".toc a[data-heading]");
  await expect(page.locator(".toc")).toHaveCount(1);
  await expect(page.locator(".mobile-toc")).toHaveCount(1);
  await expect(links).toHaveCount(2);
  await expect(links.nth(0)).toContainText("Descripción");
  await expect(links.nth(1)).toContainText("Mi opinión");

  const hrefs = await links.evaluateAll((nodes) =>
    nodes.map((node) => node.getAttribute("href") ?? ""),
  );
  for (const href of hrefs) {
    await expect(page.locator(href)).toHaveCount(1);
  }

  await page.goto(localizePath("es", "/projects/akcstudio-grimorio/"));
  await expect(page.locator(".toc")).toHaveCount(0);
  await expect(page.locator(".mobile-toc")).toHaveCount(0);
});

// Step 4: the moc sidebar content is reachable on mobile, and landing keeps
// its single-column composition.
test("project MOC keeps outline and related posts on mobile", async ({
  page,
  isMobile,
}) => {
  await page.goto(localizePath("es", "/projects/akcstudio-grimorio/"));
  const extras = page.locator(".project-mobile-extras");

  if (isMobile) {
    await expect(extras).toBeVisible();
    await expect(page.locator(".project-sidebar")).toBeHidden();
    await expect(extras.locator(".project-related-list a")).toHaveCount(2);
  } else {
    await expect(extras).toBeHidden();
    await expect(page.locator(".project-sidebar")).toBeVisible();
  }

  await page.goto(localizePath("es", "/projects/curso-opencode-en-devtalles/"));
  const mobileOutline = page.locator(".project-mobile-extras .mobile-toc");

  if (isMobile) {
    await expect(mobileOutline).toBeVisible();
    await expect(mobileOutline.locator("a")).toHaveCount(2);
  } else {
    await expect(mobileOutline).toBeHidden();
  }
});

// Step 3: products and services default to the landing template, and drafts
// are neither listed nor built.
test("product uses the landing template and drafts stay hidden", async ({
  page,
}) => {
  const t = useTranslations("en");
  await page.goto(localizePath("en", "/projects/"));
  await expect(
    page.locator(".project-card", { hasText: "Christmas 2026" }),
  ).toBeVisible();

  await page.goto(localizePath("en", "/projects/navidad-2026/"));
  await expect(page.locator(".project-page")).toHaveClass(/template-landing/);
  await expect(page.locator(".project-sidebar")).toHaveCount(0);
  await expect(page.locator(".project-mobile-extras")).toHaveCount(0);
  await expect(page.locator(".project-related .project-empty")).toHaveCount(1);
  await expect(
    page
      .locator(".project-hero")
      .getByRole("link", { name: t("projects.visit") }),
  ).toBeVisible();

  const draft = await page.goto(localizePath("en", "/projects/draft-example/"));
  expect(draft?.status()).toBe(404);
});

// The public project page offers the same signed-in shortcut as a post.
test("project page shows an edit link only when signed in", async ({
  page,
}) => {
  await page.goto(localizePath("en", "/projects/akcstudio-grimorio/"));
  await expect(
    page.getByRole("link", { name: "Edit", exact: true }),
  ).toHaveCount(0);

  await page.addInitScript(() => {
    localStorage.setItem("grimorio.admin", "1");
  });
  await page.reload();

  const edit = page.getByRole("link", { name: "Edit", exact: true });
  await expect(edit).toBeVisible();
  await expect(edit).toHaveAttribute(
    "href",
    "/admin/?view=project&lang=en&slug=akcstudio-grimorio",
  );
});
