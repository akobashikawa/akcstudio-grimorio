# SPEC 19 — Referencia de iconos en los formularios de proyecto

> **Status:** Implemented
> **Kind:** Feature
> **Refactor:** —
> **Depends on:** SPEC 17
> **Date:** 2026-12-04
> **Objective:** Añadir al campo Icon de los formularios de creación y edición de proyectos un texto de ayuda con enlaces a los catálogos de Iconify de Lucide y Simple Icons.

## Por qué existe esta spec

SPEC 17 dejó `icon` como texto libre y sin validación. Hoy el formulario muestra `icon-[lucide--package]` como placeholder, pero no dice de dónde salen los nombres ni qué colecciones están instaladas. El usuario debe recordar la sintaxis y la URL.

Solo `@iconify-json/lucide` y `@iconify-json/simple-icons` están instalados (`package.json:63-64`). Una clase de otra colección no genera CSS y el icono aparece vacío. La ayuda debe vivir junto al campo, no solo en el README.

## Scope

**In:**

- `src/components/admin/ProjectIconField.vue`: campo Icon compartido con label, input, ayuda y error.
- Enlaces en pestaña nueva a `https://icon-sets.iconify.design/lucide/` y `https://icon-sets.iconify.design/simple-icons/`.
- Texto de ayuda en inglés: `Browse Lucide or Simple Icons. Use icon-[lucide--name] or icon-[simple-icons--name].`
- Sustitución del bloque Icon en `ProjectCreator.vue` y `ProjectEditor.vue`.
- Dos comprobaciones E2E en `tests/admin-projects.spec.ts`, una por formulario.
- Nota en la sección de proyectos de `README.md` sobre las dos colecciones y la sintaxis.

**Out of scope (para futuras specs):**

- Validar el prefijo o el nombre del icono contra el catálogo.
- Previsualizar el icono mientras se escribe.
- Selector o buscador interno de iconos.
- Instalar nuevas colecciones de Iconify.
- Cambiar `ProjectFrontmatter.icon`, la serialización o el schema de contenido.
- Cambios en páginas públicas, `.pages.yml` o Pages CMS.
- Tests axe de `/admin/`.

## Data model

Esta spec no introduce estructuras de datos nuevas. Reutiliza `icon?: string` de `ProjectFrontmatter` (SPEC 17) y mantiene la validación actual: texto opcional, `trim()`, cadena vacía equivale a ausente.

El componente compartido expone este contrato:

```ts
// src/components/admin/ProjectIconField.vue
defineProps<{
  id: string;
  modelValue: string;
  invalid?: boolean;
  error?: string;
}>();

defineEmits<{
  "update:modelValue": [value: string];
}>();
```

Las dos URLs del catálogo son literales dentro del componente. No se añaden constantes a `src/data/project-options.ts` ni cambios a `src/lib/project-frontmatter.ts`.

## Implementation plan

1. **Slice** — **Consumer:** `/admin/?view=project-new`.
   **Check:** `tests/admin-projects.spec.ts › new project icon field links to the Iconify catalogs`.
   **Red:** el test abre **New project** y busca los enlaces Lucide y Simple Icons; hoy el formulario no los tiene, así que la aserción falla.
   **Implement:** crear `ProjectIconField.vue` con label `for`, input, ayuda con los dos enlaces y el error; usarlo en `ProjectCreator.vue` con `id="admin-creator-icon"` y `v-model="form.icon"`.

2. **Slice** — **Consumer:** `/admin/?view=project&lang=en&slug=akcstudio-grimorio`.
   **Check:** `tests/admin-projects.spec.ts › project editor icon field links to the Iconify catalogs`.
   **Red:** el editor sigue renderizando el input Icon sin ayuda ni enlaces, así que la aserción falla.
   **Implement:** usar `ProjectIconField` en `ProjectEditor.vue` con `id="admin-project-icon"` y `v-model="form.icon"`; actualizar la sección de proyectos de `README.md`.

No hay pasos **Tidy**: el primer slice ya introduce el componente compartido y no queda duplicación del bloque Icon en el código tocado.

## Acceptance criteria

- [ ] `/admin/?view=project-new` muestra el campo Icon con los enlaces **Lucide** y **Simple Icons**.
- [ ] `/admin/?view=project&lang=en&slug=akcstudio-grimorio` muestra el mismo campo y los mismos enlaces.
- [ ] Los dos enlaces abren en pestaña nueva con `target="_blank"` y `rel="noreferrer"`.
- [ ] La ayuda muestra las dos sintaxis: `icon-[lucide--name]` e `icon-[simple-icons--name]`.
- [ ] `getByLabel("Icon")` resuelve el input de texto en ambos formularios.
- [ ] Escribir un icono y guardar sigue escribiendo `icon:` en el Markdown.
- [ ] Un `icon` inválido sigue mostrando el error inline de `errors.icon`.
- [ ] Hacer clic en un enlace del catálogo no enfoca el input.
- [ ] El texto de ayuda no provoca scroll horizontal en la columna de 3 campos.
- [ ] `pnpm check`, `pnpm test:unit`, `pnpm build` y `pnpm exec playwright test tests/admin-projects.spec.ts` pasan.
- [ ] `README.md` menciona las dos colecciones instaladas y la sintaxis `icon-[...]`.
- [ ] No cambian las páginas públicas, el schema, `.pages.yml`, la validación ni la serialización.

## Decisions

- **Sí:** enlazar a las vistas de Iconify y no a las webs oficiales. Muestran el nombre exacto que se copia al frontmatter y solo cubren las colecciones instaladas.
- **Sí:** un componente `ProjectIconField.vue`. Mantiene idénticos los enlaces, el texto, los ids y el manejo del error en los dos formularios.
- **Sí:** label con `for` y ayuda fuera del label. Un enlace dentro de un label activaría el input al hacer clic.
- **Sí:** ids distintos (`admin-creator-icon`, `admin-project-icon`). Los formularios no se renderizan a la vez, pero el id explícito deja inequívoca la asociación con el label.
- **Sí:** mantener `icon` como texto libre. SPEC 17 decide a propósito no validar el formato para no bloquear valores existentes.
- **Sí:** texto de ayuda en inglés. El resto del admin está en inglés y la spec no introduce i18n nueva.
- **No:** vista previa en vivo. Tailwind no genera CSS para una clase arbitraria creada en runtime; haría falta la API de Iconify o SVG inline, y eso merece su propia spec.
- **No:** selector interno de iconos. Requiere empaquetar el índice de las dos colecciones y una UI de búsqueda; queda para otra spec.
- **No:** instalar más colecciones. Lucide y Simple Icons cubren iconos genéricos y de marcas.
- **No:** validar el icono al guardar. El campo sigue siendo libre, igual que en Pages CMS y en el Markdown manual.

## Risks

| Risk                                                                       | Mitigation                                                                                                                                |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Los estilos scoped del hijo no heredan las reglas `.admin-field` del padre | El componente define sus propios estilos de campo, input, ayuda y error con los mismos tokens; `getByLabel("Icon")` verifica el contrato. |
| `icon-[simple-icons--name]` desborda la columna de 3 campos                | `overflow-wrap: anywhere` en la ayuda y revisión a 375 px del formulario.                                                                 |
| Un enlace dentro del label enfoca el input                                 | El label usa `for` y los enlaces viven en un `<small>` hermano.                                                                           |
| El id del input colisiona entre formularios                                | Cada formulario pasa un id distinto.                                                                                                      |
| El test E2E depende de URLs externas                                       | Solo comprueba los atributos `href`; no navega a los catálogos.                                                                           |

## What is **not** in this spec

- Validar iconos contra el catálogo o contra las colecciones instaladas.
- Previsualización del icono o selector visual.
- Nuevas colecciones de Iconify.
- Cambios en posts, tags, páginas públicas o el schema de contenido.
- Tests de accesibilidad axe para `/admin/`.

Cada uno de esos puntos, si se implementa, va en su propia spec.
