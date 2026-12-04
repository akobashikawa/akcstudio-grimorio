# Estado de implementación — SPEC 16

- **Spec:** `specs/16-prefijos-de-idioma-en-urls.md`
- **Estado de la spec:** Implemented
- **Rama activa:** `spec-16-prefijos-de-idioma-en-urls`
- **AutoCreateBranch:** true
- **AutoCommitSteps:** false (sin commits automáticos)
- **Última actualización:** 2026-12-03

## Progreso

- [x] 1. Crear `src/i18n/locales.js` + `.d.ts` y `src/i18n/routing.js` + `.d.ts`; reexportar desde `src/i18n/index.ts`.
- [x] 2. Prefijar todas las rutas y enlaces; mover el 404 a `[...lang]/404.astro`; eliminar `src/pages/es/404.astro`.
- [x] 3. Actualizar `astro.config.mjs`, sitemap, RSS, `llms.txt` y `x-default`.
- [x] 4. Añadir `public/_redirects`, `src/pages/index.astro` y el 404 por idioma.
- [x] 5. Hacer `lang` obligatorio y desacoplar `defaultLanguage` del contenido y los scripts.
- [x] 6. Actualizar tests, smoke test, README y `.prettierignore`.

## Verificación

- `pnpm format:check` — OK.
- `pnpm check` — OK (solo el hint preexistente de `z.string().url()`).
- `pnpm test:unit` — 39 tests OK.
- `pnpm build` — OK; genera `/en/...`, `/es/...`, `en/404.html` y `es/404.html`.
- `pnpm exec playwright test` — 85 tests OK.
- `pnpm smoke` — 20/20 checks OK con `wrangler dev`, incluidos `/` y `/posts/welcome/` como `301`.
- Comprobación manual con `defaultLanguage = "es"`: `/` apunta a `/es/`, `x-default` del post bilingüe apunta a `/es/...` y las rutas `/en/...` y `/es/...` no cambian.

## Notas

- `playwright.config.ts` fija `ASTRO_PREVIEW_BACKGROUND=0` para que Astro no auto-backgroundee `preview` cuando detecta un entorno de agente; Playwright necesita el proceso atado a `webServer`.
- El sitemap ya no usa `publishedPages`: la integración solo agrupa páginas construidas y ahora conserva los alternates de proyectos.
- `public/_redirects` mantiene las URLs antiguas sin prefijo. Si cambia `defaultLanguage`, hay que cambiar la primera regla (`/ -> /{default}/`).
