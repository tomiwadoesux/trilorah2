/** A partial replaces the current draft. A final commits it, even when its
 * text did not change. Filter provider retries before logging or acting. */
export class TranscriptUpdates {
  private draft: string | undefined
  private lastFinal?: { text: string; start?: number; at: number }

  reset(): void {
    this.draft = this.lastFinal = undefined
  }

  accept(text: string, final: boolean, start?: number, now = Date.now()): boolean {
    if (!final) {
      if (this.draft === text) return false
      this.draft = text
      return true
    }
    const last = this.lastFinal
    const duplicate = last?.text === text && this.draft === undefined &&
      (start !== undefined && last.start !== undefined ? start === last.start : now - last.at <= 300)
    this.draft = undefined
    if (duplicate) return false
    this.lastFinal = { text, start, at: now }
    return true
  }
}
