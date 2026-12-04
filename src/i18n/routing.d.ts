import type { Language } from "./locales.js";

export type ParsedPath = { locale: Language | null; route: string };

export function parsePath(pathname: string): ParsedPath;
export function localizePath(locale: Language, route: string): string;
export function stripLanguage(pathname: string): string;
export function getLanguageFromPath(pathname: string): Language;
export function languagePaths(): Array<{ params: { lang: Language } }>;
export function isSystemPath(pathname: string): boolean;
export const staticRoutes: readonly ["/", "/about/", "/posts/", "/projects/"];
