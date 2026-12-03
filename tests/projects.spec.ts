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
