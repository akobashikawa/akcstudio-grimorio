export const languages: readonly ["en", "es"];
export type Language = (typeof languages)[number];
export const defaultLanguage: Language;
export const locales: Record<Language, string>;
export const ogLocales: Record<Language, string>;
export function isLanguage(value: unknown): value is Language;
