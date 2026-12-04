import { test, expect } from "@playwright/test";
import { translate, useTranslations } from "../src/i18n";

const t = useTranslations("en");

test("the root redirects to the default language", async ({
  request,
  page,
}) => {
  const response = await request.get("/", { maxRedirects: 0 });
  expect(response.status()).toBe(301);
  expect(response.headers()["location"]).toBe("/en/");

  const home = await page.goto("/en/");
  expect(home?.status()).toBe(200);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});

test("legacy URLs redirect to the /en/ routes", async ({ request }) => {
  for (const [from, to] of [
    ["/about/", "/en/about/"],
    ["/projects/", "/en/projects/"],
    ["/projects/akcstudio-grimorio/", "/en/projects/akcstudio-grimorio/"],
    ["/posts/welcome/", "/en/posts/welcome/"],
    ["/rss.xml", "/en/rss.xml"],
  ]) {
    const response = await request.get(from, { maxRedirects: 0 });
    expect(response.status(), from).toBe(301);
    expect(response.headers()["location"], from).toBe(to);
  }
});

test("canonical and hreflang use the language prefix", async ({ page }) => {
  await page.goto("/en/posts/welcome/");
  const canonical = await page
    .locator('link[rel="canonical"]')
    .getAttribute("href");
  expect(canonical).toMatch(/\/en\/posts\/welcome\/$/);

  for (const [language, path] of [
    ["en", "/en/posts/welcome/"],
    ["es", "/es/posts/welcome/"],
    ["x-default", "/en/posts/welcome/"],
  ]) {
    await expect(
      page.locator(`link[rel="alternate"][hreflang="${language}"]`),
    ).toHaveAttribute("href", new RegExp(`${path}$`));
  }

  // A page that only exists in Spanish gets a Spanish x-default.
  await page.goto("/es/posts/como-construimos-admin-de-pat-a-github-app/");
  await expect(
    page.locator('link[rel="alternate"][hreflang="x-default"]'),
  ).toHaveAttribute(
    "href",
    /\/es\/posts\/como-construimos-admin-de-pat-a-github-app\/$/,
  );
});

test("404 pages stay in their language and archive links lose the prefix", async ({
  page,
}) => {
  const english = await page.goto("/en/a-page-that-does-not-exist/");
  expect(english?.status()).toBe(404);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByText(t("error.heading"))).toBeVisible();

  const spanish = await page.goto("/es/a-page-that-does-not-exist/");
  expect(spanish?.status()).toBe(404);
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await expect(page.getByText(translate("es", "error.heading"))).toBeVisible();

  await page.goto("/en/posts/only-in-english/");
  await expect(page.locator("#old-archive-link")).toHaveAttribute(
    "href",
    "https://old.akcstudio.com/posts/only-in-english/",
  );
});

test("the language switch keeps the route", async ({ page }) => {
  await page.goto("/en/posts/welcome/");
  const switchToSpanish = page.getByRole("link", { name: t("nav.language") });
  await expect(switchToSpanish).toHaveAttribute("href", "/es/posts/welcome/");
  await switchToSpanish.click();
  await expect(page).toHaveURL(/\/es\/posts\/welcome\/$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
});

test("sitemap and RSS use prefixed URLs", async ({ page, request }) => {
  const sitemap = await (await request.get("/sitemap-0.xml")).text();
  const locations = await page.evaluate((source) => {
    const doc = new DOMParser().parseFromString(source, "application/xml");
    return [...doc.querySelectorAll("url > loc")].map(
      (entry) => new URL(entry.textContent!).pathname,
    );
  }, sitemap);
  expect(locations.length).toBeGreaterThan(0);
  for (const path of locations) {
    expect(path, path).toMatch(/^\/(en|es)\//);
  }
  expect(locations).toContain("/en/posts/welcome/");
  expect(locations).toContain("/es/posts/welcome/");
  expect(locations).toContain("/en/projects/akcstudio-grimorio/");
  expect(locations).toContain("/es/projects/akcstudio-grimorio/");
  expect(sitemap).toContain('hreflang="es-ES"');

  const feed = await request.get("/en/rss.xml");
  expect(feed.status()).toBe(200);
  const rss = await feed.text();
  expect(rss).toContain('rel="self"');
  expect(rss).toContain("/en/rss.xml");
  expect(rss).toContain("<language>en</language>");

  const legacyFeed = await request.get("/rss.xml", { maxRedirects: 0 });
  expect(legacyFeed.status()).toBe(301);
  expect(legacyFeed.headers()["location"]).toBe("/en/rss.xml");
});
