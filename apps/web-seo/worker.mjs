/**
 * Minimal Cloudflare Worker entrypoint bound to Static Assets (`env.ASSETS`).
 *
 * Static assets matching a file in `assets.directory` are served directly by
 * Cloudflare before invoking this Worker. Unmatched paths invoke `fetch()`,
 * which delegates to `env.ASSETS.fetch(request)` (serving `404.html` with
 * HTTP 404 via `not_found_handling: "404-page"`) and attaches
 * `X-Robots-Tag: noindex, nofollow` to every 404 response.
 */
export default {
  async fetch(request, env) {
    const response = await env.ASSETS.fetch(request);
    if (response.status !== 404) {
      return response;
    }

    const headers = new Headers(response.headers);
    headers.set('X-Robots-Tag', 'noindex, nofollow');

    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  },
};
