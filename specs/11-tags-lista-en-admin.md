# SPEC 11 — Tags como lista en el editor de `/admin/`

> **Status:** Implemented
> **Depends on:** SPEC 03, SPEC 10
> **Date:** 2026-11-30
> **Objective:** Reemplazar el input de tags separado por comas por una lista de chips que mantiene `string[]` de punta a punta.

## Por qué existe esta spec

`/admin/` guarda los tags con un round-trip que pierde información: `PostEditor.fill()` hace `frontmatter.tags.join(", ")` (`src/components/admin/PostEditor.vue:78`), `save()` vuelve a partir con `parseTags()` (`:144`) y `PostCreator` hace lo mismo con el prefill (`src/components/admin/PostCreator.vue:54`).

Eso tiene dos consecuencias:

- Un tag con coma, que Pages CMS permite y el schema acepta (`z.array(z.string())`), se convierte en dos tags al guardar desde `/admin/`. Es una pérdida de datos silenciosa.
- El modelo del formulario (`string`) no coincide con el del post (`string[]`), así que cada componente repite la conversión y la validación tiene un mensaje propio ("Tags must be comma-separated text values") que no existe en el resto del sistema.

SPEC 10 dejó el codec canónico y la normalización (`normalizeTag`). Esta spec cambia solo el modelo de edición: la UI pasa a manejar la misma lista que el frontmatter y que Pages CMS.

## Scope

**In:**

- Nuevo `src/components/admin/TagListInput.vue` con `v-model` de `string[]`.
- `PostEditor.vue` y `PostCreator.vue` pasan `form.tags` de `string` a `string[]`; `fill()`, el prefill y `save()` dejan de usar `join(", ")`.
- El texto pendiente del input se añade antes de validar al guardar.
- Estilos de chip en el bloque scoped del componente nuevo, coherentes con `.admin-field` y el tema oscuro.
- Tests E2E en `tests/admin.spec.ts` y una línea en `README.md`.
- Revisión del paso de `prefill.tags` en `AdminApp.vue` para confirmar que sigue siendo `string[]`.

**Out of scope (para futuras specs):**

- Autocompletar con tags ya usados en el repo.
- Reordenar chips arrastrando o con botones.
- Límite de cantidad de tags o de longitud por tag.
- Deduplicar sin distinguir mayúsculas.
- Cambiar el formato del YAML o el guard de CI (SPEC 10).
- Cambiar `.pages.yml` o el comportamiento de Pages CMS.
- Sugerencias, sinónimos o renombrado global de un tag.

## Data model

Contrato del componente:

```ts
// src/components/admin/TagListInput.vue
const props = defineProps<{
  modelValue: string[];
  id: string;
  invalid?: boolean;
}>();
const emit = defineEmits<{ "update:modelValue": [tags: string[]] }>();
```

Contrato de DOM:

```html
<div class="admin-field">
  <label class="admin-field-label" for="admin-editor-tags">Tags</label>
  <div class="chip-input" :class="{ invalid }">
    <ul class="chip-list" aria-describedby="admin-editor-tags-help">
      <li class="chip">
        <span>Astro</span>
        <button type="button" aria-label="Remove tag Astro">×</button>
      </li>
    </ul>
    <input id="admin-editor-tags" aria-describedby="admin-editor-tags-help" />
  </div>
  <small id="admin-editor-tags-help" class="admin-field-help">
    Enter to add. Commas stay inside the tag.
  </small>
</div>
```

Comportamiento:

| Acción                                 | Resultado                                                                                 |
| -------------------------------------- | ----------------------------------------------------------------------------------------- |
| `Enter` en el input                    | Añade `normalizeTag(texto)` y limpia el input; `preventDefault()` para no enviar el form. |
| Coma                                   | Carácter literal del tag; nunca separa.                                                   |
| Tag vacío o solo espacios              | Se ignora.                                                                                |
| Tag igual a uno existente (trim + NFC) | Se ignora y el texto queda en el input para que se vea qué pasó.                          |
| `×` de un chip                         | Quita ese chip.                                                                           |
| `Backspace` con el input vacío         | Quita el último chip.                                                                     |
| Pérdida de foco (`blur`)               | No añade ni quita nada; solo `Enter` o el botón añaden.                                   |
| Guardar con texto pendiente            | El texto pendiente se añade antes de validar.                                             |
| Guardar con la lista vacía             | Escribe `tags: []` (SPEC 10).                                                             |

Reglas:

- Un tag es cualquier texto no vacío tras `trim` y NFC; las comas se conservan.
- No se compara sin distinguir mayúsculas: `Astro` y `astro` son tags distintos, como en Pages CMS.
- La validación de un tag es la de `parseTags()` de SPEC 10; no hay reglas nuevas.
- El `<input>` real vive en `TagListInput`, no dentro del `<label>`, para que pulsar `×` no enfoque el input.

## Implementation plan

1. Crear `src/components/admin/TagListInput.vue` con el contrato anterior: `Enter` con `preventDefault()`, coma literal, `×`, `Backspace`, dedupe exacto y el pendiente integrado en `modelValue` al emitir. Verificar en `/admin/?new=1` antes de tocar los formularios.
2. Añadir los estilos scoped: chip con tokens existentes, `:focus-visible`, tema oscuro, `overflow-wrap: anywhere` y ancho máximo 100 % para tags largos. Verificar a 375 px y en tema oscuro.
3. En `PostEditor.vue`, cambiar `tags: ""` por `tags: []`, `fill()` a `form.tags = [...frontmatter.tags]`, `save()` a `[...form.tags]`, y sustituir el `<label class="admin-field">` del campo por `div.admin-field` + `label.admin-field-label` + `<TagListInput id="admin-editor-tags" v-model="form.tags" />`. Verificar carga y guardado de un post existente.
4. En `PostCreator.vue`, hacer lo mismo con el prefill (`props.prefill?.tags ?? []`), quitar `join(", ")`, validar con `parseTags(form.tags)` y eliminar el mensaje "Tags must be comma-separated text values". Verificar una creación completa.
5. Revisar `AdminApp.vue:441` y `:457`: el prefill ya entrega `string[]`; eliminar cualquier conversión intermedia que aparezca y confirmar que el atajo desde el 404 conserva los tags exactos.
6. Añadir a `tests/admin.spec.ts`: añadir "IA, ética" con `Enter` crea un único chip y no dispara el submit; "Astro" repetido deja un chip; `×` y `Backspace` quitan; el `PUT` contiene `tags:\n  - "IA, ética"`; el prefill desde `en/welcome` conserva los tags; la lista vacía escribe `tags: []`.
7. Ajustar `tests/admin.spec.ts:277` (`getByLabel("Tags")`) para leer el nuevo DOM y verificar el nombre accesible del input y de los botones `Remove tag …`. No hay axe sobre `/admin/` hoy, así que la accesibilidad se comprueba con roles y nombres.
8. Añadir una línea en `README.md` sobre cómo se editan los tags en `/admin/` y verificar `pnpm format:check`, `pnpm check`, `pnpm build` y `pnpm test`.

## Acceptance criteria

- [ ] Escribir `IA, ética` y pulsar `Enter` crea un único chip y no envía el formulario.
- [ ] Escribir `Astro` dos veces deja un solo chip y el segundo texto no se pierde del input.
- [ ] `×` quita el chip correspondiente y `Backspace` con el input vacío quita el último.
- [ ] El `PUT` de un post con esos tags contiene `tags:`, `- "IA, ética"` y `- Astro` en el orden de los chips.
- [ ] Guardar con la lista vacía escribe `tags: []`.
- [ ] El prefill de traducción desde `/admin/?new=1&lang=es&fromLang=en&fromSlug=welcome` conserva los tags exactos, incluidas las comas.
- [ ] `getByLabel("Tags")` sigue funcionando y cada botón de quitar tiene nombre accesible `Remove tag <tag>`.
- [ ] Un tag largo no genera scroll horizontal a 375 px ni desborda la tarjeta del formulario.
- [ ] Los chips legibles en tema claro y oscuro, con `:focus-visible` visible en el input y en los botones.
- [ ] `tests/admin.spec.ts` cubre añadir, duplicado, quitar, coma literal, payload y prefill.
- [ ] `pnpm format:check`, `pnpm check`, `pnpm build` y `pnpm test` pasan.

## Decisions

- **Sí:** chips con `v-model` de `string[]`. Es el mismo modelo que el frontmatter y que Pages CMS; elimina el round-trip con pérdida.
- **Sí:** la coma es literal y `Enter` es el separador. Permitir comas dentro de un tag y usarlas como separador es contradictorio; `Enter` es el gesto que Pages CMS ya usa entre ítems.
- **Sí:** añadir el texto pendiente al guardar. Evita perder un tag escrito y no pulsado, sin commits implícitos por `blur`.
- **Sí:** dedupe exacto (trim + NFC, mayúsculas intactas). Coincide con la lectura de Pages CMS y no reescribe la intención de otro editor.
- **Sí:** `div.admin-field` + `label for` en lugar de envolver el componente en `<label>`. Con el chip input, un `<label>` contenedor haría que pulsar `×` enfoque el input.
- **Sí:** normalizar en el componente con `normalizeTag()` de SPEC 10. Una sola definición de "tag limpio" en todo el sistema.
- **Sí:** mantener `aria-label="Tags"` en el input real. Conserva `getByLabel` y la continuidad de los tests existentes.
- **No:** autocompletar con tags existentes. Requiere cargar el índice completo en el formulario; merece su propia spec.
- **No:** reordenar chips. Cambia el orden escrito en el YAML y añade churn sin un caso de uso claro.
- **No:** límites de cantidad o longitud. Pages CMS no los impone y el schema tampoco; añadirlos rompería posts válidos.

## Risks

| Risk                                                   | Mitigation                                                                                                       |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| `Enter` en el input envía el formulario                | `preventDefault()` en `keydown.enter` y criterio de aceptación explícito.                                        |
| Pegar `a, b` crea un solo tag                          | Es el comportamiento decidido: la coma es literal. Se documenta en el texto de ayuda.                            |
| El texto pendiente se pierde al guardar sin `Enter`    | Se añade antes de validar en `save()` y `submit()`.                                                              |
| Regresión en `getByLabel("Tags")`                      | El input real conserva `aria-label` e `id`; el label apunta a él.                                                |
| Chips largos rompen el layout móvil                    | `overflow-wrap: anywhere`, `max-width: 100%` y verificación a 375 px.                                            |
| Un chip con `×` dentro de un `<label>` enfoca el input | Se usa `div` + `label for`; los botones llevan `type="button"`.                                                  |
| Dedupe con NFC no cubre mayúsculas                     | Decisión explícita: `Astro` y `astro` son distintos, igual que en Pages CMS.                                     |
| Cambio de contrato del formulario rompe la validación  | `parseTags()` de SPEC 10 acepta `string[]` y sigue validando; `pnpm check` y `vue-tsc` detectan los usos viejos. |

## What is **not** in this spec

- Autocompletar o sugerir tags existentes.
- Reordenar chips.
- Límites de cantidad o longitud de tags.
- Deduplicar sin distinguir mayúsculas.
- Cambios en el formato del YAML, `scripts/new-post.mjs` o el guard de CI (SPEC 10).
- Cambios en `.pages.yml` o en la UI de Pages CMS.
- Renombrar un tag en todos los posts.

Cada uno de esos puntos, si se implementa, va en su propia spec.
