/**
 * This device's own identity with the cloud — an anonymous Supabase user,
 * created silently on first use and kept for the life of the install.
 *
 * It exists for the service gate (supabase/functions/service-gate): the
 * installer ships with no service keys, so cloud speech, the LLM fallback
 * and licensed online Bibles all present this session token instead, and
 * the server holding the real keys can count, limit and — if one install
 * misbehaves — cut off a single device without rotating anything.
 *
 * Deliberately a SEPARATE client and store from supabaseClient.ts: that one
 * carries the church account a person signs in to on the Cloud page, and an
 * anonymous sign-in on the same client would replace that session. A church
 * signing in or out must never break speech; this identity never shows in
 * any UI.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import StoreModule from 'electron-store'
import { cloudConfig } from './supabaseClient'

const StoreCtor: any =
  typeof (StoreModule as any).default === 'function' ? (StoreModule as any).default : StoreModule

// Constructed on first use — electron-store needs app.getName() (see
// supabaseClient.ts for the ELECTRON_RUN_AS_NODE story).
let deviceStore: any = null
function getDeviceStore(): any {
  if (!deviceStore) deviceStore = new StoreCtor({ name: 'trilorah-device' })
  return deviceStore
}

let device: SupabaseClient | null = null
let cachedJwt = ''
let ensuring: Promise<string | null> | null = null

function getDeviceClient(): SupabaseClient | null {
  if (device) return device
  const cfg = cloudConfig()
  if (!cfg) return null
  device = createClient(cfg.url, cfg.publishableKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      storage: {
        getItem: (k) => getDeviceStore().get(k) ?? null,
        setItem: (k, v) => getDeviceStore().set(k, v),
        removeItem: (k) => getDeviceStore().delete(k),
      },
    },
  })
  device.auth.onAuthStateChange((_event, session) => {
    cachedJwt = session?.access_token ?? ''
  })
  return device
}

/**
 * The current session token, or '' before ensureDeviceSession() has run.
 * Synchronous so places that hand out credentials on demand (the online
 * Bible library's appKey closure) can read it without changing shape.
 */
export function deviceJwt(): string {
  return cachedJwt
}

/**
 * Make sure this device is signed in, creating the anonymous user on the
 * very first call of the install's life. Returns the session token, or null
 * when the cloud is unreachable or anonymous sign-in is disabled — callers
 * treat that as "the gate is closed" and fall back (offline speech, bundled
 * Bibles), never as an error worth showing a volunteer.
 */
export async function ensureDeviceSession(): Promise<string | null> {
  if (cachedJwt) return cachedJwt
  if (ensuring) return ensuring
  ensuring = (async () => {
    try {
      const supa = getDeviceClient()
      if (!supa) return null
      const { data } = await supa.auth.getSession()
      if (data.session) {
        cachedJwt = data.session.access_token
        return cachedJwt
      }
      const { data: anon, error } = await supa.auth.signInAnonymously()
      if (error || !anon.session) {
        console.warn('☁️  No device session:', error?.message ?? 'no session returned')
        return null
      }
      console.log('☁️  Device signed in (anonymous) — keyed services go through the gate')
      cachedJwt = anon.session.access_token
      return cachedJwt
    } catch (err) {
      console.warn('☁️  Device sign-in failed:', err instanceof Error ? err.message : err)
      return null
    } finally {
      ensuring = null
    }
  })()
  return ensuring
}

/** Absolute URL of a service-gate route, or null when no cloud is configured. */
export function gateUrl(path: string): string | null {
  const cfg = cloudConfig()
  if (!cfg) return null
  return `${cfg.url.replace(/\/+$/, '')}/functions/v1/service-gate${path}`
}
