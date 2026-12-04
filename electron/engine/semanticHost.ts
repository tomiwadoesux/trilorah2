import { loadEmbedder, loadJudge, type Embedder, type Judge } from './semanticModels'

/**
 * The allusion models' own process (an Electron utility process, forked by
 * semanticRemote.ts). It loads the two ONNX models and answers one request at
 * a time over the parent port. Nothing else runs here, so however long a
 * sentence takes to turn into a vector, the main process — and the microphone
 * audio that crosses it — never waits.
 *
 * Wire: { id, op: 'load', embedderDir, judgeDir? } → { id, ok, judge: boolean }
 *       { id, op: 'embed', text }                  → { id, ok, vector: ArrayBuffer }
 *       { id, op: 'judge', said, passage }         → { id, ok, score }
 *       any failure                                → { id, ok: false, error }
 */
type Request =
  | { id: number; op: 'load'; embedderDir: string; judgeDir?: string }
  | { id: number; op: 'embed'; text: string }
  | { id: number; op: 'judge'; said: string; passage: string }

let embed: Embedder | null = null
let judge: Judge | null = null

const port = (process as unknown as { parentPort: { on(event: 'message', f: (e: { data: Request }) => void): void; postMessage(m: unknown, transfer?: ArrayBuffer[]): void } }).parentPort

async function answer(req: Request): Promise<void> {
  try {
    switch (req.op) {
      case 'load': {
        embed = await loadEmbedder(req.embedderDir)
        judge = req.judgeDir ? await loadJudge(req.judgeDir).catch(() => null) : null
        port.postMessage({ id: req.id, ok: true, judge: !!judge })
        return
      }
      case 'embed': {
        if (!embed) throw new Error('the sentence model is not loaded')
        const vector = await embed(req.text)
        // A fresh buffer of its own, so it can be handed over (transferred) rather than copied.
        const bytes = new ArrayBuffer(vector.byteLength)
        new Float32Array(bytes).set(vector)
        port.postMessage({ id: req.id, ok: true, vector: bytes }, [bytes])
        return
      }
      case 'judge': {
        if (!judge) throw new Error('the judge model is not loaded')
        port.postMessage({ id: req.id, ok: true, score: await judge(req.said, req.passage) })
        return
      }
    }
  } catch (error) {
    port.postMessage({ id: req.id, ok: false, error: error instanceof Error ? error.message : String(error) })
  }
}

port.on('message', (event) => { void answer(event.data) })
