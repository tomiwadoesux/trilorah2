/**
 * In-app microphone capture — replaces the engine's SoX dependency.
 *
 * When the main process has no `rec` binary it broadcasts `on-mic-request`;
 * this module answers with getUserMedia, downsamples to 16-bit mono PCM at
 * the requested sample rate, and streams chunks (plus an RMS level for the
 * meter) back over IPC.
 */

import { DEVICE_AND_MIC, PHONE_MIC_LABEL, usesDeviceAudio } from '../../shared/audioInput';
import { phoneMicStream } from './phoneMic';
import { useNotificationStore } from '../stores/notificationStore';

function fallbackNotice(device: string) {
  useNotificationStore.getState().receive({ id: 'audio-fallback', title: 'Audio input changed to system default', detail: `${device} could not be opened. Check which input is receiving sound before continuing.`, severity: 'warning', target: 'audio' });
}

let ctx: AudioContext | null = null;
let streams: MediaStream[] = [];
let processor: ScriptProcessorNode | null = null;
let worklet: AudioWorkletNode | null = null;
let generation = 0;

async function resolveDeviceId(deviceLabel?: string): Promise<string | undefined> {
  if (!deviceLabel || deviceLabel === 'default') return undefined;
  try {
    const inputs = (await navigator.mediaDevices.enumerateDevices()).filter(
      (d) => d.kind === 'audioinput',
    );
    const wanted = deviceLabel.toLowerCase();
    // Exact label first — substring only as a fallback, so "USB Audio" can't
    // hijack "USB Audio CODEC" when both are plugged in.
    const match =
      inputs.find((d) => d.label.toLowerCase() === wanted) ??
      inputs.find((d) => d.label.toLowerCase().includes(wanted)) ??
      inputs.find((d) => wanted.includes(d.label.toLowerCase()) && d.label.length > 3);
    if (!match) {
      fallbackNotice(deviceLabel);
      console.warn(`mic "${deviceLabel}" not found — falling back to the system default input`);
    }
    return match?.deviceId;
  } catch (err) {
    console.error('mic: could not enumerate devices to resolve the saved one', err);
    return undefined;
  }
}

async function openMicrophone(deviceLabel?: string): Promise<MediaStream> {
  const permission = await window.api?.requestMicPermission?.();
  if (permission && !permission.granted) {
    throw new Error('microphone permission denied — allow it in System Settings → Privacy');
  }

  const deviceId = await resolveDeviceId(deviceLabel);
  const constraints = (id?: string): MediaStreamConstraints => ({
    audio: {
      ...(id ? { deviceId: { exact: id } } : {}),
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: true,
      channelCount: 1,
    },
  });
  try {
    return await navigator.mediaDevices.getUserMedia(constraints(deviceId));
  } catch (e) {
    if (deviceId) {
      fallbackNotice(deviceLabel || 'The selected microphone');
      // Chosen device unplugged or busy — fall back to the default input
      // rather than leaving the service with no ears at all.
      console.warn('selected mic failed, retrying with the default input:', e);
      return await navigator.mediaDevices.getUserMedia(constraints(undefined));
    } else if (e instanceof DOMException && (e.name === 'NotFoundError' || e.name === 'DevicesNotFoundError')) {
      throw new Error('no microphone found — plug in the soundboard/USB input and check the computer\'s sound settings');
    } else if (e instanceof DOMException && e.name === 'NotAllowedError') {
      throw new Error('microphone access blocked — allow it in the system privacy settings, then press Start Listening again');
    } else {
      throw e;
    }
  }
}

export async function startMicCapture(sampleRate: number, deviceLabel?: string): Promise<void> {
  stopMicCapture();
  const ticket = generation;
  const acquired: MediaStream[] = [];
  const release = () => acquired.forEach((s) => s.getTracks().forEach((t) => t.stop()));
  try {
    if (usesDeviceAudio(deviceLabel)) {
      const supported = await window.api?.getAudioCaptureCapabilities?.();
      if (!supported?.deviceAudio) throw new Error('Device audio capture is available on Windows. Choose a microphone on this device.');
      if (ticket !== generation) return;
      const desktop = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      acquired.push(desktop);
      if (!desktop.getAudioTracks().length) throw new Error('No device audio stream was available. Check the computer sound output and try again.');
      // Chromium only hands over device audio alongside a screen capture. The picture is
      // never used, and keeping it means capturing the whole screen all service long —
      // a steady GPU and CPU cost that other apps on the PC feel. Stop it at once.
      (desktop.getVideoTracks?.() ?? []).forEach((track) => track.stop());
      if (ticket !== generation) { release(); return; }
      if (deviceLabel === DEVICE_AND_MIC) acquired.push(await openMicrophone());
    } else if (deviceLabel === PHONE_MIC_LABEL) {
      /* The phone's WebRTC track. Cloned, so stopping this capture does not
         hang up the call — the phone stays connected between services. */
      const phone = phoneMicStream();
      if (!phone) throw new Error('the phone is not connected — choose audio › phone and scan the code');
      acquired.push(phone.clone());
    } else {
      acquired.push(await openMicrophone(deviceLabel));
    }
    // Stop may arrive while a permission prompt or stream request is pending.
    if (ticket !== generation) { release(); return; }
    streams = acquired;
    useNotificationStore.getState().resolve('audio-input', 'An audio input has opened successfully.');
    ctx = new AudioContext({ sampleRate });
    // The packing of samples runs on the audio thread (public/audio/pcm-worklet.js), so a
    // busy page can no longer delay the sound. The old page-thread processor stays as the
    // fallback for a build where the worklet file cannot be loaded.
    const tap = await openWorklet(ctx) ?? (processor = ctx.createScriptProcessor(4096, 1, 1));
    for (const captured of streams) {
      ctx.createMediaStreamSource(captured).connect(tap);
      captured.getAudioTracks().forEach((track) => track.addEventListener('ended', () => {
        if (ticket !== generation) return;
        useNotificationStore.getState().receive({ id: 'audio-input', title: 'Audio input disconnected', detail: `${deviceLabel || 'The selected input'} stopped providing audio. Choose an available input or reconnect the device.`, severity: 'error', target: 'audio', actions: [{ kind: 'navigate', target: 'audio', label: 'Choose audio input' }, { kind: 'navigate', target: 'phone', label: 'Try phone audio' }] });
        stopMicCapture();
        window.api?.stopListening();
      }));
    }
    await ctx.resume();
    if (ticket !== generation) return;
  } catch (error) {
    release();
    if (ticket !== generation) return;
    stopMicCapture();
    throw error;
  }
  if (!ctx) return;
  window.api?.sendAudioCaptureMode?.(worklet ? 'worklet (audio thread)' : 'script processor (page thread)');
  if (worklet) {
    let lastLevelAt = 0;
    worklet.port.onmessage = (e: MessageEvent<{ chunk: ArrayBuffer; db: number | null }>) => {
      window.api?.sendAudioChunk?.(e.data.chunk);
      const now = performance.now();
      if (e.data.db !== null && now - lastLevelAt > 200) { lastLevelAt = now; window.api?.sendAudioLevel?.(e.data.db); }
    };
    const mute = ctx.createGain();
    mute.gain.value = 0;
    worklet.connect(mute);
    mute.connect(ctx.destination);
    return;
  }
  if (!processor) return;

  let lastLevelAt = 0;
  processor.onaudioprocess = (e) => {
    const f32 = e.inputBuffer.getChannelData(0);
    const i16 = new Int16Array(f32.length);
    let sumSquares = 0;
    for (let i = 0; i < f32.length; i++) {
      const s = Math.max(-1, Math.min(1, f32[i]));
      i16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
      sumSquares += s * s;
    }
    window.api?.sendAudioChunk?.(i16.buffer);

    const now = performance.now();
    if (now - lastLevelAt > 200) {
      lastLevelAt = now;
      const rms = Math.sqrt(sumSquares / f32.length);
      const db = rms > 0 ? Math.max(-60, 20 * Math.log10(rms)) : -60;
      window.api?.sendAudioLevel?.(Math.round(db));
    }
  };

  // ScriptProcessor only runs when connected; route through a muted gain so
  // the congregation never hears the mic echoed back.
  const mute = ctx.createGain();
  mute.gain.value = 0;
  processor.connect(mute);
  mute.connect(ctx.destination);
}

/** The audio-thread packer, or null when its file is not there (an odd build): the caller falls back. */
async function openWorklet(context: AudioContext): Promise<AudioWorkletNode | null> {
  try {
    await context.audioWorklet.addModule(new URL('audio/pcm-worklet.js', document.baseURI).toString());
    worklet = new AudioWorkletNode(context, 'trilorah-pcm', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] });
    return worklet;
  } catch (error) {
    console.warn('mic: the audio worklet could not be loaded; packing samples on the page thread instead', error);
    worklet = null;
    return null;
  }
}

export function stopMicCapture(): void {
  generation++;
  if (processor) processor.onaudioprocess = null;
  processor?.disconnect();
  processor = null;
  if (worklet) worklet.port.onmessage = null;
  worklet?.disconnect();
  worklet = null;
  streams.forEach((s) => s.getTracks().forEach((t) => t.stop()));
  streams = [];
  void ctx?.close().catch(() => undefined);
  ctx = null;
}
