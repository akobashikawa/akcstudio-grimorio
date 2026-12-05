# AKC Studio - Grimorio

Blog con Astro y Grimorio.

---

A fast, bilingual blog theme for Astro, built for writing of any kind: guides, notes, essays, or a dev log. English and Spanish out of the box, light/dark themes, full-text search, and social images generated at build time. No client-side framework runs the page: Vue powers only the few interactive islands, everything else ships as static HTML.

**[Live site](https://akcstudio.com)** · built with [Astro](https://astro.build), [Vue](https://vuejs.org) and [Tailwind CSS](https://tailwindcss.com).

> Grimorio ships with example posts, projects, and copy so you can see every feature working. Replace them with your own — see [Make it yours](#make-it-yours).

## Features

- **Bilingual.** English at `/en/`, Spanish at `/es/`, with a language switch that keeps you on the same page. `/` redirects to the default language; change the default or add/drop a language from one config file.
- **Writing-first.** Markdown posts with categories, tags, a monthly archive, and pagination. Pair a post across languages by giving both files the same name.
- **Search.** Client-side full-text search over every post, opened with `Ctrl` / `⌘ + K`.
- **Light and dark.** Theme toggle that respects the system preference and `prefers-reduced-motion`, with no flash on load.
- **Generated images.** Each post gets a 1200×630 social card and a wide hero banner rendered from its title and category at build time — no design work per post. Drop an image in `src/assets/banners/` to override the banner for a specific post.
- **SEO without the busywork.** Per-page canonical URLs, `hreflang`, Open Graph and Twitter tags, JSON-LD structured data, a `sitemap.xml` with real `lastmod` dates, per-language RSS, `robots.txt`, and an `llms.txt` summary for AI crawlers.
- **Fast by default.** Static output, inlined critical CSS, hover prefetching, and self-hosted fonts. A clean build scores 100 across the board in Lighthouse.
- **Tested.** A Vitest suite covers pure logic and a Playwright suite covers navigation, search, theming, i18n, and metadata on both desktop and mobile viewports.

## Tech stack

Astro 7 · Vue 3 (islands only) · Tailwind CSS 4 · TypeScript · Satori + Sharp for image generation · Cloudflare Workers (`@astrojs/cloudflare` + Wrangler) · Vitest + Playwright for tests.

## Quick start

You need **Node.js 24** (22.12 minimum) and **pnpm 10.33**.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open <http://localhost:4321>.

| Command                | What it does                             |
| ---------------------- | ---------------------------------------- |
| `pnpm dev`             | Start the dev server                     |
| `pnpm build`           | Type-check, then build to `dist/client/` |
| `pnpm run deploy`      | Build and deploy to Cloudflare Workers   |
| `pnpm smoke`           | Smoke-test the build or a deployed URL   |
| `pnpm new-post`        | Scaffold a bilingual post draft          |
| `pnpm preview`         | Serve the production build locally       |
| `pnpm check`           | Type-check Astro, Vue, and TypeScript    |
| `pnpm test`            | Run unit tests, build, and browser tests |
| `pnpm test:unit`       | Run the Vitest unit tests                |
| `pnpm test:unit:watch` | Run Vitest in watch mode                 |
| `pnpm test:a11y`       | Run the axe accessibility checks         |
| `pnpm format`          | Format the codebase with Prettier        |
| `pnpm generate-types`  | Regenerate Cloudflare binding types      |

## Project structure

```
.pages.yml           Pages CMS configuration
src/
├─ assets/            Logo/avatar (and optional per-post banner overrides)
├─ components/        Vue islands + Astro layout pieces
├─ content/posts/     Your posts, as es/ and en/ Markdown
├─ content/projects/  Project, product and service hubs (MOCs)
├─ data/              Category and project option helpers
├─ i18n/              UI strings (es.json, en.json), locale and routing config
├─ layouts/           Base and blog layouts
├─ lib/               Image generation, post helpers
├─ pages/             Routes, feeds, sitemap, OG/banner endpoints
└─ styles/global.css  Theme colors and base styles
public/               Favicons, fonts, static SVGs
```

## Content types

The site has two Markdown collections, each with its own schema and publishing flow:

| Type         | Format              | Where                                                  | Publishing flow                                                                                                                             |
| ------------ | ------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| **Posts**    | Markdown collection | `src/content/posts/en/`, `src/content/posts/es/`       | Scaffold with `pnpm new-post`, create from `/admin/` or Pages CMS, edit the frontmatter and body, set `draft: false`, then build and deploy |
| **Projects** | Markdown collection | `src/content/projects/en/`, `src/content/projects/es/` | Create or edit from `/admin/` or Pages CMS, set `kind` (`project`, `product` or `service`), set `draft: false`, then build and deploy       |

Both collections go through Astro's content collections and schema validation. An article can point to one project with the optional `project` slug, and the project page lists the posts that reference it as a Map of Content. Everything else (site name, navigation, UI copy, theme colors) is configuration rather than content; see [Make it yours](#make-it-yours).

## Make it yours

Everything you'll normally touch lives in a handful of files:

| What                          | Where                                                  |
| ----------------------------- | ------------------------------------------------------ |
| Site name, author, nav, links | `src/site.config.json`                                 |
| All interface text            | `src/i18n/es.json`, `src/i18n/en.json`                 |
| Avatar and logo               | `src/assets/akcstudio-logo.png`                        |
| Theme colors                  | `src/styles/global.css` (`:root` and `:root.dark`)     |
| Posts                         | `src/content/posts/es/`, `src/content/posts/en/`       |
| Projects                      | `src/content/projects/es/`, `src/content/projects/en/` |
| Production domain             | `SITE_URL` in `.env` (see `.env.example`)              |

After cloning, delete the example posts in `src/content/posts/` and the favicons in `public/` you want to replace, then set your domain so the canonical URLs, feeds, sitemap, and social images point at the right place.

### Writing a post

Create `src/content/posts/<lang>/<slug>.md`. A post can live in one language only. If you publish both versions, use the **same slug** in `es/` and `en/` so the language switch links them.

Scaffold both files at once (optional):

```sh
pnpm new-post my-post --category guides
```

It creates `en/my-post.md` and `es/my-post.md` as drafts with the same slug. The command also accepts `--date`, `--title`, and `--published`.

```yaml
---
title: My post
description: One or two sentences. Used for SEO and the social card.
date: 2026-09-20
updated: 2026-10-01
lang: en
category: notes
tags:
  - Guides
  - Astro
featured: false
draft: false
project: my-project # optional: links the post to a project page
---
```

`lang` must match the folder (`en` or `es`), `category` is one of `guides`, `notes` or `stories`, and `updated` is optional and only used for the sitemap. `project` is optional too: it must be the slug of a project in the same language, and the project page lists every published post that points at it. This is the canonical frontmatter: plain scalars, block tag lists and no comments; saving a post from either editor rewrites it in this shape and keeps any extra keys at the end.

`pnpm check` (and therefore `pnpm build`) runs `pnpm check:posts`: `lang` must match the folder, a published post without a translation produces a warning, and the frontmatter must be canonical. `pnpm format:frontmatter --write` rewrites every post in place.

The body is standard Markdown: headings, tables, fenced code (with a copy button and syntax highlighting), blockquotes, and images all work.

For diagrams, fence a block named `mermaid` (flowcharts, sequence diagrams, and more — see [Mermaid's docs](https://mermaid.js.org/intro/)):

````md
```mermaid
flowchart LR
  Author -->|writes| Post --> Build --> Site
```
````

The diagram renders in the browser, only on pages that contain one, and it follows the light/dark theme. While it loads you see the plain source; after rendering it stays one click away behind **View diagram source**. Wide diagrams scroll inside their own box: drag them to pan, or focus one and use the arrow keys. A diagram with invalid syntax keeps its code and shows a notice instead of breaking the page. Feeds (`rss.xml`, `llms.txt`) keep the fenced source. Decorative images can still live in `public/` and be referenced with a `<figure class="diagram">`.

### Editing posts with Pages CMS

[Pages CMS](https://pagescms.org) is a free, open-source editor that writes to this repository through a GitHub App. It coexists with `/admin/` and is configured in `.pages.yml`.

1. Open <https://app.pagescms.org> and sign in with GitHub.
2. Install the Pages CMS GitHub App for the account that owns this repository, with access only to this repository.
3. Open the repository and select the branch to edit (`master` for production).
4. Choose **Posts → English** or **Posts → Español**.

Pages CMS can create, edit, rename and delete posts in either language, upload images to `public/covers`, and edit the body with a visual Markdown editor or its source view.

Limitations:

- Each entry is one language. To publish a translation, create the same slug in the other collection.
- Renaming or deleting one side breaks the link with its translation. The language switch falls back to the other language's post listing.
- There is no site preview. Use `pnpm dev` to preview locally.
- `.pages.yml` is edited from GitHub, not from Pages CMS.

Pages CMS commits to the selected branch and triggers the normal deploy workflow. Keep `.pages.yml` in sync with `src/content.config.ts` when the frontmatter schema changes.

### Editing posts from `/admin/`

The site also includes a browser editor at `/admin/`. It is not linked from the public navigation and is marked `noindex`. Use Pages CMS if you need image uploads or a visual editor.

The admin authenticates through a GitHub App and a server session: no GitHub token is stored in the browser, and clearing `localStorage` does not log you out.

1. Register the GitHub App (Settings → Developer settings → GitHub Apps). Name: `akcstudio-grimorio-admin`.
   - **Callback URL**: `https://<domain>/api/auth/callback/` and `http://localhost:4321/api/auth/callback/`. The trailing slash is required: the site uses `trailingSlash: "always"` and GitHub redirects to the registered URL exactly.
   - Permissions: **Contents: Read and write**, **Metadata: Read-only** and **Actions: Read-only** (the admin shows the deploy status of the commits you save).
   - Check **Expire user authorization tokens**; it provides the 8-hour access token and the 6-month refresh token the session renews automatically.
   - Install it on **Only select repositories** → `akcstudio-grimorio`.
   - Under **Where can this GitHub App be installed?**, choose **Only on this account**. This is what restricts the admin to the app owner: GitHub answers any other account with a 404 at `github.com/login/oauth/authorize`, before the callback runs, even when the repository is public. Do not switch it to **Any account** unless you want other GitHub users to authorize the app; repository write permission (`canWrite`) would still block them from editing, but the private app stops the flow earlier.
2. Store the app credentials as Cloudflare secrets: `npx wrangler secret put GITHUB_APP_CLIENT_ID` and `npx wrangler secret put GITHUB_APP_CLIENT_SECRET`.
3. For local development, create a `.dev.vars` file at the root (already gitignored) with the same two variables; `astro dev` reads it through the Cloudflare Vite plugin.
4. Open `/admin/` and press **Connect with GitHub**. The session lives in the Worker (KV binding `SESSION`) behind an `httpOnly` cookie and lasts 90 days; the browser only ever receives an 8-hour access token, kept in memory.

The editor can list English and Spanish posts and projects (including drafts), edit frontmatter and the Markdown body, and show a preview. The preview renders `mermaid` fences the same way the public article does. **New post** creates a single file in the language you choose: enter the title, description, body and metadata, use **Generate from title** if you want the slug derived automatically, and create the post as a draft. The **Project** selector links the post to a project in the same language; projects marked `(draft)` are still selectable, and a reference to a project that no longer exists is kept as `(missing project)` until you clear it. The post list shows that project with a link to its public page and an **Edit** link that opens the project editor. To translate a post, create the same slug in the other language. Every save and creation commits directly to `master` and triggers the normal deploy workflow. In the editor header, the `{lang}/{slug}` path links to the public post (`/en/posts/{slug}/` or `/es/posts/{slug}/`) and opens it in a new tab; drafts keep it as plain text because they have no public page.

Tags are edited as chips: press **Enter** to add the text in the input, use the `×` on a chip to remove it, and **Backspace** in an empty input removes the last one. Commas are part of a tag, not a separator.

**Delete post** removes a post from the trash icon in the list or from the editor. The first click shows the exact file path (`src/content/posts/{lang}/{slug}.md`); the second one commits `cms: delete posts/{lang}/{slug}.md`. Only the file you confirm is deleted — a translation of the same slug in the other language stays untouched, and the content lives on in the Git history if you change your mind. If the post is already gone, the admin reports it instead of failing.

**Tags** in the admin navigation opens a catalog of every tag used by `src/content/posts/{en,es}` (drafts included) with English, Spanish and total counts. **Rename** edits the name in place; **Delete** removes it. Both actions show the exact files they will change before writing, and publish every affected post in one atomic commit (`cms: rename tag Astro to AstroJS` or `cms: delete tag test`) through the Git Data API. Renaming to an existing tag merges the lists and drops only the duplicate of that tag; a post left without tags is written as `tags: []`. Matching is case-sensitive (`Astro` and `astro` are different tags), `updated` is left untouched, and if the branch moves between the preview and the write nothing is published: refresh and try again. The `English` and `Spanish` counts link to the public archive filtered by that tag (`/en/posts/?tag=…` and `/es/posts/?tag=…`); a `0` is not a link. This view does not create standalone tags, add tag pages, or keep an undo history; Git already stores the commit.

If a post exists only in one language and you open its URL under the other language while signed in, the 404 page shows a button to create the missing version. The form opens prefilled with the original title, description, date, category, project, tags, featured flag and body, and always starts as a draft so you can translate it before publishing.

**Log out** destroys the server session and revokes the GitHub authorization as a best-effort. Deleting the site cookies also ends the session.

**Deploy status**: after saving, creating or deleting a post, a banner under the header follows the **Deploy** workflow for that commit: `Deploy queued` → `Deploying… {m:ss}` → `Live · {m:ss}`, with **View run** linking to the run in GitHub Actions. A failed deploy shows `Deploy failed`. When the app lacks the Actions permission, the banner reports `Deploy status unavailable` until you approve the new permissions (Settings → Applications → Authorized GitHub Apps); editing keeps working either way.

Limitations:

- There is no image upload. Reference files that already exist under `public/`.
- Posts and projects cannot be renamed, and the slug is fixed after creation. Use Pages CMS for that.
- Deleting a project does not rewrite the `project` field in posts that reference it.
- The preview is approximate and does not render Astro-specific components or directives, but it does render `mermaid` fences like the public article.
- The interface is English-only.
- The 404 shortcut only appears in browsers where you signed in (a non-secret `grimorio.admin` flag; the session itself is what authorizes anything).
- The browser holds no GitHub credential. If you suspect misuse, revoke the app authorization under Settings → Applications → Authorized GitHub Apps.

The admin still produces ordinary Markdown files, so `pnpm check` validates the frontmatter and `lang` during the deploy build.

If the admin reports **GitHub denied access**, the session is valid but cannot write to the repository. Check that the GitHub App is installed on this repository with **Contents: Read and write** and that your account has write access. If the admin reports that the token was rejected, also check that `master` does not block direct pushes.

> The previous flow used a fine-grained personal access token (`AKC Studio Grimorio admin`) pasted into the browser and stored in `localStorage`. That flow is gone; revoke any token you created for it.

### Editing projects from `/admin/`

The **Projects** tab lists every project, product and service in `src/content/projects/{en,es}`, including drafts. Filter by language, `kind` (`project`, `product` or `service`) and `status` (`idea`, `active`, `paused`, `shipped` or `archived`), or search by title, slug, tech or tag. A published project's path links to `/<lang>/projects/<slug>/`; a draft stays unlinked. Its tags link to the public post archive filtered by tag (`/en/posts/?tag=…` or `/es/posts/?tag=…`). Each row also lists the posts whose `project` matches. A published post's title opens its public page, a draft title stays plain, and every row has an **Edit** link to open that post in the editor.

**New project** creates one Markdown file in the chosen language, always as a draft. The form edits the same fields as the frontmatter: title, description, date, kind, status, template, URL, repository, icon, tech, tags, featured, order and body. The template defaults to `moc` for projects and `landing` for products and services; changing the kind follows that default until you choose a template by hand. **Generate from title** derives the slug. Tech and tags use the same chip editor as post tags.

**Translate** appears on a project that has no counterpart in the other language. It opens the creator prefilled with the original title, description, date, kind, status, template, links, icon, tech, tags, featured flag and body, and uses the same slug so the language switch links both versions.

**Delete project** shows the exact path (`src/content/projects/{lang}/{slug}.md`) before the second click and commits `cms: delete projects/{lang}/{slug}.md`. The translation is untouched. Posts that reference the deleted project keep their `project` field; the project page is gone, so that reference no longer has a destination.

When you are signed in in the same browser, the public project page shows an **Edit** link at the bottom. It opens the project in `/admin/?view=project&lang=…&slug=…`.

### Adding a project, product or service

Create `src/content/projects/<lang>/<slug>.md`. The index is served at `/en/projects/` and `/es/projects/`; each card opens `/<lang>/projects/<slug>/`, a Map of Content that lists the published posts whose `project` frontmatter matches that slug.

```yaml
---
title: My project
description: What it does and why it is interesting.
date: 2026-11-22
lang: en
kind: project # project | product | service
status: active # idea | active | paused | shipped | archived
template: moc # optional: moc | landing
url: https://example.com
repo: https://github.com/you/my-project
icon: icon-[lucide--code-2]
tech:
  - Astro
  - Cloudflare
tags:
  - astro
featured: false
draft: false
---
```

- `kind` says what it is; `template` says how it looks. Projects default to `moc`, products and services to `landing`.
- A `moc` page adds a right sidebar with the project icon, the Posts/Techs/Tags counts, the outline of its headings and the related posts list. At 900px or less the sidebar collapses and the outline and related posts move below the hero. `landing` pages keep the centered single-column layout.
- `url` and `repo` open in a new tab. `icon` is optional and uses an Iconify class such as `icon-[lucide--package]` or `icon-[simple-icons--astro]`; without it the card uses the icon for its `kind`. Only the Lucide and Simple Icons sets are installed, and the admin form links to both catalogs.
- `tech` renders as small pills, and `tags` link to the public tag filter.
- `order` is optional and sorts the index before the date (lower numbers first).
- Only entries with `draft: false` are built. The page copy lives in the `projects.*` keys of `src/i18n/*.json`, and the navigation entry in `src/site.config.json`.
- Projects, products and services can also be edited from the **Projects** tab of `/admin/`, or directly in Markdown.
- The current entries are examples. Replace them with your own projects.

### Publishing content

Both content types are baked in at build time, so publishing means building and deploying:

1. `pnpm dev` to preview the change locally.
2. `pnpm check` (also part of `pnpm build`) to validate types, frontmatter, and `lang`.
3. Commit and push to `master` for the deploy workflow, or run `pnpm run deploy` locally.

Only entries with `draft: false` are included in the build, in both collections.

### Renaming categories

The three example categories are `guides`, `notes`, and `stories`. To change them, edit the list in `src/data/post-options.ts`, the enum in `src/content.config.ts`, and the `category.*` labels in both `src/i18n/*.json`.

### Changing languages

Languages and their regional tags are declared in `src/i18n/locales.js` (`languages`, `defaultLanguage`, `locales`, `ogLocales`). Every language is served under `/{lang}/`; `/` redirects to `defaultLanguage`. To swap the default, change `defaultLanguage` and the first rule of `public/_redirects`; no page route changes. Adding or removing a language also means updating the two collections in `.pages.yml` and the UI dictionaries in `src/i18n/*.json`.

Former default-language URLs such as `/posts/<slug>/` live in `public/_redirects` as `301` rules. Keep those rules while old links may exist; they do not affect the prefixed routes.

## Deployment

The site renders to static HTML, so the output in `dist/client/` can be served by any static host. This repo is configured for **Cloudflare Workers** through the `@astrojs/cloudflare` adapter and `wrangler.jsonc`: the build writes the static assets and the Worker entrypoint, and Wrangler picks both up automatically.

Set `SITE_URL` to your production origin before building so canonical URLs, feeds, the sitemap, and social images point at the right place.

### Cloudflare Workers

1. Deploy:

   ```sh
   pnpm run deploy
   ```

   This type-checks, builds, and runs `wrangler deploy`. Use `pnpm run` because `pnpm deploy` is a reserved pnpm command for workspaces. The first deploy provisions the bindings declared by the adapter and prints a `*.workers.dev` URL.

2. Set `SITE_URL=https://yourdomain.com` in your local `.env` (or as the `SITE_URL` repository variable for CI), add your custom domain, and redeploy.

To run the built site against the Cloudflare runtime locally:

```sh
pnpm build
pnpm exec wrangler dev
```

### Continuous deployment

The repo includes `.github/workflows/deploy.yml`: every push to `master` (or a manual run) builds, deploys with Wrangler, and smoke-tests the production URL. Add these repository secrets under **Settings → Secrets and variables → Actions**:

| Secret                  | Value                                               |
| ----------------------- | --------------------------------------------------- |
| `CLOUDFLARE_API_TOKEN`  | API token with **Workers Scripts: Edit** permission |
| `CLOUDFLARE_ACCOUNT_ID` | Your Cloudflare account ID                          |

Optionally set the `SITE_URL` repository variable to override the default production origin. While the secrets are missing, the workflow builds and skips the deploy with a warning annotation instead of failing.

If you prefer Workers Builds, connect the repository in the Cloudflare dashboard instead and disable `.github/workflows/deploy.yml` so pushes are not deployed twice:

| Field          | Value                       |
| -------------- | --------------------------- |
| Build command  | `pnpm build`                |
| Deploy command | `pnpm exec wrangler deploy` |

Both options read the Node version from `.node-version` and pnpm from `package.json`.

### Smoke tests

`pnpm smoke` starts `wrangler dev` with the built output and checks the main pages, feeds, sitemap, OG images, and the bilingual 404 pages. Pass a URL to test a deployment instead:

```sh
pnpm build && pnpm smoke
pnpm smoke https://akcstudio.com
```

The quality-check workflow runs the local variant on every push and pull request, and the deploy workflow runs it against production after each deploy.

### Unit tests

Pure logic (frontmatter, tags, slugs and path helpers) runs with Vitest: `pnpm test:unit` executes it once and `pnpm test:unit:watch` keeps a watcher. Files use the `*.test.ts` suffix under `tests/unit/`; Playwright only picks up `*.spec.ts`.

### Accessibility checks

`tests/a11y.spec.ts` runs axe on the main pages in both languages and on the two 404 pages, covering WCAG 2.0/2.1 A and AA plus best practices. `pnpm test:a11y` runs only those checks; they are also part of `pnpm test:e2e` and CI.

### 404 page

Unknown URLs return `404.html` with a 404 status thanks to `assets.not_found_handling: "404-page"` in `wrangler.jsonc`; without that setting the Worker answers with an empty body. Because Workers looks for a literal `404.html`, the `localized-404` integration in `astro.config.mjs` also writes `es/404.html` (a copy of `es/404/index.html`), so misses under `/es/` stay in Spanish.

### Other hosts

Because the output is static, you can still upload `dist/client/` to Netlify, Vercel, GitHub Pages, or a plain bucket. If you never deploy to Cloudflare, you can remove the adapter and `wrangler.jsonc`.

### Cloudflare binding types

`worker-configuration.d.ts` contains the generated types for the bindings in `wrangler.jsonc`. Regenerate it after changing the Wrangler config:

```sh
pnpm generate-types
```

## Dependency updates

`.github/dependabot.yml` opens grouped pull requests every Monday:

| Group               | Packages                                            |
| ------------------- | --------------------------------------------------- |
| `astro`             | `astro`, `@astrojs/*`, `unifont`                    |
| `cloudflare`        | `wrangler`, `@cloudflare/*`, `miniflare`, `workerd` |
| `vite-and-tailwind` | `vite`, `tailwindcss`, `@tailwindcss/*`             |
| `minor-and-patch`   | everything else, minor and patch releases           |

A grouped PR carries a single lockfile change, so the coupled packages (Astro with its adapter and renderer, Tailwind with its Vite plugin) move together. Major bumps outside those groups arrive as individual PRs. GitHub Actions updates are grouped separately and run monthly.

Dependabot only proposes versions that are at least three days old (its release cooldown), and it runs pnpm with `--config.minimum-release-age=4320`. If the lockfile already pins something younger than that, the update job fails with `ERR_PNPM_NO_MATURE_MATCHING_VERSION` for every dependency. That is not a configuration error: wait until the package is three days old and re-run the job from **Insights → Dependency graph → Dependabot → Check for updates**.

Every PR runs the quality-check workflow (type-check, unit tests, post frontmatter and `lang`, `pnpm audit --audit-level=high`, build, smoke test, browser tests, and axe accessibility checks), which is also what keeps the lockfile free of known vulnerabilities.

## Credits

Grimorio is based on [Kanade-Astro](https://github.com/sudoriaa/Kanade-Astro) by sudoriaa, reworked and extended (design, i18n defaults, content, and features).

IBM Plex Sans and IBM Plex Mono are used under the SIL Open Font License; the license texts live in `public/fonts/licenses/`.

The example post images are photos from [Unsplash](https://unsplash.com) (via Lorem Picsum), free to use under the Unsplash License. Replace them with your own in `public/covers/`.

Posts without an image get a generic list cover per category: a tinted placeholder (compass for guides, notebook-pen for notes, feather for stories) driven by the `--cat-*` tokens in `src/styles/global.css` and the icon registry in `src/data/post-options.ts`.

## License

[MIT](./LICENSE).
