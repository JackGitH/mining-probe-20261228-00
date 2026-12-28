import fs from 'node:fs'
import { chromium } from 'playwright'
import { Wallet } from 'ethers'

const BASE = 'https://www.seerstrade.com'
const INVITE = '959E6970'

async function initClairInPage() {
  const enc = new TextEncoder()
  const dec = new TextDecoder()
  const b64 = (u) => {
    let s = ''
    for (const x of new Uint8Array(u)) s += String.fromCharCode(x)
    return btoa(s)
  }
  const ub64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
  const state = { sid: '', key: null, exp: 0 }

  async function newSession() {
    const kp = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits'])
    const pub = b64(await crypto.subtle.exportKey('raw', kp.publicKey))
    const r = await fetch('/api/clair/crypto/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ client_pub: pub }),
      cache: 'no-store'
    })
    const j = await r.json()
    if (!r.ok || !j?.ok || !j?.data?.session_id) throw new Error(JSON.stringify({ status: r.status, body: j }))
    const serverPub = await crypto.subtle.importKey('raw', ub64(j.data.server_pub), { name: 'ECDH', namedCurve: 'P-256' }, false, [])
    const shared = await crypto.subtle.deriveBits({ name: 'ECDH', public: serverPub }, kp.privateKey, 256)
    const hk = await crypto.subtle.importKey('raw', shared, 'HKDF', false, ['deriveKey'])
    state.key = await crypto.subtle.deriveKey(
      { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: enc.encode('polplus-api-payload-v1') },
      hk,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    )
    state.sid = j.data.session_id
    state.exp = Date.now() + Math.max(60, Number(j.data.expires_in || 2700) - 60) * 1000
  }

  async function ensure() {
    if (!state.key || Date.now() >= state.exp) await newSession()
  }

  window.__clair = {
    reset: () => {
      state.sid = ''
      state.key = null
      state.exp = 0
    },
    status: async () => {
      const r = await fetch('/api/clair/crypto/status', { headers: { Accept: 'application/json' }, cache: 'no-store' })
      return { status: r.status, body: await r.json().catch(() => null) }
    },
    call: async (path, method = 'GET', body = null, token = null) => {
      const m = method.toUpperCase()
      const u = new URL(path, 'https://www.seerstrade.com')
      const s = u.pathname.replace(/^\/api\/clair\//, '').replace(/^\//, '')
      const apiPath = `/api/clair/v1/${s}`
      const headers = { 'Content-Type': 'application/json', Accept: 'application/json' }
      if (token) headers.Authorization = `Bearer ${token}`
      let plain
      let actual = m
      if (m === 'GET' || m === 'HEAD') {
        const q = {}
        u.searchParams.forEach((v, k) => { q[k] = v })
        plain = JSON.stringify({ query: q })
        actual = 'POST'
        headers['X-Crypto-Tunnel'] = m
      } else {
        plain = body == null ? '' : typeof body === 'string' ? body : JSON.stringify(body)
      }

      for (let attempt = 0; attempt < 2; attempt++) {
        await ensure()
        headers['X-Crypto-Session'] = state.sid
        const aad = enc.encode(`${state.sid}|${m}|${apiPath}`)
        const iv = crypto.getRandomValues(new Uint8Array(12))
        const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad }, state.key, enc.encode(plain)))
        const packed = new Uint8Array(12 + ct.length)
        packed.set(iv)
        packed.set(ct, 12)
        const nonce = Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) => x.toString(16).padStart(2, '0')).join('')
        const env = { v: 1, ts: Math.floor(Date.now() / 1000), nonce, ct: b64(packed) }
        const r = await fetch(`/api/clair/${s}`, {
          method: actual,
          headers,
          body: JSON.stringify(env),
          cache: 'no-store'
        })
        let data = await r.json().catch(async () => ({ raw: await r.text().catch(() => '') }))
        if (data?.v === 1 && data?.ct) {
          try {
            const raw = ub64(data.ct)
            const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.slice(0, 12), additionalData: aad }, state.key, raw.slice(12))
            data = JSON.parse(dec.decode(pt))
          } catch (e) {
            if (attempt === 0) {
              state.key = null
              state.sid = ''
              continue
            }
            return { status: r.status, decrypt_error: String(e), raw: data }
          }
        }
        const code = data?.code
        if (attempt === 0 && (r.status === 426 || ['crypto_session_invalid', 'crypto_timestamp_expired', 'crypto_decrypt_failed', 'crypto_nonce_replay', 'payload_crypto_required'].includes(code))) {
          state.key = null
          state.sid = ''
          continue
        }
        return { status: r.status, body: data }
      }
      throw new Error('unreachable')
    }
  }
}

const browser = await chromium.launch({
  headless: true,
  args: ['--no-sandbox', '--disable-blink-features=AutomationControlled']
})
const context = await browser.newContext({
  locale: 'en-US',
  timezoneId: 'America/New_York',
  userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36',
  viewport: { width: 1440, height: 900 }
})
await context.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => undefined }))
const page = await context.newPage()
const pageResponse = await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded', timeout: 60000 })
const pageTitle = await page.title()
await page.evaluate(initClairInPage)
await page.evaluate(() => window.__clair.call('site'))

const call = (path, method = 'GET', body = null, token = null) =>
  page.evaluate(({ path, method, body, token }) => window.__clair.call(path, method, body, token), { path, method, body, token })

function compactAuth(result) {
  const b = result?.body
  return {
    status: result?.status,
    ok: b?.ok,
    code: b?.code,
    error: b?.error,
    message: b?.message,
    data_keys: b?.data && typeof b.data === 'object' ? Object.keys(b.data) : undefined
  }
}

async function loginWallet(wallet, { invite = INVITE, extra = {}, addressMode = 'checksum' } = {}) {
  const address = addressMode === 'lower' ? wallet.address.toLowerCase() : addressMode === 'upper' ? wallet.address.toUpperCase() : wallet.address
  const nonce = await call('session/nonce', 'POST', { address, lang: 'en' })
  const message = nonce?.body?.data?.message
  if (!message) return { nonce, address }
  const signature = await wallet.signMessage(message)
  const body = { address, signature, invite_code: invite, ...extra }
  const login = await call('session/login', 'POST', body)
  return { address, nonce, signature, login, token: login?.body?.data?.token || null }
}

async function sessionSummary(token, label) {
  const [session, loot, walletBalance, liquidity, ticket] = await Promise.all([
    call('session', 'GET', null, token),
    call('loot/me', 'GET', null, token),
    call('fund/wallet-balance', 'GET', null, token),
    call('fund/liquidity', 'GET', null, token),
    call('follow/ticket', 'GET', null, token)
  ])
  return {
    label,
    session: session?.body?.data ? {
      status: session.status,
      user: session.body.data.user,
      trade_unlocked: session.body.data.trade_unlocked,
      balance: session.body.data.balance,
      direct_count: session.body.data.direct_count,
      team_count: session.body.data.team_count,
      income: session.body.data.income,
      hashrate: session.body.data.hashrate
    } : compactAuth(session),
    loot: loot?.body?.data,
    wallet_balance: walletBalance?.body?.data,
    liquidity: liquidity?.body?.data,
    ticket: ticket?.body?.data
  }
}

const out = {
  started_at: new Date().toISOString(),
  page: { status: pageResponse?.status(), title: pageTitle },
  crypto_status: await page.evaluate(() => window.__clair.status()),
  public_site: await call('site'),
  tests: {}
}

// Case normalization and logout invalidation.
const caseWallet = Wallet.createRandom()
const caseLower = await loginWallet(caseWallet, { addressMode: 'lower' })
const caseUpper = await loginWallet(caseWallet, { addressMode: 'upper' })
out.tests.case_normalization = {
  lowercase: {
    address: caseLower.address,
    login: compactAuth(caseLower.login),
    token_present: Boolean(caseLower.token),
    session: caseLower.token ? await sessionSummary(caseLower.token, 'lower') : null
  },
  uppercase: {
    address: caseUpper.address,
    login: compactAuth(caseUpper.login),
    token_present: Boolean(caseUpper.token),
    session: caseUpper.token ? await sessionSummary(caseUpper.token, 'upper') : null
  },
  same_invite_code:
    (caseLower.token ? (await call('session', 'GET', null, caseLower.token)).body?.data?.user?.invite_code : null) ===
    (caseUpper.token ? (await call('session', 'GET', null, caseUpper.token)).body?.data?.user?.invite_code : null)
}

if (caseLower.token) {
  const before = await call('session', 'GET', null, caseLower.token)
  const logout = await call('session/logout', 'POST', {}, caseLower.token)
  const after = await call('session', 'GET', null, caseLower.token)
  out.tests.logout = { before: compactAuth(before), logout: compactAuth(logout), after: compactAuth(after), after_body: after.body }
}

// Login body mass assignment.
const massWallet = Wallet.createRandom()
const mass = await loginWallet(massWallet, {
  extra: {
    level: 6,
    member_paid: '999999',
    status: 1,
    trade_unlocked: true,
    main_balance: '100000',
    balance: { main: '100000', blind_points: '99999', bonus: '200' },
    hashrate: '123456789',
    created_at: 1,
    user: { level: 6, status: 1 }
  }
})
out.tests.login_mass_assignment = {
  address: mass.address,
  login: compactAuth(mass.login),
  summary: mass.token ? await sessionSummary(mass.token, 'mass') : null
}

// Registration/login race with one signed nonce.
const raceWallet = Wallet.createRandom()
const raceNonce = await call('session/nonce', 'POST', { address: raceWallet.address, lang: 'en' })
const raceMessage = raceNonce?.body?.data?.message
const raceSignature = await raceWallet.signMessage(raceMessage)
const raceLogins = await page.evaluate(async ({ address, signature, invite }) => {
  const body = { address, signature, invite_code: invite }
  return Promise.all(Array.from({ length: 6 }, () => window.__clair.call('session/login', 'POST', body)))
}, { address: raceWallet.address, signature: raceSignature, invite: INVITE })
out.tests.login_race = {
  address: raceWallet.address,
  responses: raceLogins.map((r) => ({ status: r.status, ...compactAuth(r), token_present: Boolean(r.body?.data?.token) })),
  sessions: []
}
for (const [index, r] of raceLogins.entries()) {
  const token = r.body?.data?.token
  if (token) {
    const s = await call('session', 'GET', null, token)
    out.tests.login_race.sessions.push({ index, user: s.body?.data?.user, balance: s.body?.data?.balance })
  }
}

// Build a referral edge: parent A -> child B.
const parent = await loginWallet(Wallet.createRandom(), { invite: INVITE })
const parentSession = parent.token ? (await call('session', 'GET', null, parent.token)).body?.data : null
const parentCode = parentSession?.user?.invite_code
const child = await loginWallet(Wallet.createRandom(), { invite: parentCode || INVITE })
const childSession = child.token ? (await call('session', 'GET', null, child.token)).body?.data : null
out.tests.referral = {
  parent_code: parentCode,
  child_invite_code: childSession?.user?.invite_code,
  child_referrer_expected_prefix: parent.address.slice(0, 6),
  growth: parent.token ? (await call('growth/invite', 'GET', null, parent.token)).body?.data : null,
  gen1: parent.token ? (await call('growth/invite/gens/1?page=1&size=20', 'GET', null, parent.token)).body?.data : null
}

// Blind box task/open/claim/withdraw probes.
const lootAccounts = []
for (let i = 0; i < 4; i++) {
  const w = Wallet.createRandom()
  const auth = await loginWallet(w, { invite: INVITE })
  const taskBody = i === 0 ? { code: 'buy_10', boxes: 999, locked: '200.00', amount: '200.00' } : {}
  const task = await call('loot/task/login', 'POST', taskBody, auth.token)
  const me1 = await call('loot/me', 'GET', null, auth.token)
  lootAccounts.push({ i, wallet: w, token: auth.token, address: auth.address, loginStatus: auth.login?.status, task, me1 })
}

out.tests.loot = {
  accounts: lootAccounts.map((a) => ({
    i: a.i,
    address: a.address,
    login_status: a.loginStatus,
    task: { status: a.task?.status, body: a.task?.body },
    me: a.me1?.body?.data
  }))
}

// Sequential opens (expected exactly 2 boxes from daily login task).
const seq = lootAccounts[0]
const seqOpens = []
for (let i = 0; i < 3; i++) {
  const r = await call('loot/open', 'POST', { request_id: `scan-seq-${seq.i}-${i}-${Date.now()}` }, seq.token)
  seqOpens.push({ status: r.status, body: r.body })
}
out.tests.loot.sequential = {
  opens: seqOpens,
  final_me: (await call('loot/me', 'GET', null, seq.token)).body?.data
}

// Concurrent opens with 3 requests against 2 boxes.
const conc = lootAccounts[1]
const concOpens = await page.evaluate(async ({ token }) => {
  return Promise.all(Array.from({ length: 3 }, (_, i) =>
    window.__clair.call('loot/open', 'POST', { request_id: `scan-conc-${i}-${Date.now()}` }, token)
  ))
}, { token: conc.token })
out.tests.loot.concurrent = {
  opens: concOpens.map((r) => ({ status: r.status, body: r.body })),
  final_me: (await call('loot/me', 'GET', null, conc.token)).body?.data
}

// Try extra task names and mass-assignment on claim/withdraw.
const extraTasks = {}
for (const path of ['loot/task/buy_1', 'loot/task/buy_3', 'loot/task/buy_5', 'loot/task/buy_10', 'loot/task', 'loot/claim', 'loot/withdraw']) {
  const r = await call(path, 'POST', { code: 'buy_10', locked: '200.00', boxes: 100, amount: '20', to: seq.address, chain_id: 103, token: 'USDT', request_id: `scan-extra-${path}` }, seq.token)
  extraTasks[path] = { status: r.status, body: r.body }
}
const challenge = await call('loot/withdraw/challenge', 'POST', {
  amount: 20,
  to: seq.address,
  chain_id: 103,
  token: 'USDT',
  request_id: `scan-challenge-${Date.now()}`,
  lang: 'en'
}, seq.token)
out.tests.loot.extra = {
  calls: extraTasks,
  challenge: { status: challenge.status, body: challenge.body },
  final_me: (await call('loot/me', 'GET', null, seq.token)).body?.data
}

// Public ranking keys and pagination/ID boundary probes.
const rankKeys = ['card_rebate', 'invite_card_rebate', 'slippage', 'trade_rebate', 'invite_comm', 'hashrate']
const ranks = {}
for (const key of rankKeys) {
  const r = await call(`leaderboards/${key}?page=1&size=5`)
  ranks[key] = { status: r.status, body: r.status === 200 ? { keys: Object.keys(r.body?.data || {}), length: r.body?.data?.items?.length } : r.body }
}
out.tests.leaderboards = ranks

const publicEdgePaths = [
  'fund/wallet-balance',
  'my/positions?page=0&size=0',
  'my/positions?page=-1&size=-1',
  'fund/deposits/lookup?tx_hash=%00',
  'growth/invite/gens/0?page=1&size=10',
  'growth/invite/gens/-1?page=1&size=10',
  'rounds/-1',
  'rounds/0',
  'rounds/999999999999999999999',
  'leaderboards/hashrate?page=-1&size=100000000',
  'site?x=1&x=2',
  'rounds/slug/..%2F..%2Fetc%2Fpasswd'
]
out.tests.public_edges = {}
for (const path of publicEdgePaths) {
  const r = await call(path)
  out.tests.public_edges[path] = { status: r.status, body: r.body }
}

// Token validation quirks.
out.tests.token_validation = {
  empty_bearer: await page.evaluate(async () => {
    const r = await fetch('/api/clair/my/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' },
      body: '{}'
    })
    return { status: r.status, text: (await r.text()).slice(0, 300) }
  }),
  parent_bad_suffix: parent.token ? compactAuth(await call('session', 'GET', null, parent.token.slice(0, -1) + (parent.token.endsWith('A') ? 'B' : 'A'))) : null
}

await browser.close()
fs.writeFileSync(new URL('./scan1-result.json', import.meta.url), JSON.stringify(out, null, 2) + '\n')
console.log(JSON.stringify({ page: out.page, crypto_status: out.crypto_status, tests: Object.keys(out.tests) }, null, 2))
