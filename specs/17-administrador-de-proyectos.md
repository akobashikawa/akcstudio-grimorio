# SPEC 17 — Administrador de proyectos en `/admin/`

> **Status:** Approved
> **Kind:** Feature
> **Refactor:** —
> **Depends on:** SPEC 04, SPEC 06, SPEC 12, SPEC 15, SPEC 16
> **Date:** 2026-12-03
> **Objective:** Añadir a `/admin/` la lista, creación, edición y borrado de proyectos, productos y servicios en inglés y español, reutilizando la sesión de GitHub, el seguimiento de deploy y el codec de frontmatter, sin cambiar el modelo público de proyectos.

## Por qué existe esta spec

SPEC 15 convirtió proyectos, productos y servicios en una colección de contenido con página propia, traducciones y posts relacionados. El `/admin/` personalizado quedó fuera a propósito: sigue siendo article-only y el README lo dice explícitamente.

Hoy la única forma de editar proyectos es Pages CMS o el frontmatter a mano. Pages CMS funciona, pero es otra aplicación: no comparte la sesión del admin, no muestra el estado del deploy y no permite previsualizar el Markdown con el mismo componente que los posts.

Además, el admin ya tiene las piezas que faltan en Pages CMS:

- Sesión GitHub App en el Worker y token de 8 horas en memoria.
- Seguimiento del workflow **Deploy** por commit.
- Editor Markdown con preview y Mermaid.
- Codec canónico de frontmatter que preserva claves desconocidas.
- Patrón de borrado con confirmación por ruta exacta.

El backlog de SPEC 15 ya pedía esta feature:

> **Idea:** gestionar proyectos, productos y servicios desde `/admin/`
> **Why not now:** tocaría listado, editor, i18n y API del admin; merece una spec propia.

Esta spec la implementa sin tocar las páginas públicas, `.pages.yml` ni el schema de contenido.

## Scope

**In:**

- `src/lib/project-frontmatter.ts`: tipos, validación, parseo y serialización puros de proyectos.
- Generalización de `src/lib/frontmatter-format.js` + `.d.ts` para aceptar un contrato de campos por colección, manteniendo `FRONTMATTER_FIELDS` y `serializePostSource` como API compatible.
- Extracción de la capa de transporte a `src/lib/github-api.ts`.
- Extracción del repositorio genérico a `src/lib/content-repository.ts`.
- `src/lib/github-projects.ts`: `listProjects`, `getProject`, `saveProject`, `createProject`, `deleteProject`, `adminProjectPath` y tipos del admin.
- Refactor interno de `src/lib/github-content.ts` para delegar en las capas nuevas sin cambiar sus exports actuales.
- `src/components/admin/AdminNav.vue`: navegación Posts / Projects / Tags.
- `src/components/admin/ProjectList.vue`: listado, filtros por idioma, `kind`, `status`, borrador y búsqueda.
- `src/components/admin/ProjectEditor.vue`: edición completa con preview Markdown.
- `src/components/admin/ProjectCreator.vue`: creación con slug, plantilla por defecto y prefill de traducción.
- `TagListInput.vue`: prop `label` para reutilizarlo como `Tags` y `Tech` sin duplicar el chip input.
- `AdminApp.vue`: estado de la sección, carga perezosa, query string, borrado, avisos y `trackDeploy`.
- `src/pages/admin/index.astro`: pasar las opciones de proyecto como props.
- `tests/unit/project-frontmatter.test.ts`, `tests/unit/github-projects.test.ts`.
- `tests/admin-projects.spec.ts` y ajuste de `tests/admin.spec.ts`.
- Actualización de `README.md` y cierre del ítem en `specs/backlog.md`.

**Out of scope (para futuras specs):**

- Renombrar el slug de un proyecto o moverlo de idioma.
- Reescribir el campo `project` de los posts al borrar o renombrar un proyecto.
- Selector de proyecto en el editor de posts.
- Catálogo global de `tech` o de tags de proyectos.
- Acciones masivas, commits por lote, colas o undo.
- Reordenar por drag-and-drop; `order` se edita como número.
- Subida de imágenes o iconos.
- Cambios en `.pages.yml`, Pages CMS o el schema de `src/content.config.ts`.
- Cambios en páginas públicas, sitemap, RSS, OG o JSON-LD.
- Validación de referencias `project` en `scripts/check-posts.mjs`.
- Tests de accesibilidad axe para `/admin/`.

## Arquitectura y flujo

La feature encaja en capas, no en un evento global ni en una cola:

```text
Vue (presentación)
  AdminApp → AdminNav / ProjectList / ProjectEditor / ProjectCreator
        │
        ▼
Aplicación / repositorio de contenido
  github-projects.ts · github-content.ts
        │
        ▼
Puerto genérico
  content-repository.ts (list/get/save/create/delete)
        │
        ▼
Transporte GitHub
  github-api.ts (fetch, JSON, base64, errores, paths)
        │
        ▼
GitHub Contents API
```

Decisiones de flujo:

- **No hay cola.** Cada guardado, creación o borrado es una operación interactiva sobre un solo archivo y produce **un commit**. No hay trabajo en background que justifique una cola.
- **No hay event bus.** Los componentes hablan con `emit` (`saved`, `created`, `delete`, `unauthorized`, `back`, `refresh`) y `AdminApp` orquesta. Es el mismo contrato que ya usan posts y tags.
- **El único evento implícito** es `ContentCommitted → DeployStarted`: tras cada commit, `AdminApp` llama a `trackDeploy(commitSha)` y sigue el workflow con el polling existente. No se añade un mecanismo nuevo.
- **Operaciones masivas futuras** (por ejemplo, renombrar un proyecto en todos los posts) deberían usar la Git Tree API y un commit atómico, como hace `commitTagChange` en SPEC 12. No se implementan aquí.
- **Compatibilidad:** `github-content.ts`, `postPath`, `isValidSlug`, `encodeBase64` y `decodeBase64` mantienen sus exports para no romper `TagAdmin.vue`, `github-content.test.ts` ni los flujos de posts.

## Data model

### `ProjectFrontmatter` (capa pura)

```ts
// src/lib/project-frontmatter.ts
import type { PostLanguage } from "./frontmatter";
import type {
  ProjectKind,
  ProjectStatus,
  ProjectTemplate,
} from "../data/project-options";

export type ProjectFrontmatter = {
  title: string;
  description: string;
  date: string; // YYYY-MM-DD
  updated?: string; // YYYY-MM-DD, se escribe al guardar con cambios
  lang: PostLanguage;
  kind: ProjectKind;
  status: ProjectStatus;
  template: ProjectTemplate; // siempre resuelto antes de guardar
  url?: string;
  repo?: string;
  icon?: string;
  tech: string[];
  tags: string[];
  featured: boolean;
  draft: boolean;
  order?: number;
};

export type ParsedProject = {
  frontmatter: ProjectFrontmatter;
  body: string;
  // Claves fuera del schema, para no perder datos de Pages CMS.
  unknownFrontmatter: Record<string, unknown>;
};

export type ProjectFrontmatterErrors = Partial<
  Record<keyof ProjectFrontmatter, string>
>;

export type ProjectValidation =
  | { ok: true; value: ProjectFrontmatter }
  | { ok: false; errors: ProjectFrontmatterErrors };
```

Funciones:

```ts
validateProjectFrontmatter(
  value: unknown,
  expectedLang: PostLanguage,
): ProjectValidation;
parseProjectSource(source: string, lang: PostLanguage): ParsedProject;
serializeProject(
  frontmatter: ProjectFrontmatter,
  body: string,
  extras?: Record<string, unknown>,
): string;
```

### Frontmatter canónico

```yaml
title: Navidad 2026
description: Una página de producto pequeña y de temporada.
date: 2026-12-01
lang: es
kind: product
status: idea
template: landing
url: https://example.com/navidad-2026/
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

Reglas de validación y serialización:

- `title` y `description`: obligatorios, `trim()` no vacío.
- `date`: obligatoria y válida (`YYYY-MM-DD` o fecha parseable, normalizada como en posts).
- `updated`: opcional; se omite si está vacío.
- `lang`: debe coincidir con la carpeta (`en` o `es`), igual que en posts.
- `kind`: `project` por defecto; solo `project | product | service`.
- `status`: `active` por defecto; solo `idea | active | paused | shipped | archived`.
- `template`: si falta, se resuelve con `defaultProjectTemplate(kind)`; en el editor se muestra y se guarda siempre explícito.
- `url` y `repo`: opcionales; si existen, URL absoluta con protocolo `http:` o `https:`. Cadena vacía equivale a ausente.
- `icon`: opcional, texto libre; no se valida el formato `icon-[...]` para no bloquear iconos personalizados.
- `tech` y `tags`: listas de strings no vacíos; por defecto `[]`; se escriben como `[]` cuando están vacías.
- `featured` y `draft`: booleanos, por defecto `false`.
- `order`: opcional, entero; acepta `0` y negativos; rechaza decimales, `NaN` y texto no numérico. Cadena vacía equivale a ausente.
- **Orden de campos:** `title`, `description`, `date`, `updated`, `lang`, `kind`, `status`, `template`, `url`, `repo`, `icon`, `tech`, `tags`, `featured`, `draft`, `order`.
- **Claves desconocidas:** se conservan al final, en su orden original, igual que en posts.
- **`updated` en guardado:** si el archivo no cambia, no se toca; si cambia, se escribe `today()`.

### Tipos del admin

```ts
// src/lib/github-projects.ts
export type ProjectAdminSummary = {
  lang: PostLanguage;
  slug: string;
  title: string;
  date: string;
  kind: ProjectKind;
  status: ProjectStatus;
  template: ProjectTemplate;
  draft: boolean;
  featured: boolean;
  order?: number;
  tech: string[];
  tags: string[];
  sha: string;
};

export type ProjectFile = {
  lang: PostLanguage;
  slug: string;
  path: string; // src/content/projects/{lang}/{slug}.md
  sha: string;
  frontmatter: ProjectFrontmatter;
  body: string;
  unknownFrontmatter: Record<string, unknown>;
};

export type CreateProjectInput = {
  lang: PostLanguage;
  slug: string;
  frontmatter: ProjectFrontmatter;
  body: string;
};

export type CreateProjectPrefill = {
  lang: PostLanguage;
  slug: string;
  title: string;
  description: string;
  date: string;
  kind: ProjectKind;
  status: ProjectStatus;
  template: ProjectTemplate;
  url?: string;
  repo?: string;
  icon?: string;
  tech: string[];
  tags: string[];
  featured: boolean;
  body: string;
};
```

Funciones del repositorio:

```ts
listProjects(config, token, lang, ref?): Promise<ProjectAdminSummary[]>;
getProject(config, token, lang, slug, ref?): Promise<ProjectFile>;
saveProject(config, token, input): Promise<SaveProjectResult>;
createProject(config, token, input): Promise<CreateProjectResult>;
deleteProject(config, token, lang, slug): Promise<DeleteProjectResult>;
adminProjectPath(lang, slug): string;
```

Comportamiento:

- `listProjects`: lee `src/content/projects/{lang}`, ignora archivos que empiezan por `_`, lee cada `.md` y ordena como la web pública: `order` ascendente, luego `date` descendente, luego `title`.
- `saveProject`: valida, lee el archivo actual, compara la serialización canónica y devuelve `commitSha: null` si no cambió; si cambió, hace `PUT` con el `sha` del cliente, de modo que un conflicto real siga siendo `409`.
- `createProject`: valida slug kebab-case, comprueba que el archivo no exista (`409` si existe) y hace `PUT`.
- `deleteProject`: lee el `sha`, hace `DELETE`; un `404` se propaga como `GithubApiError(404)` para que la UI lo trate como “ya borrado”.
- Mensajes de commit:
  - `cms: create projects/{lang}/{slug}.md`
  - `cms: update projects/{lang}/{slug}.md`
  - `cms: delete projects/{lang}/{slug}.md`
- `adminProjectPath(lang, slug)` devuelve `src/content/projects/{lang}/{slug}.md`. No se importa `projectPath` de `src/lib/projects.ts` porque ese módulo importa `astro:content`.

### Codec compartido

`src/lib/frontmatter-format.js` pasa de “codec de posts” a “codec de frontmatter con contrato”:

```js
export const POST_FRONTMATTER_FIELDS = [
  "title",
  "description",
  "date",
  "updated",
  "lang",
  "category",
  "tags",
  "featured",
  "draft",
];

export const PROJECT_FRONTMATTER_FIELDS = [
  "title",
  "description",
  "date",
  "updated",
  "lang",
  "kind",
  "status",
  "template",
  "url",
  "repo",
  "icon",
  "tech",
  "tags",
  "featured",
  "draft",
  "order",
];

export function serializeFrontmatterSource(
  frontmatter,
  { fields, dateFields, listFields, body, extras },
) {
  /* ... */
}

// Compatibilidad: scripts, tests y frontmatter.ts siguen importando esto.
export const FRONTMATTER_FIELDS = POST_FRONTMATTER_FIELDS;
export const serializePostSource = (frontmatter, body, extras = {}) =>
  serializeFrontmatterSource(frontmatter, {
    fields: POST_FRONTMATTER_FIELDS,
    dateFields: ["date", "updated"],
    listFields: ["tags"],
    body,
    extras,
  });
```

`serializeProject` usa `PROJECT_FRONTMATTER_FIELDS`, `dateFields: ["date", "updated"]` y `listFields: ["tech", "tags"]`.

### Contrato de rutas del admin

| URL                                                            | Vista                                                       |
| -------------------------------------------------------------- | ----------------------------------------------------------- |
| `/admin/`                                                      | Posts                                                       |
| `/admin/?view=projects`                                        | Lista de proyectos                                          |
| `/admin/?view=tags`                                            | Tags                                                        |
| `/admin/?view=post&lang=en&slug=welcome`                       | Editor de post                                              |
| `/admin/?new=1&lang=es&fromLang=en&fromSlug=welcome`           | Creador de post (enlace actual del 404, sin cambios)        |
| `/admin/?view=project&lang=en&slug=akcstudio-grimorio`         | Editor de proyecto                                          |
| `/admin/?view=project-new&lang=es&fromLang=en&fromSlug=welcome` | Creador de proyecto prefillado                              |

Compatibilidad: un enlace antiguo `?lang=en&slug=welcome` sin `view` sigue abriendo el editor de post si el post existe; si no existe, cae en la lista de posts. `updateQuery` limpia todas las claves (`view`, `lang`, `slug`, `new`, `fromLang`, `fromSlug`) antes de escribir el estado nuevo.

### Componentes y contrato de eventos

```text
AdminApp
  ├─ AdminNav          navigate(section)
  ├─ PostList          edit(post) · create(lang) · refresh() · manageTags() · delete(post)
  ├─ ProjectList       edit(project) · create(lang) · translate(project) · refresh() · delete(project)
  ├─ ProjectEditor     saved(project, commitSha) · back() · unauthorized() · delete(project)
  ├─ ProjectCreator    created(result) · back() · unauthorized()
  └─ TagAdmin          change(change) · back() · refresh()
```

- `ProjectList` reutiliza el patrón visual de `PostList`, no su tipo.
- `ProjectEditor` y `ProjectCreator` reutilizan `MarkdownPreview` y `TagListInput`.
- `TagListInput` gana `label?: string` (por defecto `"Tags"`) y `help?: string`; los `aria-label` pasan a `Remove ${label.toLowerCase()} ${value}`. El valor por defecto mantiene los tests actuales de posts.
- `AdminApp` guarda `projects`, `loadingProjects`, `projectsError`, `projectsNotice` y `deletingProject` separados de los de posts.

## Implementation plan

1. **Slice** — **Consumer:** tests unitarios y futuros formularios.
   **Check:** `tests/unit/project-frontmatter.test.ts › applies kind, status and template defaults`, `› rejects invalid URLs and non-integer order`, `› serializes the canonical field order and preserves unknown keys`.
   **Red:** `src/lib/project-frontmatter.ts` no existe y el codec solo conoce campos de posts.
   **Implement:** `project-frontmatter.ts`, generalización de `frontmatter-format.js` + `.d.ts`, alias de compatibilidad y tests unitarios.

2. **Slice** — **Consumer:** capa de datos del admin.
   **Check:** `tests/unit/github-projects.test.ts › adminProjectPath builds content paths`, y siguen verdes `tests/unit/github-content.test.ts` y `tests/admin.spec.ts`.
   **Red:** `github-content.ts` hardcodea `CONTENT_ROOT = "src/content/posts"` y no hay repositorio de proyectos.
   **Implement:** `github-api.ts`, `content-repository.ts`, `github-projects.ts`; refactor de `github-content.ts` a wrappers sobre el repositorio genérico, manteniendo todos los exports actuales.

3. **Slice** — **Consumer:** `/admin/?view=projects`.
   **Check:** `tests/admin-projects.spec.ts › projects list shows both languages, badges and public links`, `› filters by language, kind, status and search`; se actualiza la aserción del heading en `tests/admin.spec.ts`.
   **Red:** el admin solo tiene `Posts` y `Tags`; no carga `src/content/projects`.
   **Implement:** `AdminNav`, `ProjectList`, estado y carga perezosa en `AdminApp`, props de opciones en `index.astro`, query `view=projects`, sección de README.

4. **Slice** — **Consumer:** crear y editar un proyecto.
   **Check:** `tests/admin-projects.spec.ts › creating a product defaults to the landing template`, `› changing kind follows the default template until overridden`, `› editor preserves unknown keys and writes the project fields`, `› saving without changes creates no commit`, `› a 409 asks to reload`.
   **Red:** no hay formularios ni llamadas `saveProject`/`createProject`.
   **Implement:** `ProjectCreator`, `ProjectEditor`, `TagListInput` con `label`, validación, plantilla resuelta, `trackDeploy`, deep links `view=project` y `view=project-new`.

5. **Slice** — **Consumer:** borrado, traducción y cierre.
   **Check:** `tests/admin-projects.spec.ts › delete shows the exact path and commits`, `› deleting a missing project is treated as success`, `› translate prefills from the other language`, `› 401 returns to login`, `› mobile layout does not overflow`.
   **Red:** no hay acción de borrar, aviso de referencias ni prefill de traducción.
   **Implement:** confirmación de borrado con ruta exacta y aviso de posts referenciados, acción `Translate`, query `fromLang`/`fromSlug`, reseteo en `onUnauthorized`/`logout`, README final y cierre del backlog.

## Acceptance criteria

- [ ] `/admin/` muestra la navegación Posts / Projects / Tags y el flujo de sesión/login no cambia.
- [ ] La lista de proyectos carga `src/content/projects/{en,es}` y muestra `kind`, `status`, `draft`, fecha, `tech` y `tags`.
- [ ] Un proyecto publicado enlaza a `/{lang}/projects/{slug}/`; un borrador se muestra como texto sin enlace.
- [ ] Los filtros de idioma, `kind` y `status` y la búsqueda por título, slug, `tech` o tag funcionan; los contadores reflejan el conjunto cargado.
- [ ] **New project** crea un único archivo en `src/content/projects/{lang}/{slug}.md`, con commit `cms: create projects/{lang}/{slug}.md` y `draft: true` por defecto.
- [ ] La plantilla por defecto es `moc` para `project` y `landing` para `product`/`service`; cambiar `kind` sigue el nuevo valor por defecto hasta que el usuario elige una plantilla a mano, y el valor resuelto se guarda explícito.
- [ ] La validación cubre `title`, `description`, `date`, `lang`, `kind`, `status`, `template`, `url`, `repo`, `icon`, `tech`, `tags`, `featured`, `draft` y `order`.
- [ ] El editor carga y guarda todos los campos, conserva claves desconocidas y mantiene `updated` cuando no hay cambios; guardar sin cambios no crea commit.
- [ ] Un `409` al guardar muestra el aviso de conflicto y la acción de recargar la última versión; un `404` indica que el proyecto ya no existe.
- [ ] **Delete** muestra `src/content/projects/{lang}/{slug}.md`, confirma con un segundo clic, hace commit `cms: delete projects/{lang}/{slug}.md`, trata un `404` como “ya borrado” y advierte que los posts que referencian el proyecto conservan su campo `project`.
- [ ] `?view=project&lang=&slug=` abre el editor; `?view=project-new&lang=&fromLang=&fromSlug=` prellena desde la otra traducción; los deep links antiguos de posts siguen funcionando.
- [ ] Los commits de proyecto actualizan el banner de deploy existente mediante `trackDeploy`.
- [ ] `pnpm test:unit`, `pnpm build` y `pnpm exec playwright test tests/admin.spec.ts tests/admin-projects.spec.ts` pasan.
- [ ] `README.md` ya no dice que el `/admin/` es article-only y el ítem correspondiente del backlog queda cerrado.

## Decisions

- **Sí:** repositorio genérico `content-repository.ts` en vez de duplicar 300 líneas de GitHub Contents API. La duplicación haría divergir el manejo de `409`, `404`, base64 y “sin cambios”.
- **Sí:** `project-frontmatter.ts` puro y separado de `src/lib/projects.ts`. El módulo público importa `astro:content` y no puede entrar en el bundle del navegador.
- **Sí:** guardar `template` siempre explícito. Evita que el editor muestre una plantilla y el build renderice otra por el valor por defecto del schema.
- **Sí:** reutilizar `TagListInput` con una prop `label`. `tech` y `tags` comparten comportamiento de chips, normalización y commit pendiente.
- **Sí:** prefill de traducción con `fromLang`/`fromSlug`, igual que el creador de posts. Mantiene la convención de que el slug es el vínculo entre idiomas.
- **Sí:** advertir sobre posts referenciados al borrar, sin reescribirlos. Reescribir `project` en varios posts es una operación masiva y merece su propia spec atómica.
- **Sí:** `view` como parámetro de query, conservando los deep links antiguos de posts.
- **Sí:** mantener los exports de `github-content.ts` y `frontmatter-format.js`. Posts, tags, scripts y tests actuales no deben cambiar sus imports.
- **No:** renombrar el slug de un proyecto. Igual que en posts, el slug queda fijo tras la creación.
- **No:** catálogo global de `tech` ni de tags de proyectos. El admin de tags actual solo lee posts.
- **No:** colas, event bus o commits por lote. Cada operación es interactiva, de un solo archivo y un solo commit.
- **No:** cambios en `.pages.yml` ni en Pages CMS. Ambas vías siguen siendo válidas y escriben el mismo frontmatter canónico.
- **No:** cambios en páginas públicas, RSS, sitemap u OG. El build y el deploy siguen siendo el mecanismo de publicación.

## Risks

| Risk                                                                              | Mitigation                                                                                                                                                    |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| El refactor de `github-content.ts` rompe posts o tags                             | Wrappers con los mismos exports, `content-repository.ts` con tests unitarios, y `tests/admin.spec.ts` + `tests/unit/github-content.test.ts` como regresión.    |
| `listProjects` hace N+1 lecturas (una por archivo y por idioma)                   | Aceptable para el tamaño actual. Si crece, una spec futura puede leer el árbol completo con la Git Tree API, como hace `commitTagChange`.                     |
| Escribir `template` por primera vez cambia un archivo que antes lo omitía          | Es un cambio real de contenido; el editor lo muestra y el commit lo refleja. No afecta a posts ni al `lastmod` de proyectos.                                  |
| Borrar un proyecto deja referencias `project:` huérfanas en posts                 | Se advierte en la confirmación. La validación de referencias queda para una spec de `check-posts`.                                                            |
| Colisión de nombres con `projectPath` de `src/lib/projects.ts`                    | El admin usa `adminProjectPath`; el módulo público no se importa en cliente.                                                                                  |
| Duplicación visual entre `PostEditor` y `ProjectEditor`                           | Aceptable en esta spec. Extraer un `AdminFormField` compartido queda para una spec de presentación si la duplicación molesta.                                 |
| Un proyecto existente con `url` inválida hace fallar la lectura                   | El schema ya valida en build; el listado reporta la ruta del archivo problemático como hace `listPosts`.                                                       |
| El test que espera el heading `Edit posts` falla                                  | Se actualiza a `Content editor`; los flujos de posts no cambian.                                                                                              |
| El bundle del admin crece con tres componentes nuevos                             | Solo se carga en `/admin/`, que ya es una isla Vue `client:load`; no afecta al sitio público.                                                                 |

## What is **not** in this spec

- Renombrar slugs de proyectos o fusionar traducciones con slugs distintos.
- Reescribir `project` en posts al borrar o renombrar un proyecto.
- Selector de proyecto en `PostEditor`.
- Catálogo y administración global de `tech`.
- Acciones masivas, colas, undo o commits por lote.
- Drag-and-drop para `order`.
- Subida de imágenes o iconos.
- Cambios en Pages CMS, `.pages.yml` o el schema de contenido.
- Cambios en páginas públicas, sitemap, RSS, OG o JSON-LD.
- Validación automática de referencias `project` en `scripts/check-posts.mjs`.
- Tests axe de `/admin/`.

Cada uno de esos puntos, si se implementa, va en su propia spec.
