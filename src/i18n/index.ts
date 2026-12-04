import settings from "../site.config.json" with { type: "json" };
import es from "./es.json" with { type: "json" };
import en from "./en.json" with { type: "json" };
import {
  defaultLanguage,
  isLanguage,
  locales,
  type Language,
} from "./locales.js";

export {
  defaultLanguage,
  isLanguage,
  languages,
  locales,
  ogLocales,
  type Language,
} from "./locales.js";
export {
  getLanguageFromPath,
  languagePaths,
  localizePath,
  parsePath,
  staticRoutes,
  stripLanguage,
} from "./routing.js";

export type TranslationKey = keyof typeof es;
type Dictionary = Record<TranslationKey, string>;
export const dictionaries = { es, en } satisfies Record<Language, Dictionary>;

export function getLanguage(value?: string): Language {
  return isLanguage(value) ? value : defaultLanguage;
}

export function translate(
  lang: Language,
  key: TranslationKey,
  values: Record<string, string | number> = {},
): string {
  const dictionary: Dictionary = dictionaries[lang];
  const overrides = settings.text[lang] as Partial<Dictionary>;
  const singularKey = `${key}.one` as TranslationKey;
  const selectedKey =
    typeof values.count === "number" &&
    new Intl.PluralRules(locales[lang]).select(values.count) === "one" &&
    singularKey in dictionary
      ? singularKey
      : key;
  const text = overrides[selectedKey] ?? dictionary[selectedKey];
  if (typeof text !== "string")
    throw new Error(`Unknown translation key: ${selectedKey}`);
  const parameters = {
    site: settings.site.name,
    name: settings.author.name[lang],
    ...values,
  };
  return text.replace(/\{(\w+)\}/g, (placeholder, name: string) =>
    name in parameters
      ? String(parameters[name as keyof typeof parameters])
      : placeholder,
  );
}
export const useTranslations =
  (lang: Language) =>
  (key: TranslationKey, values?: Record<string, string | number>) =>
    translate(lang, key, values);

export function formatDate(
  lang: Language,
  value: string | Date,
  options: Intl.DateTimeFormatOptions = {
    year: "numeric",
    month: "short",
    day: "numeric",
  },
): string {
  return new Intl.DateTimeFormat(locales[lang], {
    timeZone: "UTC",
    ...options,
  }).format(new Date(value));
}
