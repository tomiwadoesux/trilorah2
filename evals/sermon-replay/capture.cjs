// Run only in the disposable replay profile. Supply the recording as a
// silent MediaStream at getUserMedia, before the real capture graph. This
// includes renderer audio processing + IPC but excludes microphone hardware.
async function installCapture(encoded, samples) {
  const bytes = Uint8Array.from(atob(encoded), ch => ch.charCodeAt(0))
  const context = new AudioContext({ sampleRate: 16000 })
  const buffer = context.createBuffer(1, bytes.length / 2, 16000)
  buffer.copyToChannel(Float32Array.from(new Int16Array(bytes.buffer), value => value / 32768), 0)
  const source = context.createBufferSource()
  source.buffer = buffer
  const destination = context.createMediaStreamDestination()
  source.connect(destination)
  navigator.mediaDevices.getUserMedia = async () => destination.stream.clone()
  if (samples) {
    // A/B only. No capture setting or installed recognizer is changed.
    const create = AudioContext.prototype.createScriptProcessor
    AudioContext.prototype.createScriptProcessor = function (size, ...args) {
      return create.call(this, size === 4096 && this.sampleRate === 16000 ? samples : size, ...args)
    }
  }
  await context.resume()
  const frames = []
  let previous = '', previousCard = '', animation, count = 0
  const now = () => performance.timeOrigin + performance.now()
  const tick = () => {
    count++
    const box = document.querySelector('.preaching-card--rail .preaching-card__caption')
    if (box) {
      const b = box.getBoundingClientRect()
      const text = [...box.querySelectorAll('[data-caption-id] :is(.transcript-word,.transcript-command__label)')]
        .filter(word => {
          const r = word.getBoundingClientRect()
          return r.width && r.top >= Math.max(0, b.top) - 1 && r.bottom <= Math.min(innerHeight, b.bottom) + 1 &&
            word.checkVisibility({ opacityProperty: true, visibilityProperty: true })
        }).map(word => word.textContent).join(' ')
      if (text !== previous) {
        frames.push({ at: now(), kind: 'caption-frame', text })
        previous = text
      }
    }
    const heading = document.querySelector('.catches-pane .catch-spot__ref')
    const card = heading?.textContent || ''
    if (card !== previousCard) {
      const rect = heading?.getBoundingClientRect()
      const host = heading?.closest('.scripture-tools__catches')?.getBoundingClientRect()
      if (!heading || (rect.width && rect.top >= (host?.top ?? 0) && rect.bottom <= (host?.bottom ?? innerHeight) &&
          heading.checkVisibility({ opacityProperty: true, visibilityProperty: true }))) {
        frames.push({ at: now(), kind: 'card-frame', text: card })
        previousCard = card
      }
    }
    animation = requestAnimationFrame(tick)
  }
  window.startReplay = () => {
    const origin = now() + 250
    source.start(context.currentTime + 0.25)
    tick()
    return origin
  }
  window.finishReplay = async () => {
    cancelAnimationFrame(animation)
    destination.stream.getTracks().forEach(track => track.stop())
    await context.close()
    return { frames, count }
  }
  return context.state
}
module.exports = { installCapture }
