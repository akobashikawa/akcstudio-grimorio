#!/usr/bin/env node
// Report or rewrite posts whose frontmatter is not in the canonical format
// produced by src/lib/frontmatter-format.js (the one Pages CMS writes).
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import {
  isCanonicalSource,
  parseFrontmatterSource,
  serializePostSource,
} from "../src/lib/frontmatter-format.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const postsRoot = join(root, "src/content/posts");

function usage() {
  console.log(`Usage: pnpm format:frontmatter [--check|--write]

Checks every post under src/content/posts against the canonical frontmatter,
or rewrites it in place.

Options:
      --check   List posts that need formatting and exit 1 (default)
      --write   Rewrite those posts in place
  -h, --help    Show this help`);
}

const args = process.argv.slice(2);
if (args.includes("-h") || args.includes("--help")) {
  usage();
  process.exit(0);
}

const write = args.includes("--write");
const check = args.includes("--check");
const unknown = args.filter(
  (arg) => !["--check", "--write", "-h", "--help"].includes(arg),
);
if (unknown.length > 0) {
  console.error(`format-frontmatter: unknown option: ${unknown.join(", ")}`);
  process.exit(1);
}
if (write && check) {
  console.error("format-frontmatter: use either --check or --write.");
  process.exit(1);
}

function postFiles() {
  return readdirSync(postsRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith("_"))
    .flatMap((entry) =>
      readdirSync(join(postsRoot, entry.name))
        .filter((name) => name.endsWith(".md") && !name.startsWith("_"))
        .map((name) => join(entry.name, name)),
    )
    .sort();
}

const files = postFiles();
const stale = [];
const invalid = [];

for (const file of files) {
  const path = join(postsRoot, file);
  const source = readFileSync(path, "utf8");
  try {
    const { data, body } = parseFrontmatterSource(source);
    if (!isCanonicalSource(source)) {
      stale.push({ file, path, output: serializePostSource(data, body) });
    }
  } catch (error) {
    invalid.push({
      file,
      message: error instanceof Error ? error.message : String(error),
    });
  }
}

for (const { file, message } of invalid) {
  console.error(`error: ${relative(root, join(postsRoot, file))}: ${message}`);
}

if (stale.length === 0 && invalid.length === 0) {
  console.log(
    `✓ ${files.length} post files already use canonical frontmatter.`,
  );
  process.exit(0);
}

if (write && invalid.length === 0) {
  for (const { path, output } of stale) {
    writeFileSync(path, output);
    console.log(`formatted: ${relative(root, path)}`);
  }
  console.log(`\n${stale.length} post file(s) formatted.`);
  process.exit(0);
}

for (const { file } of stale) {
  console.error(`not canonical: ${relative(root, join(postsRoot, file))}`);
}

if (stale.length > 0 && !write) {
  console.error(
    `\n${stale.length} post file(s) need formatting. Run: pnpm format:frontmatter --write`,
  );
}

process.exit(1);
