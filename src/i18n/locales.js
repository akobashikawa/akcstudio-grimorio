/** @type {readonly ["en", "es"]} */
export const languages = ["en", "es"];
/** @type {"en" | "es"} */
export const defaultLanguage = "en";
export const locales = { en: "en-US", es: "es-ES" };
export const ogLocales = { en: "en_US", es: "es_ES" };

export const isLanguage = (value) =>
  typeof value === "string" && languages.includes(value);
