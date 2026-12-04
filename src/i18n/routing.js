import { defaultLanguage, isLanguage, languages } from "./locales.js";

// Canonical routes that exist once per language.
export const staticRoutes = ["/", "/about/", "/posts/", "/projects/"];

// Routes that belong to the site infrastructure and are never localized.
const SYSTEM_PREFIXES = [
  "/admin",
  "/api/",
  "/og/",
  "/_astro/",
  "/sitemap",
  "/robots.txt",
  "/llms.txt",
  "/_headers",
  "/_redirects",
];

export function parsePath(pathname) {
  const [first, ...rest] = pathname.split("/").slice(1);
  if (isLanguage(first)) {
    return { locale: first, route: `/${rest.join("/")}` };
  }
  return { locale: null, route: pathname };
}

// External URLs and fragments pass through unchanged.
export function localizePath(locale, route) {
  if (!route.startsWith("/")) return route;
  return route === "/" ? `/${locale}/` : `/${locale}${route}`;
}

export function stripLanguage(pathname) {
  return parsePath(pathname).route;
}

export function getLanguageFromPath(pathname) {
  return parsePath(pathname).locale ?? defaultLanguage;
}

export function languagePaths() {
  return languages.map((lang) => ({ params: { lang } }));
}

export function isSystemPath(pathname) {
  return SYSTEM_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(prefix),
  );
}
