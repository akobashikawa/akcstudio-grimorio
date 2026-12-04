# Estado de implementación — SPEC 18

- **Spec:** `specs/18-selector-de-proyecto-en-posts.md`
- **Estado de la spec:** Implemented
- **Rama activa:** `spec-18-selector-de-proyecto`
- **AutoCreateBranch:** true
- **AutoCommitSteps:** false (sin commits automáticos)
- **Última actualización:** 2026-12-04

## Progreso

- [x] 1. `project` como campo de `PostFrontmatter`, validación y orden canónico.
- [x] 2. Selector en `PostEditor` y `PostCreator`, con borradores y referencias huérfanas.
- [x] 3. Prefill de traducción y enlace al proyecto en `PostList`.
- [x] 4. Tags, ruta y posts relacionados con enlaces de edición en `ProjectList`; el proyecto de cada post abre su editor.
- [x] 5. `EditProjectButton` en el pie de `ProjectLayout`, README y tests.

## Verificación

- `pnpm format:check` — OK.
- `pnpm check` — OK (solo el hint preexistente de `z.string().url()`).
- `pnpm test:unit` — 53 tests OK.
- `pnpm build` — OK.
- `pnpm exec playwright test` — 104 tests OK.
