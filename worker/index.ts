const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

export default {
  async fetch(request: Request): Promise<Response> {
    const { pathname } = new URL(request.url)
    if (pathname === '/api/health' && request.method === 'GET') return json({ ok: true })
    if (pathname.startsWith('/api/')) return json({ error: 'Not found' }, 404)
    // /bring/* lands here later; until then it is a 404 too.
    return json({ error: 'Not found' }, 404)
  },
} satisfies ExportedHandler
