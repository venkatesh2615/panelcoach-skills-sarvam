export default {
 async fetch(request,env){
  const url=new URL(request.url)
  if(url.pathname.startsWith('/api/')) return env.API.fetch(request)
  // Preserve shared links to the retired cut without shipping a second film.
  if (/^\/panelcoach-90\.(mp4|vtt)$/.test(url.pathname)) {
    url.pathname = url.pathname.replace("-90.", "-150.")
    return Response.redirect(url.href, 302)
  }
  const asset = await env.ASSETS.fetch(request)
  if (url.pathname !== "/panelcoach-150.mp4" || asset.status !== 200) return asset
  // Pages can return a full 200 even when the media element asks for bytes.
  // Native 206 responses pass through above. Limit the fallback to this one film.
  const headers = new Headers(asset.headers)
  headers.set("Accept-Ranges", "bytes")
  const range = /^bytes=(\d*)-(\d*)$/i.exec(request.headers.get("Range") || "")
  if (request.method !== "GET" || !range || !(range[1] || range[2]))
    return new Response(asset.body, {headers})
  const bytes = await asset.arrayBuffer()
  const size = bytes.byteLength
  const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]))
  const end = range[1] && range[2] ? Math.min(size - 1, Number(range[2])) : size - 1
  headers.delete("Content-Length")
  if (start > end || start >= size) {
    headers.set("Content-Range", "bytes */" + size)
    return new Response(null, {status: 416, headers})
  }
  headers.set("Content-Range", "bytes " + start + "-" + end + "/" + size)
  return new Response(new Uint8Array(bytes, start, end - start + 1), {status: 206, headers})
 }
}
