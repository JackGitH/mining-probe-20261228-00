import fs from 'node:fs'

const BASE = 'https://www.seerstrade.com'
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36'
const enc = new TextEncoder()
const dec = new TextDecoder()
const b64 = (u) => Buffer.from(u).toString('base64')
const ub64 = (s) => new Uint8Array(Buffer.from(s, 'base64'))
const aad = (sid, method, path) => enc.encode(`${sid}|${method.toUpperCase()}|${path}`)

async function main() {
  const out = { started_at: new Date().toISOString(), plain: {}, crypto: {}, api: {} }
  let r = await fetch(`${BASE}/api/clair/ws-config`, { headers: { 'User-Agent': UA, Origin: BASE, Referer: `${BASE}/` } })
  out.plain.ws_config = { status: r.status, headers: { 'cf-ray': r.headers.get('cf-ray'), server: r.headers.get('server') }, body: (await r.text()).slice(0, 500) }

  const kp = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits'])
  const clientPub = b64(await crypto.subtle.exportKey('raw', kp.publicKey))
  r = await fetch(`${BASE}/api/clair/crypto/session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'User-Agent': UA, Origin: BASE, Referer: `${BASE}/` },
    body: JSON.stringify({ client_pub: clientPub }),
    signal: AbortSignal.timeout(10000)
  })
  const srText = await r.text()
  out.crypto.status = r.status
  out.crypto.body = srText.slice(0, 1000)
  let sj
  try { sj = JSON.parse(srText) } catch { out.crypto.parse = false; writeResult(out); return }
  if (!r.ok || !sj?.ok || !sj?.data?.session_id || !sj?.data?.server_pub) { writeResult(out); return }

  const serverPub = await crypto.subtle.importKey('raw', ub64(sj.data.server_pub), { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  const shared = await crypto.subtle.deriveBits({ name: 'ECDH', public: serverPub }, kp.privateKey, 256)
  const hk = await crypto.subtle.importKey('raw', shared, 'HKDF', false, ['deriveKey'])
  const aes = await crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: enc.encode('polplus-api-payload-v1') }, hk, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
  const sid = sj.data.session_id

  async function q(path, method = 'GET', body = null, token = null, timeout = 12000) {
    const u = new URL(path, 'https://local.invalid')
    const s = u.pathname.replace(/^/api/clair//, '').replace(/^//, '')
    const apiPath = `/api/clair/v1/${s}`
    const url = `${BASE}/api/clair/${s}`
    const qobj = {}
    u.searchParams.forEach((v, k) => { qobj[k] = v })
    const m = method.toUpperCase()
    const plain = m === 'GET' ? JSON.stringify({ query: qobj }) : body == null ? '' : typeof body === 'string' ? body : JSON.stringify(body)
    const iv = crypto.getRandomValues(new Uint8Array(12))
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad(sid, m, apiPath) }, aes, enc.encode(plain)))
    const packed = new Uint8Array(12 + ct.length)
    packed.set(iv); packed.set(ct, 12)
    const nonce = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('hex')
    const env = { v: 1, ts: Math.floor(Date.now() / 1000), nonce, ct: b64(packed) }
    const headers = { 'Content-Type': 'application/json', Accept: 'application/json', 'X-Crypto-Session': sid, 'User-Agent': UA, Origin: BASE, Referer: `${BASE}/` }
    if (m === 'GET') headers['X-Crypto-Tunnel'] = 'GET'
    if (token) headers.Authorization = `Bearer ${token}`
    const resp = await fetch(url, { method: m === 'GET' ? 'POST' : m, headers, body: JSON.stringify(env), signal: AbortSignal.timeout(timeout) })
    const text = await resp.text()
    let data
    try { data = JSON.parse(text) } catch { return { status: resp.status, raw: text.slice(0, 800) } }
    if (data && data.v === 1 && data.ct) {
      const z = ub64(data.ct)
      const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: z.slice(0, 12), additionalData: aad(sid, m, apiPath) }, aes, z.slice(12))
      data = JSON.parse(dec.decode(pt))
    }
    return { status: resp.status, data }
  }

  out.api.site = await q('site')
  out.api.site = await q('site')
  writeResult(out)
}

function writeResult(out) {
  fs.writeFileSync(new URL('./result.json', import.meta.url), JSON.stringify(out, null, 2) + '\n')
  console.log(JSON.stringify(out, null, 2))
}

main().catch((e) => { writeResult({ error: String(e?.stack || e) }) })
