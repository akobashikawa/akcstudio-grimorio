import { defineMiddleware } from 'astro:middleware';

const OLD_SITE = 'https://old.akcstudio.com';

async function fetchFromOldSite(pathname: string, search: string, method: string) {
  const candidates = [pathname];

  if (pathname.length > 1) {
    if (pathname.endsWith('/')) {
      candidates.push(pathname.slice(0, -1));
    } else {
      candidates.push(`${pathname}/`);
    }
  }

  for (const candidate of candidates) {
    const res = await fetch(`${OLD_SITE}${candidate}${search}`, {
      method,
      redirect: 'follow',
    });

    if (res.ok) {
      return res;
    }
  }

  return null;
}

export const onRequest = defineMiddleware(async (context, next) => {
  const response = await next();

  if (
    response.status === 404 &&
    (context.request.method === 'GET' || context.request.method === 'HEAD')
  ) {
    const url = new URL(context.request.url);
    const oldResponse = await fetchFromOldSite(
      url.pathname,
      url.search,
      context.request.method,
    );

    if (oldResponse) {
      const headers = new Headers(oldResponse.headers);
      headers.delete('X-Robots-Tag');
      headers.set('X-Fallback-Origin', 'old.akcstudio.com');

      return new Response(oldResponse.body, {
        status: oldResponse.status,
        statusText: oldResponse.statusText,
        headers,
      });
    }
  }

  return response;
});