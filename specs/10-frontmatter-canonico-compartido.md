# SPEC 10 — Frontmatter canónico compartido con Pages CMS

> **Status:** Implemented
> **Depends on:** SPEC 01, SPEC 02
> **Date:** 2026-11-30
> **Objective:** Un único writer de frontmatter que produzca el mismo YAML que Pages CMS para `/admin/`, los scripts y el guard de CI.

## Por qué existe esta spec

El mismo frontmatter se escribe hoy desde tres sitios con tres estilos distintos:

- `/admin/` usa `serializePost()` (`src/lib/frontmatter.ts:185-211`) con `lineWidth: 0` y `defaultStringType: "QUOTE_DOUBLE"`.
- Pages CMS escribe con los valores por defecto de la librería YAML: scalars planos, plegado a 80 columnas y comillas solo cuando hacen falta.
- `scripts/new-post.mjs:146-160` escribe una plantilla literal con `JSON.stringify()` para el título y sin comillas en la fecha.

La diferencia se ve en dos commits del mismo estilo de post: `3e26b41` (Pages CMS) escribe `date: 2026-11-26` y `- devops`; `947c92d` (/admin/) reescribe el bloque entero como `date: "2026-11-26"` y `- "devops"`. Como el editor guarda el archivo completo, cualquier post tocado alternando ambos editores produce un diff en todas las líneas del frontmatter.

Dos problemas más comparten causa:

- `serializePost()` solo emite los nueve campos conocidos: una clave añadida a mano o por otro editor se pierde al guardar desde `/admin/`.
- `savePost()` pone `updated: today()` en cada guardado (`src/lib/github-content.ts:378`), así que abrir y guardar sin cambios mueve el `lastmod` del sitemap y genera un commit y un deploy.

El formato de Pages CMS es el canónico de facto: es el que ya está en la mayoría de los posts y el que produce un editor externo que no controlamos. Alinearse a él elimina el churn de raíz.

## Scope

**In:**

- Nueva pieza pura `src/lib/frontmatter-format.js` con su declaración `src/lib/frontmatter-format.d.ts`: fence `---`, parseo crudo sin validar, serialización canónica, normalización del cuerpo y merge de claves extra.
- `src/lib/frontmatter.ts` delega el parseo y la serialización en esa pieza y pierde las opciones `lineWidth: 0` y `defaultStringType: "QUOTE_DOUBLE"`.
- `normalizeTag()` (trim + NFC) y `parseTags()` reutilizándola.
- `PostFile.unknownFrontmatter`, `SavePostInput.unknownFrontmatter` y `SavePostResult.changed` con `commitSha: string | null`.
- `savePost()` lee el archivo actual y no escribe si el contenido (sin `updated`) es idéntico; si cambió, actualiza `updated`.
- `PostEditor.vue` conserva y reenvía las claves extra y muestra "Saved. No changes." cuando no hubo commit.
- `scripts/format-frontmatter.mjs` con `--check` y `--write`, más el script `format:frontmatter` en `package.json`.
- `scripts/check-posts.mjs` verifica el formato canónico y falla en `pnpm check`.
- `scripts/new-post.mjs` genera el frontmatter con la misma pieza.
- Migración única de los 15 posts de `src/content/posts/{en,es}`.
- Tests de contrato en `tests/frontmatter.spec.ts`.
- Docs: ejemplo YAML de `README.md`, convenciones de `specs/01-editor-posts-markdown.md:113-114`, comentario de `tests/posts.ts:73-75` y fixtures de `tests/admin.spec.ts`.

**Out of scope (para futuras specs):**

- La UI de chips para editar tags (SPEC 11).
- Un bot o workflow de GitHub que normalice en cada push.
- Frontmatter TOML (`+++`).
- Convertir `updated` en un campo editable a mano.
- Cambiar los mensajes de commit `cms: …`.
- Cambiar el schema de `src/content.config.ts` o añadir campos nuevos.
- Límites de longitud o cantidad de tags.
- Otros formatos de frontmatter en `public/covers` o `src/data/projects.ts`.

## Data model

### Pieza compartida

```js
// src/lib/frontmatter-format.js
export const FRONTMATTER_FIELDS = [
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

// La misma configuración que usa el parser de frontmatter de Astro
// (@astrojs/internal-helpers/dist/yaml.js).
export const CANONICAL_YAML_OPTIONS = {
  schema: "core",
  customTags: ["timestamp"],
  merge: true,
};

export function parseFrontmatterSource(source) {
  /* → { data, body } */
}
export function serializePostSource(frontmatter, body, extras = {}) {
  /* → string con fence */
}
```

`src/lib/frontmatter-format.d.ts` declara las firmas para TypeScript. La pieza no importa nada del repo: solo `yaml`.

### YAML canónico

```yaml
---
title: Cómo desplegar Pages CMS self-hosted gratis con Vercel, Neon y GitHub
description: Guía paso a paso para levantar tu propia instancia de Pages CMS
  conectada a Postgres en Neon y Vercel, esquivando los errores típicos de
  permisos en GitHub Apps.
date: 2026-11-26
updated: 2026-11-27
lang: es
category: guides
tags:
  - devops
  - github-apps
featured: false
draft: false
---
```

### Reglas de quoting (verificadas con `yaml` 2.9 en este repo)

| Valor        | Se escribe     | Motivo                                        |
| ------------ | -------------- | --------------------------------------------- |
| `2026-11-26` | `"2026-11-26"` | Astro lo resolvería como `Date` (`timestamp`) |
| `2026`       | `"2026"`       | Número                                        |
| `true`       | `"true"`       | Booleano                                      |
| `no`, `yes`  | `no`, `yes`    | Strings en YAML 1.2 core, igual que en Astro  |
| `on`, `off`  | `on`, `off`    | Strings en YAML 1.2 core                      |
| `12:30`      | `12:30`        | No es un timestamp sin fecha                  |
| `devops`     | `devops`       | String inequívoco                             |

No hace falta ningún predicado propio: pasarle al writer la misma configuración del parser de Astro hace que la librería cierre con comillas exactamente los valores ambiguos.

### Tipos que cambian

```ts
// src/lib/github-content.ts
export type PostFile = {
  lang: PostLanguage;
  slug: string;
  path: string;
  sha: string;
  frontmatter: PostFrontmatter;
  body: string;
  unknownFrontmatter: Record<string, unknown>; // claves fuera del schema, en orden de lectura
};

export type SavePostInput = {
  lang: PostLanguage;
  slug: string;
  sha: string;
  frontmatter: PostFrontmatter;
  body: string;
  unknownFrontmatter?: Record<string, unknown>;
};

export type SavePostResult = {
  sha: string;
  commitSha: string | null; // null cuando no hubo commit
  changed: boolean;
  frontmatter: PostFrontmatter;
};
```

```ts
// src/lib/frontmatter.ts
export function normalizeTag(value: string): string; // trim + NFC
export function parseTags(value: unknown): string[] | undefined;
export function serializePost(
  frontmatter: PostFrontmatter,
  body: string,
  extras?: Record<string, unknown>,
): string;
```

### Convenciones

- Orden de campos: el de `FRONTMATTER_FIELDS`; `updated` se omite si está vacío.
- Las claves extra van después de las conocidas, en el orden en que aparecieron al leer.
- `tags` siempre se escribe: `tags: []` cuando no hay etiquetas.
- El cuerpo se normaliza a saltos `\n`, sin líneas en blanco iniciales, sin espacios finales y con un `\n` final.
- Un post canónico se reproduce a sí mismo: `serialize(parse(x)) === x`.
- La comparación de "sin cambios" usa la misma normalización que la escritura; nunca compara el texto crudo del body.

## Implementation plan

1. Crear `src/lib/frontmatter-format.js` y `src/lib/frontmatter-format.d.ts`. Verificar con `node -e` que `serializePostSource(parseFrontmatterSource(f).data, body)` reproduce `src/content/posts/en/pages-cms-para-editar-posts-astro.md` byte a byte.
2. En `src/lib/frontmatter.ts`, delegar `parsePostSource()` en `parseFrontmatterSource()` y `serializePost()` en `serializePostSource()`; borrar las opciones `lineWidth` y `defaultStringType`; añadir `normalizeTag()`. Verificar `pnpm check` y guardar un post desde `/admin/` en local: el diff solo debe tocar las líneas que cambiaron.
3. Añadir `tests/frontmatter.spec.ts` con fixtures de Pages CMS, de `/admin/` legacy, sin tags, con tag `2026-11-26` y con una clave extra. Cubrir idempotencia y `parse` de listas en bloque e inline. Ejecutar `pnpm test:e2e tests/frontmatter.spec.ts`.
4. Crear `scripts/format-frontmatter.mjs` con `--check` (sale 1 y lista archivos) y `--write`; añadir `"format:frontmatter": "node scripts/format-frontmatter.mjs"` a `package.json`. Verificar `pnpm format:frontmatter --check` sobre una copia de dos posts.
5. En `scripts/check-posts.mjs`, ejecutar la comprobación canónica después de las validaciones actuales e informar el primer archivo no canónico con la instrucción `pnpm format:frontmatter --write`. Verificar `pnpm check` en verde tras el paso 10.
6. En `scripts/new-post.mjs`, reemplazar la plantilla literal por `serializePostSource()`. Verificar con `pnpm new-post spec10-check --date 2026-11-30`, `pnpm check:posts` y borrar el par generado.
7. Propagar las claves extra: `getPost()` devuelve `unknownFrontmatter`, `PostEditor.vue` lo guarda en un `ref` y lo incluye en `savePost()`, `createPost()` pasa `{}`. Verificar con un post de prueba que tenga `serie: x`.
8. Cambiar `savePost()` para leer el archivo actual antes de escribir: si `serializePostSource(frontmatter, body, extras)` sin `updated` coincide con el actual, devolver `changed: false`, el `sha` actual y `commitSha: null` sin PUT. Si difiere, escribir con `updated: today()` usando el `sha` del cliente, para conservar el 409 de conflicto.
9. En `PostEditor.vue`, mostrar "Saved. No changes." cuando `changed` es `false` y emitir `commitSha` vacío; `AdminApp.trackDeploy("")` ya lo ignora. Añadir el caso a `tests/admin.spec.ts`: guardar sin cambios no produce PUT.
10. Ejecutar `pnpm format:frontmatter --write` sobre `src/content/posts/{en,es}` en un único commit. Revisar que el diff solo sea de comillas, plegado, `tags: []` y claves extra, y que ningún post cambie de significado.
11. Actualizar `README.md:110-121`, las convenciones de `specs/01-editor-posts-markdown.md:113-114`, el comentario de `tests/posts.ts:73-75` y los fixtures de `tests/admin.spec.ts`. Verificar `pnpm format:check`, `pnpm check`, `pnpm build` y `pnpm test`.

## Acceptance criteria

- [ ] `serializePostSource(parseFrontmatterSource(x).data, body)` reproduce byte a byte `src/content/posts/en/pages-cms-para-editar-posts-astro.md` antes de la migración.
- [ ] Un post escrito por Pages CMS guardado desde `/admin/` sin cambios devuelve `changed: false`, no hace `PUT` y no mueve `updated`.
- [ ] Un post con `date: 2026-11-26` sin comillas pasa `pnpm build` y Astro lo entrega a `z.coerce.date()`.
- [ ] Un tag con forma de fecha (`2026-11-26`) se escribe entre comillas; `no`, `yes`, `on`, `off` y `12:30` se escriben sin comillas.
- [ ] Un frontmatter con la clave `serie: x` la conserva después de guardar desde `/admin/` y la deja al final del bloque.
- [ ] `pnpm format:frontmatter --check` sale 0 sobre `src/content/posts` después de la migración y sale 1 si se vuelve a poner `tags: ["X"]` inline en un post.
- [ ] `pnpm check` falla con el mensaje de `format:frontmatter --write` cuando un post no es canónico.
- [ ] `pnpm new-post` genera un par `en`/`es` que pasa `pnpm format:frontmatter --check`.
- [ ] Un post sin tags contiene `tags: []`; el guard acepta tanto `tags: []` como la clave ausente.
- [ ] `tests/frontmatter.spec.ts` cubre Pages CMS, admin legacy, vacío, fecha-como-tag, claves extra e idempotencia.
- [ ] `pnpm format:check`, `pnpm check`, `pnpm build` y `pnpm test` pasan.

## Decisions

- **Sí:** adoptar el formato de Pages CMS (scalars planos, plegado a 80, comillas solo cuando hacen falta). Es el formato mayoritario del repo y el que produce un editor que no controlamos; elimina los diffs cruzados.
- **Sí:** pasar al writer `schema: "core"`, `customTags: ["timestamp"]`, `merge: true`. Es exactamente la configuración del parser de Astro, así que el quoting es correcto por construcción y no hay regex que mantener.
- **No:** mantener `QUOTE_DOUBLE`. La convención "fechas como string" ya la cubre `z.coerce.date()` en `src/content.config.ts:12`.
- **Sí:** pieza compartida en `src/lib/frontmatter-format.js` con `.d.ts`. Node no resuelve los imports sin extensión del TS del repo, y duplicar el serializer en los scripts volvería a crear dos implementaciones.
- **Sí:** escribir `tags: []` cuando está vacío y aceptar la clave ausente en el guard. Pages CMS no garantiza emitir la clave; exigirla rompería CI sin que nadie haya editado nada.
- **Sí:** no escribir commit cuando el contenido no cambió. `updated` deja de ser churn y el `lastmod` del sitemap solo cambia con una revisión real.
- **Sí:** preservar las claves desconocidas. Perder datos de otro editor es peor que arrastrar un campo que el schema ignora.
- **Sí:** conservar el `sha` del cliente para el `PUT`. El `GET` previo solo decide si hay cambios; el 409 sigue protegiendo contra escrituras obsoletas.
- **No:** dedupe o normalización de mayúsculas en el codec. Es decisión de la UI (SPEC 11); el codec escribe lo que recibe.
- **No:** bot que normalice en `push`. Un commit automático sobre commits ajenos añade ruido y riesgo de bucles; el guard local y de CI basta.

## Risks

| Risk                                                          | Mitigation                                                                                                  |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| El `GET` extra de `savePost()` añade latencia                 | Es una lectura de un archivo pequeño; a cambio evita un `PUT`, un commit y un deploy cuando no hay cambios. |
| Un tag con forma de fecha rompe `z.array(z.string())`         | El writer cita ese valor porque comparte configuración con el parser; hay fixture y criterio de aceptación. |
| Comparar el body sin normalizar produce falsos "sin cambios"  | La comparación usa `serializePostSource()`, la misma función que escribe.                                   |
| La migración toca los 15 posts en un diff grande              | Commit único y revisión de que solo cambian comillas, plegado, `tags: []` y claves extra.                   |
| `frontmatter-format.js` sin tipos se desincroniza del `.d.ts` | `tests/frontmatter.spec.ts` importa la pieza por su declaración y ejercita la API completa.                 |
| `describe` plegado afecta a `scripts/check-posts.mjs`         | Ese script solo lee `lang` y `draft`, que son valores de una línea; el resto va por el parser YAML.         |
| Pages CMS omite `tags` en posts nuevos                        | El guard acepta la omisión; la migración deja `tags: []` donde ya existe la clave.                          |
| Un post con claves extra y otro editor                        | Las claves se conservan y se reordenan al final; el diff es de una línea, no una pérdida.                   |
| `yaml` cambia el plegado por defecto en una versión futura    | `tests/frontmatter.spec.ts` fija el resultado esperado con fixtures.                                        |

## What is **not** in this spec

- Chips o cualquier cambio visual del campo Tags (SPEC 11).
- Un workflow que normalice posts en cada push.
- Editar `updated` a mano.
- Frontmatter TOML.
- Nuevos campos en el schema de contenido.
- Límites de longitud o cantidad de tags.
- Cambiar los mensajes de commit.

Cada uno de esos puntos, si se implementa, va en su propia spec.
