# SPEC 14 — Vitest para unit y Playwright para E2E

> **Status:** Implemented
> **Kind:** Refactor
> **Depends on:** —
> **Date:** 2026-12-03
> **Objective:** Incorporar Vitest para la lógica pura y dejar Playwright como suite E2E, sin duplicar cobertura ni reescribir los flujos que necesitan un navegador real.

## Por qué existe esta spec

La suite actual usa Playwright para todo. Eso funciona, pero hay dos tests que no necesitan navegador: `tests/frontmatter.spec.ts` (9 casos) y `tests/tags.spec.ts` (5 casos). Pagan el coste de Chromium, `astro preview` y el ciclo de build para probar funciones puras.

El resto de la suite sí justifica Playwright:

- `tests/admin.spec.ts` (33 tests) prueba sesión, fetch stub, formularios, navegación y estados reales del admin.
- `tests/blog.spec.ts` (25 tests) cubre filtros, URL, búsqueda, tema, Mermaid, canvas, estilos computados, no-JS, SEO e idiomas.
- `tests/a11y.spec.ts` ejecuta Axe sobre páginas reales.
- `tests/theme.spec.ts` depende de media queries, scroll y estilos computados.

En total hay 74 declaraciones `test()`; con los bucles de accesibilidad y tema se ejecutan unas 86 pruebas. Solo 14 son unitarias puras. Por eso esta spec no plantea sustituir Playwright: plantea separar la capa rápida de la capa de integración.

La guía oficial de Astro recomienda Vitest para unit/integración y Playwright para E2E. Además, desde Astro 6 la Container API solo puede ejecutarse en entorno `node`, no en `happy-dom`/`jsdom`, y sigue siendo experimental. Esta spec se queda en la parte estable y deja la integración estática para una spec futura.

## Scope

**In:**

- Añadir `vitest` como `devDependency` y `vitest.config.ts` con `defineConfig` de `vitest/config` y un alias mínimo de `astro:content` para aislar los tests unitarios del build de Astro.
- Convención de nombres: `*.test.ts` para Vitest y `*.spec.ts` para Playwright.
- Migrar `tests/frontmatter.spec.ts` a `tests/unit/frontmatter.test.ts`.
- Migrar `tests/tags.spec.ts` a `tests/unit/tags.test.ts`.
- Añadir tests unitarios para helpers puros que hoy no tienen cobertura directa:
  - `slugify` de `src/lib/slug.ts`.
  - `isValidSlug`, `postPath`, `encodeBase64` y `decodeBase64` de `src/lib/github-content.ts`.
  - `countWords` de `src/lib/posts.ts`.
- Scripts `test:unit` y `test:unit:watch`; `test` pasa a ejecutar unit, build y E2E en ese orden.
- Paso `pnpm test:unit` en el workflow de calidad, antes del build.
- Configurar Playwright con `testMatch: "**/*.spec.ts"` para que no recoja los `.test.ts`.
- Documentar la separación y los comandos en `AGENTS.md` y en la sección de tests del `README.md`.

**Out of scope (para futuras specs):**

- Container API de Astro para SEO, RSS, sitemap o HTML estático. Va en su propia spec porque es experimental y requiere renderers de Vue y entorno `node`.
- Happy DOM, Vue Test Utils o tests de componentes del admin.
- Reescribir como unitarios los tests de `admin.spec.ts`, `theme.spec.ts` o `a11y.spec.ts`.
- Separar Playwright en `@smoke` y suite completa, o cambiar cuándo corre cada una.
- Ejecutar Playwright solo en producción.
- Umbrales de cobertura y reporte de coverage.
- Migrar tests que dependan de `localStorage`, sesión, fetch, foco, layout, CSS o accesibilidad.

## Arquitectura de tests

```text
tests/
├── unit/                    # Vitest, entorno node
│   ├── frontmatter.test.ts
│   ├── tags.test.ts
│   ├── slug.test.ts
│   ├── github-content.test.ts
│   └── posts.test.ts
├── posts.ts                 # Fixture compartido de posts
├── admin.spec.ts            # Playwright E2E
├── blog.spec.ts             # Playwright E2E
├── theme.spec.ts            # Playwright E2E
└── a11y.spec.ts             # Playwright E2E
```

`vitest.config.ts`:

```ts
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "astro:content": fileURLToPath(
        new URL("./tests/unit/mocks/astro-content.ts", import.meta.url),
      ),
    },
  },
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
  },
});
```

El alias solo existe para que `src/lib/posts.ts` pueda importarse en Node sin cargar la integración de contenido ni el adapter de Cloudflare. El stub vive en `tests/unit/mocks/astro-content.ts` y devuelve una colección vacía.

Playwright mantiene `testDir: "./tests"` pero añade:

```ts
testMatch: "**/*.spec.ts",
```

Sin ese `testMatch`, Playwright también intentaría ejecutar los `.test.ts`, porque su patrón por defecto acepta `spec` y `test`.

## Reparto de la suite

| Archivo actual              | Destino        | Motivo                                            |
| --------------------------- | -------------- | ------------------------------------------------- |
| `tests/frontmatter.spec.ts` | Vitest `unit`  | Lógica pura, sin DOM                              |
| `tests/tags.spec.ts`        | Vitest `unit`  | Lógica pura                                       |
| `tests/admin.spec.ts`       | Playwright E2E | Sesión, fetch, formularios y navegación           |
| `tests/blog.spec.ts`        | Playwright E2E | Navegador, tema, Mermaid, canvas, no-JS, SEO real |
| `tests/theme.spec.ts`       | Playwright E2E | Media queries, scroll y estilos computados        |
| `tests/a11y.spec.ts`        | Playwright E2E | Axe necesita navegador real                       |

La integración estática de `blog.spec.ts` (SEO, RSS, sitemap) se evaluará en otra spec. Hasta entonces se queda donde está para no perder la validación contra el build real.

## Decisiones

- **Sí:** Vitest en entorno `node`. Los tests migrados y los nuevos helpers no necesitan DOM.
- **Sí:** `defineConfig` de `vitest/config` con alias de `astro:content`. `getViteConfig()` carga el adapter de Cloudflare y falla en Node con `module is not defined`; los tests unitarios no necesitan ese pipeline.
- **Sí:** un stub mínimo de `astro:content` en `tests/unit/mocks/` para poder importar `src/lib/posts.ts` sin arrancar Astro.
- **Sí:** `*.test.ts` para Vitest y `*.spec.ts` para Playwright. La extensión comunica la capa sin abrir el archivo.
- **Sí:** `tests/posts.ts` se queda como fixture compartido; Vitest puede importarlo sin cambios.
- **Sí:** añadir tests unitarios a helpers existentes mientras se monta la infraestructura. Evita que la spec solo mueva archivos.
- **No:** Happy DOM en esta fase. No hay todavía un caso de componente que lo justifique.
- **No:** Container API en esta fase. Es experimental y su configuración merece su propia spec.
- **No:** duplicar una prueba en Vitest y Playwright. Si se migra, se elimina de la capa anterior.
- **No:** dejar Playwright solo para producción. La suite E2E sigue en PR; la división smoke/completa será otra spec.

## Comandos

```bash
pnpm test:unit        # Vitest, una pasada
pnpm test:unit:watch  # Vitest en watch
pnpm test:e2e         # Playwright, requiere build previo
pnpm test             # unit + build + E2E
```

## Risks

| Risk                                                          | Mitigation                                                                                           |
| ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Playwright intenta ejecutar los `.test.ts`                    | `testMatch: "**/*.spec.ts"` y comprobar con `playwright test --list`.                                |
| `getViteConfig()` arrastra la configuración de Cloudflare     | Usar `defineConfig` de `vitest/config` y el alias mínimo de `astro:content`; no se carga el adapter. |
| El stub de `astro:content` se desvía de la API real           | Mantenerlo mínimo (`getCollection`) y no probar código que dependa de contenido real.                |
| Vitest no es compatible con Vite 8                            | Usar Vitest 5.x, que declara soporte para Vite 8.                                                    |
| Diferencias entre `expect` de Vitest y Playwright             | Los tests migrados solo usan igualdad y `toContain`; cambiar el import a `vitest`.                   |
| La migración no reduce el tiempo de CI                        | El ahorro principal es de feedback local. El CI baja cuando se separe la suite E2E (otra spec).      |
| Se duplica cobertura entre capas                              | Tabla de reparto y regla: al migrar un test, eliminar el original.                                   |
| Los nuevos unit tests se acoplan a detalles de implementación | Probar contratos públicos (`slugify`, `postPath`, base64), no funciones internas.                    |

## Implementación

1. Instalar `vitest` y crear `vitest.config.ts` con el alias de `astro:content`.
2. Configurar `testMatch` en `playwright.config.ts`.
3. Mover y adaptar los tests de `frontmatter` y `tags`.
4. Añadir los tests unitarios de `slug`, `github-content` y `posts`.
5. Actualizar scripts de `package.json`.
6. Añadir `pnpm test:unit` al workflow de calidad.
7. Actualizar `AGENTS.md` y `README.md`.
8. Verificar: unit, build, suite Playwright completa y CI.

## Validación

- `pnpm test:unit` ejecuta al menos los 14 tests migrados y los nuevos, en menos de 5 segundos.- `pnpm exec playwright test --list` no muestra ningún `.test.ts`.
- `pnpm build` sigue pasando.
- `pnpm exec playwright test` mantiene la suite E2E actual en verde.
- El workflow de calidad ejecuta unit antes del build y termina en verde.

## What is **not** in this spec

- Tests de componentes Vue con Happy DOM.
- Container API para páginas, SEO o endpoints.
- División de Playwright en smoke y completa.
- Cambios en la lógica de la aplicación.
- Cobertura mínima obligatoria.

Cada uno de esos puntos, si se implementa, va en su propia spec.
