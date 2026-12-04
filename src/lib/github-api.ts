import type { AdminRepoConfig } from "./admin-config";

export const API_BASE = "https://api.github.com";

export class GithubApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "GithubApiError";
  }
}

export type ContentsItem = {
  type: "file" | "dir";
  name: string;
  path: string;
  sha: string;
};

export type ContentsFile = ContentsItem & {
  type: "file";
  content?: string;
  encoding?: string;
};

export type ContentsPutResponse = {
  content: { sha: string };
  commit: { sha: string };
};

export type ContentsDeleteResponse = {
  commit: { sha: string };
};

export type RepoResponse = {
  permissions?: { push?: boolean };
};

export type UserResponse = {
  login: string;
};

export type GitObjectResponse = {
  sha: string;
};

export type GitRefResponse = {
  object: { sha: string };
};

export type GitCommitResponse = {
  sha: string;
  tree: { sha: string };
};

export type GitTreeResponse = {
  sha: string;
};

export function encodeBase64(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export function decodeBase64(value: string): string {
  const binary = atob(value.replace(/\s/g, ""));
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

async function readErrorMessage(response: Response): Promise<string> {
  const text = await response.text();
  try {
    const data = JSON.parse(text) as { message?: unknown };
    if (typeof data.message === "string" && data.message.trim()) {
      return data.message;
    }
  } catch {
    // GitHub occasionally returns plain text or HTML for proxy failures.
  }
  return text.trim() || `GitHub request failed (${response.status}).`;
}

export async function githubFetch(
  path: string,
  token: string,
  init: RequestInit = {},
  options: { allowNotFound?: boolean } = {},
): Promise<Response> {
  const method = (init.method ?? "GET").toUpperCase();
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/vnd.github+json");
  headers.set("Authorization", `Bearer ${token}`);
  headers.set("X-GitHub-Api-Version", "2022-11-28");
  // GitHub requires a User-Agent. Browsers send one automatically (and ignore
  // this override: it is a forbidden header name), but Cloudflare Workers'
  // fetch() does not, so the server-side session code needs it explicitly.
  headers.set("User-Agent", "akcstudio-grimorio-admin");
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    method,
    headers,
    ...(method === "GET" ? { cache: "no-store" as const } : {}),
  });

  if (options.allowNotFound && response.status === 404) return response;
  if (!response.ok) {
    throw new GithubApiError(response.status, await readErrorMessage(response));
  }
  return response;
}

export async function githubJson<T>(
  path: string,
  token: string,
  init: RequestInit = {},
): Promise<T> {
  const response = await githubFetch(path, token, init);
  return (await response.json()) as T;
}

export function repoPath(config: AdminRepoConfig): string {
  return `/repos/${config.owner}/${config.repo}`;
}

export function contentsPath(
  config: AdminRepoConfig,
  path: string,
  ref: string = config.branch,
): string {
  return `${repoPath(config)}/contents/${path}?ref=${encodeURIComponent(ref)}`;
}
