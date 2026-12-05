# SPEC 20 — Sidebar de proyecto con estadísticas, outline y posts relacionados

> **Status:** Implemented
> **Kind:** Feature
> **Refactor:** — → Outline compartido
> **Depends on:** SPEC 15, SPEC 16, SPEC 17
> **Date:** 2026-12-04
> **Objective:** Dar a la página de un proyecto con `template: moc` una columna derecha con el icono del proyecto, sus conteos (Posts relacionados, Techs y Tags), el outline del cuerpo y la lista de posts relacionados, reutilizando el patrón visual de la vista de post.

## Por qué existe esta spec

Es el único punto abierto de `specs/backlog.md`. La vista de post ya tiene una columna derecha con la tarjeta de identidad, tres conteos y el outline (`src/pages/[...lang]/posts/[id].astro:160-180`). La vista de proyecto, en cambio, es monocolumna y deja los posts relacionados en una cuadrícula al final (`src/layouts/ProjectLayout.astro:90-117`).

Los datos ya existen y no hace falta un modelo nuevo:

- `project.tech` y `project.tags` vienen del schema de proyectos (`src/content.config.ts`).
- `relatedPosts(posts, projectId)` ya filtra por el campo `project` del post (`src/lib/projects.ts:104-109`).
- `render(project)` ya devuelve `headings`; la página solo descarta ese valor hoy (`src/pages/[...lang]/projects/[slug].astro:31`).
- `project.icon` ya se renderiza desde contenido en el índice (`src/pages/[...lang]/projects/index.astro:34`).

El resultado es una asimetría de presentación, no de datos. Esta spec la corrige sin tocar frontmatter, schema ni admin.

## Scope

**In:**

- Helper `projectStats(project, related)` en `src/lib/projects.ts`.
- Componente `ProjectStatsCard.astro`: icono del proyecto, `kind · status` y los conteos Posts, Techs y Tags.
- Componentes compartidos `TocNav.astro`, `MobileToc.astro` y `src/scripts/toc.ts`, extraídos de la vista de post.
- Componente `RelatedPostsList.astro` (lista compacta) y `RelatedPostsGrid.astro` (la cuadrícula actual, extraída para `landing`).
- `ProjectLayout.astro`: grid de dos columnas solo para `template: moc`, con sidebar de stats + outline + relacionados.
- Bloque móvil con outline y relacionados para `moc` (≤900px).
- `[slug].astro`: extraer `headings`, calcular `toc` y pasar `related`/`toc` al layout.
- Claves i18n en `src/i18n/es.json` y `src/i18n/en.json`.
- Tests unitarios, E2E, accesibilidad y actualización de la sección de proyectos de `README.md`.

**Out of scope:**

- Filtrar el índice de proyectos por tech o por tag.
- Un conteo global de proyectos en la sidebar.
- Hacer sticky la sidebar del proyecto.
- Sidebar para `template: landing`.
- Cambios de schema, frontmatter, `.pages.yml`, admin o Pages CMS.
- Rediseñar la vista de post más allá de la extracción del outline.

## Data model

No hay cambios en `src/content.config.ts` ni en el frontmatter de proyectos. Todo se deriva de `ProjectSummary` y de los posts relacionados.

```ts
// src/lib/projects.ts
export type ProjectStats = {
  posts: number; // relatedPosts(posts, project.id).length
  tech: number; // project.tech.length
  tags: number; // project.tags.length
};

export function projectStats(
  project: ProjectSummary,
  related: PostSummary[],
): ProjectStats;
```

Contratos de los componentes nuevos:

```ts
// src/components/projects/ProjectStatsCard.astro
interface Props {
  icon: string; // project.icon ?? projectKindIcons[project.kind]
  kindLabel: string;
  statusLabel: string;
  stats: { value: number; label: string }[];
  label: string; // aria-label del bloque
}

// src/components/shared/TocNav.astro y MobileToc.astro
interface Props {
  headings: MarkdownHeading[];
  label: string;
}

// src/components/projects/RelatedPostsList.astro
interface Props {
  posts: PostSummary[];
  lang: Language;
  heading: string;
  emptyLabel: string;
}
```

La tarjeta usa `<dl>` para los conteos: son datos informativos, no enlaces. “Posts” ya tiene la lista al lado y ni “Techs” ni “Tags” tienen una ruta de filtrado propia.

## Decisions

- **Sí:** tres conteos acotados al proyecto. `Posts` = relacionados, `Techs` = `project.tech.length`, `Tags` = `project.tags.length`. Reflejan la página que se está viendo.
- **No:** conteo global “Proyectos”. Se descarta tras revisar el backlog; añadirlo después es un cuarto stat trivial.
- **Sí:** icono del proyecto con fallback por `kind`. `project.icon ?? projectKindIcons[project.kind]`, igual que el índice. Mantiene la identidad del proyecto y no repite el logo del sitio en todas las páginas.
- **Sí:** sidebar solo para `template: moc`. `landing` está centrada a propósito y un sidebar rompería esa composición.
- **Sí:** `landing` conserva la cuadrícula de relacionados al final. Su rama actual no cambia.
- **Sí:** sidebar no sticky. Con stats + outline + relacionados, un outline sticky acabaría solapando la lista al hacer scroll; en post funciona porque el outline es el último hijo.
- **Sí:** relacionados duplicados en el DOM para móvil. La lista es pequeña y así no se pierde contenido ni enlazado interno cuando la sidebar se oculta.
- **Sí:** componentes Astro para lo nuevo. La tarjeta, el outline y la lista son estáticos; no necesitan Vue ni hidratación.
- **Sí:** claves i18n propias (`projects.stats.*`, `projects.toc`, `projects.sidebar`). Evita acoplar la copia del proyecto a `article.*`.
- **Sí:** conservar las clases `.toc`, `.mobile-toc` y el atributo `data-heading`. Los tests actuales de la vista de post dependen de ellas.
- **No:** reutilizar o generalizar `PersonalCard.vue`. La tarjeta de proyecto tiene otro contenido (icono, `dl`, sin enlaces) y forzar un componente común añadiría ramas sin reutilización real.
- **No:** filtros por tech o tag en `/projects/`. Queda para una spec de listado si se necesita.

## Implementation plan

1. **Slice — Estadísticas del proyecto.**
   **Consumer:** `tests/unit/projects.test.ts`.
   **Check:** `projectStats counts related posts, tech and tags`.
   **Red:** `projectStats` no existe.
   **Implement:** exportar `ProjectStats` y `projectStats(project, related)` en `src/lib/projects.ts`; cubrir 0, 1 y varios relacionados; sin cambios de schema.

2. **Slice — Outline compartido.**
   **Consumer:** `/es/projects/curso-opencode-en-devtalles/` y un post con headings como `/en/posts/writing-with-markdown/`.
   **Check:** `tests/projects.spec.ts › project MOC shows an outline from its body headings`, `tests/blog.spec.ts › Article contents, code blocks, and adjacent posts` y `tests/blog.spec.ts › Posts without an outline hide the table of contents`.
   **Red:** el proyecto no extrae `headings` y no renderiza `.toc` ni `.mobile-toc`.
   **Implement:** `render(project)` devuelve `headings`; `toc = headings.filter((h) => h.depth <= 3)`; extraer `TocNav.astro`, `MobileToc.astro` e `initTocTracking()` en `src/scripts/toc.ts`; migrar la página de post conservando `.toc`, `.mobile-toc` y `data-heading`; ocultar ambos cuando `toc.length === 0`.
   **Tidy:** eliminar de `posts/[id].astro` los estilos y el script de outline que pasan a los componentes compartidos; el test de post debe seguir verde.

3. **Slice — Sidebar de la plantilla `moc`.**
   **Consumer:** `/en/projects/akcstudio-grimorio/` y `/es/projects/akcstudio-grimorio/`.
   **Check:** `tests/projects.spec.ts › project MOC sidebar shows scoped stats and related posts`.
   **Red:** `ProjectLayout` no tiene `.project-sidebar`, ni tarjeta de stats, ni lista compacta de relacionados.
   **Implement:** `ProjectStatsCard.astro`, `RelatedPostsList.astro` y `RelatedPostsGrid.astro`; grid `.project-layout` solo si `template === "moc"`; pasar `toc` y `related` desde `[slug].astro`; conservar `project-page` y `template-*` en el nodo raíz; añadir las claves i18n en ambos idiomas.

4. **Slice — `landing` y móvil.**
   **Consumer:** `/en/projects/navidad-2026/` y viewport ≤900px.
   **Check:** `tests/projects.spec.ts › product uses the landing template and drafts stay hidden` y `tests/projects.spec.ts › project MOC keeps outline and related posts on mobile` con `TEST_MOBILE=1`.
   **Red:** si el grid se aplica a todas las plantillas, `landing` deja de estar centrada; si la sidebar se oculta sin reemplazo, desaparecen outline y relacionados en móvil.
   **Implement:** mantener intacta la rama `landing` con `RelatedPostsGrid` al final; en `moc` añadir `.project-mobile-extras` con `MobileToc` + `RelatedPostsList`, visible solo ≤900px; ocultar `.project-sidebar` en ese breakpoint; no usar ids fijos en el bloque duplicado.

5. **Slice — Accesibilidad, documentación y suite completa.**
   **Consumer:** axe en `/en/projects/akcstudio-grimorio/` y `/es/projects/curso-opencode-en-devtalles/`.
   **Check:** `tests/a11y.spec.ts › Accessibility: /en/projects/akcstudio-grimorio/` y la ruta equivalente en español, más `pnpm check`, `pnpm test:unit`, `pnpm build` y `pnpm exec playwright test`.
   **Red:** las dos rutas nuevas no están en la lista de axe.
   **Implement:** añadirlas; `aria-label` en `<aside>` y en el `<dl>`; la tarjeta de stats no introduce headings (el `h1` sigue siendo el del proyecto); actualizar la sección de proyectos del `README.md`.

## Acceptance criteria

- [x] `/en/projects/akcstudio-grimorio/` muestra `.project-sidebar` con el icono del proyecto y los conteos `1 Posts`, `3 Techs`, `2 Tags`.
- [x] `/es/projects/akcstudio-grimorio/` muestra `2 Posts`, `3 Techs`, `2 Tags` y dos posts relacionados.
- [x] `/es/projects/curso-opencode-en-devtalles/` muestra el outline con `Descripción` y `Mi opinión`, `0 Posts`, `2 Techs`, `2 Tags` y el estado vacío de relacionados.
- [x] `/en/projects/navidad-2026/` mantiene `template-landing`, no monta sidebar y conserva los relacionados al final.
- [x] El outline se oculta cuando el cuerpo no tiene `h2`/`h3` (caso `akcstudio-grimorio`).
- [x] ≤900px la sidebar desaparece y el outline y los relacionados aparecen como bloques móviles.
- [x] Cada related enlaza a `/<lang>/posts/<slug>/` y el conteo coincide con `relatedPosts`.
- [x] La vista de post conserva `.toc` y `.mobile-toc`, su navegación y el tracking de `aria-current`.
- [x] No hay violaciones axe en las dos rutas nuevas de proyecto.
- [x] `pnpm check`, `pnpm test:unit`, `pnpm build` y `pnpm exec playwright test` pasan.
- [x] `README.md` describe la sidebar del MOC (stats, outline y relacionados).
- [x] No cambian el schema, el frontmatter, `.pages.yml`, el admin ni los conteos globales.

## Risks

| Risk                                                      | Mitigation                                                                                                      |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Un outline sticky se solapa con la lista de relacionados  | La sidebar del proyecto no es sticky; el outline es un bloque más de la columna.                                |
| Extraer el outline rompe la navegación del post           | `.toc`, `.mobile-toc` y `data-heading` se conservan; los tests de `tests/blog.spec.ts` actúan de regresión.     |
| El bloque duplicado de móvil genera IDs repetidos         | El componente de relacionados no usa ids fijos y el oculto sale del árbol de accesibilidad con `display: none`. |
| Un proyecto futuro acumula muchos relacionados            | La columna fluye sin sticky; si molesta, una spec futura puede paginar o truncar.                               |
| `landing` pierde su composición centrada                  | La sidebar solo se monta para `moc`; el test de `template-landing` sigue igual.                                 |
| El icono dinámico no genera CSS                           | `project.icon` ya se renderiza desde contenido en el índice y el escaneo de Tailwind/Iconify no cambia.         |
| Duplicar el outline y los relacionados complica el layout | Los bloques móvil y escritorio comparten componentes; solo cambia el contenedor y el breakpoint.                |

## What is **not** in this spec

- Filtrar proyectos por tech o tag desde los conteos.
- Un cuarto conteo global de proyectos.
- Sidebar o reordenación de `template: landing`.
- Sticky de la sidebar del proyecto.
- Cambios en frontmatter, schema, admin, `.pages.yml` o Pages CMS.
- Rediseño de la tarjeta de identidad de la vista de post.

Cada uno de esos puntos, si se implementa, va en su propia spec.
