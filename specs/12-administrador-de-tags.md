# SPEC 12 — Administrador de tags en `/admin/`

> **Status:** Implemented
> **Kind:** Feature
> **Refactor:** —
> **Depends on:** SPEC 04, SPEC 06, SPEC 10, SPEC 11
> **Date:** 2026-12-02
> **Objective:** Añadir una vista en `/admin/` que renombre, fusione y elimine tags en todos los posts con un único commit atómico.

## Por qué existe esta spec

Los tags solo existen dentro del frontmatter de cada post. No hay catálogo ni índice editable, así que corregir un tag repetido obliga a abrir y guardar cada post. En el contenido actual ya conviven variantes como `Astro` (4 posts) y `astro` (1), y no hay forma de unificarlas sin tocar los archivos uno a uno.

Hacerlo post a post desde el editor tiene dos costes: cada guardado es un commit y un deploy, y es fácil dejar la mitad de los posts con el nombre viejo. Esta spec añade una vista que muestra el catálogo completo, enseña qué archivos cambiará cada operación y publica todos los cambios en un solo commit.

## Scope

**In:**

- `src/lib/tags.ts` con `summarizeTags()` y `transformTags()`.
- `PostSummary.tags` y `getPost()`/`listPosts()`/`contentsPath()` con un `ref` opcional.
- `listTagCatalog()` y `commitTagChange()` en `src/lib/github-content.ts`, con `TagRefConflictError`.
- `src/components/admin/TagAdmin.vue`: tabla, edición en la fila, preview y confirmación.
- `AdminApp.vue`: vista `tags`, carga del catálogo, error/aviso, `trackDeploy()` y reseteo en `onUnauthorized()`.
- `PostList.vue`: botón `Manage tags` y evento `manageTags`.
- Tests `tests/tags.spec.ts` y ampliación de `tests/admin.spec.ts`.
- Una sección en `README.md`.

**Out of scope (para futuras specs):**

- Filtrar posts por tag o enlazar tags a una página pública.
- Alias, sinónimos o jerarquía de tags.
- Modo de coincidencia sin distinguir mayúsculas.
- Deshacer o historial de cambios de tags.
- Crear un tag sin posts.
- Autocompletar tags en el editor de posts.
- Cambiar `.pages.yml` o la UI de Pages CMS.
- Actualizar `updated` o el `lastmod` del sitemap.
- Un endpoint de servidor para operaciones masivas: todo sigue siendo cliente + API de GitHub.
- Commits por archivo o aplicación parcial si falla un post.

## Data model

### Pieza pura

```ts
// src/lib/tags.ts
import type { PostLanguage } from "./frontmatter";

export type TagUsage = {
  tag: string;
  en: number; // posts en inglés que lo usan
  es: number; // posts en español que lo usan
  total: number;
};

export type TagChange =
  | { type: "rename"; from: string; to: string }
  | { type: "delete"; tag: string };

export function summarizeTags(
  posts: Array<{ lang: PostLanguage; tags: string[] }>,
): TagUsage[];

export function transformTags(tags: string[], change: TagChange): string[];
```

Reglas:

- Un post cuenta una vez por tag aunque el YAML lo repita.
- `en` y `es` cuentan todos los posts de esa carpeta, incluidos los `draft: true`.
- Orden: `tag.localeCompare(otro, "en", { sensitivity: "base" })`; empate por code point.
- `transformTags()` devuelve el mismo array cuando el cambio no toca ese post.
- Renombrar sustituye solo coincidencias exactas (NFC, mayúsculas intactas).
- Si el destino ya existe en el post, se conserva la primera aparición del destino y se elimina el duplicado; los demás tags no se deduplican.
- Eliminar quita todas las coincidencias exactas y conserva el orden del resto.

### Catálogo y escritura

```ts
// src/lib/github-content.ts
export type PostSummary = {
  // …
  tags: string[]; // nuevo
};

export type TagCatalog = {
  headSha: string;
  tags: TagUsage[];
  posts: PostSummary[];
};

export type TagChangeResult = {
  // null cuando ningún archivo cambió y no se creó commit
  commitSha: string | null;
  changed: Array<{ lang: PostLanguage; slug: string }>;
};

export class TagRefConflictError extends Error {}

export async function listTagCatalog(
  config: AdminRepoConfig,
  token: string,
): Promise<TagCatalog>;

export async function commitTagChange(
  config: AdminRepoConfig,
  token: string,
  input: { headSha: string; change: TagChange },
): Promise<TagChangeResult>;
```

`listTagCatalog()` fija `headSha` con `GET /git/ref/heads/{branch}` y lee `src/content/posts/{en,es}` con `ref={headSha}`. El catálogo es una foto: si la rama avanza después, la escritura se rechaza.

Secuencia de `commitTagChange()`:

```text
GET   /git/ref/heads/master                 → comprobar que sigue en headSha
GET   /git/commits/{headSha}                → base_tree
POST  /git/trees { base_tree, tree: [ { path, mode:"100644", type:"blob", content } ] }
POST  /git/commits { message, tree, parents: [headSha] }
PATCH /git/refs/heads/master { sha: newCommitSha, force: false }
```

- Solo entran en `tree` los archivos cuyo `tags` cambia; los demás no se escriben.
- `content` es el archivo completo serializado con `serializePost()`; `updated`, el cuerpo y `unknownFrontmatter` se conservan tal cual.
- Mensajes: `cms: rename tag Astro to AstroJS` y `cms: delete tag test`.
- Un `PATCH` con 422 (la rama avanzó) se traduce a `TagRefConflictError`; la rama no se mueve.
- Sin archivos afectados, devuelve `{ commitSha: null, changed: [] }` sin crear tree ni commit.

### Contrato del componente

```ts
// src/components/admin/TagAdmin.vue
defineProps<{
  catalog: TagCatalog | null;
  loading: boolean;
  applying: boolean;
  error?: string;
  notice?: string;
}>();

defineEmits<{
  back: [];
  refresh: [];
  change: [change: TagChange];
}>();
```

### UI (inglés, como el resto de `/admin/`)

- Botón `Manage tags` en la barra de `PostList`.
- Tabla: `Tag`, `English`, `Spanish`, `Total`, `Actions`.
- Acciones por fila: `Rename tag {tag}` y `Delete tag {tag}`.
- Renombrar en la fila: input `New name for tag {tag}`, `Save` y `Cancel`; Enter guarda, Escape cancela.
- Preview: `Rename tag "Astro"` o `Delete tag "test"`, `This will update N posts:` con la lista `src/content/posts/{lang}/{slug}.md`.
- Si el destino existe: `"AstroJS" already exists in N posts. The lists will be merged.`
- Confirmación: `Confirm rename` / `Confirm delete`.
- Aviso: `Renamed "Astro" to "AstroJS" in 3 posts.` / `Deleted "test" from 2 posts.`
- Conflicto: `The repository changed while preparing this change. Nothing was published. Refresh the tags and try again.`
- La tabla scrollea dentro de su contenedor si no cabe; la página no gana scroll horizontal.

## Implementation plan

1. **Slice** — **Consumidor:** vista `Tags` de `/admin/`.
   **Check:** `tests/tags.spec.ts › summarizeTags cuenta posts y ordena sin distinguir mayúsculas` y `tests/admin.spec.ts › la vista Tags lista todos los tags con recuentos por idioma`.
   **Rojo:** el botón `Manage tags` no existe; el test falla al localizarlo.
   **Implementar:** `src/lib/tags.ts`; añadir `tags` a `PostSummary`; `ref` opcional en `contentsPath()`, `getPost()` y `listPosts()`; `listTagCatalog()`; `TagAdmin.vue` con tabla y estados; `AdminApp.vue` con `view: "tags"`; `PostList.vue` con el botón y el evento.

2. **Slice** — **Consumidor:** acción `Rename` de la vista Tags.
   **Check:** `tests/admin.spec.ts › renombrar un tag crea un solo commit atómico` y `› renombrar a un tag existente fusiona y deduplica`.
   **Rojo:** las filas no tienen acciones.
   **Implementar:** `transformTags()`; edición en la fila; preview; `commitTagChange()` con Git Data API; `TagAdmin` emite `change`; `AdminApp` aplica, avisa, refresca el catálogo y llama a `trackDeploy()`.

3. **Slice** — **Consumidor:** acción `Delete` de la vista Tags.
   **Check:** `tests/admin.spec.ts › eliminar un tag lo quita de todos los posts y escribe tags: []`.
   **Rojo:** no existe la acción `Delete`.
   **Implementar:** preview y confirmación de borrado; `commitTagChange({ type: "delete" })`; mensaje `cms: delete tag …`; aviso y refresco.

4. **Slice** — **Consumidor:** errores de la vista Tags.
   **Check:** `tests/admin.spec.ts › un ref que ya avanzó no publica nada y pide refrescar`, `› una sesión expirada vuelve al login` y `› un 403 muestra el error de permisos`.
   **Rojo:** el 422 se muestra como error genérico y no hay mensaje de conflicto.
   **Implementar:** pre-check del ref al aplicar; `TagRefConflictError` para el 422 del `PATCH`; mapeo 401/403 en `AdminApp`; reseteo de la vista en `onUnauthorized()`; `README.md`.

No hay paso Tidy: rename y delete comparten `commitTagChange`, y extraer el estado de `AdminApp` a un composable sería estructura de módulo (rung 4), fuera de esta spec.

## Acceptance criteria

- [ ] La barra de la lista de `/admin/` muestra `Manage tags`; el botón abre la vista `Tags`.
- [ ] La tabla lista todos los tags de `src/content/posts/{en,es}`, incluidos los de posts `draft`, con columnas `English`, `Spanish` y `Total`.
- [ ] Un tag repetido en el mismo post cuenta una sola vez.
- [ ] `Astro` y `astro` son filas distintas y el orden es alfabético sin distinguir mayúsculas.
- [ ] `Rename` abre un input con foco; Enter guarda, Escape cancela y un nombre vacío o idéntico deja `Save` deshabilitado.
- [ ] El preview lista los paths exactos y el número de posts antes de escribir; `Cancel` no genera ninguna petición de escritura.
- [ ] Renombrar `Astro` a `AstroJS` crea un solo tree, un solo commit y un solo `PATCH` del ref; solo aparecen en el tree los posts afectados.
- [ ] El contenido del tree cambia solo las líneas de `tags`; `updated`, el cuerpo y las claves extra quedan idénticos.
- [ ] Renombrar `astro` a `Astro` fusiona y deduplica solo ese tag, conservando la primera aparición.
- [ ] Eliminar un tag lo quita de todos los posts; un post que se queda sin tags escribe `tags: []`.
- [ ] Los posts no afectados no aparecen en el tree ni se reescriben.
- [ ] El commit usa `cms: rename tag Astro to AstroJS` o `cms: delete tag test`.
- [ ] Si el ref avanzó, el `PATCH` devuelve 422, la rama no se mueve y se muestra el mensaje de conflicto; no hay aviso de éxito ni deploy tracking.
- [ ] Un 401 vuelve al login; un 403 muestra el error de permisos y no deja cambios parciales.
- [ ] Tras el éxito, el aviso indica el cambio y el número de posts, el catálogo se relee y el banner de deploy sigue el commit nuevo.
- [ ] La vista muestra estados de carga, catálogo vacío y error; los avisos usan `role="status"` y los errores `role="alert"`.
- [ ] Cada acción tiene nombre accesible (`Rename tag …`, `Delete tag …`); el preview y los botones se pueden usar solo con teclado.
- [ ] A 375 px la página no gana scroll horizontal y la tabla scrollea dentro de su contenedor.
- [ ] La vista se lee en tema claro y oscuro usando las variables del admin, sin colores fijos nuevos.
- [ ] `tests/tags.spec.ts` cubre recuentos, orden, rename, merge, delete y no-op.
- [ ] `tests/admin.spec.ts` cubre catálogo, rename, merge, delete, cancelación y conflicto.
- [ ] `README.md` documenta la vista y sus límites.
- [ ] `pnpm format:check`, `pnpm check`, `pnpm build` y `pnpm test` pasan.

## Decisions

- **Sí:** vista `Tags` dentro de `/admin/`, no una ruta nueva. Reutiliza sesión, estilos y banner de deploy.
- **Sí:** tabla con recuentos por idioma. Permite ver de un vistazo qué versión está olvidada.
- **Sí:** todos los posts de `en` y `es`, incluidos borradores. Un tag de un draft sigue en el repositorio y debe poder corregirse.
- **Sí:** preview + confirmación. Un cambio global es destructivo; el usuario ve los archivos antes de escribir.
- **Sí:** un commit atómico con Git Data API. Un rename de cinco posts no debe producir cinco commits ni cinco deploys, y un fallo no deja el cambio a medias.
- **Sí:** `force: false` y abortar si el ref avanzó. La rama no se mueve y el usuario refresca; los objetos del commit fallido quedan inalcanzables y GitHub los recoge.
- **Sí:** renombrar hacia un tag existente fusiona. Es la operación natural para unificar `Astro` y `astro`, y evita un paso extra.
- **Sí:** deduplicar solo el tag fusionado. No se reescribe el resto de la lista ni se deduplican tags ajenos.
- **Sí:** mayúsculas distintas. Coincide con SPEC 11 y con Pages CMS; unificar mayúsculas exige un rename explícito.
- **Sí:** eliminar escribe `tags: []` cuando el post se queda sin tags. Es el formato canónico de SPEC 10.
- **Sí:** no tocar `updated`. Un cambio de metadatos no debe mover el `lastmod` de todos los posts.
- **Sí:** edición en la fila con Enter/Escape. Menos fricción que un modal para un campo de una línea.
- **Sí:** preview + botón para borrar, sin escribir el nombre. El preview ya muestra el número de posts y los paths.
- **Sí:** pieza pura `src/lib/tags.ts` + E2E. La lógica se prueba sin navegador y la UI con la API stubbeada.
- **Sí:** UI en inglés. Es la convención de `/admin/`.
- **No:** modo sin distinguir mayúsculas. Se puede añadir después como casilla, sin cambiar el modelo.
- **No:** deshacer desde la UI. Git ya guarda el commit; un botón de revert merece su propia spec.
- **No:** crear tags vacíos o un catálogo independiente. Un tag existe solo si un post lo usa.
- **No:** endpoint de servidor. La sesión ya tiene un token con `Contents: write` y la Git Data API responde CORS desde el navegador.
- **No:** commits por post o fallback parcial. La atomicidad es el motivo principal del commit único.
- **No:** actualizar `.pages.yml` ni la UI de Pages CMS.

## Risks

| Risk                                                                      | Mitigation                                                                                                           |
| ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Un tree mal formado deja el repo sin cambios o con un commit raro         | `force: false` impide mover la rama si el head cambió; los tests assertan el payload completo del tree y del commit. |
| La rama avanza entre el preview y el `PATCH`                              | Pre-check del ref y `TagRefConflictError` en el 422; no hay aviso de éxito ni deploy tracking.                       |
| Un post con frontmatter inválido bloquea el catálogo                      | Se muestra el path y el error, igual que la lista actual; no se escribe nada.                                        |
| Un tag legacy escrito como string se reescribe como lista                 | Es la canonicalización de SPEC 10; el diff solo cambia el formato de `tags`.                                         |
| Un tag contiene comillas o saltos de línea y ensucia el mensaje de commit | El input es de una línea y `normalizeTag()` recorta; los tags existentes se muestran como texto, no como HTML.       |
| Varios tags con el mismo nombre normalizado                               | La comparación es exacta tras NFC; `Astro` y `astro` siguen siendo filas distintas.                                  |
| El catálogo crece y la tabla se vuelve lenta                              | Hoy hay ~25 tags y ~18 posts; el catálogo se lee una vez por apertura y el refresh es explícito.                     |
| El `PATCH` del ref falla por permisos                                     | Se muestra el 403 existente de permisos; la rama no se mueve.                                                        |
| El deploy no aparece en el banner                                         | `trackDeploy()` usa el sha del commit nuevo; si Actions no está autorizado, el banner ya muestra el aviso actual.    |

## What is **not** in this spec

- Filtrar posts por tag o generar páginas públicas de tags.
- Alias, sinónimos o jerarquías.
- Coincidencia sin distinguir mayúsculas.
- Deshacer o historial.
- Crear tags sin posts.
- Autocompletar tags en el editor.
- Cambiar Pages CMS o `.pages.yml`.
- Actualizar `updated` o el sitemap.
- Commits por archivo o aplicación parcial.
- Endpoint de servidor para operaciones masivas.

Cada uno de esos puntos, si se implementa, va en su propia spec.
