/**
 * The key keeper. The installer ships with NO service keys; instead the app
 * calls this function, which holds the owner's Deepgram, Hugging Face and
 * YouVersion keys as Supabase secrets and uses them on the app's behalf.
 * Unpacking the installer now yields nothing — the keys never leave here.
 *
 * Every route requires a real Supabase user session (the app signs each
 * device in anonymously on first run — electron/cloud/deviceSession.ts), so
 * usage has an identity: it can be counted, rate-limited per device per day,
 * and a single abusive device cut off without rotating anything.
 *
 * Routes (after /service-gate):
 *   POST /speech-grant   → a short-lived Deepgram access token. The audio
 *                          itself still flows straight from the church's
 *                          laptop to Deepgram — this endpoint is NOT in the
 *                          live path, it only mints the entry ticket, so a
 *                          hiccup here can never cut a sermon off mid-word.
 *   POST /llm            → forwards one completion request to the one model
 *                          the app uses, adding the HF token.
 *   GET  /bible/v1/...   → forwards a YouVersion chapter/metadata request,
 *                          swapping the device's session token (sent where
 *                          the app key would go) for the real app key.
 *
 * Deploy with --no-verify-jwt: the bible route carries its JWT in the
 * X-YVP-App-Key header, not Authorization, so the platform's own check
 * would reject it. All auth is done here instead, on every route.
 *
 * Rate limiting fails OPEN on bookkeeping errors: if our usage table is
 * briefly unreachable, a church's Sunday service matters more than a
 * counter. Auth, by contrast, always fails CLOSED.
 */
import { createClient } from 'npm:@supabase/supabase-js@2'

const admin = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  { auth: { persistSession: false, autoRefreshToken: false } }
)

const DEEPGRAM_KEY = Deno.env.get('DEEPGRAM_API_KEY') ?? ''
const HF_TOKEN = Deno.env.get('HF_API_TOKEN') ?? ''
const YOUVERSION_KEY = Deno.env.get('YOUVERSION_APP_KEY') ?? ''

/** Per device per UTC day. Generous: a long service with a flaky network
 *  reconnects maybe a dozen times; a scraper burns thousands. */
const DAILY_LIMITS = { speech: 200, llm: 500, bible: 1200 } as const
type Kind = keyof typeof DAILY_LIMITS

// The one model the app talks to; anything else is refused.
const HF_MODEL_URL =
  'https://api-inference.huggingface.co/models/meta-llama/Meta-Llama-3.1-8B-Instruct'
const YOUVERSION_API = 'https://api.youversion.com/v1'
// Exactly the two endpoints the app's client uses (youversionClient.ts).
const BIBLE_PATH = /^\/bibles\/\d+(?:\/passages\/[A-Z0-9]{3}\.\d+)?$/

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

async function userIdFrom(jwt: string | undefined | null): Promise<string | null> {
  if (!jwt) return null
  const { data, error } = await admin.auth.getUser(jwt)
  return error ? null : data.user?.id ?? null
}

async function withinLimit(userId: string, kind: Kind): Promise<boolean> {
  const { data, error } = await admin.rpc('gate_bump', {
    p_user: userId,
    p_kind: kind,
    p_limit: DAILY_LIMITS[kind],
  })
  if (error) {
    console.error(`gate_bump failed (${kind}):`, error.message)
    return true // fail open: our bookkeeping must never stop a service
  }
  return data === true
}

Deno.serve(async (req) => {
  const url = new URL(req.url)
  // The platform mounts us at /service-gate (or /functions/v1/service-gate).
  const route = url.pathname.replace(/^.*?\/service-gate/, '') || '/'

  // ---- Deepgram: mint a short-lived access token -------------------------
  if (route === '/speech-grant' && req.method === 'POST') {
    const jwt = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
    const userId = await userIdFrom(jwt)
    if (!userId) return json(401, { error: 'no session' })
    if (!DEEPGRAM_KEY) return json(503, { error: 'speech is not set up on the server' })
    if (!(await withinLimit(userId, 'speech'))) return json(429, { error: 'daily limit reached' })

    const grant = await fetch('https://api.deepgram.com/v1/auth/grant', {
      method: 'POST',
      headers: { Authorization: `Token ${DEEPGRAM_KEY}`, 'Content-Type': 'application/json' },
      body: '{}',
    })
    if (!grant.ok) {
      console.error('deepgram grant refused:', grant.status, await grant.text())
      return json(502, { error: 'speech service refused' })
    }
    const data = await grant.json()
    return json(200, { access_token: data.access_token, expires_in: data.expires_in })
  }

  // ---- Hugging Face: one fixed model, body passed through ----------------
  if (route === '/llm' && req.method === 'POST') {
    const jwt = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
    const userId = await userIdFrom(jwt)
    if (!userId) return json(401, { error: 'no session' })
    if (!HF_TOKEN) return json(503, { error: 'llm is not set up on the server' })
    const body = await req.text()
    if (body.length > 100_000) return json(413, { error: 'prompt too large' })
    if (!(await withinLimit(userId, 'llm'))) return json(429, { error: 'daily limit reached' })

    const upstream = await fetch(HF_MODEL_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${HF_TOKEN}`, 'Content-Type': 'application/json' },
      body,
    })
    return new Response(await upstream.text(), {
      status: upstream.status,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  // ---- YouVersion: swap the session token for the real app key -----------
  if (route.startsWith('/bible/v1/') && req.method === 'GET') {
    // The app's client sends its credential in X-YVP-App-Key; when the build
    // has no key of its own, that header carries the device's session token.
    const jwt = req.headers.get('x-yvp-app-key')
    const userId = await userIdFrom(jwt)
    if (!userId) return json(401, { error: 'no session' })
    if (!YOUVERSION_KEY) return json(503, { error: 'online Bibles are not set up on the server' })
    const biblePath = route.slice('/bible/v1'.length)
    if (!BIBLE_PATH.test(biblePath)) return json(404, { error: 'not a Bible endpoint' })
    if (!(await withinLimit(userId, 'bible'))) return json(429, { error: 'daily limit reached' })

    const upstream = await fetch(`${YOUVERSION_API}${biblePath}${url.search}`, {
      headers: {
        'X-YVP-App-Key': YOUVERSION_KEY,
        Accept: 'application/json',
        'User-Agent': req.headers.get('user-agent') ?? 'Trilorah',
      },
    })
    const headers = new Headers({ 'Content-Type': 'application/json' })
    const retryAfter = upstream.headers.get('retry-after')
    if (retryAfter) headers.set('Retry-After', retryAfter)
    return new Response(await upstream.text(), { status: upstream.status, headers })
  }

  return json(404, { error: 'no such route' })
})
