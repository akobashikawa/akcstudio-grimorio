import { languages, translate, type Language } from "../i18n";
export const categoryNames = ["guides", "notes", "stories"] as const;
export type Category = (typeof categoryNames)[number];
export const categoryLabel = (lang: Language, category: string) =>
  categoryNames.includes(category as Category)
    ? translate(lang, `category.${category as Category}`)
    : category;
// Accept category IDs or a localized label in any language.
export function normalizeCategory(value: string): string {
  return (
    categoryNames.find((category) =>
      languages.some((lang) => categoryLabel(lang, category) === value),
    ) ?? value
  );
}
// Generic list-cover placeholder per category. Icon classes must stay as
// complete literals: @iconify/tailwind4 resolves classes it can see in the
// source, so building them at runtime would emit no CSS.
export const coverPresets = {
  guides: { iconClass: "icon-[lucide--compass]" },
  notes: { iconClass: "icon-[lucide--notebook-pen]" },
  stories: { iconClass: "icon-[lucide--feather]" },
} satisfies Record<Category, { iconClass: string }>;
// Unknown categories (possible outside the content schema) fall back to guides.
export const coverPreset = (category: string) =>
  category in coverPresets
    ? coverPresets[category as Category]
    : coverPresets.guides;
