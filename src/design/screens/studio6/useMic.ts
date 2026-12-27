import { useCallback, useEffect, useState } from 'react';
import { listAudioInputs, onDeviceChange, type AudioInput } from '../../../lib/audioDevices';
import { usePracticeStore } from '../../../stores/practiceStore';
import { PRACTICE_SERMON_DEVICE } from '../../../../shared/practiceSermon';

/*
 * The microphone the engine listens through: the church's pick, kept in the
 * `micDeviceLabel` setting (the engine's listen() reads it when it starts).
 * Both pickers on the Live screen — under the picture and on the Listening
 * card — read and write this one value, so they can never disagree.
 */
export function useMic(restart: () => void) {
  const [inputs, setInputs] = useState<AudioInput[]>([]);
  const [label, setLabel] = useState<string>('');
  useEffect(() => {
    let alive = true;
    const load = () => void listAudioInputs().then((list) => { if (alive) setInputs(list); }).catch(() => undefined);
    load();
    if (usePracticeStore.getState().on) setLabel(PRACTICE_SERMON_DEVICE);
    else void window.api?.getSetting('micDeviceLabel').then((v) => { if (alive && typeof v === 'string') setLabel(v); }).catch(() => undefined);
    const off = onDeviceChange(load);
    return () => { alive = false; off(); };
  }, []);
  const choose = useCallback((next: string) => {
    setLabel(next);
    const practice = next === PRACTICE_SERMON_DEVICE;
    usePracticeStore.getState().setOn(practice);
    if (!practice) void window.api?.setSetting('micDeviceLabel', next).catch(() => undefined);
    restart();
  }, [restart]);
  const current = inputs.find((d) => d.label === label) ?? null;
  return { inputs, label, current, choose };
}
