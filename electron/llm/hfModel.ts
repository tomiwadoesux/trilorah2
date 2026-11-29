/**
 * The one Hugging Face model the app talks to, reachable two ways:
 *
 *  - a developer's own token (.env.local or the settings store) goes
 *    straight to the HF API, exactly as before;
 *  - a packaged install has no token, and the same request goes through the
 *    service gate (electron/cloud/serviceGate.ts), which adds the owner's
 *    token on the server so it never ships inside the app.
 *
 * All four former call sites (llmFallback's three, sermon notes' one) sent
 * the same URL and body shape; they now share this.
 */
import { getSetting } from '../data/settings'
import { gateConfigured, gateLlm } from '../cloud/serviceGate'

const HF_MODEL_URL =
  'https://api-inference.huggingface.co/models/meta-llama/Meta-Llama-3.1-8B-Instruct'

export interface HfModelRequest {
  inputs: string
  parameters?: {
    max_new_tokens?: number
    temperature?: number
    return_full_text?: boolean
  }
}

function ownToken(): string {
  return process.env.HF_API_TOKEN || (getSetting('hfToken') as string) || ''
}

/** Whether a completion is worth attempting in this build. */
export function hfConfigured(): boolean {
  return Boolean(ownToken()) || gateConfigured()
}

/**
 * One completion. Returns the parsed response body, or null on any failure —
 * the callers all treat null as "no model today" and carry on.
 */
export async function callHfModel(body: HfModelRequest): Promise<any | null> {
  const token = ownToken()
  if (!token) return gateLlm(body)
  try {
    const response = await fetch(HF_MODEL_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (!response.ok) return null
    return await response.json()
  } catch {
    return null
  }
}

/** The generated text out of an HF completion response, or ''. */
export function generatedText(data: any): string {
  return Array.isArray(data) && data[0]?.generated_text
    ? String(data[0].generated_text).trim()
    : ''
}
