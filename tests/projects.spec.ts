import { test, expect } from "@playwright/test";
import { languages, useTranslations } from "../src/i18n";

// Step 1: the project index points to the MOC of each project, not to its
// external URL, and shows the kind and status coming from the collection.
test("index links each published project to its MOC", async ({ page }) => {
  for (const lang of languages) {
    await page.goto(`/${lang === "en" ? "" : `${lang}/`}projects/`);
    const card = page.locator(".project-card");
    await expect(card).toHaveCount(1);
    await expect(card).toHaveAttribute(
      "href",
      `/${lang === "en" ? "" : `${lang}/`}projects/akcstudio-grimorio/`,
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
  await page.goto("/projects/akcstudio-grimorio/");
  const related = page.locator(".project-post");
  await expect(related).toHaveCount(1);
  await expect(related.first().locator("h3 a")).toHaveText(
    "Welcome to AKC Studio",
  );
  await expect(related.first().locator("h3 a")).toHaveAttribute(
    "href",
    "/posts/welcome/",
  );

  const switchToSpanish = page.getByRole("link", { name: t("nav.language") });
  await expect(switchToSpanish).toHaveAttribute(
    "href",
    "/es/projects/akcstudio-grimorio/",
  );
  await switchToSpanish.click();
  await expect(page).toHaveURL(/\/es\/projects\/akcstudio-grimorio\//);
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
});
