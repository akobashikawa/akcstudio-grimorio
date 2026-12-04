import { describe, expect, it } from "vitest";
import { defaultLanguage, languages } from "../../src/i18n/locales.js";
import {
  getLanguageFromPath,
  isSystemPath,
  languagePaths,
  localizePath,
  parsePath,
  staticRoutes,
  stripLanguage,
} from "../../src/i18n/routing.js";

describe("localizePath", () => {
  it("prefixes every language, including the default", () => {
    expect(localizePath("en", "/posts/")).toBe("/en/posts/");
    expect(localizePath("es", "/posts/")).toBe("/es/posts/");
    expect(localizePath("en", "/")).toBe("/en/");
    expect(localizePath("es", "/")).toBe("/es/");
  });

  it("does not force a trailing slash on files", () => {
    expect(localizePath("en", "/rss.xml")).toBe("/en/rss.xml");
    expect(localizePath("es", "/rss.xml")).toBe("/es/rss.xml");
  });

  it("leaves external URLs and fragments unchanged", () => {
    expect(localizePath("en", "https://example.com/x")).toBe(
      "https://example.com/x",
    );
    expect(localizePath("es", "#section")).toBe("#section");
  });
});

describe("parsePath", () => {
  it("removes the locale prefix and returns the canonical route", () => {
    expect(parsePath("/en/posts/x/")).toEqual({
      locale: "en",
      route: "/posts/x/",
    });
    expect(parsePath("/es/posts/x/")).toEqual({
      locale: "es",
      route: "/posts/x/",
    });
    expect(parsePath("/en")).toEqual({ locale: "en", route: "/" });
  });

  it("keeps unprefixed legacy paths as locale-less routes", () => {
    expect(parsePath("/posts/x/")).toEqual({
      locale: null,
      route: "/posts/x/",
    });
    expect(parsePath("/")).toEqual({ locale: null, route: "/" });
  });
});

describe("stripLanguage", () => {
  it("strips any locale prefix", () => {
    expect(stripLanguage("/en/posts/welcome/")).toBe("/posts/welcome/");
    expect(stripLanguage("/es/posts/welcome/")).toBe("/posts/welcome/");
    expect(stripLanguage("/posts/welcome/")).toBe("/posts/welcome/");
  });

  it("resolves the UI language without changing routing", () => {
    expect(getLanguageFromPath("/en/")).toBe("en");
    expect(getLanguageFromPath("/es/")).toBe("es");
    expect(getLanguageFromPath("/admin/")).toBe(defaultLanguage);
  });
});

describe("languagePaths", () => {
  it("returns every language and never undefined", () => {
    expect(languagePaths()).toEqual(
      languages.map((lang) => ({ params: { lang } })),
    );
    expect(
      languagePaths().some(({ params }) => params.lang === undefined),
    ).toBe(false);
  });

  it("is independent from defaultLanguage", () => {
    expect(languagePaths().map(({ params }) => params.lang)).toEqual([
      "en",
      "es",
    ]);
  });
});

describe("isSystemPath", () => {
  it("separates infrastructure routes from localizable pages", () => {
    for (const path of [
      "/admin",
      "/admin/",
      "/api/auth/session",
      "/og/en/default.png",
      "/sitemap.xml",
      "/sitemap-index.xml",
      "/robots.txt",
      "/llms.txt",
    ]) {
      expect(isSystemPath(path), path).toBe(true);
    }
    for (const path of ["/en/", "/en/posts/", "/es/about/"]) {
      expect(isSystemPath(path), path).toBe(false);
    }
  });
});

describe("staticRoutes", () => {
  it("lists the routes that exist once per language", () => {
    expect(staticRoutes).toEqual(["/", "/about/", "/posts/", "/projects/"]);
  });
});
