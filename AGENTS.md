## Development

When starting the dev server, use background mode:

```
astro dev --background
```

Manage the background server with `astro dev stop`, `astro dev status`, and `astro dev logs`.

## Testing

- Unit and pure logic tests use Vitest: `pnpm test:unit` (or `pnpm test:unit:watch`). Name files `*.test.ts` under `tests/unit/`.
- E2E tests use Playwright: run them strictly via CLI (`pnpm exec playwright test <archivo.spec.ts>`) rather than opening interactive browser tools. Playwright only picks up `*.spec.ts`.
- Because `playwright.config.ts` serves the built output via `astro preview`, run `pnpm build` first if you modified pages or components, and stop any unused `astro dev --background` process to save RAM.
- Inspect the UI using accessibility/text snapshots or targeted `data-testid` / role locators. Do NOT take screenshots or dump full `<body>` HTML unless explicitly asked to debug CSS or layout.
- Run mobile tests (`TEST_MOBILE=1 pnpm exec playwright test`) only when working on responsive layouts.

## Documentation

Full documentation: https://docs.astro.build

Consult these guides before working on related tasks:

- [Adding pages, dynamic routes, or middleware](https://docs.astro.build/en/guides/routing/)
- [Working with Astro components](https://docs.astro.build/en/basics/astro-components/)
- [Using React, Vue, Svelte, or other framework components](https://docs.astro.build/en/guides/framework-components/)
- [Adding or managing content](https://docs.astro.build/en/guides/content-collections/)
- [Adding styles or using Tailwind](https://docs.astro.build/en/guides/styling/)
- [Supporting multiple languages](https://docs.astro.build/en/guides/internationalization/)
