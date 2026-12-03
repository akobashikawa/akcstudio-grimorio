import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      // `src/lib/posts.ts` imports this for the site; unit tests only call its
      // pure helpers, so a minimal stub avoids loading the Astro build (and
      // the Cloudflare adapter, which cannot start in a Node test process).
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
