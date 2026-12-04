# Estado de implementación — SPEC 17

- **Spec:** `specs/17-administrador-de-proyectos.md`
- **Estado de la spec:** Implemented
- **Rama activa:** `spec-17-administrador-de-proyectos`
- **AutoCreateBranch:** true
- **AutoCommitSteps:** false (sin commits automáticos)
- **Última actualización:** 2026-12-03

## Progreso

- [x] 1. `project-frontmatter.ts` y codec de frontmatter por colección, con tests unitarios.
- [x] 2. `github-api.ts`, `content-repository.ts` y `github-projects.ts`; posts pasa a usar el repositorio genérico sin cambiar sus exports.
- [x] 3. `AdminNav` y `ProjectList` con filtros de idioma, `kind`, `status` y búsqueda.
- [x] 4. `ProjectCreator` y `ProjectEditor` con plantilla resuelta, chips de tech/tags, validación, preview y conflictos.
- [x] 5. Borrado con ruta exacta y aviso de referencias, prefill de traducción, deep links, README y backlog.

## Verificación

- `pnpm format:check` — OK.
- `pnpm check` — OK (solo el hint preexistente de `z.string().url()`).
- `pnpm test:unit` — 51 tests OK.
- `pnpm build` — OK.
- `pnpm exec playwright test tests/admin.spec.ts tests/admin-projects.spec.ts` — 52 tests OK (37 de posts/tags/deploy y 15 de proyectos).
- `pnpm exec playwright test` — 100 tests OK.

## Notas

- El codec de posts conserva `FRONTMATTER_FIELDS` y `serializePostSource`; `frontmatter.ts` usa el nuevo `POST_FRONTMATTER_FIELDS`. Scripts y tests de posts no cambian.
- `template` se guarda siempre explícito. Si el usuario no elige una plantilla, cambiar `kind` sigue el valor por defecto (`moc` para proyectos, `landing` para productos y servicios).
- Borrar un proyecto no reescribe el campo `project` de los posts: la confirmación lo advierte.
- Los enlaces profundos antiguos (`?lang=…&slug=…`, `?new=1…`) siguen funcionando; el admin añade `view=post`, `view=project` y `view=project-new`.
- No se tocaron `.pages.yml`, el schema de contenido ni las páginas públicas.
