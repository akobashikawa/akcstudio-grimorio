# SPEC 15 — Proyectos, productos y servicios como contenido

> **Status:** Implemented
> **Kind:** Feature
> **Refactor:** —
> **Depends on:** SPEC 10, SPEC 14
> **Date:** 2026-12-03
> **Objective:** Añadir proyectos, productos y servicios como colección de contenido con páginas MOC/landing y relación con artículos, sin tocar todavía la home tipo revista.

## Por qué existe esta spec

Hoy `category` es una sola dimensión editorial (`guides`, `notes`, `stories`) y gobierna el schema, los filtros, las portadas, el sidebar, el chip del artículo y el admin. Los proyectos viven en `src/data/projects.ts`, un array TypeScript sin drafts, fechas, rutas propias ni posts relacionados.

Un proyecto, producto o servicio no es una categoría: es una entidad con su propia página, metadatos y un conjunto de artículos relacionados. Tampoco es un tag: el admin de tags ya permite renombrar y borrar tags, así que una relación estructural basada en tags se rompería.

Esta spec separa las entidades de los artículos, deja la relación explícita en frontmatter y convierte la página de cada proyecto en un Map of Content (MOC) de sus posts. La home tipo revista y las landings sueltas quedan para specs posteriores.

## Scope

**In:**

- Nueva colección `projects` en `src/content/projects/{en,es}` con schema validado.
- Campos `kind`, `status`, `template`, `url`, `repo`, `icon`, `tech`, `tags`, `featured`, `order` y `draft`.
- Constantes y helpers en `src/data/project-options.ts`.
- Helpers de lectura en `src/lib/projects.ts`.
- Campo opcional `project` en el schema de `posts`.
- Índice en `src/pages/[...lang]/projects/index.astro`.
- Detalle en `src/pages/[...lang]/projects/[slug].astro`.
- Plantilla `src/layouts/ProjectLayout.astro` con variantes `moc` y `landing`.
- Migración de `src/data/projects.ts` a `src/content/projects/{en,es}/akcstudio-grimorio.md`.
- Relación de los posts `welcome` con `project: akcstudio-grimorio`.
- Ejemplo de producto con `kind: product` y `template: landing`.
- `.pages.yml`: colecciones de proyectos y campo `project` en posts.
- Claves nuevas de i18n en `src/i18n/en.json` y `src/i18n/es.json`.
- Actualización de `README.md`.
- Tests unitarios y E2E nuevos.

**Out of scope (para futuras specs):**

- Colección `pages` para landings que no pertenecen a un proyecto/producto/servicio.
- Home agrupada por categorías tipo revista.
- Editar proyectos desde el `/admin/` personalizado.
- Selector de proyectos en el editor de posts del admin.
- Rutas separadas `/products/` o `/services/`.
- Validación de que `project` apunta a un slug existente.
- RSS, OG o metadatos específicos por proyecto.
- Etiquetas o estados configurables desde i18n.

## Data model

### Colección `projects`

```ts
// src/lib/projects.ts
export type ProjectSummary = {
  id: string;
  title: string;
  description: string;
  date: string;
  updated?: string;
  kind: "project" | "product" | "service";
  status: "idea" | "active" | "paused" | "shipped" | "archived";
  template: "moc" | "landing";
  url?: string;
  repo?: string;
  icon?: string;
  tech: string[];
  tags: string[];
  featured: boolean;
  order?: number;
};
```

Frontmatter de un proyecto:

```yaml
title: Navidad 2026
description: Un calendario de adviento hecho con Astro.
date: 2026-11-15
lang: es
kind: product
status: idea
template: landing
url: https://example.com
repo: https://github.com/example/navidad-2026
icon: icon-[lucide--package]
tech:
  - Astro
  - Cloudflare
tags:
  - astro
featured: false
draft: false
order: 2
```

Reglas:

- `kind` por defecto es `project`.
- `status` por defecto es `active`.
- `template` por defecto es `moc` para `project` y `landing` para `product`/`service`.
- `date` es obligatorio y ordena el índice junto con `order`.
- Solo entradas con `draft: false` se publican.

### Relación artículo → proyecto

```yaml
title: Welcome to AKC Studio
category: notes
project: akcstudio-grimorio
```

- `project` es opcional y guarda el slug del proyecto en el mismo idioma.
- La página del proyecto lista los posts publicados cuyo `project` coincide.
- El campo se edita en Pages CMS o en el frontmatter.
- El `/admin/` personalizado no cambia: conserva `project` como clave extra al guardar.

### Helpers

```ts
// src/lib/projects.ts
getProjectEntries(lang);
getProjects(lang);
summarizeProject(entry);
getProjectId(entry);
getProjectLanguages(id);
projectPath(lang, id);
relatedPosts(posts, projectId);
defaultProjectTemplate(kind);
```

## Implementation plan

1. **Slice** — **Consumer:** índice público `/projects/` y `/es/projects/`.
   **Check:** `tests/projects.spec.ts › index links each published project to its MOC` y `tests/unit/pages-config.test.ts › .pages.yml exposes the projects collections`.
   **Red:** la card actual enlaza a GitHub en vez de a `/projects/akcstudio-grimorio/` y `.pages.yml` no tiene el grupo `projects`.
   **Implement:** `project-options.ts`, schema `projects`, `lib/projects.ts` con lectura, índice, detalle shell con título/descripción/enlaces, `ProjectLayout` en variante `moc`, i18n, `.pages.yml`, contenido migrado y borrado de `src/data/projects.ts`.

2. **Slice** — **Consumer:** MOC `/projects/akcstudio-grimorio/`.
   **Check:** `tests/projects.spec.ts › project MOC lists the posts linked to it` y `tests/unit/projects.test.ts › relatedPosts filters by project slug`.
   **Red:** el detalle existe pero no muestra ningún post relacionado.
   **Implement:** campo `project` en `posts`, `PostSummary.project`, `project` en `.pages.yml`, `relatedPosts`, sección de relacionados en `ProjectLayout`, `getProjectLanguages` y prop de idiomas en `BaseLayout`, frontmatter de `welcome`, y guard de regresión en `tests/admin.spec.ts` para conservar `project` al guardar.

3. **Slice** — **Consumer:** producto `/projects/navidad-2026/` y filtro de drafts.
   **Check:** `tests/projects.spec.ts › product uses the landing template and drafts stay hidden` y `tests/unit/projects.test.ts › defaultProjectTemplate returns landing for products and services`.
   **Red:** `/projects/` no muestra ninguna card de tipo Product.
   **Implement:** contenido `navidad-2026` en inglés y español, contenido draft de prueba, variante `landing` en `ProjectLayout`, filtro de drafts en `getProjectEntries`, estilos y claves i18n restantes, y actualización de `README.md`.

## Acceptance criteria

- [ ] `/projects/` lista los proyectos publicados de `src/content/projects` con enlace interno a `/projects/<slug>/`.
- [ ] `/es/projects/` lista los proyectos publicados en español.
- [ ] `/projects/akcstudio-grimorio/` muestra título, descripción, enlaces externos y los posts `welcome` como relacionados.
- [ ] `/projects/navidad-2026/` se renderiza con `template-landing` y muestra la CTA de visita.
- [ ] Los proyectos con `draft: true` no aparecen en el índice ni generan ruta estática.
- [ ] El cambio de idioma en un proyecto con traducción lleva a `/es/projects/<slug>/`.
- [ ] `project: akcstudio-grimorio` se conserva al guardar un post desde `/admin/`.
- [ ] `.pages.yml` expone las colecciones de proyectos y el campo `project` en posts.
- [ ] `src/data/projects.ts` ya no existe y no quedan imports suyos.
- [ ] `pnpm build`, `pnpm test:unit` y `pnpm exec playwright test tests/projects.spec.ts tests/admin.spec.ts` pasan.

## Decisions

- **Sí:** dos colecciones, `posts` y `projects`. Mantiene el admin, el feed y el RSS actuales sin una unión de tipos.
- **Sí:** `project` como slug en frontmatter, no como tag. Valida la intención y no se rompe al renombrar tags.
- **Sí:** `/projects/` como paraguas de los tres kinds. Reutiliza la navegación actual y evita tres rutas casi idénticas.
- **Sí:** separar `kind` de `template`. `kind` dice qué es; `template` dice cómo se presenta.
- **Sí:** `project` se edita en Pages CMS y el admin lo preserva como clave extra. No se amplía el admin en esta spec.
- **Sí:** migrar el proyecto actual y enlazar `welcome`. Da un MOC real desde el primer build.
- **Sí:** producto de ejemplo con `template: landing`. Permite verificar la variante sin inventar páginas sueltas.
- **No:** una sola colección con `kind`. Obligaría a filtrar `kind === "post"` en feed, admin, RSS, sitemap y tests.
- **No:** landings sueltas en esta spec. Necesitan colección y ruta propias.
- **No:** home tipo revista en esta spec. Depende de que el modelo de proyectos esté estable.

## Risks

| Risk                                                         | Mitigation                                                                                               |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| Un slug `project` con typo deja el MOC vacío                 | El ejemplo enlaza `welcome`; una spec futura puede validar la referencia en `check-posts`.               |
| Una traducción de proyecto ausente rompe el cambio de idioma | `getProjectLanguages` pasa los idiomas disponibles a `BaseLayout`; sin traducción vuelve a `/projects/`. |
| El admin pierde `project` al guardar                         | `PostEditor` conserva `unknownFrontmatter`; se añade un test de regresión en `tests/admin.spec.ts`.      |
| El contenido de ejemplo `navidad-2026` parece contenido real | Se documenta en el README como ejemplo reemplazable.                                                     |
| El índice y el detalle duplican estilos de cards             | Aceptable en esta spec; extraer un componente compartido queda para una spec de presentación.            |

## What is **not** in this spec

- Colección `pages` para landings independientes.
- Home agrupada por categorías tipo revista.
- Edición de proyectos desde `/admin/`.
- Selector de proyectos en el editor de posts.
- Rutas `/products/` y `/services/` separadas.
- Validación automática de referencias `project`.
- RSS, OG o JSON-LD específicos de proyectos.

Cada uno de esos puntos, si se implementa, va en su propia spec.
