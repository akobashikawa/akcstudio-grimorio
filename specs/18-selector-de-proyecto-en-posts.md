# SPEC 18 — Selector de proyecto en el editor de posts

> **Status:** Implemented
> **Kind:** Feature
> **Refactor:** —
> **Depends on:** SPEC 04, SPEC 15, SPEC 17
> **Date:** 2026-12-04
> **Objective:** Convertir `project` en campo editable del editor de posts, enlazar los posts con su proyecto desde la lista, enlazar los tags y la ruta de los proyectos en el admin, y añadir un acceso de edición en el pie de la página pública del proyecto.

## Por qué existe esta spec

SPEC 15 añadió `project` al schema de posts, pero dejó el campo fuera del `/admin/`: el editor lo conservaba como `unknownFrontmatter` y no ofrecía forma de asignarlo. Para vincular un post a un proyecto había que editar el Markdown o usar Pages CMS.

SPEC 17 añadió el catálogo de proyectos al admin. Con ese catálogo disponible, el selector se puede construir sin otra llamada ni otro modelo de datos.

Además, la lista de proyectos del admin mostraba los tags como texto y la ruta del proyecto no siempre era percibida como enlace. La página pública del proyecto tampoco ofrecía el atajo de edición que ya tienen los posts.

## Scope

**In:**

- `PostFrontmatter.project?: string` y validación de texto opcional.
- `project` al final de `POST_FRONTMATTER_FIELDS`, después de `draft`, para no reformatear los posts existentes.
- `PostSummary.project` y `CreatePostPrefill.project`.
- Selector **Project** en `PostEditor` y `PostCreator`, filtrado por el idioma del post.
- Proyectos en borrador seleccionables, marcados `(draft)`.
- Referencias a proyectos inexistentes conservadas como `(missing project)`.
- Prefill de traducción con `project`.
- Enlace de edición del proyecto en cada fila de `PostList`.
- Lista de posts relacionados en cada fila de `ProjectList`: título enlazado al post público, `Draft` si aplica y un enlace **Edit** por post.
- Eliminación del botón **Manage tags** de la lista de posts; la vista Tags se abre desde la navegación del admin.
- Tags de `ProjectList` como enlaces a `/posts/?tag=…` en el idioma del proyecto.
- Título del proyecto como texto; la ruta publicada sigue siendo un enlace en `ProjectList`.
- `EditProjectButton.vue` y enlace **Edit** en el pie de `ProjectLayout`, visible con el flag `grimorio.admin`.
- Tests unitarios, E2E y actualización de `README.md`.

**Out of scope:**

- Validar que el slug de `project` exista en el servidor o en `check-posts`.
- Renombrar proyectos o reescribir `project` en los posts.
- Editar la relación desde la lista de posts sin abrir el editor.
- Cambios en `.pages.yml` o en el schema de contenido.
- Cambios en las páginas públicas más allá del enlace de edición.

## Data model

```yaml
---
title: Cómo monté la página de Navidad
description: Notas sobre el producto de temporada.
date: 2026-12-03
lang: es
category: notes
tags:
  - astro
featured: false
draft: false
project: navidad-2026
---
```

Reglas:

- `project` es opcional, texto, `trim()`, cadena vacía equivale a ausente.
- Debe ser el slug de un proyecto del mismo idioma.
- Se guarda después de `draft` para mantener el formato canónico actual.
- El editor conserva una referencia existente aunque el proyecto ya no exista.

## Decisions

- **Sí:** `project` como campo de primera clase. La UI puede leerlo, validarlo y escribirlo sin tocar `unknownFrontmatter`.
- **Sí:** cargar el catálogo de proyectos al iniciar el admin. Son pocos proyectos y evita abrir el editor con opciones vacías.
- **Sí:** incluir borradores. Permite preparar post y proyecto antes de publicar.
- **Sí:** conservar referencias huérfanas. Borrar el proyecto no debe borrar silenciosamente el dato del post.
- **Sí:** enlaces de tags de proyecto al archivo de posts. Es el mismo destino que ya usa la página pública del proyecto.
- **Sí:** el enlace del proyecto en la lista de posts abre el editor del proyecto, no la página pública. La lista es una herramienta de administración.
- **Sí:** cada proyecto lista sus posts relacionados en el admin. El título abre el post público y el enlace **Edit** abre el editor; los borradores no tienen título enlazado.
- **Sí:** quitar **Manage tags** de la lista de posts. La navegación Tags ya es el punto de entrada y evita duplicarlo.
- **No:** el título del proyecto enlaza a la página pública. El enlace ya está en la ruta de debajo, como en la lista de posts.
- **Sí:** enlace de edición en el pie del proyecto usando el flag no secreto `grimorio.admin`, igual que en los posts.
- **No:** validar la existencia del proyecto al guardar. El selector lo hace improbable; una spec futura puede añadirlo a `check-posts`.

## Acceptance criteria

- [x] El editor y el creador de posts muestran un selector **Project** con los proyectos del mismo idioma.
- [x] Guardar escribe `project` y seleccionar **No project** lo elimina.
- [x] Una referencia inexistente se conserva y se muestra como `(missing project)`.
- [x] El prefill de traducción copia `project`.
- [x] La lista de posts enlaza el proyecto con su página pública y ofrece **Edit** para abrir el editor.
- [x] Cada fila de proyecto lista sus posts relacionados: título público, `Draft` y **Edit** por post.
- [x] La lista de posts ya no muestra el botón **Manage tags**; Tags se abre desde la navegación.
- [x] Los tags de la lista de proyectos enlazan al archivo de posts con `?tag=`.
- [x] El título del proyecto es texto y la ruta de un proyecto publicado enlaza a su página.
- [x] La página pública del proyecto muestra **Edit** solo con el flag de sesión del admin.
- [x] `pnpm check`, `pnpm test:unit`, `pnpm build` y `pnpm exec playwright test` pasan.

## Risks

| Risk                                                          | Mitigation                                                                                       |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Un `project` con typo deja el MOC vacío                       | El selector ofrece slugs existentes; una spec futura puede validar referencias en `check-posts`. |
| Añadir `project` al orden canónico reformatea posts           | Se coloca después de `draft`, que es donde ya está en `welcome`; `pnpm check` sigue pasando.     |
| Cargar proyectos en cada inicio del admin añade lecturas      | El catálogo es pequeño y se reutiliza para el selector y la lista de posts.                      |
| Borrar un proyecto deja posts apuntando a un slug inexistente | El editor muestra `(missing project)` y permite limpiarlo.                                       |
