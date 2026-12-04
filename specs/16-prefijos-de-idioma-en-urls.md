# SPEC 16 — Prefijo de idioma obligatorio en URLs

> **Status:** Implemented
> **Kind:** Refactor
> **Refactor:** —
> **Depends on:** SPEC 14
> **Date:** 2026-12-03
> **Objective:** Servir cada idioma bajo `/{lang}/...` (`/en/...`, `/es/...`), dejar `/` como redirección al idioma por defecto y desacoplar `defaultLanguage` del enrutado, para que cambiarlo sea una decisión de configuración y no una migración de rutas.

## Por qué existe esta spec

Hoy el inglés vive en la raíz y el español bajo `/es/`. El enrutado trata el idioma por defecto como una excepción:

- `languagePaths()` devuelve `params.lang: undefined` para el idioma por defecto (`src/i18n/index.ts:87-90`).
- `localizePath()` no prefija el idioma por defecto (`src/i18n/index.ts:33-36`).
- `stripLanguage()` solo quita prefijos que no son del idioma por defecto (`src/i18n/index.ts:26-31`).
- `astro.config.mjs` hardcodea el inglés en la raíz en `publishedPages`, en el prefijo de los posts y en `newest()` (`astro.config.mjs:60-92`).
- `MissingPage.astro` solo reconoce `es` en la URL de un post (`src/components/MissingPage.astro:79`).
- `src/content.config.ts` usa `defaultLanguage` como valor por defecto de `lang` (`src/content.config.ts:31,57`).

Eso hace que cambiar el idioma por defecto sea una migración: cambian todas las URLs, los canonical, los `hreflang`, los enlaces internos, el sitemap, el RSS, los tests y el 404. También deja un acoplamiento peligroso en el contenido: si mañana `defaultLanguage` es `es`, un post en `src/content/posts/en/` sin `lang` se interpretaría como español y `getPostId()` calcularía mal el slug.

La alternativa es tratar todos los idiomas igual: `/en/...` y `/es/...`. El idioma por defecto deja de ser una propiedad de la URL y pasa a ser una política: solo decide el destino de `/`, el `x-default`, el fallback y el idioma por defecto del CMS.

`@astrojs/sitemap` sigue siendo válido con este modelo. Su `parseI18nUrl()` compara el primer segmento con las claves de `locales`; con `/en/...` y `/es/...` agrupa correctamente ambos bajo la misma ruta y genera los `hreflang` (verificado en `node_modules/@astrojs/sitemap/dist/utils/parse-i18n-url.js`). No hace falta sustituir la integración.

## Scope

**In:**

- Nueva fuente única de locales en `src/i18n/locales.js` con declaración `src/i18n/locales.d.ts`: `languages`, `defaultLanguage`, `locales`, `ogLocales` e `isLanguage`.
- Nueva pieza de routing en `src/i18n/routing.js` con declaración `src/i18n/routing.d.ts`: `parsePath()`, `localizePath()`, `stripLanguage()`, `getLanguageFromPath()`, `languagePaths()`, `isSystemPath()` y `staticRoutes`.
- `src/i18n/index.ts` reexporta esas piezas para no romper los imports existentes.
- `languagePaths()` devuelve siempre `{ params: { lang } }`, sin `undefined`.
- `localizePath()` prefija siempre, incluido el idioma por defecto.
- `stripLanguage()` quita cualquier prefijo de idioma.
- `src/pages/index.astro` como fallback de redirección a `/${defaultLanguage}/`.
- `public/_redirects` con las URLs antiguas sin prefijo.
- `src/pages/[...lang]/404.astro` y eliminación de `src/pages/es/404.astro`.
- Ajuste de `localized404` para generar `en/404.html` y `es/404.html` además del `404.html` raíz.
- Actualización de `BaseLayout.astro` para canonical, `hreflang` y `x-default` siempre prefijados.
- Actualización de `astro.config.mjs`: importar locales/routing, quitar `publishedPages`, prefijar `lastModified`, `newest()`, el filtro de 404 y la configuración `i18n` del sitemap.
- Actualización de `MissingPage.astro` para reconocer `en|es`, quitar el prefijo antes de enlazar al sitio antiguo y no duplicar la regex de posts.
- `lang` obligatorio en `src/content.config.ts`; `scripts/check-posts.mjs` falla si falta, sin depender de `defaultLanguage`.
- `scripts/new-post.mjs` y `scripts/check-posts.mjs` leen los idiomas de `src/i18n/locales.js`.
- Actualización de `scripts/smoke-test.mjs` con rutas `/en/...`, 404 inglés y comprobación de `301` sin seguir la redirección.
- Tests unitarios de routing y tests E2E del contrato de URLs.
- Actualización de `tests/blog.spec.ts`, `tests/admin.spec.ts` y `README.md` con las URLs nuevas.
- Verificación de que `.pages.yml` sigue escribiendo `lang` en cada colección.

**Out of scope (para futuras specs):**

- Migrar al i18n nativo de Astro (`i18n.routing.prefixDefaultLocale`, `astro:i18n`, middleware).
- Negociación por `Accept-Language`, geolocalización o un Worker en `/`.
- Añadir un idioma nuevo o traducir contenido automáticamente.
- Cambiar el diseño, la navegación o el selector de idioma.
- Páginas de tag, RSS por tag o canonical por tag.
- Añadir `lastmod` de proyectos al sitemap.
- Cambiar las rutas de sistema `/admin/`, `/api/*`, `/og/*`, `/sitemap*`, `/robots.txt` o `/llms.txt`.
- Colas, ISR, revalidación o webhooks del CMS.
- Rediseñar el 404 o el flujo de “crear post en este idioma”.
- Cambiar slugs, fechas o contenido de los posts existentes.

## Contrato de rutas

| Ruta lógica         | Inglés                                  | Español                |
| ------------------- | --------------------------------------- | ---------------------- |
| Home                | `/en/`                                  | `/es/`                 |
| About               | `/en/about/`                            | `/es/about/`           |
| Lista de posts      | `/en/posts/`                            | `/es/posts/`           |
| Detalle de post     | `/en/posts/<slug>/`                     | `/es/posts/<slug>/`    |
| Lista de proyectos  | `/en/projects/`                         | `/es/projects/`        |
| Detalle de proyecto | `/en/projects/<slug>/`                  | `/es/projects/<slug>/` |
| RSS                 | `/en/rss.xml`                           | `/es/rss.xml`          |
| 404                 | `/en/404.html`                          | `/es/404.html`         |
| Raíz                | `301` a `/en/` (o al default que toque) | —                      |

Rutas que **no** se prefijan:

```text
/admin/
/api/auth/*
/og/{lang}/{slug}.png
/sitemap.xml
/sitemap-index.xml
/robots.txt
/llms.txt
/_headers
/_redirects
```

Reglas:

- Una sola URL devuelve `200` por página. La variante sin prefijo responde `301`.
- `/` no es una página de contenido: es una redirección al idioma por defecto.
- Los archivos (`.xml`, `.png`, `.txt`) no llevan barra final; las páginas sí.
- `defaultLanguage` no cambia ninguna ruta generada. Solo cambia el destino de `/`, el `x-default` y el idioma por defecto del CMS.

## Arquitectura

### Fuente única de locales

`src/i18n/index.ts` deja de declarar `languages`, `defaultLanguage`, `locales` y `ogLocales`. La fuente pasa a ser una pieza plana que también pueden importar `astro.config.mjs` y los scripts de Node, sin cargar Astro:

```js
// src/i18n/locales.js
export const languages = ["en", "es"];
export const defaultLanguage = "en";
export const locales = { en: "en-US", es: "es-ES" };
export const ogLocales = { en: "en_US", es: "es_ES" };
export const isLanguage = (value) => languages.includes(value);
```

```ts
// src/i18n/locales.d.ts
export const languages: readonly ["en", "es"];
export type Language = (typeof languages)[number];
export const defaultLanguage: Language;
export const locales: Record<Language, string>;
export const ogLocales: Record<Language, string>;
export function isLanguage(value: unknown): value is Language;
```

Se usa `.js` + `.d.ts` por el mismo motivo que `src/lib/frontmatter-format.js`: Node y `astro.config.mjs` no tienen que resolver TypeScript, pero la app conserva los tipos.

### Router de locales

```ts
// src/i18n/routing.d.ts
import type { Language } from "./locales.js";

export type ParsedPath = { locale: Language | null; route: string };

export function parsePath(pathname: string): ParsedPath;
export function localizePath(locale: Language, route: string): string;
export function stripLanguage(pathname: string): string;
export function getLanguageFromPath(pathname: string): Language;
export function languagePaths(): Array<{ params: { lang: Language } }>;
export function isSystemPath(pathname: string): boolean;
export const staticRoutes: readonly ["/", "/about/", "/posts/", "/projects/"];
```

Contrato:

- `localizePath("en", "/posts/")` devuelve `/en/posts/`.
- `localizePath("es", "/")` devuelve `/es/`.
- `localizePath(lang, "/rss.xml")` devuelve `/{lang}/rss.xml`, sin barra final.
- `parsePath("/en/posts/x/")` devuelve `{ locale: "en", route: "/posts/x/" }`.
- `parsePath("/posts/x/")` devuelve `{ locale: null, route: "/posts/x/" }`. Es una URL legacy, no una segunda URL válida.
- `stripLanguage("/es/posts/x/")` devuelve `/posts/x/`.
- `getLanguageFromPath("/en/...")` devuelve `"en"`; sin prefijo devuelve `defaultLanguage` solo para renderizar UI, no para decidir rutas.
- `languagePaths()` devuelve `en` y `es`, nunca `undefined`.
- `isSystemPath()` reconoce `/admin`, `/api`, `/og`, `/sitemap`, `/robots.txt`, `/llms.txt` y `_*` para que los tests impidan localizarlos por error.

`src/i18n/index.ts` mantiene la API pública actual:

```ts
export {
  defaultLanguage,
  isLanguage,
  languages,
  locales,
  ogLocales,
  type Language,
} from "./locales.js";
export {
  getLanguageFromPath,
  languagePaths,
  localizePath,
  parsePath,
  staticRoutes,
  stripLanguage,
} from "./routing.js";
```

Así los imports existentes (`from "../i18n"`) siguen funcionando y el cambio queda concentrado en dos archivos.

### Contenido desacoplado del idioma por defecto

`lang` deja de tener `default(defaultLanguage)` en `posts` y `projects`. Pasa a ser obligatorio y se valida contra la carpeta:

```ts
// src/content.config.ts
lang: z.enum(languages),
```

`scripts/check-posts.mjs` falla si falta `lang` en cualquier idioma, no solo en los que no son el default. Un archivo en `src/content/posts/en/` sin `lang: en` no puede convertirse silenciosamente en español al cambiar `defaultLanguage`.

`.pages.yml` ya escribe `lang` oculto con el valor correcto en cada colección (`en` para las inglesas, `es` para las españolas). Esta spec solo lo verifica; no cambia su estructura.

## SEO, sitemap, RSS y 404

- `canonical` sigue siendo la URL de la página actual, pero ahora siempre incluye `/{lang}/`.
- `hreflang` se emite para cada idioma disponible con `localizePath(language, basePath)`.
- `x-default` apunta a `/${defaultLanguage}${basePath}` cuando el idioma por defecto existe para esa página. Si la página solo existe en otro idioma, apunta a la primera traducción disponible en vez de desaparecer.
- El sitemap solo agrupa URLs construidas. Se elimina `publishedPages`: la integración ya no enlaza páginas que no existen, y el filtro manual estaba dejando fuera los `hreflang` de proyectos. El `filter` se queda para `/`, `/admin` y los 404.
- La configuración `i18n` del sitemap usa `defaultLanguage` y `locales` importados de `locales.js`.
- `lastModified` y `newest()` usan `localizePath(lang, "/posts/<slug>/")` y `localizePath(lang, "/")`; no quedan prefijos hardcodeados `""`/`"/es/"`.
- `/en/rss.xml` y `/es/rss.xml` son los feeds canónicos. `/rss.xml` redirige al feed del idioma por defecto.
- `llms.txt` sigue en la raíz y enlaza cada post y cada sección con `localizePath`; la cabecera usa `defaultLanguage`, no `"en"` literal.
- `/en/404/` y `/es/404/` generan `en/404.html` y `es/404.html`; el 404 raíz queda para rutas sin idioma reconocible.
- `MissingPage` usa `parsePath()` para reconocer `en|es`, decidir el idioma del 404 y quitar el prefijo antes de construir la URL de `old.akcstudio.com`. Sin eso, un 404 inglés enlazaría a `old.akcstudio.com/en/posts/...`.

## Redirects

`public/_redirects` contiene reglas explícitas, nunca un catch-all:

```text
/            /en/              301
/en          /en/              301
/es          /es/              301
/about       /en/about/        301
/about/      /en/about/        301
/posts       /en/posts/        301
/posts/      /en/posts/        301
/posts/*     /en/posts/:splat  301
/projects    /en/projects/     301
/projects/   /en/projects/     301
/projects/*  /en/projects/:splat 301
/rss.xml     /en/rss.xml       301
```

Un `/* /en/:splat` se comería `/es/`, `/admin`, `/api` y `/og`. Las reglas concretas cubren solo las URLs legacy y se mantienen indefinidamente para no romper enlaces, el sitio antiguo ni resultados de búsqueda.

`src/pages/index.astro` existe como fallback para `astro preview` y hosts que no lean `_redirects`: una página mínima con `noindex`, `<meta http-equiv="refresh">` y un enlace a `/${defaultLanguage}/`. En producción, `_redirects` responde antes y el `301` es el que ven los buscadores.

## Implementation plan

1. **Slice — Núcleo de locales y routing.**
   **Consumer:** `tests/unit/routing.test.ts`.
   **Check:** `localizePath("en", "/posts/")` devuelve `/en/posts/`, `languagePaths()` devuelve dos rutas y `stripLanguage("/es/posts/")` devuelve `/posts/`.
   **Red:** hoy `localizePath("en", "/posts/")` devuelve `/posts/` y `languagePaths()` incluye `undefined`.
   **Implement:** `locales.js`, `locales.d.ts`, `routing.js`, `routing.d.ts`; reexportar desde `src/i18n/index.ts`; actualizar imports de `languages`/`defaultLanguage` en `src/config.ts`, `src/content.config.ts`, `scripts/check-posts.mjs` y `scripts/new-post.mjs`; tests unitarios de parse/format, rutas de archivo, rutas externas y `isSystemPath()`.

2. **Slice — Páginas y enlaces prefijados.**
   **Consumer:** `/en/`, `/en/posts/`, `/en/about/`, `/en/projects/` y el selector de idioma.
   **Check:** `tests/routing.spec.ts` y `tests/blog.spec.ts › Spanish routes and the language switch`.
   **Red:** `/en/posts/welcome/` no existe y `/posts/welcome/` responde `200`; el selector de idioma apunta a la raíz.
   **Implement:** `languagePaths()` sin `undefined`; sustituir los ternarios `lang === defaultLanguage ? undefined : lang` de `posts/[id].astro` y `projects/[slug].astro`; `stripLanguage()` y `localizePath()` nuevos; mover el 404 a `[...lang]/404.astro`; eliminar `src/pages/es/404.astro`; actualizar `MissingPage`; verificar que `BaseLayout`, `config.ts`, `Navigation.vue`, `Search.vue`, `PostFeed.vue`, `PostListFallback.astro`, `ProjectLayout.astro`, `PersonalCard.vue`, `LeftSidebar.astro`, `RightSidebar.astro`, `PostList.vue`, `PostEditor.vue`, `TagAdmin.vue` y `EditPostButton.vue` siguen usando `localizePath` sin cambios.

3. **Slice — SEO y artefactos.**
   **Consumer:** canonical, `hreflang`, sitemap, RSS y `llms.txt`.
   **Check:** `tests/routing.spec.ts › canonical and hreflang use /en/ y /es/` y `tests/blog.spec.ts › Structured data and translated sitemap entries`.
   **Red:** el canonical inglés es `/posts/...`, el sitemap contiene URLs sin prefijo y el RSS inglés vive en `/rss.xml`.
   **Implement:** `astro.config.mjs` importa `locales.js`/`routing.js`; elimina `publishedPages`; prefija `lastModified`, `newest()` y el filtro; configura `i18n` del sitemap con `defaultLanguage` y `locales`; actualiza `llms.txt`; ajusta `x-default` en `BaseLayout`; actualiza tests de sitemap, RSS y JSON-LD.

4. **Slice — Raíz, redirecciones y 404.**
   **Consumer:** `/`, `/posts/*`, `/about/`, `/es/`, y un miss en `/en/...` y `/es/...`.
   **Check:** `tests/routing.spec.ts › redirects legacy y 404 por idioma` y `scripts/smoke-test.mjs`.
   **Red:** no hay `_redirects`, `/` renderiza la home inglesa y `/en/a-page-that-does-not-exist/` cae en el 404 raíz.
   **Implement:** `public/_redirects` con reglas explícitas; `src/pages/index.astro` como fallback; `localized404` copia `en/404/index.html` y `es/404/index.html`; `MissingPage` usa `parsePath()`; ampliar el helper de smoke test con `follow: false` para comprobar `301`; añadir checks `/en/...`, 404 inglés y 404 español.

5. **Slice — Contenido y default desacoplado.**
   **Consumer:** cambiar `defaultLanguage` en una rama de prueba sin tocar rutas.
   **Check:** `tests/unit/routing.test.ts › defaultLanguage no altera las rutas` y una comprobación manual con `defaultLanguage = "es"`.
   **Red:** quitar `lang` de un post en `posts/en/` compila y, con el default en `es`, se interpreta como español; cambiar el default cambia las URLs.
   **Implement:** `lang` obligatorio en `content.config.ts`; `check-posts.mjs` falla si falta en cualquier idioma; `new-post.mjs` lee `languages` de `locales.js`; verificar `.pages.yml`; actualizar `README.md` con la fuente única, las URLs nuevas, `_redirects` y el procedimiento para cambiar el default.

## Acceptance criteria

- [ ] `/en/` y `/es/` responden `200` y renderizan el idioma correcto.
- [ ] `/` responde `301` a `/${defaultLanguage}/`; no hay dos URLs `200` para la misma home.
- [ ] `/en/posts/welcome/` responde `200`; `/posts/welcome/` responde `301` a `/en/posts/welcome/`.
- [ ] `/en/about/`, `/es/about/`, `/en/projects/` y `/es/projects/` responden `200`.
- [ ] `localizePath("en", "/posts/")` devuelve `/en/posts/`; `localizePath("es", "/")` devuelve `/es/`.
- [ ] `languagePaths()` devuelve `en` y `es`, sin `undefined`.
- [ ] `stripLanguage("/en/posts/welcome/")` y `stripLanguage("/es/posts/welcome/")` devuelven `/posts/welcome/`.
- [ ] El canonical de un post inglés es `https://akcstudio.com/en/posts/<slug>/`; el de uno español, `https://akcstudio.com/es/posts/<slug>/`.
- [ ] `hreflang="en"`, `hreflang="es"` y `hreflang="x-default"` apuntan a URLs prefijadas; una página solo en español tiene `x-default` a `/es/...`.
- [ ] El sitemap contiene `/en/...` y `/es/...`, no contiene la versión inglesa sin prefijo y mantiene los alternates de posts y proyectos.
- [ ] `/en/rss.xml` y `/es/rss.xml` responden `200` y su `atom:link rel="self"` es la URL prefijada; `/rss.xml` redirige a `/en/rss.xml`.
- [ ] `llms.txt` enlaza posts y secciones con `/en/...` y `/es/...`.
- [ ] `/en/a-page-that-does-not-exist/` devuelve el 404 inglés y `/es/a-page-that-does-not-exist/` el español.
- [ ] `MissingPage` reconoce `/en/posts/...`; el enlace al sitio antiguo no incluye `/en/`.
- [ ] El selector de idioma conserva la ruta: `/en/posts/welcome/` → `/es/posts/welcome/`.
- [ ] Un post en `posts/en/` sin `lang` falla `pnpm check` con un mensaje claro.
- [ ] Cambiar `defaultLanguage` a `es` en `locales.js` solo cambia el destino de `/`, el `x-default` y el default del CMS; las rutas `/en/...` y `/es/...` siguen existiendo.
- [ ] `public/_redirects` no contiene catch-alls que afecten a `/es/`, `/admin`, `/api` o `/og`.
- [ ] `tests/unit/routing.test.ts` cubre parse/format, archivos, rutas externas, `stripLanguage`, `languagePaths` e `isSystemPath`.
- [ ] `tests/routing.spec.ts` cubre `/`, redirects legacy, canonical, `hreflang` y 404 por idioma.
- [ ] `tests/blog.spec.ts`, `tests/admin.spec.ts` y `scripts/smoke-test.mjs` usan las URLs nuevas.
- [ ] `pnpm format:check`, `pnpm check`, `pnpm build` y `pnpm test` pasan.

## Decisions

- **Sí:** prefijar todos los idiomas. Es la única forma de que `defaultLanguage` sea una política y no una excepción de enrutado.
- **Sí:** `/` como `301` al idioma por defecto. Evita duplicar la home y mantiene una URL canónica por página.
- **Sí:** mantener `localizePath()` con el mismo nombre y firma. Reduce el diff: los consumidores actuales siguen funcionando y el cambio de comportamiento queda en un solo lugar.
- **Sí:** `src/i18n/locales.js` + `.d.ts` y `src/i18n/routing.js` + `.d.ts`. `astro.config.mjs` y los scripts de Node pueden importarlos sin cargar Astro, y la app conserva tipos. Sigue el precedente de `frontmatter-format.js`.
- **Sí:** `languagePaths()` devuelve siempre `lang`. Elimina los ternarios y hace que `[...lang]` genere `/en/...` y `/es/...`.
- **Sí:** `lang` obligatorio en contenido. El default del schema es el acoplamiento que rompería el cambio de idioma por defecto.
- **Sí:** eliminar `publishedPages`. La integración del sitemap solo agrupa páginas construidas; el filtro manual sobraba y dejaba sin alternates a los proyectos.
- **Sí:** `_redirects` explícito y permanente. El coste es bajo y protege enlaces antiguos y SEO.
- **Sí:** `src/pages/index.astro` como fallback. `astro preview` y otros hosts pueden no aplicar `_redirects`; la página garantiza que `/` nunca sea un 404.
- **Sí:** 404 por idioma bajo `[...lang]/404.astro` y copia a `en/404.html`/`es/404.html`. Cloudflare sirve el `404.html` más cercano.
- **Sí:** `x-default` a la primera traducción disponible cuando el idioma por defecto no existe para esa página. Es mejor que omitirlo.
- **No:** i18n nativo de Astro en esta spec. Añade configuración, middleware y reglas de fallback que no hacen falta para una salida estática con diccionarios propios.
- **No:** negociación por `Accept-Language`. Un `301` al default y el selector del header bastan; el edge Worker queda para otra spec si se justifica.
- **No:** catch-all en `_redirects`. Rompería las rutas de sistema y los idiomas ya prefijados.

## Risks

| Risk                                                           | Mitigation                                                                                                        |
| -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Un redirect demasiado amplio captura `/es/`, `/admin` o `/api` | Reglas explícitas y un test de smoke que compruebe `/es/`, `/admin` y `/og/en/default.png`.                       |
| `astro preview` no aplica `_redirects`                         | `src/pages/index.astro` como fallback; los `301` se validan con `wrangler dev` o en producción.                   |
| El sitemap sigue generando URLs sin prefijo                    | `defaultLanguage`/`locales` importados de la fuente única y un test que busca `/posts/` sin prefijo.              |
| Los `hreflang` de una página sin traducción apuntan a un 404   | `availableLanguages` sigue gobernando los alternates; `x-default` cae en la primera traducción disponible.        |
| Cloudflare no sirve `en/404.html` para `/en/...`               | El integration copia `en/404/index.html`; se valida con un miss en `/en/` y otro en `/es/` en smoke/E2E.          |
| `localizePath()` se aplica a una ruta de sistema               | `isSystemPath()` y tests unitarios; los servicios (`/admin`, `/api`, `/og`) no pasan por `localizePath`.          |
| Forzar barra final en `.xml`/`.png` rompe feeds e imágenes     | `localizePath()` no normaliza la barra; solo prefija. Tests con `/rss.xml` y `/og/...`.                           |
| El cambio deja enlaces antiguos en tests o en el admin         | Buscar `"/posts/`, `"/about/`, `"/projects/`, `"/rss.xml"` y actualizar tests, `PostEditor`, `PostList` y README. |
| Cambiar `defaultLanguage` vuelve a romper el contenido         | `lang` obligatorio y `check-posts` sin default; comprobación manual con `defaultLanguage = "es"`.                 |
| Un 301 queda cacheado y no se puede revertir rápido            | Mantener las reglas en `_redirects`, versionadas; el rollback es un deploy anterior, no un cambio manual.         |

## What is **not** in this spec

- Migrar a `astro:i18n` o a `prefixDefaultLocale`.
- Negociación de idioma en el edge o por `Accept-Language`.
- Añadir idiomas, traducir contenido o generar fallbacks de contenido.
- Cambiar el diseño, la home o el selector de idioma.
- Páginas de tag, RSS por tag o canonical por tag.
- `lastmod` de proyectos en el sitemap.
- Cambiar las rutas de `/admin/`, `/api/*`, `/og/*`, `/sitemap*`, `/robots.txt` o `/llms.txt`.
- Colas, ISR, revalidación o webhooks del CMS.
- Rediseñar el 404 o el flujo de “crear post en este idioma”.
- Cambiar slugs, fechas o contenido de los posts existentes.

Cada uno de esos puntos, si se implementa, va en su propia spec.
