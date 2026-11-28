# SPEC 09 — Portada genérica distinta por categoría

> **Status:** Approved
> **Depends on:** ninguna
> **Date:** 2026-11-28
> **Objective:** Sustituir el placeholder de portada único de la lista de posts por uno propio de cada categoría (`guides`, `notes`, `stories`), con icono y tono diferenciados en claro y oscuro.

## Por qué existe esta spec

Hoy todos los posts sin imagen propia comparten el mismo recuadro: rayas diagonales con `--accent-soft` e icono `lucide--book-open` (`src/components/posts/PostFeed.vue:182-184` y `:345-358`).

La categoría ya es el primer filtro de la lista y el color es la señal más rápida en un feed. Dar a cada categoría su icono y su tono convierte el hueco de portada en información, sin añadir imágenes.

El placeholder es decorativo: el enlace está `aria-hidden` y la categoría se lee en texto en `.post-kicker` (`PostFeed.vue:186-196`). Por eso esta spec no toca OG, RSS ni datos estructurados (`src/lib/og.ts` ya genera siempre una imagen social).

## Scope

**In:**

- Tokens de color `--cat-guides`, `--cat-notes` y `--cat-stories` en `:root` y `:root.dark` de `src/styles/global.css`.
- Registro `coverPresets` en `src/data/post-options.ts` con el icono de cada categoría y una función `coverPreset(category)` con fallback.
- Nuevo `src/lib/covers.ts` con el tipo `Cover` (unión discriminada) y `resolveCover()`.
- `PostSummary.category` pasa de `string` a `Category` en `src/lib/posts.ts`.
- `PostFeed.vue`: el placeholder usa `resolveCover()`, expone `data-category` y toma `--cover-accent` del bloque de estilos de la tarjeta.
- Móvil: el placeholder deja de ocultarse por debajo de 760 px y pasa a banda de 72 px con icono.
- Tests: comprobaciones nuevas en `tests/blog.spec.ts` y sustitución del selector obsoleto `.post-cover` en `tests/theme.spec.ts:44`.
- Una línea en `README.md` sobre la portada genérica por categoría.

**Out of scope (para futuras specs):**

- Imágenes rasterizadas por categoría en `public/covers/` o generadas con `satori`/`sharp` en build.
- Portada genérica en OG, RSS, `llms.txt` o la preview de Pages CMS.
- Reutilizar los tonos de categoría en chips, badges, sidebar o cabecera.
- Migrar `PostSummary.cover` de `string` a `Cover` en todos sus consumidores.
- Cambiar el criterio `firstImage()` que decide si un post tiene portada.
- Nuevo arte o ilustración.

## Data model

Esta spec no persiste datos. Introduce un registro en build, un tipo de dominio y un contrato de DOM/CSS.

```ts
// src/data/post-options.ts
export const coverPresets = {
  guides: { iconClass: "icon-[lucide--compass]" },
  notes: { iconClass: "icon-[lucide--notebook-pen]" },
  stories: { iconClass: "icon-[lucide--feather]" },
} satisfies Record<Category, { iconClass: string }>;

export function coverPreset(category: Category) {
  return coverPresets[category] ?? coverPresets.guides;
}
```

```ts
// src/lib/covers.ts
export type Cover =
  | { kind: "image"; src: string }
  | { kind: "placeholder"; category: Category; iconClass: string };

export function resolveCover(post: {
  cover: string;
  category: Category;
}): Cover;
```

```ts
// src/lib/posts.ts
export type PostSummary = {
  // …
  category: Category; // antes: string
};
```

Contrato de DOM del placeholder:

```html
<div
  class="cover-link cover-placeholder"
  data-category="guides"
  aria-hidden="true"
>
  <span class="icon-[lucide--compass]"></span>
</div>
```

Contrato de CSS:

```css
/* src/styles/global.css */
:root {
  --cat-guides: #4a6a8a;
  --cat-notes: #4a7a5f;
  --cat-stories: #8a5442;
}
:root.dark {
  --cat-guides: #8daac7;
  --cat-notes: #9cc7ab;
  --cat-stories: #d4a08c;
}
```

```css
/* src/components/posts/PostFeed.vue (scoped) */
.post-card {
  --cover-accent: var(--accent);
}
.post-card[data-category="guides"] {
  --cover-accent: var(--cat-guides);
}
.post-card[data-category="notes"] {
  --cover-accent: var(--cat-notes);
}
.post-card[data-category="stories"] {
  --cover-accent: var(--cat-stories);
}
.cover-placeholder {
  color: var(--cover-accent);
  background:
    repeating-linear-gradient(
      -45deg,
      transparent 0 14px,
      color-mix(in srgb, var(--cover-accent) 8%, transparent) 14px 28px
    ),
    color-mix(in srgb, var(--cover-accent) 12%, var(--card));
}
```

Contraste medido del icono contra el fondo resultante (mix 12 % con `--card`):

| Categoría | Claro                          | Oscuro                         |
| --------- | ------------------------------ | ------------------------------ |
| `guides`  | #4a6a8a sobre #e9edf1 → 4.80:1 | #8daac7 sobre #2b3138 → 5.44:1 |
| `notes`   | #4a7a5f sobre #e9efec → 4.25:1 | #9cc7ab sobre #2d3535 → 6.68:1 |
| `stories` | #8a5442 sobre #f1eae8 → 5.16:1 | #d4a08c sobre #343031 → 5.71:1 |

Convenciones:

- El icono va como **literal completo** (`"icon-[lucide--compass]"`), nunca concatenado: `@iconify/tailwind4` resuelve clases escaneando el source y una clase construida en runtime no genera CSS.
- El tono vive en CSS y el icono en TS: el color depende del tema, el icono depende de la categoría.
- Sin `<img>`, sin `alt` y sin claves i18n nuevas: el placeholder sigue siendo decorativo.
- Categoría desconocida (posible solo fuera del schema) cae en `guides` y `--accent`.
- `--cover-accent` se define en el bloque scoped de `PostFeed.vue`, no en `global.css`: el único consumidor es esa tarjeta.

## Implementation plan

1. En `src/lib/posts.ts`, importar `type Category` desde `../data/post-options` y estrechar `PostSummary.category`. Verificar con `pnpm check`.
2. En `src/data/post-options.ts`, añadir `coverPresets` con `satisfies Record<Category, { iconClass: string }>` y `coverPreset()` con fallback. Verificar que `pnpm check` falla si se añade una categoría sin preset.
3. Crear `src/lib/covers.ts` con `Cover` y `resolveCover()`, sin dependencias de Astro. Verificar con `pnpm check`.
4. En `src/styles/global.css`, añadir los tres tokens en `:root` y en `:root.dark`. Verificar en `pnpm dev` con `getComputedStyle(document.documentElement).getPropertyValue("--cat-notes")` y el toggle de tema.
5. En `PostFeed.vue`, usar `resolveCover()` para decidir `<img>` o placeholder, añadir `data-category`, el icono del preset y las reglas de `--cover-accent` y fondo. Verificar en `/posts/?category=guides` (posts sin portada) y que las tarjetas con imagen no cambian.
6. En el mismo archivo, reemplazar `display: none` de `.cover-placeholder` en el `@media (max-width: 760px)` por una banda de 72 px con icono centrado. Verificar a 375 px que no aparece scroll horizontal.
7. Sustituir `.post-cover` por `.cover-placeholder` en `tests/theme.spec.ts:44` y añadir en `tests/blog.spec.ts` el test de portada genérica: tokens distintos, contraste ≥ 3:1 en ambos temas, `data-category` correcto bajo `?category=guides` y banda visible a 375 px. Ejecutar `pnpm test:e2e`.
8. Añadir una línea en `README.md` junto a la nota de imágenes de `public/covers/` y verificar `pnpm format:check`, `pnpm check`, `pnpm build` y `pnpm test:e2e`.

## Acceptance criteria

- [ ] En `/posts/?category=guides` y `/es/posts/?category=guides`, cada tarjeta sin imagen muestra `.cover-placeholder[data-category="guides"]` con un `<span>` de clase `icon-[lucide--compass]`.
- [ ] El `color` computado del placeholder de guías es `#4a6a8a` en tema claro y `#8daac7` en tema oscuro.
- [ ] `--cat-guides`, `--cat-notes` y `--cat-stories` existen en `:root` y en `:root.dark`, y los tres valores de cada tema difieren entre sí.
- [ ] Cada uno de los seis tonos alcanza al menos 3:1 contra el fondo computado del placeholder en su tema.
- [ ] Las tarjetas con imagen propia no cambian: siguen mostrando `.cover-img` con la URL del primer `![…](…)` del cuerpo.
- [ ] A 375 px el placeholder se ve como banda de 72 px con icono y la página no gana scroll horizontal (`scrollWidth === clientWidth`).
- [ ] El placeholder sigue siendo decorativo: `aria-hidden="true"`, sin `<img>` y sin peticiones de red nuevas al cargar la lista.
- [ ] Un post con `category` fuera de `guides|notes|stories` usa `--accent` y el icono de guías, sin error en consola ni en el build.
- [ ] `tests/theme.spec.ts` ya no contiene el selector `.post-cover`.
- [ ] Cambiar de tema no deja ningún placeholder con el tono del tema anterior.
- [ ] `tests/blog.spec.ts` cubre tokens, contraste, categoría del placeholder y banda móvil.
- [ ] `README.md` documenta la portada genérica por categoría.
- [ ] `pnpm format:check`, `pnpm check`, `pnpm build` y `pnpm test:e2e` pasan.

## Decisions

- **Sí:** tokens `--cat-*` en `:root` y `:root.dark`. Reutilizan la mecánica de tema existente y el cambio de tema sigue siendo atómico.
- **Sí:** icono en TypeScript y color en CSS. Tailwind necesita el literal del icono en el source; el color depende del tema y pertenece a las variables CSS.
- **Sí:** unión discriminada `Cover` en `src/lib/covers.ts`. Una sola función decide si hay imagen o placeholder, y el componente no repite la regla.
- **Sí:** estrechar `PostSummary.category` a `Category`. Sin eso, `coverPresets[post.category]` exige un fallback y se pierde la garantía en compilación.
- **Sí:** fallback a `guides` y `--accent`. Protege el admin y cualquier contenido que esquive el schema, sin ramas de error en la vista.
- **Sí:** banda visible en móvil. Hoy la categoría desaparece en el layout de una columna justo donde el color sería la única señal.
- **Sí:** mantener `PostSummary.cover` como `string`. Migrarlo a `Cover` toca todos los consumidores por un beneficio que esta spec no necesita.
- **No:** imágenes rasterizadas por categoría. Duplican assets por tema y añaden peso por un hueco que el color ya resuelve.
- **No:** generar placeholders con `satori`/`sharp` en build. Coste de build para algo decorativo.
- **No:** reutilizar los tonos en chips o sidebar. Inflaría el sistema de color del sitio con una decisión que merece su propia spec.
- **No:** claves i18n nuevas. El placeholder es decorativo y la categoría ya está en texto.

## Risks

| Risk                                                 | Mitigation                                                                                                                     |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `@iconify/tailwind4` no genera CSS del icono         | Clase literal completa en `post-options.ts`; verificar el CSS emitido tras `pnpm build`.                                       |
| El scoped style de Vue no aplica `[data-category]`   | Las reglas viven en el mismo bloque scoped de la tarjeta; el test comprueba el `color` computado.                              |
| Un tono nuevo rompe el contraste                     | Criterio de ≥ 3:1 verificado en `tests/blog.spec.ts` para los seis tonos.                                                      |
| Estrechar `category` a `Category` rompe consumidores | `pnpm check` y `vue-tsc --noEmit` detectan los usos incompatibles antes del build.                                             |
| Cobertura E2E parcial                                | Hoy solo `guides` tiene posts sin portada; `notes` y `stories` se verifican por token y contraste, no por tarjeta renderizada. |
| La banda móvil añade 72 px por tarjeta               | Se acepta: la alternativa es que la categoría no se vea en móvil.                                                              |
| Cambio de tema a mitad de render deja un tono viejo  | Los tonos son variables CSS, no valores inline; el color se recalcula con el tema.                                             |

## What is **not** in this spec

- Imágenes o ilustraciones por categoría.
- Portada genérica en OG, RSS, `llms.txt` o Pages CMS.
- Chips, badges o sidebar con los tonos de categoría.
- Migrar `PostSummary.cover` a `Cover`.
- Cambiar la regla `firstImage()`.

Cada uno de esos puntos, si se implementa, va en su propia spec.
