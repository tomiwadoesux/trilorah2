import fs from 'node:fs'
import path from 'node:path'
import { WordPiece } from './wordpiece'

/**
 * The two small ONNX models behind allusion matching: the sentence model
 * (a spoken sentence → a vector) and the judge (sentence + passage → a
 * score). Loading and running them is the heavy part; in the app they run in
 * their own process (semanticHost.ts) so the main process, which every
 * chunk of microphone audio crosses, is never blocked by them. The matching
 * itself (semanticMatcher.ts) stays in the main process and only awaits.
 */
export const VECTOR_DIM = 384

export type Embedder = (text: string) => Promise<Float32Array>
export type Judge = (said: string, passage: string) => Promise<number>

async function onnx() {
  // The runtime is CommonJS: bundled, it arrives under `default`.
  const loaded = await import('onnxruntime-node')
  return loaded.InferenceSession ? loaded : (loaded as unknown as { default: typeof loaded }).default
}

/** The sentence model, loaded from a folder holding the two bundled files. */
export async function loadEmbedder(modelDir: string): Promise<Embedder> {
  const tokenizer = WordPiece.fromTokenizerJson(fs.readFileSync(path.join(modelDir, 'tokenizer.json'), 'utf8'))
  const ort = await onnx()
  const session = await ort.InferenceSession.create(path.join(modelDir, 'model_quantized.onnx'), { intraOpNumThreads: 2 })
  return async (text: string) => {
    const ids = tokenizer.encode(text)
    const shape = [1, ids.length]
    const output = await session.run({
      input_ids: new ort.Tensor('int64', BigInt64Array.from(ids.map(BigInt)), shape),
      attention_mask: new ort.Tensor('int64', new BigInt64Array(ids.length).fill(1n), shape),
      token_type_ids: new ort.Tensor('int64', new BigInt64Array(ids.length), shape),
    })
    const hidden = output.last_hidden_state.data as Float32Array
    // Mean of the token vectors, then unit length, as the model was trained.
    const vector = new Float32Array(VECTOR_DIM)
    for (let t = 0; t < ids.length; t++) for (let d = 0; d < VECTOR_DIM; d++) vector[d] += hidden[t * VECTOR_DIM + d]
    let norm = 0
    for (let d = 0; d < VECTOR_DIM; d++) norm += vector[d] * vector[d]
    norm = Math.sqrt(norm) || 1
    for (let d = 0; d < VECTOR_DIM; d++) vector[d] /= norm
    return vector
  }
}

/**
 * A second, small model that reads the sentence and ONE passage together and
 * scores whether they are about the same thing. Used as the yes/no on the
 * automatic path: it separates an allusion from ordinary talk better than
 * thresholds on the two scores above (see the passages README for numbers).
 * It was no better at choosing between passages, so it does not reorder.
 */
export async function loadJudge(modelDir: string): Promise<Judge> {
  const tokenizer = WordPiece.fromTokenizerJson(fs.readFileSync(path.join(modelDir, 'tokenizer.json'), 'utf8'))
  const ort = await onnx()
  const session = await ort.InferenceSession.create(path.join(modelDir, 'model_quantized.onnx'), { intraOpNumThreads: 2 })
  return async (said: string, passage: string) => {
    const { ids, types } = tokenizer.encodePair(said, passage)
    const shape = [1, ids.length]
    const output = await session.run({
      input_ids: new ort.Tensor('int64', BigInt64Array.from(ids.map(BigInt)), shape),
      attention_mask: new ort.Tensor('int64', new BigInt64Array(ids.length).fill(1n), shape),
      token_type_ids: new ort.Tensor('int64', BigInt64Array.from(types.map(BigInt)), shape),
    })
    return (output.logits.data as Float32Array)[0]
  }
}
