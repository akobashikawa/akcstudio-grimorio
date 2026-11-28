import { coverPreset, type Category } from "../data/post-options";

// What a post list card shows in its cover slot: the post's own first image,
// or the category's generic placeholder when it has none.
export type Cover =
  | { kind: "image"; src: string }
  | { kind: "placeholder"; category: Category; iconClass: string };

// Pure and framework-free so every future surface (cards, previews, feeds)
// shares one decision about what fills the cover slot.
export function resolveCover(post: {
  cover: string;
  category: Category;
}): Cover {
  return post.cover
    ? { kind: "image", src: post.cover }
    : {
        kind: "placeholder",
        category: post.category,
        iconClass: coverPreset(post.category).iconClass,
      };
}
