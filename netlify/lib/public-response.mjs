// Only explicitly public, successful reads may enter Netlify's short-lived cache.
// Keep upstream caches out of authentication, votes, drafts and catalog invalidation.
export function jsonResponder(tag, vary) {
  return (value, status = 200, isPublic = false) => {
    const cacheable = isPublic && status === 200
    return Response.json(value, { status, headers: {
      'Cache-Control': cacheable ? 'public, max-age=0, must-revalidate' : 'no-store',
      'Cloudflare-CDN-Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex, nofollow',
      ...(cacheable && {
        'Netlify-CDN-Cache-Control': 'public, durable, max-age=15',
        'Netlify-Cache-Tag': tag,
        ...(vary && { 'Netlify-Vary': vary }),
      }),
    } })
  }
}
