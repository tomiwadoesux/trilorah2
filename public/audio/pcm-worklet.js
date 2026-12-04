/*
 * The microphone's own thread. Chromium hands this processor 128 samples at a
 * time on the audio thread; it packs them into 16-bit chunks and posts each
 * one to the page, where it goes straight to the main process. Nothing here
 * waits on the page: a busy screen can no longer delay or drop the sound,
 * which is what the old ScriptProcessorNode (run on the page's thread) did.
 *
 * Messages out: { chunk: ArrayBuffer (Int16, mono), db: number | null } —
 * `db` is the chunk's loudness, set every fifth chunk or so for the meter.
 */
class TrilorahPcm extends AudioWorkletProcessor {
  constructor() {
    super()
    this.size = 4096
    this.buffer = new Int16Array(this.size)
    this.fill = 0
    this.sumSquares = 0
    this.sinceLevel = 0
  }
  process(inputs) {
    const input = inputs[0]
    if (!input || !input[0]) return true
    const samples = input[0]
    for (let i = 0; i < samples.length; i++) {
      const s = Math.max(-1, Math.min(1, samples[i]))
      this.buffer[this.fill++] = s < 0 ? s * 0x8000 : s * 0x7fff
      this.sumSquares += s * s
      if (this.fill === this.size) {
        const rms = Math.sqrt(this.sumSquares / this.size)
        const db = rms > 0 ? Math.max(-60, 20 * Math.log10(rms)) : -60
        const chunk = this.buffer.buffer.slice(0)
        // Roughly every 200 ms at 16 kHz (4096 samples ≈ 256 ms): every chunk carries a level.
        this.port.postMessage({ chunk, db: Math.round(db) }, [chunk])
        this.fill = 0
        this.sumSquares = 0
      }
    }
    return true
  }
}
registerProcessor('trilorah-pcm', TrilorahPcm)
