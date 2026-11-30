import { defineMiddleware } from 'astro:middleware';

const OLD_SITE = 'https://old.akcstudio.com';

export const onRequest = defineMiddleware(async (context, next) => {
  const response = await next();

  if (
    response.status === 404 &&
    (context.request.method === 'GET' || context.request.method === 'HEAD')
  ) {
    const url = new URL(context.request.url);
    const targetUrl = `${OLD_SITE}${url.pathname}${url.search}`;

    const oldResponse = await fetch(targetUrl, {
      method: context.request.method,
      redirect: 'follow',
    });

    if (oldResponse.ok) {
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