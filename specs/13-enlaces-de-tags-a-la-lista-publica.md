# SPEC 13 — Enlaces de tags a la lista pública

> **Status:** Implemented
> **Kind:** Feature
> **Refactor:** —
> **Depends on:** SPEC 11, SPEC 12
> **Date:** 2026-12-03
> **Objective:** Convertir los recuentos `English` y `Spanish` de cada tag de la vista `Tags` de `/admin/` en enlaces a la lista pública filtrada por ese tag en cada idioma.

## Por qué existe esta spec

La lista pública de posts ya sabe leer `?tag=` y filtrar por tag: `src/components/posts/PostFeed.vue` carga el valor en `readUrl()`, lo aplica en `filtered`, muestra el filtro activo y tiene estado vacío y paginación. `tests/blog.spec.ts` ya cubre el caso inglés `/posts/?tag=Markdown`.

Lo que falta es el punto de entrada desde el catálogo del admin. Hoy `TagAdmin.vue` muestra el nombre del tag y los recuentos como texto plano, así que para ver sus posts hay que copiar el tag a mano y construir la URL. SPEC 12 dejó esto fuera de alcance a propósito. Esta spec añade solo los enlaces, sin cambiar el filtro público.

Como el catálogo ya separa los recuentos por idioma, cada uno enlaza a su propia lista: `English` a `/posts/?tag=…` y `Spanish` a `/es/posts/?tag=…`. Así no hay que elegir un idioma por defecto ni añadir una segunda fila de enlaces.

## Scope

**In:**

- Enlace en la celda `English` de cada fila de `TagAdmin.vue` a `/posts/?tag=<tag codificado>`.
- Enlace en la celda `Spanish` de cada fila a `/es/posts/?tag=<tag codificado>`.
- Codificación con `encodeURIComponent` para tags con espacios, comas o acentos.
- Solo se enlaza un recuento cuando es mayor que 0; un `0` sigue siendo texto plano para no llevar a una lista vacía.
- Nombre accesible por enlace, por ejemplo `View English posts tagged Astro` y `View Spanish posts tagged Astro`.
- Estilo de los enlaces coherente con el admin y con las variables de tema existentes.
- Tests en `tests/admin.spec.ts` para los `href`, los nombres accesibles, la codificación y el `0` sin enlace.
- Ampliación de `tests/blog.spec.ts` para fijar el filtro español `/es/posts/?tag=…`.
- Una frase en `README.md` que documente los dos enlaces.

**Out of scope (para futuras specs):**

- Cambiar la lógica de filtrado de `PostFeed.vue` o su URL.
- Enlazar el nombre del tag a un idioma por defecto.
- Una página de tag dedicada (`/tags/devops/`) o metadatos SEO por tag.
- Filtros combinados por varios tags.
- Coincidencia sin distinguir mayúsculas.
- Abrir los enlaces en una pestaña nueva.
- Enlazar tags desde el editor de posts.

## Contrato de UI

```ts
// src/components/admin/TagAdmin.vue
import { localizePath } from "../../i18n";

function tagHref(lang: "en" | "es", tag: string): string {
  return `${localizePath(lang, "/posts/")}?tag=${encodeURIComponent(tag)}`;
}
```

- `localizePath("en", "/posts/")` devuelve `/posts/` y `localizePath("es", "/posts/")` devuelve `/es/posts/`, así que la URL no duplica la lista de idiomas.
- La celda `English` contiene el enlace cuando `usage.en > 0`; si es `0`, muestra el número sin enlace.
- La celda `Spanish` contiene el enlace cuando `usage.es > 0`; si es `0`, muestra el número sin enlace.
- El texto visible del enlace es el recuento (`2`), no el nombre del tag. El `aria-label` explica el destino.
- El nombre del tag sigue siendo el `rowheader` de la tabla y no cambia.
- Un tag con `IA, ética` produce `/posts/?tag=IA%2C%20%C3%A9tica` y `/es/posts/?tag=IA%2C%20%C3%A9tica`.
- Los enlaces se abren en la misma pestaña. Volver atrás devuelve al navegador a `/admin/`.
- Los enlaces usan `color: var(--accent)` y subrayado en `:hover`/`:focus-visible`; no introducen colores fijos nuevos.

## Implementation plan

1. **Slice** — **Consumidor:** recuentos del catálogo de tags de `/admin/`.
   **Check:** `tests/admin.spec.ts › los recuentos enlazan a la lista pública de cada idioma` y `tests/blog.spec.ts › la lista española filtra por tag`.
   **Rojo:** `English` y `Spanish` son texto plano; no hay ningún `link` con nombre `View English posts tagged …` ni `View Spanish posts tagged …`.
   **Implementar:** `tagHref()` en `TagAdmin.vue` con `localizePath`; enlaces condicionados a `usage.en > 0` y `usage.es > 0`; `aria-label`s; estilos; tests con un fixture que incluya `IA, ética` en inglés y `0` en español; ampliación del test de blog para `/es/posts/?tag=…`; frase en `README.md`.

No hay paso Tidy: el cambio es una función local de una línea y dos enlaces; extraer un helper compartido para una sola URL sería estructura de módulo (rung 4).

## Acceptance criteria

- [ ] El recuento `English` de un tag usado es un enlace a `/posts/?tag=<tag>`.
- [ ] El recuento `Spanish` de un tag usado es un enlace a `/es/posts/?tag=<tag>`.
- [ ] Un tag como `IA, ética` genera `/posts/?tag=IA%2C%20%C3%A9tica` y `/es/posts/?tag=IA%2C%20%C3%A9tica`.
- [ ] Un recuento `0` se muestra como texto plano, sin enlace.
- [ ] La celda sigue leyendo su número y el `rowheader` conserva el nombre del tag.
- [ ] Los enlaces tienen nombres accesibles `View English posts tagged …` y `View Spanish posts tagged …`.
- [ ] `/posts/?tag=Markdown` y `/es/posts/?tag=<tag>` siguen filtrando la lista pública; los tests de `tests/blog.spec.ts` siguen verdes.
- [ ] Los enlaces son alcanzables con teclado y tienen foco visible.
- [ ] La tabla sigue scrolleando dentro de su contenedor a 375 px sin scroll horizontal de página.
- [ ] Los enlaces se leen en tema claro y oscuro usando las variables del admin.
- [ ] `README.md` documenta los dos enlaces.
- [ ] `pnpm format:check`, `pnpm check`, `pnpm build` y `pnpm test` pasan.

## Decisions

- **Sí:** enlazar los recuentos, no el nombre del tag. Da un destino inequívoco por idioma y reutiliza las columnas que ya existen.
- **Sí:** solo enlazar recuentos mayores que 0. Un enlace a una lista vacía es un callejón sin salida.
- **Sí:** `localizePath` para construir `/posts/` y `/es/posts/`. Evita repetir la regla de idiomas en el admin.
- **Sí:** `encodeURIComponent`. Evita URLs rotas con comas, espacios, acentos o `&`.
- **Sí:** misma pestaña. Es una navegación normal y el botón atrás vuelve al admin.
- **Sí:** el texto visible es el número y el `aria-label` describe el destino. La tabla sigue siendo compacta.
- **No:** enlazar el nombre del tag a un idioma por defecto. Obligaría a elegir y a explicar la elección.
- **No:** página pública de tag. El filtro por query es suficiente y no añade rutas ni SEO nuevo.

## Risks

| Risk                                                      | Mitigation                                                                                         |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Un tag con `&`, `#`, comas o acentos rompe la URL         | `encodeURIComponent` y un test con `IA, ética`.                                                    |
| Un enlace a un idioma sin posts muestra una lista vacía   | Solo se enlaza cuando el recuento es mayor que 0; el `0` queda como texto.                         |
| Cambiar la celda rompe el test de recuentos del catálogo  | El texto visible sigue siendo el número; el test de recuentos no cambia.                           |
| El enlace dentro de la celda cambia el nombre accesible   | El `aria-label` describe el destino y el `rowheader` conserva el tag.                              |
| El usuario pierde el estado del admin al abrir la lista   | Es una navegación normal; atrás vuelve a `/admin/` y el catálogo se recarga.                       |
| El filtro público cambia y los enlaces dejan de funcionar | `tests/blog.spec.ts` fija `?tag=` en inglés y español; la spec no toca esa lógica.                 |
| La tabla se desborda en móvil                             | Los enlaces son texto dentro de celdas existentes; el contenedor con `overflow-x: auto` no cambia. |

## What is **not** in this spec

- Cambiar el filtro público, su URL o su estado vacío.
- Enlazar el nombre del tag a un idioma por defecto.
- Páginas de tag, canonical, sitemap o RSS por tag.
- Varios tags a la vez o coincidencia sin mayúsculas.
- Abrir enlaces en pestañas nuevas.
- Enlazar tags desde el editor de posts.

Cada uno de esos puntos, si se implementa, va en su propia spec.
