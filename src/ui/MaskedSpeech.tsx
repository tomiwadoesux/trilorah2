import { Fragment } from 'react';
import { maskSpeech, SPEECH_MASK, SPEECH_MASK_EM } from '../lib/speechMask';
import './maskedSpeech.css';

/** Only the shape is rendered. Never put the original word under an overlay. */
export function speechNodes(safe: string) {
  if (!safe.includes(SPEECH_MASK)) return safe;
  return safe.split(SPEECH_MASK).map((part, index) => (
    <Fragment key={index}>
      {index > 0 && <span className="tri-speech-mask" role="img" aria-label="Hidden word"
        style={{ width: SPEECH_MASK_EM + 'em' }} />}
      {part}
    </Fragment>
  ));
}

export function MaskedSpeech({ text, partial }: { text: string; partial?: boolean }) {
  return speechNodes(maskSpeech(text, partial));
}
