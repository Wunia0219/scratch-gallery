// Workers Static Assets returns the full file for Range requests. Stream only
// the requested bytes so a classroom of players need not buffer entire movies.
function sliceStream(body, start, end) {
  const length = end - start + 1
  const stream = globalThis.FixedLengthStream
    ? new globalThis.FixedLengthStream(length)
    : new TransformStream()
  const reader = body.getReader()
  const writer = stream.writable.getWriter()
  async function copy() {
    try {
      let offset = 0
      while (offset <= end) {
        const { value, done } = await reader.read()
        if (done) throw Error('Incomplete MP4 asset')
        const next = offset + value.byteLength
        if (next > start) {
          await writer.write(value.subarray(Math.max(0, start - offset), end + 1 - offset))
        }
        offset = next
      }
      await writer.close()
    } catch (error) {
      await writer.abort(error).catch(() => {})
    } finally {
      await reader.cancel().catch(() => {})
    }
  }
  void copy()
  return stream.readable
}

export async function serveVideo(request, assets, size) {
  const source = new Request(request)
  source.headers.delete('Range')
  source.headers.delete('If-Range')
  const file = await assets.fetch(source)
  if (file.status !== 200 || !file.headers.get('Content-Type')?.startsWith('video/mp4')) return file
  const headers = new Headers(file.headers)
  headers.set('Accept-Ranges', 'bytes')
  const range = /^bytes=(\d*)-(\d*)$/i.exec(request.headers.get('Range')?.trim() ?? '')
  const validator = request.headers.get('If-Range')
  const unchanged = !validator || (!validator.startsWith('W/') &&
    (validator === headers.get('ETag') || validator === headers.get('Last-Modified')))
  // Ignore malformed or multipart ranges and stale validators, as allowed by HTTP.
  if (request.method === 'HEAD' || !range || !(range[1] || range[2]) || !unchanged) {
    return new Response(file.body, { headers })
  }
  const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]))
  const end = range[1] && range[2] ? Math.min(size - 1, Number(range[2])) : size - 1
  if (start > end) {
    await file.body.cancel()
    headers.set('Content-Range', 'bytes */' + size)
    headers.set('Content-Length', '0')
    headers.set('Cache-Control', 'no-store')
    return new Response(null, { status: 416, headers })
  }
  headers.set('Content-Range', 'bytes ' + start + '-' + end + '/' + size)
  headers.set('Content-Length', String(end - start + 1))
  // Players often ask for bytes=0-. Preserve the native stream in that case.
  const body = start === 0 && end === size - 1 ? file.body : sliceStream(file.body, start, end)
  return new Response(body, { status: 206, headers })
}
