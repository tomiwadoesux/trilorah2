/**
 * The app's side of the service gate (supabase/functions/service-gate): the
 * server that holds the owner's Deepgram, Hugging Face and YouVersion keys
 * so the installer does not have to.
 *
 * Every helper returns null rather than throwing: "the gate is closed"
 * (offline, no cloud in this build, limit reached) is an ordinary state the
 * callers already know how to live with — offline speech keeps listening,
 * the LLM fallback stays quiet, bundled Bibles stand in.
 */
import { deviceJwt, ensureDeviceSession, gateUrl } from './deviceSession'

/**
 * A short-lived Deepgram access token. Only the connection HANDSHAKE needs
 * it — the socket stays open long after the token expires, and the audio
 * flows straight to Deepgram, never through the gate. A reconnect fetches a
 * fresh one (electron/asr/deepgram.ts).
 */
export async function fetchSpeechGrant(): Promise<string | null> {
  const url = gateUrl('/speech-grant')
  if (!url) return null
  const jwt = await ensureDeviceSession()
  if (!jwt) return null
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${jwt}` },
    })
    if (!response.ok) {
      console.warn(`🎤 Speech grant refused (${response.status})`)
      return null
    }
    const data: any = await response.json()
    return typeof data?.access_token === 'string' && data.access_token ? data.access_token : null
  } catch (err) {
    console.warn('🎤 Speech grant unreachable:', err instanceof Error ? err.message : err)
    return null
  }
}

/** POST one completion request through the gate; parsed JSON or null. */
export async function gateLlm(body: unknown): Promise<any | null> {
  const url = gateUrl('/llm')
  if (!url) return null
  const jwt = await ensureDeviceSession()
  if (!jwt) return null
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${jwt}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (!response.ok) return null
    return await response.json()
  } catch {
    return null
  }
}

/**
 * Base URL for YouVersion requests through the gate. The client appends its
 * usual /bibles/... paths; the gate checks the device's session token (sent
 * in the app-key header) and swaps in the real key. Null when this build has
 * no cloud project.
 */
export function gateBibleBase(): string | null {
  return gateUrl('/bible/v1')
}

/** Whether the gate can exist in this build at all (a cloud project is
 *  compiled in). Not a liveness check — just "worth trying". */
export function gateConfigured(): boolean {
  return gateUrl('/') !== null
}

export { deviceJwt, ensureDeviceSession }
