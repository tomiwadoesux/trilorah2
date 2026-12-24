import { fork } from 'node:child_process'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { extname, join } from 'node:path'

export const presentationExtensions = ['pptx', 'ppt', 'odp', 'pdf']

interface RenderOptions {
  /** Absolute path outside app.asar so the WASM loader can open its data files. */
  worker: string
  /** Integration tests run the same Electron runtime as the desktop app. */
  execPath?: string
  uhd: boolean
  onProgress?: (page: number, total: number) => void
}

export function needsUhd(displays: { size: { width: number; height: number }; scaleFactor: number }[]) {
  return displays.some(({ size, scaleFactor }) =>
    Math.max(size.width, size.height) * scaleFactor > 1920 ||
    Math.min(size.width, size.height) * scaleFactor > 1080)
}

let busy = false
const stalledStartup = new Error('The slide renderer did not start.')

function render(source: string, output: string, options: RenderOptions, retryStartup: boolean): Promise<string[]> {
  return new Promise((resolve, reject) => {
    // A disposable process isolates both the converter's global hooks and large
    // document allocations. Electron itself provides Node on a clean install.
    const child = fork(options.worker, [], {
      ...(options.execPath ? { execPath: options.execPath } : {}),
      execArgv: [], env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
      stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
    })
    let texts: string[] | undefined
    let failure: Error | undefined
    let count = 0
    const timeout = () => {
      failure = retryStartup && !count ? stalledStartup
        : new Error('Import stalled. Try a smaller file or export a PDF from the original app.')
      child.kill('SIGKILL')
    }
    let timer = setTimeout(timeout, retryStartup ? 45_000 : 180_000)
    child.once('error', error => {
      console.error('Slide renderer error', error.message)
      failure = new Error('The slide renderer could not start. Restart Trilorah and try again.')
      child.kill()
    })
    child.on('message', (msg: any) => {
      if (failure) return
      if (msg.kind === 'ready') {
        child.send({ source, output, uhd: options.uhd })
      } else if (msg.kind === 'page') {
        clearTimeout(timer)
        timer = setTimeout(timeout, 180_000)
        count = msg.total
        options.onProgress?.(msg.page, msg.total)
      } else if (msg.kind === 'done') {
        texts = msg.texts
      } else if (msg.kind === 'failed') {
        failure = new Error(msg.reason === 'protected' ? 'This file is protected. Import an unlocked copy.'
          : msg.reason === 'space' ? 'There is not enough space to save the slides. Free some space and try again.'
          : extname(source).toLowerCase() === '.pdf'
            ? 'This PDF could not be read. Save a fresh copy and try again.'
            : 'This presentation could not be read. Export it as a PDF in the original app and import that file.')
      }
    })
    child.once('close', code => {
      clearTimeout(timer)
      if (!failure && code === 0 && count > 0 && texts?.length === count) resolve(texts)
      else reject(failure ?? new Error('Slide import stopped early. Try a smaller file or a PDF export.'))
    })
  })
}

export async function convertPresentationToImages(source: string, library: string, options: RenderOptions) {
  if (!presentationExtensions.includes(extname(source).slice(1).toLowerCase())) {
    throw new Error('Choose a PPTX, PPT, ODP or PDF file.')
  }
  if (busy) throw new Error('Another slide deck is still importing. Wait for it to finish.')
  busy = true
  let output: string | undefined
  try {
    await mkdir(library, { recursive: true })
    output = await mkdtemp(join(library, 'deck-'))
    let slideTexts: string[]
    try {
      slideTexts = await render(source, output, options, extname(source).toLowerCase() !== '.pdf')
    } catch (error) {
      // Office can stall on a cold start under memory pressure. Retry once
      // after the old child has exited, never partway through a slide deck.
      if (error !== stalledStartup) throw error
      await rm(output, { recursive: true, force: true })
      output = await mkdtemp(join(library, 'deck-'))
      slideTexts = await render(source, output, options, false)
    }
    const dir = output
    return {
      slides: slideTexts.map((_, i) => join(dir, `slide-${i + 1}.png`)),
      thumbnailPaths: slideTexts.map((_, i) => join(dir, `thumb-${i + 1}.png`)),
      slideTexts,
    }
  } catch (error) {
    if (output) await rm(output, { recursive: true, force: true })
    throw error
  } finally {
    busy = false
  }
}
