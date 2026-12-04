#!/usr/bin/env node
import { spawn } from "node:child_process";
import http from "node:http";
import https from "node:https";
import process from "node:process";

const args = process.argv.slice(2);
const remoteUrl = args.find((arg) => !arg.startsWith("-"));
const localPort = process.env.SMOKE_PORT ?? "8787";
const base = (remoteUrl ?? `http://127.0.0.1:${localPort}`).replace(/\/+$/, "");

const checks = [
  {
    path: "/",
    contentType: "text/html",
    contains: ["<title>", 'rel="canonical"'],
  },
  { path: "/en/", contentType: "text/html", contains: ['lang="en"'] },
  { path: "/es/", contentType: "text/html", contains: ['lang="es"'] },
  { path: "/en/posts/", contentType: "text/html" },
  { path: "/es/posts/", contentType: "text/html" },
  { path: "/en/about/", contentType: "text/html" },
  { path: "/es/about/", contentType: "text/html" },
  { path: "/en/projects/", contentType: "text/html" },
  { path: "/es/projects/", contentType: "text/html" },
  { path: "/en/rss.xml", contains: ["<rss"] },
  { path: "/es/rss.xml", contains: ["<rss"] },
  { path: "/sitemap.xml", contains: ["<sitemapindex"] },
  { path: "/robots.txt", contains: ["Sitemap:"] },
  { path: "/llms.txt" },
  {
    path: "/og/en/default.png",
    contentType: "image/png",
    magic: [0x89, 0x50, 0x4e, 0x47],
  },
  {
    path: "/og/es/default.png",
    contentType: "image/png",
    magic: [0x89, 0x50, 0x4e, 0x47],
  },
  {
    path: "/en/a-page-that-does-not-exist/",
    status: 404,
    contentType: "text/html",
    contains: ['class="missing-number"', 'lang="en"'],
  },
  {
    path: "/es/a-page-that-does-not-exist/",
    status: 404,
    contentType: "text/html",
    contains: ["Esta página no existe", 'lang="es"'],
  },
  { path: "/", status: 301, location: "/en/", follow: false },
  {
    path: "/posts/welcome/",
    status: 301,
    location: "/en/posts/welcome/",
    follow: false,
  },
];

// `fetch()` (undici) silently drops `Sec-*` headers because they are
// forbidden header names, so it cannot emulate a browser navigation. With a
// Worker attached, only navigation requests get the nearest `404.html` from
// the assets layer (see assets_navigation_prefers_asset_serving); everything
// else would hit the Worker's default 404. node:http sends headers verbatim.
const NAVIGATION_HEADERS = {
  "Sec-Fetch-Mode": "navigate",
  "Sec-Fetch-Dest": "document",
  "Sec-Fetch-Site": "none",
  "Sec-Fetch-User": "?1",
  "User-Agent": "akcstudio-grimorio-smoke",
};

function request(path, redirects = 5, follow = true) {
  return new Promise((resolve, reject) => {
    const url = new URL(`${base}${path}`);
    const client = url.protocol === "https:" ? https : http;
    const req = client.get(
      url,
      { headers: NAVIGATION_HEADERS, timeout: 15_000 },
      (response) => {
        const location = response.headers.location;
        if (
          follow &&
          redirects > 0 &&
          location &&
          response.statusCode >= 300 &&
          response.statusCode < 400
        ) {
          response.resume();
          const next = new URL(location, url);
          resolve(
            request(`${next.pathname}${next.search}`, redirects - 1, follow),
          );
          return;
        }
        const chunks = [];
        response.on("data", (chunk) => chunks.push(chunk));
        response.on("end", () =>
          resolve({
            status: response.statusCode ?? 0,
            headers: new Headers(
              Object.entries(response.headers).flatMap(([key, value]) =>
                value === undefined
                  ? []
                  : Array.isArray(value)
                    ? value.map((item) => [key, item])
                    : [[key, value]],
              ),
            ),
            body: Buffer.concat(chunks),
          }),
        );
      },
    );
    req.on("timeout", () => req.destroy(new Error("request timed out")));
    req.on("error", reject);
  });
}

let server;
const serverLogs = [];
const stopServer = () => {
  if (server && server.exitCode === null) server.kill("SIGTERM");
};
process.on("exit", stopServer);
process.on("SIGINT", () => {
  stopServer();
  process.exit(130);
});

async function waitForServer() {
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) {
      throw new Error(`wrangler dev exited with code ${server.exitCode}`);
    }
    try {
      const response = await fetch(`${base}/`, {
        signal: AbortSignal.timeout(3_000),
      });
      if (response.ok) return;
    } catch {
      // Server not ready yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 1_000));
  }
  throw new Error("wrangler dev did not become ready within 60s");
}

async function runCheck(check, attempts = 3) {
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await request(check.path, 5, check.follow !== false);
      const problems = [];
      const expectedStatus = check.status ?? 200;
      if (response.status !== expectedStatus) {
        problems.push(`status ${response.status}, expected ${expectedStatus}`);
      }
      if (check.location) {
        const location = response.headers.get("location") ?? "";
        const actual = location ? new URL(location, base).pathname : "";
        if (actual !== check.location) {
          problems.push(
            `location ${actual || "(none)"}, expected ${check.location}`,
          );
        }
      }
      const contentType = response.headers.get("content-type") ?? "";
      if (check.contentType && !contentType.startsWith(check.contentType)) {
        problems.push(`content-type ${contentType || "(none)"}`);
      }
      const body = new Uint8Array(response.body);
      if (check.magic) {
        const matches = check.magic.every(
          (byte, index) => body[index] === byte,
        );
        if (!matches) problems.push("unexpected file signature");
      }
      const text = new TextDecoder().decode(body);
      if (check.contains) {
        for (const needle of check.contains) {
          if (!text.includes(needle))
            problems.push(`missing ${JSON.stringify(needle)}`);
        }
      }
      if (problems.length === 0) return { ok: true };
      // Diagnose which page variant was actually served (e.g. the localized
      // 404 pages share status and content-type; the <title> tells them apart).
      const title = /<title>([^<]*)<\/title>/.exec(text)?.[1];
      lastError = [
        ...problems,
        title ? `served page: "${title}"` : "no <title> found",
        `status ${response.status}`,
        `content-type ${contentType || "(none)"}`,
      ].join(", ");
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }
    if (attempt < attempts) {
      await new Promise((resolve) => setTimeout(resolve, 2_000));
    }
  }
  return { ok: false, error: lastError };
}

try {
  if (!remoteUrl) {
    console.log(`Building Worker preview on port ${localPort}...`);
    server = spawn("pnpm", ["exec", "wrangler", "dev", "--port", localPort], {
      stdio: ["ignore", "pipe", "pipe"],
    });
    server.stdout.on("data", (chunk) => serverLogs.push(chunk.toString()));
    server.stderr.on("data", (chunk) => serverLogs.push(chunk.toString()));
    await waitForServer();
    console.log(`wrangler dev ready at ${base}`);
  }

  console.log(`Smoke testing ${base}\n`);
  let failures = 0;
  for (const check of checks) {
    const result = await runCheck(check);
    if (result.ok) {
      console.log(`  ok   ${check.path}`);
    } else {
      failures += 1;
      console.log(`  FAIL ${check.path} -> ${result.error}`);
    }
  }
  console.log(`\n${checks.length - failures}/${checks.length} checks passed`);
  if (failures > 0) process.exitCode = 1;
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  if (serverLogs.length > 0) console.error(serverLogs.join(""));
  process.exitCode = 1;
} finally {
  stopServer();
}
