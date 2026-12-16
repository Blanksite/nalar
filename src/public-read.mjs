export async function read(url, fetchImpl, limit, timeout, accept='*/*') {
  const response = await fetchImpl(url, {
    redirect:'error', credentials:'omit', signal:AbortSignal.timeout(timeout),
    headers:{ Accept:accept, 'User-Agent':'Nalar/1.0 (+https://github.com/Blanksite/nalar)'},
  })
  if (response.status !== 200 || response.redirected || !response.body || Number(response.headers.get('content-length')) > limit) {
    await response.body?.cancel()
    throw Object.assign(new Error('Source unavailable'),{status:response.status})
  }
  let size = 0
  const parts = []
  for await (const part of response.body) {
    size += part.byteLength
    if (size > limit) throw new Error('Source too large')
    parts.push(part)
  }
  if (!size) throw new Error('Empty source')
  return Buffer.concat(parts, size)
}

export function plain(html) {
  const entities = { amp:'&', lt:'<', gt:'>', quot:'"', apos:"'", nbsp:' ', rsquo:'’', lsquo:'‘', rarr:'→', ndash:'–', mdash:'—' }
  return html.replace(/<!--[\s\S]*?-->/g,' ')
    .replace(/<(script|style|noscript|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,' ')
    .replace(/<[^>]*>/g,' ')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, code) => {
      if (code[0] !== '#') return Object.hasOwn(entities,code) ? entities[code] : all
      const n = code[1].toLowerCase()==='x' ? parseInt(code.slice(2),16) : Number(code.slice(1))
      return n <= 0x10ffff ? String.fromCodePoint(n) : ' '
    }).replace(/\s+/g,' ').trim()
}
